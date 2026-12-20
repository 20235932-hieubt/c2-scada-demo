import { useLayoutEffect, useRef } from "react";
import { clock, today, alarmNames, type EventRow } from "./records";
import css from "./JournalDetail.module.css";

function tone(result: string) {
  if (/từ chối|quá (hạn|thời gian)|thất bại|chưa xác minh/i.test(result)) return "error";
  if (/chờ |^chờ$|^chưa (nhận|phân công)/i.test(result)) return "wait";
  if (/^đã (xử lý|nhận|duyệt|xác nhận|khắc phục|hoàn thành|phản hồi|đối soát)/i.test(result)) return "ok";
  return "info";
}

export function JournalDetail({entry, close, receipt}: {
  entry: EventRow;
  close: () => void;
  receipt?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const el = dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  const alarm = entry.ref.startsWith("AL-");
  const eventTone = alarm && entry.result === alarmNames[entry.station]
    ? entry.station==="03" ? "error" : entry.station==="05" ? "wait" : "muted"
    : tone(entry.result);
  return (
    <dialog ref={dialog} className={css.panel} aria-label="Chi tiết nhật ký"
      onCancel={e=>{e.preventDefault();close()}}
      onKeyDown={e=>e.stopPropagation()}
      onClick={e=>{e.stopPropagation();if(e.target===e.currentTarget)close()}}>
      <article>
        <header>
          <div className={css.caption}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 11a9 9 0 1 1 2.3 7M3 5v6h6M12 7v5l3 2"/>
            </svg>
            Chi tiết nhật ký
          </div>
          <h2>{entry.action || "Sự kiện hệ thống"}</h2>
          <time dateTime={new Date(entry.at).toISOString()}>
            <strong>{clock(entry.at)}</strong> · {today(entry.at)}
          </time>
        </header>
        <dl>
          <div><dt>Người thực hiện</dt><dd>{entry.actor || "—"}</dd></div>
          <div><dt>Trạm</dt><dd>{entry.station ? "Trạm "+entry.station : "—"}</dd></div>
          <div className={css.wide}>
            <dt>{alarm ? "Mã cảnh báo" : "Mã tham chiếu"}</dt>
            <dd><code>{entry.ref || "—"}</code></dd>
          </div>
          <div className={css.wide}>
            <dt>Kết quả</dt>
            <dd>{entry.result ? <span className={css.badge} data-tone={eventTone}>{entry.result}</span> : "—"}</dd>
          </div>
          <div className={css.wide}><dt>Nội dung</dt><dd className={css.note}>{entry.detail || "—"}</dd></div>
        </dl>
        <footer>
          {receipt && <button type="button" className={css.link} onClick={receipt}>Xem phiếu đã nhận · {entry.ref}</button>}
          <button type="button" onClick={close}>Đóng</button>
        </footer>
      </article>
    </dialog>
  );
}
