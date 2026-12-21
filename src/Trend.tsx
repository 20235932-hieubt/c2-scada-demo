import { TrendHistory } from "./TrendHistory";
import { useEffect, useState, type CSSProperties } from "react";
import { readings } from "./stations";
import { clock } from "./records";
type Config = {
  liveEnd?: number;
  period?: import("./trendWindow").TrendWindow;
  history?: import("./records").AlarmEvent[];
  station: string;
  range: string;
  signal: string;
  compact: boolean;
  caption?: string;
  clearedAt?: number;
  event?: import('./records').AlarmEvent;
};
const fmt = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");
export function Trend({style, config}: {style: CSSProperties; config: Config}) {
  if (config.period) return <TrendHistory style={style} period={config.period}
    station={config.station} signal={config.signal}
    events={config.event ? [config.event, ...(config.history ?? [])] : config.history ?? []} />;
  return <LiveTrend style={style} config={config} />;
}

function LiveTrend({
  style,
  config,
}: {
  style: CSSProperties;
  config: Config;
}) {
  const { station, range, signal, compact } = config;
  const [hover, select] = useState<number>();
  const [now, advance] = useState(() => Date.now());
  useEffect(() => {
    if (config.liveEnd !== undefined) return;
    const timer = setInterval(() => advance(Date.now()), 10000);
    return () => clearInterval(timer);
  }, [config.liveEnd]);
  const time = config.liveEnd ?? now;
  const span = range === "10 phút" ? 10 : range === "2 giờ" ? 120 : 30;
  const [bar, flow, level] = readings[station] || [];
  const water = signal === "Mực nước",
    volume = signal === "Lưu lượng",
    high = !!config.event && !config.clearedAt && config.event.device === "Bơm 02" && signal.endsWith("02");
  const unavailable = !config.event &&
    ((station === "05" && water) || (station === "03" && signal.endsWith("02")));
  const current = unavailable ? Number.NaN : Number(
    (water
      ? config.clearedAt && station === "05"
        ? "2,4"
        : level
      : volume
        ? flow
        : high
          ? "6,2"
          : station === "03" && signal.endsWith("01")
            ? "4,3"
            : config.clearedAt && station === "03"
              ? "4,1"
              : bar
    )?.replace(",", "."),
  );
  const [min, max] = water ? [0, 4] : volume ? [0, 150] : [2, 7],
    unit = water ? "m" : volume ? "m³/h" : "bar";
  const x = (i: number) => 58 + (746 * i) / 120,
    y = (v: number) => 322 - ((v - min) * 256) / (max - min);
  const when = (i: number) => time - (120 - i) * span * 500;
  const values = Array.from({ length: 121 }, (_, i) => {
    const at = when(i);
    const event = config.event;
    const abnormal = event && at >= event.occurredAt && (!event.clearedAt || at < event.clearedAt);
    const value = event?.device === "Bơm 02" && signal.endsWith("02") ? (abnormal ? 6.2 : Number(bar?.replace(",","."))) :
      station==="05" && water ? (abnormal ? 2.8 : 2.4) : current;
    const offset =
      Math.sin(when(i) / 13500 + Number(station)) * 0.07 +
      Math.cos(when(i) / 42100) * 0.05;
    return i === 120
      ? current
      : value + offset * (volume ? 32 : 1);
  });
  // Fixed event times for the simulated station, shared across time ranges.
  const gap = station === "05" && water && !config.clearedAt;
  const missing = (i: number) =>
    gap && Math.floor(when(i) / 60000) % 10 === 5 && i < 120;
  const segments: string[][] = [[]];
  values.forEach((v, i) => {
    if (missing(i)) {
      if (segments.at(-1)!.length) segments.push([]);
    } else segments.at(-1)!.push(x(i) + "," + y(v));
  });
  const color = high ? "var(--cab2029)" : "var(--c245d83)";
  return (
    <svg
      style={{
        ...style,
        pointerEvents: "auto",
        fontSize: 16,
        fontVariantNumeric: "tabular-nums",
        cursor: "crosshair",
      }}
      viewBox="0 0 886 410"
      width="100%"
      height="100%"
      data-layer={config.caption}
      aria-label={signal + " · " + range}
      role="img"
      fill="var(--c2-chart-label, #000)"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          select(
            Math.min(
              120,
              Math.max(0, (hover ?? 120) + (e.key === "ArrowLeft" ? -1 : 1)),
            ),
          );
        }
      }}
      onBlur={() => select(undefined)}
      onPointerLeave={() => select(undefined)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const localX = ((e.clientX - box.left) * 886) / box.width;
        select(
          Math.min(120, Math.max(0, Math.round(((localX - 58) * 120) / 746))),
        );
      }}
    >
      {!compact && (
        <text x="0" y="29" fill="var(--c242729)" fontSize="19" fontWeight="600">
          {config.caption}
        </text>
      )}
      <rect x="58" y="175" width="746" height="58" fill="var(--c2-chart-band, #d8e2e7)" />
      {[min, (min + max) / 2, max].map((v) => (
        <g key={v}>
          <path d={"M58 " + y(v) + "h746"} stroke="var(--c2-chart-grid, #a8adb1)" />
          <text x="6" y={y(v) + 5}>
            {fmt(v)}
          </text>
        </g>
      ))}
      {[0, 30, 60, 90, 120].map((i) => (
        <text key={i} x={x(i)} y="353" textAnchor="middle">
          {clock(when(i))}
        </text>
      ))}
      {Number.isFinite(current) ? (
        <>
          {segments.map((points, i) => (
            <polyline
              key={i}
              fill="none"
              stroke={color}
              strokeWidth="3"
              points={points.join(" ")}
            />
          ))}
          {gap && (
            <>
              <text x={350} y={388}>
                Bơm 02 mô phỏng · cao = chạy · vạch đỏ = thiếu số đo
              </text>
              {values.map((_, i) => (
                <g key={i}>
                  {missing(i) && (
                    <rect
                      x={x(i) - 3}
                      y="66"
                      width="6.3"
                      height="226"
                      fill="var(--cab2029)"
                      opacity=".18"
                    />
                  )}
                  <path
                    stroke="var(--c245d83)"
                    strokeWidth="3"
                    d={
                      "M" +
                      x(i) +
                      " " +
                      (Math.floor(when(i) / 240000) % 2 ? 298 : 314) +
                      "h6.3"
                    }
                  />
                </g>
              ))}
            </>
          )}
          {!missing(120) && (
            <circle cx={804} cy={y(current)} r="5" fill={color} />
          )}
          {!missing(120) && (
            <text x="818" y={y(current) + 6} fill={color} fontWeight="600">
              {fmt(current)}
            </text>
          )}
          {hover !== undefined && (
            <g>
              <path
                d={"M" + x(hover) + " 56v266"}
                stroke={color}
                strokeDasharray="4 3"
              />
              {!missing(hover) && (
                <circle
                  cx={x(hover)}
                  cy={y(values[hover])}
                  r="5"
                  fill={color}
                />
              )}
              <g transform={"translate(" + Math.min(x(hover), 650) + " 38)"}>
                <rect width="224" height="36" rx="4" fill="#242729" />
                <text x="10" y="24" fill="white">
                  {clock(when(hover)) +
                    " · " +
                    (missing(hover)
                      ? "Thiếu số đo"
                      : fmt(values[hover]) + " " + unit)}
                </text>
              </g>
            </g>
          )}
        </>
      ) : (
        <text x="300" y="188">
          {config.event && !config.clearedAt ? "Thiếu dữ liệu từ "+clock(config.event.occurredAt) : "Chưa có số đo mới"}
        </text>
      )}
      <path d="M0 381h24" stroke={color} strokeWidth="3" />
      <text x="32" y="388">
        {unit}
      </text>
      <rect x="120" y="374" width="24" height="14" fill="var(--c2-chart-band, #d8e2e7)" />
      <text x="154" y="388">
        Vùng tham chiếu
      </text>
    </svg>
  );
}
