import type { AlarmEvent } from "./records";

export type TrendWindow = { from: number; to: number };

// The station clock is UTC+7, regardless of the browser's time zone.
export function localStamp(at: number) {
  return new Date(at + 7 * 3600000).toISOString().slice(0, 19);
}

export function parseWindow(start: string, end: string, now: number) {
  function instant(value: string) {
    const stamp = value.length === 16 ? value + ":00" : value;
    const ms = Date.parse(stamp + "+07:00");
    return Number.isFinite(ms) && localStamp(ms) === stamp ? ms : NaN;
  }
  const from = instant(start);
  const to = instant(end);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return "Nhập đủ ngày và giờ hợp lệ.";
  if (from >= to) return "Thời điểm bắt đầu phải trước thời điểm kết thúc.";
  if (to > now) return "Không thể chọn thời gian trong tương lai.";
  return { from, to };
}

export function recordings(events: AlarmEvent[], station: string, signal: string, period: TrendWindow) {
  const seen = new Set<string>();
  return events.filter(e => {
    if (e.station !== station || seen.has(e.id)) return false;
    seen.add(e.id);
    // Include the whole last displayed second.
    if (e.occurredAt >= period.to + 1000 || (e.clearedAt ?? Infinity) < period.from) return false;
    if (e.device === "PLC trạm") return true;
    if (e.device === "Cảm biến mức") return signal === "Mực nước";
    return signal === "Áp suất " + e.device;
  }).sort((a,b) => a.occurredAt - b.occurredAt);
}
