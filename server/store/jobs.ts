import type { Profile } from "../../src/access.ts";
import type {
  Job,
  Shared,
  ResponseState,
  EventRow,
} from "../../src/records.ts";
import { captureAlarm, pumpKey, titles, type AlarmSource } from "../../src/records.ts";
import { Shift } from "../shift.ts";
type Fields = Record<string, string>;
export type Work = {
  alarmSource?: AlarmSource;
  kind: Job["kind"];
  id: string;
  state: Pick<
    Shift,
    | "owner"
    | "approver"
    | "request"
    | "reporter"
    | "reviewer"
    | "review"
    | "fields"
  >;
  due: number;
  outcome: ResponseState;
  response: ResponseState;
};
export type Focus = Partial<Record<Job["kind"], string>>;
export function snapshot(kind: Job["kind"], s: Shift): Work {
  const request = kind === "request";
  const fields = Object.fromEntries(
    Object.entries(s.fields).filter(([k]) =>
      k.startsWith(request ? "req" : "rev"),
    ),
  );
  return {
    id: request ? fields.reqId : fields.revId,
    kind,
    due: 0,
    outcome: "confirmed",
    response: "idle",
    state: {
      request: request ? s.request : "none",
      owner: request ? s.owner : "",
      approver: request ? s.approver : "",
      review: request ? "none" : s.review,
      reporter: request ? "" : s.reporter,
      reviewer: request ? "" : s.reviewer,
      fields,
    },
  };
}
export function migrate(
  s: Shift,
  shared: Shared,
  due: number,
  outcome: ResponseState,
) {
  const jobs: Work[] = [];
  if (s.fields.reqId)
    jobs.push({
      ...snapshot("request", s),
      due,
      outcome,
      response: shared.response,
    });
  if (s.fields.revId) jobs.push(snapshot("review", s));
  return jobs;
}
export const device = (j: Work) =>
  pumpKey(j.state.fields.reqStation, j.state.fields.reqPump);
// Simulation fault injection. An explicitly supplied device sample expires independently of UI polling.
export function stale(key: string, now: number) {
  const stamp = process.env["C2_SAMPLE_AT_" + key.replace("-", "_")];
  if (stamp === undefined) return key.startsWith("04-");
  const age = now - Number(stamp);
  return (
    key.startsWith("04-") || !Number.isFinite(age) || age < 0 || age > 30000
  );
}
export function active(j: Work) {
  return j.kind === "review"
    ? j.state.review !== "answered"
    : j.state.request === "waiting" ||
        j.state.request === "approved" ||
        j.response === "pending";
}
export function accessible(p: Profile, j: Work) {
  const s = j.state;
  if (j.kind === "request")
    return p.role === "operator"
      ? s.owner === p.user
      : p.role === "lead" && s.approver === p.user && s.request === "waiting";
  if (p.role === "operator") return s.reporter === p.user;
  if (p.role === "engineer") return s.review === "sent";
  return p.role === "lead" && s.reviewer === p.user && s.review === "examined";
}
export function summarize(j: Work, p: Profile): Job {
  const { state: s, kind, id, response } = j,
    f = s.fields;
  if (kind === "review") {
    const status = s.review === "sent" ? (f.revMore ? "Chờ bổ sung" : "Chờ kỹ sư")
      : s.review === "examined" ? "Chờ trưởng ca" : "Đã phản hồi";
    return {
      kind,
      id,
      station: f.revStation,
      pump: "",
      actor: f.revBy,
      status,
      reviewDetail: accessible(p,j) ? {
        id, station: f.revStation, actor: f.revBy, status,
        at: Number(f.revAt) || 0, reason: f.revReason || "", alarmSource: j.alarmSource,
        engineer: f.revEngineer, lead: f.revLead,
        evidence: f.revEvidence, conclusion: f.revConclusion, reply: f.revReply,
      } : undefined,
      target:
        p.role === "engineer"
          ? 30
          : p.role === "lead"
            ? 31
            : s.review === "answered" || f.revMore
              ? 91
              : f.revStation === "05"
                ? 79
                : 29,
    };
  }
  const [status, target]: [string, number] =
    s.request === "waiting"
      ? ["Chờ duyệt", p.role === "lead" ? 14 : 13]
      : s.request === "approved"
        ? ["Chờ xác nhận", 15]
        : s.request === "rejected"
          ? ["Từ chối", 54]
          : response === "pending"
            ? ["Đang chờ PLC", 50]
            : response === "confirmed"
              ? ["Đã xác nhận", f.reqType === "start" ? 86 : 51]
              : response === "timeout"
                ? [f.reqVerified ? "Đã đối soát" : "Chưa xác minh", 53]
                : ["PLC từ chối", 52];
  return {
    kind,
    id,
    requestFields: Object.fromEntries(
      Object.entries(f).filter(([key]) => key.startsWith("req")),
    ),
    station: f.reqStation,
    pump: f.reqPump,
    actor: f.reqOwner,
    status,
    target,
  };
}
export function selected(list: Work[], kind: Job["kind"], focus: Focus) {
  if (focus[kind] === "new") return undefined;
  const matches = list.filter((j) => j.kind === kind);
  return (
    matches.find((j) => j.id === focus[kind]) ??
    matches.find(active) ??
    matches[0]
  );
}
export const jobActions = new Set([
  "request",
  "approve",
  "reject",
  "confirm",
  "review",
  "inspect",
  "conclude",
]);
export function changeJob(
  jobs: Work[],
  d: Shared,
  p: Profile,
  a: string,
  to: string,
  f: Fields,
  mode: string,
  focus: Focus,
  now: number,
): string | EventRow {
  const kind = ["review", "inspect", "conclude"].includes(a)
    ? "review"
    : "request";
  const creating = a === kind;
  const key = kind === "request" ? f.request : f.review;
  const mine = jobs.filter((j) => accessible(p, j) && j.kind === kind);
  const chosen = key
    ? mine.find((j) => j.id === key)
    : selected(mine, kind, focus);
  if (
    !creating &&
    (!chosen || (key && key !== selected(mine, kind, focus)?.id))
  )
    return "Hồ sơ đã thay đổi hoặc không được giao cho bạn.";
  const state = creating
    ? new Shift()
    : Object.assign(new Shift(), chosen!.state);
  const x = state.fields;
  let result = "Đã gửi",
    detail = "";
  if (creating) {
    if (!f.reason?.trim()) return "Cần nhập lý do.";
    if (!f.station) return "Chưa chọn trạm.";
    const index = Math.max(
      0,
      ...jobs
        .filter((j) => j.kind === kind)
        .map(
          (j) => Number(j.id.split("-")[1]) - (kind === "request" ? 101 : 105),
        ),
    );
    if (kind === "request") {
      const pump = f.pump || "01",
        target = pumpKey(f.station, pump);
      if (
        stale(target, now) ||
        d.stopped.includes(target) ||
        d.unverified?.includes(target)
      )
        return "Bơm đã dừng hoặc chưa xác minh được trạng thái.";
      if (
        jobs.some(
          (j) => j.kind === "request" && active(j) && device(j) === target,
        )
      )
        return "Đã có yêu cầu đang xử lý cho bơm này.";
      Object.assign(x, {
        reqId: "REQ-" + (102 + index),
        reqStation: f.station,
        reqPump: pump,
        reqAt: String(now),
      });
      result = "Chờ duyệt";
      detail = "Bơm " + pump + " · " + f.reason;
    } else {
      if (!["03", "05"].includes(f.station))
        return "Chỉ có thể gắn cờ tín hiệu cảnh báo có dữ liệu.";
      if (
        jobs.some(
          (j) =>
            j.kind === "review" &&
            active(j) &&
            j.state.fields.revStation === f.station,
        )
      )
        return "Tín hiệu này đang được rà soát.";
      x.revId = "REV-" + (106 + index);
      x.revAt = String(now);
      detail = f.reason;
      result = "Chờ kỹ sư";
    }
  }
  if (a === "inspect") {
    if (!f.evidence?.trim() || !f.conclusion?.trim())
      return "Nhập bằng chứng và kết luận kiểm tra.";
    x.revEngineer = p.name;
    x.revProposal = f.proposal || "review";
    x.revChecked = String(now);
    if (x.revProposal === "repair")
      f = { ...f, conclusion: "Đề xuất sửa chữa. " + f.conclusion.trim() };
    detail = f.evidence + " · " + f.conclusion;
    result = x.revProposal === "repair" ? "Đề xuất sửa chữa" : "Chờ trưởng ca";
  }
  if (a === "conclude") {
    if (!f.reply?.trim()) return "Nhập phản hồi.";
    x.revAnswered = String(now);
    result = "Đã phản hồi";
    x.revDecision = f.decision || "accepted";
    detail = (f.decision === "real" ? "Tín hiệu thật · " : "") + f.reply;
  }
  if (a === "approve" || a === "reject") {
    x.reqDecision = String(now);
    result = a === "approve" ? "Đã duyệt" : "Từ chối";
    detail = f.comment || "";
  }
  if (a === "confirm") {
    if (
      stale(device(chosen!), now) ||
      d.stopped.includes(pumpKey(x.reqStation, x.reqPump)) ||
      d.unverified?.includes(pumpKey(x.reqStation, x.reqPump))
    )
      return "Không thể xác minh thiết bị.";
    x.reqSent = String(now);
    x.reqCmd = "PLC-" + (110 + d.version);
    result = "Đang chờ PLC";
    detail = x.reqId + " · Bơm " + x.reqPump;
  }
  const reason = state.apply(p, a, to, f);
  if (reason) return reason;
  if (a === "conclude" && f.decision === "more") {
    if (f.repair === "yes") return "Không thể đóng việc khi thiếu dữ liệu.";
    state.review = "sent";
    x.revMore = "yes";
    detail = "Cần bổ sung · " + f.reply;
    result = "Chờ bổ sung";
  }
  if (a === "inspect") x.revMore = "";
  const job = snapshot(kind, state);
  if (a === "review") {
    const event = d.alarmEvents?.[f.station];
    if (f.alarmId && (!event || event.id !== f.alarmId || event.clearedAt))
      return "Cảnh báo nguồn đã thay đổi. Mở lại chi tiết.";
    if (event && !event.clearedAt) job.alarmSource = captureAlarm(event);
  }
  if (a === "request" && x.reqApprover) detail = "Người duyệt: " + x.reqApprover + " · " + detail;
  if (a === "confirm") {
    job.due = now + 2400;
    job.outcome =
      mode === "timeout"
        ? "timeout"
        : mode === "rejected"
          ? "rejected"
          : "confirmed";
    job.response = "pending";
    d.response = "pending";
  }
  if (creating) jobs.unshift(job);
  else Object.assign(chosen!, job);
  return {
    at: now,
    actor: p.name,
    station: kind === "request" ? x.reqStation : x.revStation,
    ref: a === "confirm" ? x.reqCmd : job.id,
    action: titles[a],
    result,
    detail,
  };
}
export function settle(j: Work, d: Shared): EventRow {
  const x = j.state.fields,
    at = j.due;
  j.due = 0;
  j.response = j.outcome;
  d.response = j.response;
  x.reqEnd = String(at);
  const start = x.reqType === "start";
  if (j.response === "confirmed") {
    if (start) {
      d.stopped = d.stopped.filter((k) => k !== device(j));
      d.restart = {
        by: x.reqOwner,
        station: x.reqStation,
        pump: x.reqPump,
        ref: x.reqCmd,
      };
    } else d.stopped.push(device(j));
  }
  if (j.response === "timeout") (d.unverified ??= []).push(device(j));
  return {
    at,
    actor: x.reqOwner,
    station: x.reqStation,
    action: (start ? "Bật Bơm " : "Dừng Bơm ") + x.reqPump,
    ref: x.reqCmd,
    result:
      j.response === "confirmed"
        ? "Đã xác nhận"
        : j.response === "timeout"
          ? "Quá thời gian chờ"
          : "PLC từ chối",
    detail: j.id + " · PLC mô phỏng",
  };
}
