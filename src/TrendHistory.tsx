import { useState, type CSSProperties } from "react";
import { clock, today, type AlarmEvent } from "./records";
import { recordings, type TrendWindow } from "./trendWindow";

export function TrendHistory({style, period, station, signal, events}: {
  style: CSSProperties;
  period: TrendWindow;
  station: string;
  signal: string;
  events: AlarmEvent[];
}) {
  const [active, setActive] = useState<string>();
  const {from,to} = period;
  const entries = recordings(events, station, signal, period);
  const x = (at: number) => 65 + 744 * Math.min(1, Math.max(0, (at-from)/(to-from)));
  const stamp = (at: number) => today(at) + " · " + clock(at);
  const water = signal === "Mực nước";
  const max = water ? 4 : signal === "Lưu lượng" ? 150 : 7;
  const unit = water ? "m" : signal === "Lưu lượng" ? "m³/h" : "bar";
  const selected = entries.find(e => e.id === active) ?? entries.at(-1);
  const summary = selected && (selected.device === "PLC trạm" ? "Mất kết nối" : selected.reading || "Thiếu số đo");
  return <svg viewBox="0 0 886 410" width="100%" height="100%" role="img"
    style={{...style, pointerEvents:"auto", fontSize:16, fontVariantNumeric:"tabular-nums"}}
    aria-label={signal + " · " + stamp(from) + " – " + stamp(to)}
    fill="var(--c242729)">
    <text x="65" y="26" fontWeight="600">{stamp(from)} – {stamp(to)}</text>
    <text x="809" y="26" textAnchor="end">{unit}</text>
    {[0,max/2,max].map(v => <g key={v}>
      <path d={"M65 " + (308 - 236*v/max) + "h744"} stroke="var(--ca8adb1)" />
      <text x="54" y={314 - 236*v/max} textAnchor="end">{String(v).replace(".",",")}</text>
    </g>)}
    {[0,.25,.5,.75,1].map(f => {
      const at = from + (to-from)*f;
      return <text key={f} x={x(at)} y="333" textAnchor="middle">{clock(at)}
        {today(from)!==today(to) && <tspan x={x(at)} dy="19">{today(at)}</tspan>}
      </text>;
    })}
    {entries.map(e => {
      const pos = x(e.occurredAt);
      const value = parseFloat(e.reading?.replace(",",".") ?? "");
      const hasPoint = e.occurredAt >= from && Number.isFinite(value) && e.device !== "PLC trạm";
      const label = stamp(e.occurredAt) + " · " + (e.reading || e.device);
      return <g key={e.id} tabIndex={0} aria-label={label}
        onFocus={() => setActive(e.id)} onPointerEnter={() => setActive(e.id)}>
        <title>{label}</title>
        <rect x={pos} y="72" width={Math.max(1,x(e.clearedAt ?? to)-pos)} height="236"
          fill="var(--cab2029)" opacity=".07" />
        {e.occurredAt >= from && <path d={"M"+pos+" 72v236"} stroke="var(--cab2029)" strokeDasharray="5 4" />}
        {hasPoint && <circle cx={pos} cy={308-236*Math.max(0,Math.min(1,value/max))} r="6" fill="var(--cab2029)" />}
        <rect x={pos-6} y="60" width="12" height="250" fill="transparent" />
      </g>;
    })}
    {selected ? <>
      <text x={Math.min(768,Math.max(108,x(selected.occurredAt)))} y="61" textAnchor="middle"
        fill="var(--c2-error)" fontWeight="600">{selected.occurredAt >= from && clock(selected.occurredAt)}</text>
      <text x="65" y="389" fontWeight="600">Phát sinh · {stamp(selected.occurredAt)} · {summary}</text>
      {selected.clearedAt && selected.clearedAt < to + 1000 &&
        <text x="809" textAnchor="end" y="389">Phục hồi · {stamp(selected.clearedAt)}</text>}
    </> : <text x="437" y="169" textAnchor="middle">Không có số đo đã lưu trong khoảng này</text>}
  </svg>;
}
