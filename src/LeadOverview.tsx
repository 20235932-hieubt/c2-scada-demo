import { useState } from "react";
import { clock, today, type Job, type Shared } from "./records";
import css from "./LeadOverview.module.css";

function when(at: number) {
  return at ? today(at) + " · " + clock(at) : "Chưa có thời gian";
}

export function LeadOverview({ reviews, view, jobs, open }: {
  reviews: boolean;
  view: Shared["leadView"];
  jobs: Job[];
  open: (job: Job) => void;
}) {
  const [selected, select] = useState("");
  const title = reviews ? "Rà soát nhiễu" : "Bàn giao";
  const rows = reviews ? (view?.reviews ?? []).map(r => ({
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
  const assigned = reviews && jobs.find(j => j.kind === "review" && j.target === 31 && j.id === current?.id);
  const pending = rows.filter(r => !r.done).length;
  return (
    <div className={css.board}>
      <header>
        <h1>{title}</h1>
        <span>{pending} {reviews ? "đang rà soát" : "chờ nhận"} · {rows.length - pending} {reviews ? "đã phản hồi" : "đã kết thúc"}</span>
      </header>
      {!current ? (
        <div className={css.empty} role="status">
          {!view ? "Chưa tải được dữ liệu ca trực." : reviews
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
              <button type="button" onClick={() => open(assigned)}>Kết luận rà soát ›</button>
            </footer>}
          </div>
        </>
      )}
    </div>
  );
}
