import { useState, useRef, useEffect } from "react";
import type { Profile } from "./access";
import type { Shared, Job, Ticket } from "./records";
import { clock, today, alarmNames } from "./records";
import { qualityKinds, indicators, leadName } from "./metrics";
import { scope } from "./analytics";
import type { Inbox } from "./workflow";
import type { Values } from "./service";

import ui from "./ShiftPanel.module.css";

export type Panel =
  | "Nhận việc"
  | "Chuyển cấp"
  | "Xác minh kết quả"
  | "Kết luận rà soát"
  | "Công việc của tôi"
  | "Trưởng ca trực"
  | "Đổi người xử lý"
  | "Đối soát PLC mô phỏng"
  | "Thu hồi phiếu"
  | "Ghi nhận ngoại lệ"
  | "Số liệu hệ thống cũ"
  | "Lịch sử hồ sơ";
export function ShiftPanel({
  pendingText,
  panel,
  account,
  inbox,
  shared,
  data,
  close,
  save,
  open,
  openJob,
  notice,
  jump,
}: {
  panel: Panel;
  pendingText: string;
  account: Profile;
  inbox: Inbox;
  shared: Shared;
  data: Values;
  notice: string;
  close: () => void;
  save: (a: string, to?: string, fields?: Values) => Promise<boolean>;
  open: (t: Ticket) => void;
  openJob: (job: Job) => void;
  jump: (id: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);
  const [snapshot] = useState(() => ({
    ticket: shared.tickets.find((t) => t.id === shared.active),
    duty: shared.duty,
    fields: inbox.fields,
    range: scope(data),
    baseline: shared.baselines?.[scope(data).key],
  }));
  const { ticket, duty, range, baseline, fields } = snapshot;
  const [waiting, setWaiting] = useState(false);
  const mine = shared.tickets.filter(
    (t) =>
      t.status !== "Đã xử lý" &&
      (account.role === "lead"
        ? (t.supervisor || "thanh") === account.user
        : t.assignee === account.user ||
          (!t.assignee && t.id === "INC-102" && account.user === "bao") ||
          t.owner === account.name),
  );
  const other = duty?.current === "ha" ? "thanh" : "ha";
  const dutyAction =
    duty?.next === account.user
      ? "acceptDuty"
      : duty?.current === account.user
        ? duty.next
          ? "cancelDuty"
          : "offerDuty"
        : "";
  const action =
    panel === "Nhận việc"
      ? "takeCase"
      : panel === "Chuyển cấp"
        ? "escalate"
        : panel === "Xác minh kết quả"
          ? "finish"
          : panel === "Kết luận rà soát"
            ? "conclude"
            : panel === "Trưởng ca trực"
              ? dutyAction
              : panel === "Đổi người xử lý"
                ? "reassign"
                : panel === "Thu hồi phiếu"
                  ? "withdraw"
                  : panel === "Đối soát PLC mô phỏng"
                    ? "verify"
                    : panel === "Ghi nhận ngoại lệ"
                      ? "quality"
                      : panel === "Số liệu hệ thống cũ"
                        ? "baseline"
                        : "";
  const labels: Values = {
    takeCase: "Xác nhận nhận việc",
    escalate: "Ghi nhật ký",
    finish: "Xác minh và đóng phiếu",
    conclude: "Gửi phản hồi",
    acceptDuty: "Xác nhận nhận trực",
    cancelDuty: "Hủy giao trực",
    offerDuty: "Giao trực cho " + leadName(other),
    withdraw: "Xác nhận thu hồi",
    verify: "Đọc trạng thái mô phỏng",
    baseline: "Lưu số đối chiếu",
    quality: "Lưu ngoại lệ",
    reassign: "Xác nhận đổi người",
  };
  const logs = shared.logs.filter(
    (l) =>
      l.ref === ticket?.id ||
      l.ref === ticket?.alarmId ||
      l.ref === ticket?.command ||
      l.ref === ticket?.review,
  );
  return (
    <dialog
      ref={dialog}
      className={ui.panel}
      aria-label={panel}
      onCancel={close}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!action || waiting) return;
          const values = Object.fromEntries(
            new FormData(e.currentTarget),
          ) as Values;
          setWaiting(true);
          const ok = await save(
            action,
            action === "offerDuty" ? other : values.person,
            {
              ...values,
              review: fields.revId || "",
              ...(action === "finish"
                ? { result: pendingText }
                : action === "conclude"
                  ? { reply: pendingText }
                  : {}),
              ticket: ticket?.id || "",
              revision: String(ticket?.revision || 0),
              command: ticket?.command || "",
              handover: fields.shiftId || "",
              dutyRevision: String(duty?.revision ?? 0),
              key: range.key,
              previous: String(baseline?.at || 0),
            },
          );
          setWaiting(false);
          if (ok) {
            close();
            if (action === "finish") jump(20);
            if (action === "conclude") jump(16);
            if (action === "withdraw") jump(21);
            if (action === "reassign") jump(19);
          }
        }}
      >
        <h2>{panel}</h2>
        {action === "takeCase" && (
          <p>
            {ticket?.id} · {ticket?.description}
          </p>
        )}
        {action === "finish" && (
          <>
            <p>
              {ticket?.id} · {pendingText}
            </p>
            <label>
              Nguồn báo cáo hiện trường
              <input
                required
                name="source"
                placeholder="Người báo, kênh hoặc mã biên bản"
              />
            </label>
            <label>
              <input
                type="checkbox"
                required
                name="resolution"
                value="resolved"
              />{" "}
              Đã xác minh sự cố được khắc phục
            </label>
            <p>Nếu chưa xác minh, quay lại và lưu cập nhật.</p>
          </>
        )}
        {action === "conclude" && (
          <>
            <p>
              {fields.revId} · {pendingText}
            </p>
            <label>
              Quyết định
              <select required name="decision" defaultValue="">
                <option value="" disabled>
                  Chọn kết quả
                </option>
                <option value="more">Chờ bổ sung hoặc chưa chấp thuận</option>
                <option value="real">Xác nhận tín hiệu thật</option>
                <option value="accepted">Chấp thuận kết luận</option>
              </select>
            </label>
          </>
        )}
        {action === "escalate" && (
          <>
            <p>{ticket?.id} · Chỉ ghi nhận thủ công. Không tự gửi thông báo.</p>
            <label>
              Liên hệ
              <select name="contact">
                <option value="waiting">Chưa xác minh đầu mối</option>
                <option value="called">Đã liên hệ đầu mối đã xác minh</option>
              </select>
            </label>
            <label>
              Người nhận
              <input name="person" />
            </label>
            <label>
              Kênh và giờ liên hệ
              <input name="channel" />
            </label>
            <label>
              Nội dung
              <input required name="note" />
            </label>
            <label>
              Người theo dõi và việc tiếp theo
              <input required name="follow" />
            </label>
          </>
        )}
        {panel === "Công việc của tôi" && (
          <>
            <p>
              {account.name} · Trưởng ca trực {leadName(shared.duty?.current)}
            </p>
            {inbox.shift !== "none" && (
              <button
                type="button"
                onClick={() =>
                  jump(
                    inbox.shift === "incoming"
                      ? 23
                      : inbox.shift === "accepted"
                        ? 24
                        : 22,
                  )
                }
              >
                {inbox.fields.shiftId} · {inbox.fields.shiftFrom} →{" "}
                {inbox.fields.shiftTo} ·{" "}
                {inbox.shift === "incoming"
                  ? "Chờ bạn nhận"
                  : inbox.shift === "sent"
                    ? "Chờ nhận"
                    : "Đã nhận"}
              </button>
            )}
            {mine.map((t) => (
              <button key={t.id} type="button" onClick={() => open(t)}>
                {t.id} · Trạm {t.station} ·{" "}
                {t.result ? "Chờ xác nhận" : t.status} · {t.worker || t.owner}
                {t.command ? " · " + t.command : ""}
              </button>
            ))}
            {inbox.jobs?.map((j) => (
              <button key={j.id} type="button" onClick={() => openJob(j)}>
                {j.id} · Trạm {j.station}
                {j.pump ? " / Bơm " + j.pump : ""} · {j.actor} · {j.status}
              </button>
            ))}
            {!mine.length && !inbox.jobs?.length && inbox.shift === "none" && (
              <p>Không có hồ sơ cần xử lý.</p>
            )}
          </>
        )}
        {panel === "Trưởng ca trực" && (
          <>
            <p>Đang trực · {leadName(duty?.current)}</p>
            <p>
              {duty?.next
                ? "Chờ " + leadName(duty.next) + " xác nhận."
                : "Có thể giao trực cho " + leadName(other) + "."}
            </p>
            <p>
              Khi nhận trực, người nhận tiếp quản các sự cố mở do trưởng ca cũ
              phụ trách. Các yêu cầu phê duyệt và rà soát đã gửi đích danh vẫn
              giữ người nhận ban đầu.
            </p>
          </>
        )}
        {panel === "Đổi người xử lý" && (
          <>
            <p>
              {ticket?.id} · {ticket?.worker}
            </p>
            <label>
              Người xử lý mới
              <select name="person" required defaultValue="">
                <option value="" disabled>
                  Chọn người xử lý
                </option>
                {Object.entries({ minh: "Minh", lan: "Lan", bao: "Bảo" })
                  .filter(([id]) => id !== (ticket?.assignee || "bao"))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Lý do thay đổi
              <textarea name="note" maxLength={600} required />
            </label>
            <p>
              Kết quả trước đó được giữ trong lịch sử. Người mới cần ghi nhận
              kết quả của mình.
            </p>
          </>
        )}
        {panel === "Thu hồi phiếu" && (
          <p>
            {fields.shiftId} · Thu hồi phiếu đã gửi cho {fields.shiftTo} để lập
            lại. Mọi công việc và cảnh báo giữ nguyên.
          </p>
        )}
        {panel === "Đối soát PLC mô phỏng" && (
          <>
            <p>
              {ticket?.id} · {ticket?.command} · Trạm {ticket?.station} /{" "}
              {ticket?.device}
            </p>
            <p>{ticket?.result}</p>
            <p>
              Chỉ đọc số đo mới từ trình mô phỏng. Không gửi lại lệnh dừng. Nếu
              chưa có số đo, bơm vẫn bị khóa.
            </p>
          </>
        )}
        {panel === "Lịch sử hồ sơ" && ticket && (
          <>
            <p>
              {ticket.id} · Trạm {ticket.station} · {ticket.status}
            </p>
            <p>{ticket.description}</p>
            {logs.map((l, i) => (
              <section key={i}>
                <strong>
                  {l.ref} · {l.actor} · {l.action}
                </strong>
                <p>
                  {today(l.at)} {clock(l.at)} · {l.result}
                </p>
                <p>{l.detail}</p>
              </section>
            ))}
          </>
        )}
        {panel === "Ghi nhận ngoại lệ" && (
          <>
            <p>
              Ghi nhận sự kiện đã kiểm chứng trong ca hiện tại. Thao tác này chỉ
              bổ sung nhật ký và báo cáo, không làm ẩn cảnh báo.
            </p>
            <label>
              Trạm
              <select name="station" required defaultValue="">
                <option value="" disabled>
                  Chọn trạm
                </option>
                {["01", "02", "03", "04", "05", "06"].map((c) => (
                  <option value={c} key={c}>
                    Trạm {c} {alarmNames[c] || ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Loại ngoại lệ
              <select name="category" required>
                {qualityKinds.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Bằng chứng hoặc mã biên bản
              <textarea name="note" required maxLength={600} />
            </label>
          </>
        )}
        {panel === "Số liệu hệ thống cũ" && (
          <>
            <p>
              {range.from} – {range.to} · {range.station} · {range.shift}
            </p>
            <p>
              Nhập số liệu đã đối chiếu đúng phạm vi trên. Ba chỉ số ngoại lệ
              của C2 đếm các bản ghi được trưởng ca xác nhận.
            </p>
            <label>
              Nguồn số liệu
              <input
                required
                name="source"
                maxLength={120}
                defaultValue={baseline?.source}
              />
            </label>
            {indicators.map((name, i) => (
              <label key={name}>
                {name}
                {i === 0 ? " (%)" : i === 1 ? " (giây)" : ""}
                <input
                  name={"v" + i}
                  inputMode="decimal"
                  maxLength={12}
                  required
                  defaultValue={baseline?.values[i]}
                />
              </label>
            ))}
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        <footer>
          <button type="button" onClick={close}>
            Đóng
          </button>
          {action && (
            <button type="submit" disabled={waiting}>
              {labels[action]}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}
