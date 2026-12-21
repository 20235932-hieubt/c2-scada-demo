export type EventRow = {
  at: number;
  actor: string;
  station: string;
  action: string;
  ref: string;
  result: string;
  detail: string;
};
export type Receipt = {
  snapshotMissing?: boolean;
  pending?: boolean;
  withdrawn?: boolean;
  senderId?: string;
  recipientId?: string;
  id: string;
  sender: string;
  recipient: string;
  note: string;
  at: number;
  open: string[];
  alarms: string[];
};
export type AlarmSource = {
  id: string;
  station: string;
  device: string;
  occurredAt: number;
  name: string;
  reading?: string;
};
export type AlarmEvent = {
  reading?: string;
  id: string;
  station: string;
  device: string;
  occurredAt: number;
  clearedAt?: number;
  recoverAt?: number;
  acknowledgedAt?: number;
};
export type Ticket = {
  alarmSource?: AlarmSource;
  alarmId?: string;
  occurredAt?: number;
  review?: string;
  takenBy?: string;
  followUp?: string;
  verifiedBy?: string;
  source?: string;
  readback?: "running" | "stopped";
  verifiedAt?: number;
  supervisor?: string;
  device?: string;
  command?: string;
  assignee?: string;
  revision?: number;
  id: string;
  owner: string;
  station: string;
  description: string;
  status: string;
  worker: string;
  result: string;
  at: number;
  lead: string;
};
export type ResponseState =
  "idle" | "pending" | "confirmed" | "rejected" | "timeout";
export type Job = {
  reviewDetail?: LeadReview;
  requestFields?: Record<string, string>;
  id: string;
  kind: "request" | "review";
  station: string;
  pump: string;
  actor: string;
  status: string;
  target: number;
};
export type Baseline = { values: number[]; source: string; at: number };
export type HandoverWork = {
  id: string;
  station: string;
  device: string;
  sender: string;
  recipient: string;
  waiting: string;
  worker: string;
};
export const scenarios = {
  "03": "Áp suất cao · Trạm 03 / Bơm 02",
  "04": "Mất kết nối PLC · Trạm 04",
  "05": "Thiếu mẫu mực nước · Trạm 05",
  rejected: "PLC từ chối lệnh mô phỏng sau khi xác nhận",
  timeout: "PLC quá hạn · Khóa bơm chờ xác minh",
  pair: "Tạo hai sự cố chờ tiếp nhận tại trạm 04 và 05",
};
export type LeadReview = {
  alarmSource?: AlarmSource;
  id: string;
  station: string;
  actor: string;
  at: number;
  reason: string;
  status: string;
  engineer?: string;
  lead?: string;
  evidence?: string;
  conclusion?: string;
  reply?: string;
  ticket?: string;
};
export type Shared = {
  leadView?: {
    handovers: (Receipt & { pending?: boolean })[];
    reviews: LeadReview[];
  };
  canDemoAlarm?: boolean;
  simulation?: {
    code: string;
    scenario?: keyof typeof scenarios;
    run?: string;
  };
  alarmEvents?: Record<string, AlarmEvent>;
  alarmHistory?: AlarmEvent[];
  workItems?: HandoverWork[];
  decisions?: Job[];
  duty?: { current: string; next?: string; revision: number };
  handoverSeq?: number;
  onShift?: string;
  pendingShift?: boolean;
  openCount?: number;
  baselines?: Record<string, Baseline>;
  qualitySince?: number;
  pending?: string[];
  unverified?: string[];
  outstanding?: string[];
  openReviews?: string[];

  version: number;
  logs: EventRow[];
  ack: Record<string, { by: string; at: number }>;
  stopped: string[];
  response: ResponseState;
  restart?: { by: string; station: string; pump: string; ref: string };
  received: Receipt[];
  handoverHistory?: Receipt[];
  reports: Record<string, string>;
  tickets: Ticket[];
  started: number;
  active: string;
};
export const today = (at = Date.now()) =>
  new Date(at).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
const vietnamClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh", hourCycle: "h23",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
export const clock = (at = Date.now()) =>
  Number.isFinite(at) && Math.abs(at) <= 8.64e15 ? vietnamClock.format(at) : "—";

// Elapsed hours must not wrap at midnight.
export function duration(seconds: number) {
  if (!Number.isFinite(seconds)) return "—";
  const total = Math.round(Math.abs(seconds));
  return (seconds < 0 && total ? "-" : "") +
    [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
}
export const iso = (v: string) => v.split("/").reverse().join("");
export const pumpKey = (station: string, pump: string) => station + "-" + pump;
export const titles: Record<string, string> = {
  request: "Xin quyền dừng",
  approve: "Phê duyệt",
  reject: "Từ chối",
  confirm: "Dừng bơm",
  takeCase: "Nhận việc",
  escalate: "Chuyển cấp",
  restart: "Bật bơm",
  handover: "Gửi bàn giao",
  receive: "Nhận ca",
  review: "Gắn cờ nghi nhiễu",
  inspect: "Kiểm tra tín hiệu",
  conclude: "Kết luận rà soát",
  create: "Lập sự cố",
  assign: "Phân công",
  update: "Cập nhật sự cố",
  finish: "Hoàn thành sự cố",
  ack: "Tiếp nhận cảnh báo",
  demoAlarm: "Giả lập cảnh báo",
  report: "Lưu kết luận",
  baseline: "Nhập số đối chiếu",
  quality: "Ghi nhận ngoại lệ",
  verify: "Đối soát PLC",
  reassign: "Đổi người xử lý",
  withdraw: "Thu hồi bàn giao",
  offerDuty: "Giao trực",
  acceptDuty: "Nhận trực",
  cancelDuty: "Hủy giao trực",
};
export const alarmNames: Record<string, string> = {
  "01": "Áp suất cao",
  "02": "Áp suất cao",
  "06": "Áp suất cao",
  "03": "Áp suất cao",
  "05": "Mực nước cao",
  "04": "Mất kết nối",
};

// The two simulated sensors have fixed readings. PLC loss has no numeric value.
export function demoReading(station: string) {
  return station === "05" ? "2,8 m" : station === "03" ? "6,2 bar" : undefined;
}

export function captureAlarm(event: AlarmEvent): AlarmSource {
  const { id, station, device, occurredAt } = event;
  return { id, station, device, occurredAt, name: alarmNames[station],
    reading: event.reading ?? demoReading(station) };
}

export function alarmSummary(source: AlarmSource) {
  return [source.name, source.reading].filter(Boolean).join(" · ");
}

export const stations: Record<number, string> = {
  1: "01",
  2: "03",
  3: "04",
  4: "03",
  6: "03",
  7: "03",
  12: "04",
  27: "03",
  28: "03",
  80: "02",
  81: "05",
  82: "06",
  83: "05",
  84: "03",
};
export function stationSignal(code: string, values: Record<string,string>) {
  return values["signal:"+code] || (code==="05" ? "Mực nước" : "Áp suất Bơm 02");
}
export function stationRoute(code: string, shared?: Shared) {
  return code === "03" && shared?.stopped.includes("03-01")
    ? 84
    : [1, 80, 2, 3, 81, 82][Number(code) - 1] || 2;
}

export type Overview = {
  alarmEvents?: Shared["alarmEvents"];
  stopped: string[];
  pending: string[];
  unverified: string[];
  acknowledged: string[];
};
