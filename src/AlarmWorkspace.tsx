import { useState } from "react";
import { alarmNames, clock, today, titles, type AlarmEvent, type Shared } from "./records";
import css from "./AlarmWorkspace.module.css";

type Props = {
  active: AlarmEvent[];
  shared?: Shared;
  open: (event: AlarmEvent) => void;
  accept?: (event: AlarmEvent) => void;
  simulate?: (station:string) => Promise<boolean>;
  journal: () => void;
};

function priority(station: string) {
  if (station === "03") return ["critical", "▲", "Khẩn cấp"];
  if (station === "04") return ["medium", "■", "Trung bình"];
  return ["high", "◆", "Cao"];
}

function alarmState(event: AlarmEvent, shared?: Shared, acknowledged?: string[]) {
  if (event.recoverAt) return "Chờ phục hồi";
  const received = shared ? shared.ack[event.station] : acknowledged?.includes(event.station);
  return received || event.acknowledgedAt != null ? "Đã nhận" : "Chưa nhận";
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

export function AlarmWorkspace({ active, shared, open, accept, simulate, journal }: Props) {
  const [station, choose] = useState("");
  const choices = ["03","04","05"];
  const available = (code:string)=>!active.some(e=>e.station===code);
  const receipts = receiptHistory(shared);
  const [filter, setFilter] = useState("all");
  const levels = [
    ["critical", "▲", "Khẩn cấp"],
    ["high", "◆", "Cao"],
    ["medium", "■", "Trung bình"],
    ["pending", "○", "Chưa tiếp nhận"],
  ];
  const matches = (event: AlarmEvent, key: string) =>
    key === "pending" ? alarmState(event, shared) === "Chưa nhận"
      : key === "all" || priority(event.station)[0] === key;
  const critical = active.find(event => matches(event, "critical"));
  const visible = active.filter(event => matches(event, filter));
  return (
    <div className={css.workspace}>
      <header className={css.heading}>
        <h1>Cảnh báo</h1>
        <span role="status">{active.length} cảnh báo hiện hành</span>
        <div className={css.shortcuts}>
          {simulate && <>
            <select className={css.scenario} aria-label="Chọn lỗi giả lập" value={available(station)?station:""}
              onChange={e=>choose(e.target.value)}>
              <option value="">{choices.some(available)?"Chọn lỗi giả lập":"Cả 3 trạm đang có cảnh báo"}</option>
              {choices.map(k=><option key={k} value={k} disabled={!available(k)}>
                Trạm {k} · {alarmNames[k]}{k==="04"?" PLC":""}{available(k)?"":" (đang có)"}
              </option>)}
            </select>
            <button type="button" disabled={!station || !available(station)} onClick={async()=>{
              if (await simulate(station)) {choose("");setFilter("all");}
            }}>Giả lập lỗi</button>
          </>}
          {critical && (
            <button type="button" className={css.urgent} onClick={() => open(critical)}>
              <span aria-hidden="true">▲</span> Cảnh báo khẩn cấp
            </button>
          )}
          <button type="button" onClick={journal}>Nhật ký thao tác <span aria-hidden="true">›</span></button>
        </div>
      </header>

      <div className={css.filters} role="group" aria-label="Lọc cảnh báo">
        {levels.map(([key, symbol, label]) => (
          <button key={key} type="button" data-level={key} aria-pressed={filter === key}
            onClick={() => setFilter(filter === key ? "all" : key)}>
            <span aria-hidden="true">{symbol}</span>
            {label}
            <b>{active.filter(event => matches(event, key)).length}</b>
          </button>
        ))}
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Tất cả</button>
      </div>

      <div className={css.board} role="region" aria-label="Cảnh báo hiện hành">
        <div className={css.columns} aria-hidden="true">
          <span>Mức độ</span><span>Phát sinh</span><span>Trạm / Thiết bị</span>
          <span>Nội dung cảnh báo</span><span>Trạng thái</span><span>Thao tác</span>
        </div>
        {!active.length && <p className={css.empty}>Không có cảnh báo hiện hành.</p>}
        {!!active.length && !visible.length && (
          <p className={css.empty}>Không có cảnh báo phù hợp với bộ lọc.</p>
        )}
        {visible.map(event => {
          const { station, device, id, occurredAt } = event;
          const [tone, symbol, level] = priority(station);
          const state = alarmState(event, shared);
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
                {accept && state === "Chưa nhận"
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

export function MonitorAlarms({ active, shared, open, acknowledged, banner, english }:
  Pick<Props, "active" | "shared" | "open"> & {
    acknowledged?: string[];
    banner: boolean;
    english: boolean;
  }) {
  const state = (event: AlarmEvent) => alarmState(event, shared, acknowledged);
  const pending = active.filter(e => state(e) === "Chưa nhận").length;
  const title = banner ? "Cảnh báo ưu tiên" : "Cảnh báo hiện hành";
  return (
    <div className={css.monitor} data-banner={banner} role="region" aria-label={title}>
      {!active.length && <p role="status">
        {english ? "No active alarms" : "Không có cảnh báo hiện hành."}
      </p>}
      {(banner ? active.slice(0, 1) : active).map(event => {
        const k = event.station;
        const [tone, symbol, level] = priority(k);
        const status = state(event);
        const device = english ? k === "04" ? "PLC" : k === "05" ? "Level sensor" : "Pump 02" : event.device;
        const label = english ? k === "04" ? "Connection lost" : k === "05" ? "High water level" : "High pressure" : alarmNames[k];
        return (
          <button type="button" key={event.id} onClick={() => open(event)}
            data-layer={banner ? "Cảnh báo ưu tiên" : "→a" + Number(k) + " | C2 / Dòng cảnh báo"}
            aria-label={english ? "View alarm Station " + k : "Xem cảnh báo Trạm " + k}>
            <b data-level={tone}>{symbol} {english ? k === "03" ? "Critical" : k === "04" ? "Medium" : "High" : level}</b>
            <time>{clock(event.occurredAt)}</time>
            <span>{english ? "Station" : "Trạm"} {k} / {device}</span>
            <strong>{label}</strong>
            <span className={css.badge} data-state={status}>
              {english ? event.recoverAt ? "Recovering" : status === "Đã nhận" ? "Acknowledged" : "Pending" : status}
            </span>
            <span>{banner ? pending + (english ? " unacknowledged" : " chưa nhận") : ""}</span>
            <span>{english ? "View alarm" : "Xem cảnh báo"} ›</span>
          </button>
        );
      })}
    </div>
  );
}
