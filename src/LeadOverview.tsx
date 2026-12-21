import { useState } from "react";
import { clock, today, type Job, type Shared, type LeadReview } from "./records";
import css from "./LeadOverview.module.css";

function when(at: number) {
  return at ? today(at) + " · " + clock(at) : "Chưa có thời gian";
}

export function LeadOverview({ reviews, view, jobs, open, create, blocked }: {
  reviews: boolean;
  view: Shared["leadView"];
  jobs: Job[];
  open: (job: Job) => void;
  create?: (station: string) => void;
  blocked?: string[];
}) {
  const [selected, select] = useState("");
  const title = reviews ? "Rà soát nhiễu" : "Bàn giao";
  const reviewJobs = jobs.filter(j => j.kind === "review");
  const records: LeadReview[] = view?.reviews ?? reviewJobs.map(j => j.reviewDetail ?? {
    id: j.id, at: 0, station: j.station, actor: j.actor, status: j.status, reason: "",
  });
  const rows = reviews ? records.map(r => ({
    id: r.id, at: r.at, title: "Trạm " + r.station + " · Người gắn cờ: " + r.actor,
    status: r.status, done: r.status === "Đã phản hồi",
    summary: r.reason, fields: [
      ["Người gắn cờ", r.actor], ["Lý do nghi nhiễu", r.reason],
      ["Kỹ sư kiểm tra", r.engineer], ["Bằng chứng", r.evidence],
      ["Kết luận kiểm tra", r.conclusion], ["Trưởng ca xem xét", r.lead],
      ["Phản hồi", r.reply], ["Sự cố liên quan", r.ticket],
    ],
  })) : (view?.handovers ?? []).map(h => ({
    id: h.id || h.sender + "-" + h.at, at: h.at, title: h.sender + " → " + h.recipient,
    status: h.withdrawn ? "Đã thu hồi" : h.pending ? "Chờ nhận" : "Đã nhận", done: !h.pending,
    summary: h.withdrawn ? "Đã thu hồi trước khi nhận" : h.note, fields: h.withdrawn ? [
      ["Người gửi",h.sender],["Người nhận",h.recipient],["Thời gian thu hồi",when(h.at)],
    ] : [
      ["Người gửi", h.sender], ["Người nhận", h.recipient],
      [h.pending ? "Thời gian gửi" : "Thời gian nhận", when(h.at)],
      ["Ghi chú bàn giao", h.note || "Không có ghi chú"],
      [h.pending ? "Cảnh báo hiện hành" : "Cảnh báo khi nhận", h.alarms.join("\n") || "Không có"],
      [h.pending ? "Việc đang mở" : "Việc mở khi nhận", h.open.join("\n") || "Không có"],
    ],
  }));
  const current = rows.find(r => r.id === selected) ?? rows[0];
  const assigned = reviews && reviewJobs.find(j => j.id === current?.id);
  const action = !assigned ? "" : assigned.target === 31 ? "Kết luận rà soát"
    : assigned.target === 30 ? "Kiểm tra và gửi kết quả"
    : assigned.target === 32 ? "Xem phản hồi" : "Xem yêu cầu";
  const pending = rows.filter(r => !r.done).length;
  return (
    <div className={css.board}>
      <header>
        <h1>{title}</h1>
        {reviews && create && <div className={css.create} role="group" aria-label="Tạo yêu cầu rà soát">
          {["03","05"].map(code => {
            const active = blocked?.includes(code) || reviewJobs.some(j => j.station === code && j.status !== "Đã phản hồi");
            return <button key={code} type="button" disabled={active}
              title={active ? "Trạm đã có yêu cầu đang rà soát" : undefined}
              onClick={()=>create(code)}>{active ? "Đang rà soát" : "+ Gắn cờ"} · Trạm {code}</button>;
          })}
        </div>}
        <span>{pending} {reviews ? "đang rà soát" : "chờ nhận"} · {rows.length - pending} {reviews ? "đã phản hồi" : "đã kết thúc"}</span>
      </header>
      {!current ? (
        <div className={css.empty} role="status">
          {!reviews && !view ? "Chưa tải được dữ liệu ca trực." : reviews
            ? "Chưa có yêu cầu rà soát nhiễu." : "Chưa có phiếu bàn giao."}
        </div>
      ) : (
        <>
          <div className={css.list} role="region" aria-label={reviews ? "Danh sách rà soát" : "Danh sách và lịch sử bàn giao"}>
            {rows.map(row => (
              <button type="button" key={row.id} aria-pressed={current.id === row.id}
                onClick={() => select(row.id)}>
                <span><strong>{row.id}</strong><time>{when(row.at)}</time></span>
                <span>{row.title}<b data-done={row.done} data-withdrawn={row.status==="Đã thu hồi"}>{row.status}</b></span>
                <small>{row.summary || "Không có ghi chú"}</small>
              </button>
            ))}
          </div>
          <div className={css.detail} role="region" aria-label="Chi tiết">
            <header>
              <h2>{current.id} · {current.title}</h2>
              <b data-done={current.done} data-withdrawn={current.status==="Đã thu hồi"}>{current.status}</b>
            </header>
            <dl>
              {current.fields.map(([label, value]) => value &&
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {assigned && <footer>
              <button type="button" onClick={() => open(assigned)}>{action} ›</button>
            </footer>}
          </div>
        </>
      )}
    </div>
  );
}
