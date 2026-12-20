import { indicators, qualityKinds, validScope } from "./metrics";
import {
  clock,
  duration,
  today,
  iso,
  titles,
  type Shared,
  type Ticket,
} from "./records";
import type { Values } from "./service";
export function scope(d: Values, base = 26) {
  const from = d[base + "Từ ngày"] || today(),
    to = d[base + "Đến ngày"] || today(),
    station = d[base + "Trạm"] || "Tất cả các trạm",
    shift = d[base + "Ca trực"] || "Tất cả các ca";
  const key = "scope:" + [from, to, station, shift].join("|");
  return {
    from,
    to,
    station,
    shift,
    key,
    valid: validScope(key),
  };
}
const shiftName = (at: number) => {
  const hour = Number(clock(at).slice(0, 2));
  return hour >= 7 && hour < 19 ? "Ca ngày" : "Ca đêm";
};
const inRange = (at: number, from: string, to: string) =>
  iso(today(at)) >= iso(from) && iso(today(at)) <= iso(to);
export function matches(t: Ticket, d: Values) {
  const status = d["17Lọc / Trạng thái"] || "Chưa hoàn thành",
    station = d["17Lọc / Trạm"],
    owner = d["17Lọc / Người lập"],
    period = d["17Lọc / Thời gian"];
  if (
    status === "Chưa hoàn thành"
      ? t.status === "Đã xử lý"
      : status !== "Tất cả" && status !== t.status
  )
    return false;
  if (
    (station?.startsWith("Trạm ") && !station.endsWith(t.station)) ||
    (owner && owner !== "Tất cả" && owner !== t.owner)
  )
    return false;
  if (period === "Ca hiện tại")
    return Math.floor(t.at / 43200000) === Math.floor(Date.now() / 43200000);
  if (period === "Hôm nay") return today(t.at) === today();
  if (period === "7 ngày qua")
    return inRange(t.at, today(Date.now() - 6 * 86400000), today());
  if (period === "Khoảng tùy chọn")
    return inRange(t.at, d.start || today(), d.end || today());
  return true;
}
export function report(s: Shared, d: Values) {
  const { from, to, station, shift } = scope(d);
  const include = (at: number, code: string) =>
    inRange(at, from, to) &&
    (!station.startsWith("Trạm ") || station.endsWith(code)) &&
    (shift === "Tất cả" ||
      shift === "Tất cả các ca" ||
      shiftName(at) === shift);
  const alarms = [...(s.alarmHistory ?? []), ...Object.values<import("./records").AlarmEvent>(s.alarmEvents ?? {})]
    .filter(e => include(e.occurredAt, e.station));
  const acks = alarms.flatMap(e => {
    const at = e.acknowledgedAt ?? (s.alarmEvents?.[e.station]?.id === e.id ? s.ack[e.station]?.at : undefined);
    return at && at >= e.occurredAt && iso(today(at)) <= iso(to) ? [at - e.occurredAt] : [];
  });
  const logs = s.logs.filter((e) => include(e.at, e.station));
  const pending = logs.filter(
    (e) =>
      (e.action === titles.confirm || e.action === titles.restart) &&
      !s.logs.some(
        (l) =>
          l.ref === e.ref &&
          (l.result === "Đã xác nhận" ||
            l.result === "PLC từ chối" ||
            l.action === titles.verify) &&
          iso(today(l.at)) <= iso(to),
      ),
  );
  const total = alarms.length;

  // Calendar dates and shifts use Vietnam time. A missing interval is not a measured zero.
  const midnight = (date: string) =>
    Date.parse(date.split("/").reverse().join("-") + "T00:00:00+07:00");
  const day = 86400000,
    hour = 3600000;
  const within = (start: number) => {
    const begin = Math.max(start, midnight(from)),
      end = Math.min(Date.now() + 1, midnight(to) + day);
    if (!(begin < end)) return false;
    if (shift.startsWith("Tất cả") || shiftName(begin) === shift) return true;
    const origin = midnight(today(begin));
    const next =
      shift === "Ca đêm"
        ? origin + 19 * hour
        : origin + 7 * hour + (begin >= origin + 19 * hour ? day : 0);
    return end > next;
  };
  const measured = within(s.qualitySince ?? s.started);
  const numbers = [
    total ? (100 * acks.length) / total : null,
    acks.length
      ? acks.reduce((n, a) => n + a, 0) / acks.length / 1000
      : null,
    ...qualityKinds.map((k) =>
      measured
        ? logs.filter((l) => l.action === titles.quality && l.result === k)
            .length
        : null,
    ),
    within(s.started) ? pending.length : null,
  ];
  const old = s.baselines?.[scope(d).key];
  return [
    ["Chỉ số", "Hệ thống cũ", "C2", "Chênh lệch"],
    ...indicators.map((name, i) => {
      const n = numbers[i],
        baseline = old?.values[i],
        unit = i === 0 ? "%" : "";
      const fmt = (v: number) => i === 1 ? duration(v) : v.toFixed(i === 0 ? 1 : 0).replace(".", ",");
      const diff =
        n === null || baseline === undefined
          ? null
          : Number(n.toFixed(i === 0 ? 1 : 0)) -
            Number(baseline.toFixed(i === 0 ? 1 : 0));
      return [
        name,
        baseline === undefined ? "—" : fmt(baseline) + unit,
        n === null ? "—" : fmt(n) + unit,
        diff === null
          ? "—"
          : (diff > 0 ? "+" : "") + fmt(diff) + (i === 0 ? " điểm %" : unit),
      ];
    }),
  ];
}
export function comparison(s: Shared, d: Values) {
  const old = s.baselines?.[scope(d).key];
  return old
    ? "Nguồn đối chiếu · " + old.source + " · " + today(old.at) + " · " + clock(old.at)
    : "Chưa có dữ liệu gốc cùng phạm vi. Không đủ cơ sở so sánh.";
}
