import { alarmNames, clock, today, titles, type AlarmEvent, type Shared } from "./records";
import css from "./AlarmWorkspace.module.css";

type Props = {
  active: AlarmEvent[];
  shared?: Shared;
  open: (event: AlarmEvent) => void;
  accept?: (event: AlarmEvent) => void;
  journal: () => void;
};

function priority(station: string) {
  if (station === "03") return ["critical", "▲", "Khẩn cấp"];
  if (station === "04") return ["medium", "■", "Trung bình"];
  return ["high", "◆", "Cao"];
}

function receiptHistory(shared?: Shared) {
  if (!shared) return [];
  const actors = new Map(
    shared.logs.filter(log => log.action === titles.ack).map(log => [log.ref, log.actor]),
  );
  const events = [...Object.values(shared.alarmEvents ?? {}), ...(shared.alarmHistory ?? [])];
  return events.flatMap(event => {
    const current = shared.alarmEvents?.[event.station]?.id === event.id;
    const ack = current ? shared.ack[event.station] : undefined;
    const at = event.acknowledgedAt ?? ack?.at;
    return at == null ? [] : [{ event, at, by: ack?.by ?? actors.get(event.id) ?? "—" }];
  }).sort((a, b) => b.at - a.at);
}

export function AlarmWorkspace({ active, shared, open, accept, journal }: Props) {
  const receipts = receiptHistory(shared);
  return (
    <div className={css.workspace}>
      <header className={css.heading}>
        <h1>Cảnh báo</h1>
        <span role="status">{active.length} cảnh báo hiện hành</span>
        <button type="button" onClick={journal}>Nhật ký thao tác <span aria-hidden="true">›</span></button>
      </header>

      <div className={css.board} role="region" aria-label="Cảnh báo hiện hành">
        <div className={css.columns} aria-hidden="true">
          <span>Mức độ</span><span>Phát sinh</span><span>Trạm / Thiết bị</span>
          <span>Nội dung cảnh báo</span><span>Trạng thái</span><span>Thao tác</span>
        </div>
        {!active.length && <p className={css.empty}>Không có cảnh báo hiện hành.</p>}
        {active.map(event => {
          const { station, device, id, occurredAt, recoverAt } = event;
          const [tone, symbol, level] = priority(station);
          const received = !!shared?.ack[station] || event.acknowledgedAt != null;
          const state = recoverAt ? "Chờ phục hồi" : received ? "Đã nhận" : "Chưa nhận";
          return (
            <div key={id} className={css.row} data-layer={"→a" + Number(station) + " | C2 / Dòng cảnh báo"}>
              <button type="button" className={css.detail} onClick={() => open(event)}>
                <b data-level={tone}><span aria-hidden="true">{symbol}</span> {level}</b>
                <time>{clock(occurredAt)}</time>
                <span>Trạm {station} / {device}</span>
                <strong>{alarmNames[station]}</strong>
                <span><span className={css.badge} data-state={state}>{state}</span></span>
              </button>
              <div className={css.action}>
                {accept && !received && !recoverAt
                  ? <button type="button" onClick={() => accept(event)}>Tiếp nhận</button>
                  : <button type="button" onClick={() => open(event)}>Chi tiết ›</button>}
              </div>
            </div>
          );
        })}
      </div>

      <div className={css.history} role="region" aria-label="Lịch sử tiếp nhận">
        <h2>Lịch sử tiếp nhận</h2>
        {receipts.length === 0 ? <p className={css.empty}>Chưa có cảnh báo được tiếp nhận.</p> :
          <div className={css.scroll} tabIndex={0} aria-label="Các lần tiếp nhận">
            <table>
              <thead><tr>
                <th>Thời gian tiếp nhận</th><th>Trạm / Thiết bị</th>
                <th>Nội dung cảnh báo</th><th>Người tiếp nhận</th>
              </tr></thead>
              <tbody>
                {receipts.map(({ event, at, by }) => (
                  <tr key={event.id}>
                    <td><time>{clock(at)}</time> <span>{today(at)}</span></td>
                    <td>Trạm {event.station} / {event.device}</td>
                    <td>{alarmNames[event.station]}</td><td>{by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
      </div>
    </div>
  );
}
