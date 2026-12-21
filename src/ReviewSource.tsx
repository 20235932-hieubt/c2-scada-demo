import { alarmSummary, clock, today, type AlarmSource } from "./records";
import css from "./App.module.css";

export function ReviewSource({reviewId, site, source, staff}: {
  reviewId?: string;
  site?: string;
  source?: AlarmSource;
  staff?: {actor?: string; engineer?: string};
}) {
  const station = source?.station || site;
  const device = source?.device || (station === "05" ? "Cảm biến mức" : station === "03" ? "Bơm 02" : "");
  return (
    <section className={css.reviewSource} aria-label="Thông tin yêu cầu rà soát">
      <strong>{[reviewId, station && "Trạm " + station].filter(Boolean).join(" · ")}{device && " / " + device}</strong>
      {source ? <>
        <strong>{alarmSummary(source)}</strong>
        <dl>
          <dt>Phát sinh</dt>
          <dd>{clock(source.occurredAt)} · {today(source.occurredAt)}</dd>
          <dt>Mã cảnh báo</dt>
          <dd>{source.id}</dd>
        </dl>
      </> : <strong>Chưa có số đo được lưu</strong>}
      {staff && <dl className={css.reviewPeople}>
        <dt>Người gắn cờ</dt>
        <dd>{staff.actor ? staff.actor + " · Vận hành" : "—"}</dd>
        <dt>Kỹ sư kiểm tra</dt>
        <dd>{staff.engineer ? staff.engineer + " · Tự động hóa" : "—"}</dd>
      </dl>}
    </section>
  );
}
