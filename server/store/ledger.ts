import {
  validScope,
  validBaseline,
  qualityKinds,
  leadName,
} from "../../src/metrics.ts";
import { allowed } from "../../src/access.ts";
import {
  type Focus,
  type Work,
  accessible,
  active,
  changeJob,
  jobActions,
  migrate,
  selected,
  settle,
  stale,
  snapshot,
  summarize,
  device,
} from "./jobs.ts";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { resolve, dirname } from "node:path";
import { Shift } from "../shift.ts";
import type { Profile } from "../../src/access.ts";
import {
  type Shared,
  type Ticket,
  type EventRow,
  titles,
  clock,
  alarmNames,
  captureAlarm,
  demoReading,
  scenarios,
  pumpKey,
} from "../../src/records.ts";
type Fields = Record<string, string>;
const empty = (): Shared => ({
  version: 0,
  qualitySince: Date.now(),
  duty: { current: "thanh", revision: 0 },
  logs: [],
  ack: {},
  stopped: [],
  response: "idle",
  received: [],
  reports: {},
  tickets: [],
  started: Date.now(),
  active: "INC-103",
});
const statuses = {
  new: "Chờ tiếp nhận",
  assigned: "Đang xử lý",
  saved: "Đang xử lý",
  done: "Đã xử lý",
};
const stationCodes = ["01", "02", "03", "04", "05", "06"];
const demoAlarms = [
  { station: "03", device: "Bơm 02", age: 60000 },
  { station: "04", device: "PLC trạm", age: 240000 },
  { station: "05", device: "Cảm biến mức", age: 8 * 3600000 + 60000 },
];

export class Ledger {
  shift = new Shift();
  data = empty();
  private jobs: Work[] = [];
  private simulation?: Shared["simulation"];
  private before?: { data: Shared; shift: Shift; jobs: Work[] };
  enableSimulation(code: string) {
    if (
      !this.path &&
      process.env.C2_TEST === "1" &&
      !process.env.VERCEL &&
      !process.env.RENDER &&
      code === process.env.C2_SIMULATION &&
      /^[a-zA-Z0-9_-]{1,32}$/.test(code)
    )
      this.simulation = { code };
  }
  simulate(p: Profile, f: Fields) {
    const sim = this.simulation;
    if (
      !sim ||
      p.role !== "lead" ||
      p.user !== this.data.duty?.current ||
      f.code !== sim.code
    )
      return "Không có quyền mô phỏng.";
    const now = Date.now(),
      version = this.data.version;
    if (this.jobs.some((j) => j.due)) return "Chờ lệnh PLC mô phỏng hoàn tất.";
    const restore = f.scenario === "restore";
    if (restore) {
      if (!this.before || !sim.run || sim.run !== f.run)
        return "Ca thử đã thay đổi.";
      const { data, shift, jobs } = this.before;
      this.data = data;
      this.shift = shift;
      this.jobs = jobs;
      this.before = undefined;
      this.simulation = { code: sim.code };
    } else {
      if (sim.scenario || !Object.hasOwn(scenarios, f.scenario))
        return "Kiểm tra kịch bản đang chạy.";
      const scenario = f.scenario as keyof typeof scenarios;
      this.before = structuredClone(this.snapshot());
      this.before.shift = Object.assign(new Shift(), this.before.shift);
      this.simulation = { code: sim.code, scenario, run: String(version + 1) };
      const d = this.data;
      for (const station of scenario === "pair" ? ["04", "05"] : [scenario]) {
        const source = d.alarmEvents?.[station];
        if (!source) continue;
        const alarmId = "AL-" + station + "-" + now + "-" + version;
        Object.assign(source, { id: alarmId, occurredAt: now, reading: demoReading(station) });
        delete source.clearedAt;
        delete d.ack[station];
        if (scenario === "pair") {
          d.active = this.nextId();
          d.tickets.unshift({
            id: d.active,
            owner: p.name,
            station,
            device: source.device,
            alarmId,
            alarmSource: captureAlarm(source),
            occurredAt: now,
            at: now,
            description: alarmNames[station],
            supervisor: p.user,
            status: statuses.new,
            worker: "",
            lead: "",
            result: "",
            revision: 1,
          });
        }
      }
    }
    this.workFocus = new WeakMap();
    this.focus = new WeakMap();
    this.data.version = version;
    this.log({
      at: now,
      actor: p.name,
      station: "",
      action: restore ? "Khôi phục ca thử" : "Chạy mô phỏng",
      ref: sim.code,
      detail: scenarios[(sim.scenario || this.simulation?.scenario)!],
      result: restore ? "Đã khôi phục" : "Đang mô phỏng",
    });
  }
  private workFocus = new WeakMap<Profile, Focus>();
  private tickets(p: Profile) {
    const list = this.data.tickets;
    if (p.role === "maintenance")
      return list.filter((t) => t.assignee === p.user);
    return list;
  }
  private pick(p: Profile) {
    const list = this.tickets(p),
      chosen = list.find((t) => t.id === this.focus.get(p));
    if (chosen) return chosen;
    if (p.role === "maintenance" || p.role === "engineer") {
      const own = list.filter(
        (t) =>
          t.assignee === p.user ||
          (!t.assignee && t.id === "INC-102" && p.user === "bao"),
      );
      return own.find((t) => t.status !== statuses.done) ?? own[0] ?? list[0];
    }
    if (p.role === "lead")
      return (
        list.find(
          (t) =>
            t.status === statuses.new && (t.supervisor || "thanh") === p.user,
        ) ?? list[0]
      );
    return list.find((t) => t.owner === p.name) ?? list[0];
  }
  private focus = new WeakMap<Profile, string>();
  private selected(p: Profile) {
    return this.pick(p);
  }
  private loadTicket(shift: Shift, t: Ticket) {
    shift.incident =
      t.status === statuses.done
        ? "done"
        : t.status === statuses.new
          ? "new"
          : t.result
            ? "saved"
            : "assigned";
    shift.assignee = t.assignee ?? (t.id === "INC-102" ? "bao" : "");
    Object.assign(shift.fields, {
      caseOwner: t.owner,
      caseDescription: t.description,
      caseStation: t.station,
      caseWorker: t.worker,
      caseLead: t.lead,
      caseResult: t.result,
      caseAt: String(t.at),
    });
  }
  private nextId() {
    // A cleared demo ticket can still own journal entries under its original ID.
    let highest = 103;
    const include = (ref: string) => {
      if (!/^INC-\d+$/.test(ref)) return;
      const number = Number(ref.slice(4));
      if (Number.isSafeInteger(number)) highest = Math.max(highest, number);
    };
    for (const ticket of this.data.tickets) include(ticket.id);
    for (const entry of this.data.logs) include(entry.ref);
    return "INC-" + (highest + 1);
  }
  private path: string;
  constructor(path: string, backup?: unknown) {
    this.path = path;
    if (backup || (path && existsSync(path))) {
      const raw = backup ?? JSON.parse(readFileSync(path, "utf8"));
      this.data = raw.data;
      this.data.duty ??= { current: "thanh", revision: 0 };
      this.data.qualitySince ??= Date.now();

      this.shift = Object.assign(new Shift(), raw.shift);
      this.jobs =
        raw.jobs ??
        migrate(
          this.shift,
          this.data,
          raw.due || 0,
          raw.outcome || "confirmed",
        );
      for (const j of this.jobs)
        if (
          j.response === "timeout" &&
          !j.state.fields.reqVerified &&
          !this.data.unverified?.includes(device(j))
        )
          (this.data.unverified ??= []).push(device(j));
      if (this.shift.recipient && !this.shift.fields.shiftId)
        this.shift.fields.shiftId =
          "SH-" +
          (109 + this.data.received.length - (this.shift.accepted ? 1 : 0));
      for (const key of Object.keys(this.shift.fields))
        if (/^(rev|req)/.test(key)) delete this.shift.fields[key];
      this.shift.request = "none";
      this.shift.review = "none";
      this.shift.owner = "";
      this.shift.approver = "";
      this.shift.reporter = "";
      this.shift.reviewer = "";
    } else {
      const start = this.data.started;
      this.data.alarmEvents = Object.fromEntries(
        demoAlarms.map(({ station, device, age }) => [
          station,
          {
            station,
            device,
            id: "AL-" + station + "-" + start,
            occurredAt: start - age,
            reading: demoReading(station),
          },
        ]),
      );
      this.data.tickets.push({
        id: "INC-103",
        alarmId: this.data.alarmEvents["03"].id,
        alarmSource: captureAlarm(this.data.alarmEvents["03"]),
        occurredAt: this.data.alarmEvents["03"].occurredAt,
        device: "Bơm 02",
        station: "03",
        owner: "Cường",
        description: "Áp suất Bơm 02 tăng lên 6,2 bar. Kiểm tra tại trạm.",
        status: statuses.new,
        worker: "",
        result: "",
        lead: "",
        at: this.data.started,
      });
      this.data.tickets.push({
        id: "INC-102",
        alarmId: this.data.alarmEvents["05"].id,
        alarmSource: captureAlarm(this.data.alarmEvents["05"]),
        occurredAt: this.data.alarmEvents["05"].occurredAt,
        device: "Cảm biến mức",
        station: "05",
        owner: "Vân",
        description: "Mực nước cao",
        status: statuses.assigned,
        worker: "Bảo",
        result: "",
        lead: "Thành",
        at: this.data.started - 8 * 3600000,
      });
      this.persist();
    }
  }

  snapshot() {
    return { data: this.data, shift: this.shift, jobs: this.jobs };
  }
  static restore(saved?: ReturnType<Ledger["snapshot"]>) {
    const l = new Ledger("");
    if (saved) {
      l.data = saved.data;
      l.shift = Object.assign(new Shift(), saved.shift);
      l.jobs = saved.jobs;
    }
    return l;
  }
  selection(p: Profile) {
    return { ticket: this.focus.get(p), work: this.workFocus.get(p) };
  }
  restoreSelection(p: Profile, selection: ReturnType<Ledger["selection"]>) {
    if (selection.ticket) this.focus.set(p, selection.ticket);
    if (selection.work) this.workFocus.set(p, selection.work);
  }
  private persist() {
    if (!this.path) return;
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(
      this.path + ".tmp",
      JSON.stringify({
        data: this.data,
        shift: this.shift,
        jobs: this.jobs,
      }),
    );
    renameSync(this.path + ".tmp", this.path);
  }
  private log(entry: EventRow) {
    this.data.logs.unshift(entry);
    this.data.version++;
  }
  private transact(run: () => string | undefined) {
    const previous = this.data,
      shift = this.shift,
      jobs = this.jobs;
    this.jobs = structuredClone(jobs);
    this.data = structuredClone(previous);
    this.shift = Object.assign(new Shift(), structuredClone(shift));
    let committed = false;
    try {
      const reason = run();
      if (reason) return reason;
      this.persist();
      committed = true;
    } finally {
      if (!committed) {
        this.data = previous;
        this.shift = shift;
        this.jobs = jobs;
      }
    }
  }
  private demoMode = false;
  enableFixedDemo() {
    this.demoMode = true;
    const data = this.data;
    // Match only the original PLC fixture and its original event, never a replay.
    const plc = data.alarmEvents?.["04"];
    const seeded = data.tickets.find(t=>t.id==="INC-106" && t.station==="04" &&
      t.owner==="Vân" && !t.alarmId && !t.command && !t.review && t.status!==statuses.done &&
      t.description==="Tín hiệu từ PLC trạm 04 cập nhật gián đoạn. Chờ phân công kiểm tra.");
    if (seeded && plc && !plc.clearedAt && plc.id==="AL-04-"+data.started && plc.occurredAt<=seeded.at) {
      seeded.alarmId = plc.id;
      seeded.occurredAt = plc.occurredAt;
      seeded.revision = (seeded.revision || 0) + 1;
      data.version++;
    }
    // Only the old random demo stored a deadline. Consume it once, so a
    // repaired alarm stays cleared on later requests and server restarts.
    if (!("nextAlarmAt" in data)) return;
    delete data.nextAlarmAt;
    const now = Date.now();
    const events: NonNullable<Shared["alarmEvents"]> = data.alarmEvents ?? {};
    data.alarmEvents = events;
    for (const [station, event] of Object.entries(events)) {
      if (demoAlarms.some(a => a.station === station) && !event.clearedAt) continue;
      const archived = { ...event, clearedAt: event.clearedAt ?? now };
      archived.acknowledgedAt ??= data.ack[station]?.at;
      delete archived.recoverAt;
      (data.alarmHistory ??= []).push(archived);
      delete data.ack[station];
      delete events[station];
    }
    for (const { station, device } of demoAlarms) {
      if (events[station]) continue;
      const id = "AL-" + station + "-demo-" + now;
      events[station] = { station, device, id, occurredAt: now, reading: demoReading(station) };
      delete data.ack[station];
      this.log({ at: now, actor: "Mô phỏng", station, action: "Phát sinh cảnh báo",
        ref: id, result: alarmNames[station], detail: device });
    }
    data.version++;
  }
  tick(now = Date.now()) {
    const events: NonNullable<Shared["alarmEvents"]> = this.data.alarmEvents ?? {};
    const due = Object.values(events).some(e => e.recoverAt && e.recoverAt <= now);
    if (due) {
      this.transact((): undefined => {
        const data: Shared = this.data;
        const live: NonNullable<Shared["alarmEvents"]> = data.alarmEvents ?? {};
        data.alarmEvents = live;
        for (const event of Object.values(live)) {
          const at = event.recoverAt;
          if (!at || at > now) continue;
          delete event.recoverAt;
          if (event.clearedAt || data.tickets.some(t =>
            t.alarmId === event.id && t.status !== statuses.done)) continue;
          event.clearedAt = at;
          event.acknowledgedAt = data.ack[event.station]?.at;
          delete data.ack[event.station];
          this.log({at, actor:"Mô phỏng", station:event.station,
            action:"Tín hiệu mô phỏng trở lại bình thường", ref:event.id,
            result:"Đã khắc phục", detail:event.device});
        }
        return undefined;
      });
    }
    if (!this.jobs.some((j) => j.due && j.due <= now)) return;
    this.transact(() => {
      for (const j of this.jobs
        .filter((j) => j.due && j.due <= now)
        .sort((a, b) => a.due - b.due))
        this.log(settle(j, this.data));
      return undefined;
    });
  }
  private unknownDevices() {
    const now = Date.now();
    return [
      ...new Set([
        ...(this.data.unverified || []),
        ...stationCodes
          .filter((c) => c !== "04")
          .flatMap((c) => ["01", "02"].map((p) => pumpKey(c, p)))
          .filter((k) => stale(k, now)),
      ]),
    ];
  }
  overview() {
    this.tick();
    return {
      stopped: this.data.stopped,
      unverified: this.unknownDevices(),
      pending: this.jobs.filter((j) => j.due).map(device),
      acknowledged: Object.keys(this.data.ack),
      alarmEvents: this.data.alarmEvents,
    };
  }
  private openWork() {
    return this.jobs
      .filter(
        (j) =>
          active(j) ||
          (j.response === "timeout" &&
            !j.state.fields.reqVerified &&
            this.data.unverified?.includes(device(j))),
      )
      .map((j) => {
        const f = j.state.fields,
          review = j.kind === "review",
          pending = review
            ? j.state.review === "sent"
            : j.state.request === "waiting";
        return {
          id: j.id,
          station: review ? f.revStation : f.reqStation,
          device: review ? "Rà soát" : "Bơm " + f.reqPump,
          sender: review ? f.revBy : f.reqOwner,
          recipient: review ? f.revLead || "" : f.reqApprover,
          waiting: review
            ? pending
              ? "Chờ kỹ sư"
              : "Chờ trưởng ca " + f.revLead
            : j.response === "timeout"
              ? "Chưa xác minh " + f.reqCmd
              : j.response === "pending"
                ? "Chờ PLC"
                : pending
                  ? "Chờ " + f.reqApprover + " duyệt"
                  : "Chờ xác nhận",
          worker: review
            ? pending
              ? "Chưa phân công"
              : f.revLead
            : pending
              ? f.reqApprover
              : f.reqOwner,
        };
      });
  }
  private workLines() {
    return this.openWork().map((j) =>
      [
        j.id,
        "Trạm " + j.station,
        j.device,
        j.waiting,
        "Người gửi: " + j.sender,
        "Người xử lý: " + j.worker,
      ].join(" · "),
    );
  }
  private handoverContents() {
    const d = this.data;
    const alarm = Object.values(d.alarmEvents ?? {})
      .filter(e => !e.clearedAt)
      .map(e => {
        const ack = d.ack[e.station];
        return [
          "Trạm " + e.station, e.device, alarmNames[e.station], clock(e.occurredAt),
          e.recoverAt ? "Chờ phục hồi" : ack ? "Đã nhận bởi " + ack.by : "Chưa nhận",
        ].join(" · ");
      });
    const open = d.tickets
      .filter((t) => t.status !== statuses.done)
      .map((t) =>
        [
          t.id,
          "Trạm " + t.station,
          t.device || alarmNames[t.station],
          t.description,
          t.status,
          t.worker.split(" ")[0],
          t.command,
          t.followUp,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    return { alarms: alarm, open: [...open, ...this.workLines()] };
  }
  private handoverHistory(operator?: Profile) {
    const saved = [...this.data.received, ...(this.data.handoverHistory ?? [])];
    const rows = saved.filter(r => !operator ||
      (r.senderId ? r.senderId === operator.user : r.sender === operator.name) ||
      (r.recipientId ? r.recipientId === operator.user : r.recipient === operator.name));
    const seen = new Set(saved.map(r => r.id));
    for (const entry of this.data.logs) {
      if (entry.action !== titles.withdraw || seen.has(entry.ref) || !/^SH-\d+$/.test(entry.ref)) continue;
      const [sender, recipient] = entry.detail.split(" → ");
      if (!sender || !recipient || (operator && sender !== operator.name && recipient !== operator.name)) continue;
      seen.add(entry.ref);
      rows.push({id:entry.ref, sender, recipient, at:entry.at, withdrawn:true, snapshotMissing:true, note:"", alarms:[], open:[]});
    }
    const s = this.shift, f = s.fields;
    if (s.recipient && !s.accepted && f.shiftId && !seen.has(f.shiftId) &&
        (!operator || s.sender === operator.user || s.recipient === operator.user)) {
      rows.push({id:f.shiftId, sender:f.shiftFrom, recipient:f.shiftTo, at:Number(f.shiftTime),
        note:f.shiftNote, pending:true, snapshotMissing:true, alarms:[], open:[]});
    }
    return rows.sort((a,b)=>b.at-a.at);
  }
  private leadView(p: Profile): NonNullable<Shared["leadView"]> {
    const handovers = this.handoverHistory();
    const pending = handovers.find(r=>r.pending);
    if (pending?.snapshotMissing) {
      pending.alarms = Object.values(this.data.alarmEvents ?? {}).filter(e => !e.clearedAt)
        .map(e => "Trạm " + e.station + " · " + alarmNames[e.station]);
      pending.open = [
        ...this.data.tickets.filter(t => t.status !== statuses.done)
          .map(t => t.id + " · Trạm " + t.station + " · " + t.status),
        ...this.workLines(),
      ];
    }
    const reviews = this.jobs.filter(j => j.kind === "review").map(j => {
      const f = j.state.fields;
      return {
        id: j.id, station: f.revStation, actor: f.revBy, at: Number(f.revAt) || 0,
        reason: f.revReason, status: summarize(j, p).status, engineer: f.revEngineer,
        lead: f.revLead, evidence: f.revEvidence, conclusion: f.revConclusion,
        reply: f.revReply, ticket: f.revTicket, alarmSource: j.alarmSource,
      };
    });
    return { handovers, reviews };
  }
  inbox(p: Profile) {
    this.tick();
    const copy = Object.assign(new Shift(), structuredClone(this.shift)),
      ticket = this.pick(p);
    if (ticket) {
      this.loadTicket(copy, ticket);
      if (
        ticket.status !== statuses.done &&
        !this.focus.has(p) &&
        ((p.role === "lead" && (ticket.supervisor || "thanh") === p.user) ||
          ticket.assignee === p.user)
      )
        this.focus.set(p, ticket.id);
    } else {
      copy.incident = "new";
      copy.assignee = "";
      for (const k of Object.keys(copy.fields))
        if (k.startsWith("case")) delete copy.fields[k];
    }
    const list = this.jobs.filter((j) => accessible(p, j)),
      focus = this.workFocus.get(p) || {};
    const req = selected(list, "request", focus),
      rev = selected(list, "review", focus);
    if (req || rev)
      this.workFocus.set(p, {
        ...focus,
        ...(req ? { request: req.id } : {}),
        ...(rev ? { review: rev.id } : {}),
      });
    if (req) {
      copy.owner = req.state.owner;
      copy.approver = req.state.approver;
      copy.request = req.state.request;
      Object.assign(copy.fields, req.state.fields);
    }
    if (rev) {
      copy.reporter = rev.state.reporter;
      copy.reviewer = rev.state.reviewer;
      copy.review = rev.state.review;
      Object.assign(copy.fields, rev.state.fields);
    }
    const canSupervise = !!ticket && (ticket.supervisor || "thanh") === p.user;
    const operator = p.role === "operator";
    const tickets = this.tickets(p);
    const outstanding = this.workLines();

    const involved = new Set(
      this.jobs
        .filter(
          (j) =>
            [
              j.state.owner,
              j.state.approver,
              j.state.reporter,
              j.state.reviewer,
            ].includes(p.user) ||
            (p.role === "engineer" && j.kind === "review"),
        )
        .map((j) => j.id),
    );
    return {
      ...copy.inbox(p),
      canSupervise,
      jobs: list.map((j) => summarize(j, p)),
      shared: {
        ...this.data,
        canDemoAlarm: this.demoMode && p.role==="lead" && p.user===this.data.duty?.current,
        simulation: this.simulation,
        leadView: p.role === "lead" ? this.leadView(p) : undefined,
        decisions:
          p.role === "lead"
            ? this.jobs
                .filter(
                  (j) =>
                    j.kind === "request" &&
                    j.state.approver === p.user &&
                    j.state.request !== "waiting",
                )
                .map((j) => summarize(j, p))
                .reverse()
            : [],
        active: ticket?.id || "",
        unverified: this.unknownDevices(),
        tickets,
        logs: this.data.logs
          .filter(
            (e) =>
              p.role !== "maintenance" || tickets.some((t) => t.id === e.ref),
          )
          .map((e) =>
            /^(REQ|REV)-/.test(e.ref) && !involved.has(e.ref)
              ? { ...e, detail: "" }
              : e,
          ),
        handoverHistory: operator ? this.handoverHistory(p) : undefined,
        received: operator
          ? this.data.received.filter(
              (r) =>
                (r.senderId ? r.senderId === p.user : r.sender === p.name) ||
                (r.recipientId
                  ? r.recipientId === p.user
                  : r.recipient === p.name),
            )
          : [],
        workItems: operator ? this.openWork() : [],
        outstanding: operator ? outstanding : [],
        openCount:
          outstanding.length +
          tickets.filter((t) => t.status !== statuses.done).length,
        pendingShift: !!this.shift.recipient && !this.shift.accepted,
        baselines: p.role === "manager" ? this.data.baselines : undefined,
        openReviews: this.jobs
          .filter((j) => j.kind === "review" && active(j))
          .map((j) => j.state.fields.revStation),
        pending: this.jobs.filter((j) => j.due).map(device),
        response: req?.response ?? ("idle" as const),
        restart:
          req?.state.fields.reqType === "start" && req.response === "confirmed"
            ? {
                by: p.name,
                station: req.state.fields.reqStation,
                pump: req.state.fields.reqPump,
                ref: req.id,
              }
            : undefined,
        reports: p.role === "manager" ? this.data.reports : {},
      },
    };
  }
  apply(p: Profile, a: string, to: string, f: Fields, mode = "confirmed") {
    this.tick();
    if (
      this.simulation?.scenario === "timeout" ||
      this.simulation?.scenario === "rejected"
    )
      mode = this.simulation.scenario;
    if (!allowed(p.role, a)) return "Không có quyền thực hiện thao tác này.";
    const focus = this.workFocus.get(p) || {};
    if (a === "demoAlarm") {
      const choice = demoAlarms.find(item => item.station === f.station);
      if (!this.demoMode || p.role !== "lead" || p.user !== this.data.duty?.current ||
          f.dutyRevision !== String(this.data.duty?.revision) || !choice)
        return "Chỉ trưởng ca đang trực được giả lập cảnh báo trong bản demo.";
      return this.transact(() => {
        const data = this.data, {station,device} = choice;
        const events: NonNullable<Shared["alarmEvents"]> = (data.alarmEvents ??= {});
        const previous = events[station];
        if (previous && !previous.clearedAt) return "Trạm này đang có cảnh báo.";
        if (previous) (data.alarmHistory ??= []).push(previous);
        const at = Date.now(), ref = "AL-"+station+"-demo-"+at+"-"+data.version;
        events[station] = {id:ref, station, device, occurredAt:at, reading:demoReading(station)};
        delete data.ack[station];
        this.log({at, actor:p.name, station, action:titles.demoAlarm, ref,
          result:alarmNames[station], detail:device});
        return undefined;
      });
    }
    if (a === "selectWork") {
      if (
        f.id === "new" &&
        p.role === "operator" &&
        (f.kind === "request" || f.kind === "review")
      ) {
        this.workFocus.set(p, { ...focus, [f.kind]: "new" });
        return;
      }
      const job = this.jobs.find((j) => j.id === f.id && accessible(p, j));
      if (!job) return "Không có hồ sơ phù hợp với phiên này.";
      this.workFocus.set(p, { ...focus, [job.kind]: job.id });
      return;
    }
    let changed: Work | undefined;
    if (a === "selectTicket") {
      if (!this.tickets(p).some((t) => t.id === f.ticket))
        return "Không tìm thấy sự cố.";
      this.focus.set(p, f.ticket);
      return;
    }
    const error = this.transact(() => {
      const d = this.data,
        s = this.shift,
        x = s.fields,
        now = Date.now();
      const pump = f.pump || "01";
      let station = f.station || "",
        result = "Đã ghi nhận",
        ref = "EV-" + (d.version + 1),
        detail = "";
      if (station && !stationCodes.includes(station))
        return "Trạm không hợp lệ.";
      if (!["01", "02"].includes(pump)) return "Bơm không hợp lệ.";
      if (this.demoMode && (a === "create" || (a === "conclude" && f.decision === "real")) &&
          d.tickets.filter(t=>t.status !== statuses.done).length >= 5)
        return "Đã có 5 hồ sơ mở. Hoàn thành một hồ sơ trước khi lập mới.";
      const duty = d.duty!;
      if (["create", "request", "inspect"].includes(a)) {
        if (!duty.current) return "Chưa có trưởng ca trực. Liên hệ quản lý ca.";
        if (
          f.dutyRevision !== undefined &&
          f.dutyRevision !== String(duty.revision)
        )
          return "Đã đổi trưởng ca. Kiểm tra lại người nhận trước khi gửi.";
      }
      if (["offerDuty", "cancelDuty", "acceptDuty"].includes(a)) {
        if (f.dutyRevision !== String(duty.revision))
          return "Lịch trực đã thay đổi. Mở lại thông tin ca.";
        if (a === "acceptDuty") {
          if (duty.next !== p.user) return "Bạn chưa được mời nhận trực.";
          const previous = duty.current;
          duty.current = p.user;
          delete duty.next;
          let count = 0;
          for (const t of d.tickets) {
            if (
              t.status === statuses.done ||
              (t.supervisor || "thanh") !== previous
            )
              continue;
            t.supervisor = p.user;
            t.revision = (t.revision || 0) + 1;
            count++;
            this.log({
              at: now,
              actor: p.name,
              station: t.station,
              action: titles.acceptDuty,
              ref: t.id,
              result: t.status,
              detail: leadName(previous) + " → " + p.name,
            });
          }
          detail =
            leadName(previous) + " → " + p.name + " · " + count + " sự cố mở";
        } else {
          if (p.user !== duty.current)
            return "Chỉ trưởng ca đang trực được giao trực.";
          if (a === "offerDuty") {
            if (duty.next || !["thanh", "ha"].includes(to) || to === p.user)
              return "Kiểm tra lại người nhận trực.";
            duty.next = to;
            result = "Chờ xác nhận";
            detail = p.name + " → " + leadName(to);
          } else {
            if (!duty.next) return "Không có lượt giao trực.";
            detail = leadName(duty.next);
            delete duty.next;
          }
        }
        duty.revision++;
        ref = "DUTY-" + duty.revision;
      }
      if (a === "withdraw") {
        if (
          s.accepted ||
          s.sender !== p.user ||
          !x.shiftId ||
          f.handover !== x.shiftId
        )
          return "Phiếu đã thay đổi hoặc đã được nhận.";
        ref = x.shiftId;
        detail = x.shiftFrom + " → " + x.shiftTo;
        const saved = (d.handoverHistory ??= []);
        const sent = saved.find(r => r.id === ref);
        if (sent) {
          Object.assign(sent, { pending: false, withdrawn: true, at: now });
        } else {
          saved.unshift({
            id: ref, senderId: s.sender, recipientId: s.recipient,
            sender: x.shiftFrom, recipient: x.shiftTo, note: x.shiftNote,
            at: now, withdrawn: true, snapshotMissing: true, alarms: [], open: [],
          });
        }
        s.sender = "";
        s.recipient = "";
        for (const k of Object.keys(x)) if (k.startsWith("shift")) delete x[k];
      }
      if (a === "baseline") {
        if (!validScope(f.key) || !f.source?.trim())
          return "Chọn phạm vi và nhập nguồn số liệu.";
        const fields = Array.from(
          { length: 6 },
          (_, i) => f["v" + i]?.trim() || "",
        );
        const values = fields.map((v) => Number(v.replace(",", ".")));
        if (
          fields.some((v) => !/^\d+(?:[.,]\d+)?$/.test(v)) ||
          !validBaseline(values)
        )
          return "Kiểm tra lại sáu chỉ số và đơn vị.";
        const current = d.baselines?.[f.key];
        if (String(current?.at || 0) !== f.previous)
          return "Dữ liệu đối chiếu vừa thay đổi. Mở lại báo cáo.";
        (d.baselines ??= {})[f.key] = {
          at: now,
          source: f.source.trim(),
          values,
        };
        detail = [f.key, f.source, values.join(" / ")].join(" · ");
        station = f.key.split("|")[2].match(/0[1-6]$/)?.[0] || "";
      }
      if (a === "quality") {
        if (!station || !qualityKinds.includes(f.category) || !f.note?.trim())
          return "Chọn trạm, loại ngoại lệ và nhập bằng chứng.";
        if (f.category !== qualityKinds[2] && !alarmNames[station])
          return "Trạm này không có cảnh báo để đối chiếu.";
        if (
          d.logs.some(
            (e) =>
              e.action === titles.quality &&
              e.station === station &&
              e.result === f.category &&
              e.detail === f.note.trim(),
          )
        )
          return "Ngoại lệ này đã được ghi nhận.";
        detail = f.note.trim();
        result = f.category;
      }
      if (jobActions.has(a)) {
        const entry = changeJob(this.jobs, d, p, a, to, f, mode, focus, now);
        if (typeof entry === "string") return entry;
        if (a === "conclude" && f.repair === "yes") {
          const j = this.jobs.find((j) => j.id === entry.ref)!;
          const rev = j.state.fields;
          if (
            rev.revProposal !== "repair" ||
            d.tickets.some((t) => t.review === j.id)
          )
            return "Không có đề xuất sửa chữa đang chờ.";
          const ticket: Ticket = {
            id: this.nextId(),
            review: j.id,
            alarmSource: j.alarmSource,
            occurredAt: j.alarmSource?.occurredAt,
            station: rev.revStation,
            supervisor: p.user,
            device: j.alarmSource?.device ?? (rev.revStation === "05" ? "Cảm biến mức" : "Bơm 02"),
            owner: p.name,
            description: [
              j.id,
              rev.revConclusion,
              rev.revEvidence,
              rev.revReply,
            ].join(" · "),
            status: statuses.new,
            worker: "",
            lead: "",
            result: "",
            at: now,
            revision: 1,
          };
          d.tickets.unshift(ticket);
          d.active = ticket.id;
          rev.revTicket = ticket.id;
          entry.detail += " · " + ticket.id;
          this.log({
            at: now,
            actor: p.name,
            station: ticket.station,
            action: titles.create,
            ref: ticket.id,
            result: ticket.status,
            detail: "Chuyển từ " + j.id,
          });
        }
        this.log(entry);
        changed = this.jobs.find(
          (j) => j.id === entry.ref || j.state.fields.reqCmd === entry.ref,
        );
        return undefined;
      }
      if (a === "restart") {
        const key = pumpKey(station, pump);
        if (
          stale(key, now) ||
          !d.stopped.includes(key) ||
          d.unverified?.includes(key) ||
          this.jobs.some((j) => active(j) && device(j) === key)
        )
          return "Chưa thể bật bơm này.";
        ref = "PLC-" + (110 + d.version);
        const start = new Shift();
        start.owner = p.user;
        start.request = "confirmed";
        start.fields = {
          reqOwner: p.name,
          reqStation: station,
          reqPump: pump,
          reqType: "start",
          reqCmd: ref,
          reqId: ref,
          reqSent: String(now),
          reqAt: String(now),
          reqReason: "Bật lại bơm",
        };
        const job = snapshot("request", start);
        job.due = now + 2400;
        job.response = "pending";
        job.outcome =
          mode === "timeout"
            ? "timeout"
            : mode === "rejected"
              ? "rejected"
              : "confirmed";
        this.jobs.unshift(job);
        changed = job;
        d.response = "pending";
        result = "Đang chờ PLC";
        detail = "Bật Bơm " + pump;
      }
      if (a === "ack") {
        station = station || "03";
        if (
          !d.alarmEvents?.[station] ||
          (f.alarmId && f.alarmId !== d.alarmEvents[station].id) ||
          d.alarmEvents?.[station]?.clearedAt ||
          d.ack[station]
        )
          return "Cảnh báo đã được tiếp nhận hoặc không tồn tại.";
        d.ack[station] = { by: p.name, at: now };
        if (d.alarmEvents?.[station]) ref = d.alarmEvents[station].id;
        detail = alarmNames[station];
        result = "Đã nhận";
      }
      if (a === "report") {
        if (!validScope(f.key) || !f.note?.trim()) return "Cần nhập kết luận.";
        d.reports[f.key] = f.note;
        detail = "Báo cáo vận hành · " + f.key;
        station = f.key.split("|")[2].match(/0[1-6]$/)?.[0] || "";
      }
      if (
        [
          "takeCase",
          "escalate",
          "assign",
          "update",
          "finish",
          "verify",
          "reassign",
        ].includes(a)
      ) {
        const t = this.selected(p);
        if (!t || (p.role === "lead" && (t.supervisor || "thanh") !== p.user))
          return "Không phải trưởng ca phụ trách hồ sơ.";

        if (
          (f.ticket && f.ticket !== t.id) ||
          (f.revision !== undefined && Number(f.revision) !== (t.revision || 0))
        )
          return "Hồ sơ đã thay đổi. Mở lại sự cố.";
        this.loadTicket(s, t);
        if (a === "takeCase" || a === "escalate") {
          if (t.status === "Đã xử lý") return "Phiếu đã đóng.";
          if (a === "takeCase") {
            if (t.assignee !== p.user || t.takenBy)
              return "Không thể nhận việc.";
            t.takenBy = p.user;
            detail = p.name;
          } else {
            if (t.followUp) return "Sự cố đã được chuyển cấp.";
            result = "Đã ghi nhận chuyển cấp";
            detail = "Đã chuyển cấp · " + p.name;
            t.followUp = detail;
          }
          t.revision = (t.revision || 0) + 1;
          station = t.station;
          ref = t.id;
        }
        if (a === "update" && t.assignee === p.user) t.takenBy = p.user;
        if (a === "finish" && (!t.command || t.readback)) {
          if (f.resolution !== "resolved")
            return "Cần xác nhận đã hoàn thành xử lý sự cố.";
          t.verifiedBy = p.user;
        }
        if (a === "reassign") {
          delete t.takenBy;
          if (
            t.status !== statuses.assigned ||
            !f.note?.trim() ||
            !["minh", "lan", "bao"].includes(to) ||
            s.assignee === to
          )
            return "Chọn người khác và ghi lý do đổi người xử lý.";
          const previous = t.worker;
          s.incident = "new";
          const reason = s.apply(p, "assign", to, {});
          if (reason) return reason;
          t.worker = x.caseWorker;
          t.assignee = to;
          t.lead = p.name;
          t.revision = (t.revision || 0) + 1;
          if (t.result) {
            t.result = "";
            x.caseResult = "";
          }
          station = t.station;
          ref = t.id;
          result = t.status;
          detail = previous + " → " + t.worker + " · " + f.note;
        }
        if (a === "finish" && t.command && !t.readback)
          return "Cần lưu kết quả và đối soát PLC trước khi hoàn thành.";
        if (a === "verify") {
          const job = this.jobs.find(
            (j) =>
              j.state.fields.reqCmd === t.command && j.response === "timeout",
          );
          if (
            !t.command ||
            !job ||
            t.command !== f.command ||
            t.readback ||
            job.state.fields.reqVerified ||
            !t.result?.trim() ||
            !d.unverified?.includes(device(job))
          )
            return "Cần có kết quả kiểm tra và lệnh chưa xác minh.";
          if (stale(device(job), now)) return "Số đo đối soát đã quá hạn.";
          const reading = process.env.VITE_MOCK_READBACK ?? "running";
          if (!["running", "stopped"].includes(reading))
            return "Chưa có số đo mới. Giữ nguyên trạng thái chưa xác minh.";
          const key = device(job);
          d.unverified = d.unverified.filter((k) => k !== key);
          d.stopped = d.stopped.filter((k) => k !== key);
          if (reading === "stopped") d.stopped.push(key);
          t.readback = reading === "stopped" ? "stopped" : "running";
          t.verifiedAt = now;
          t.revision = (t.revision || 0) + 1;
          const jf = job.state.fields;
          jf.reqVerified = String(now);
          jf.reqReading = reading;
          station = t.station;
          ref = t.command;
          result =
            reading === "stopped" ? "Đã đối soát · Dừng" : "Đã đối soát · Chạy";
          detail = [job.id, t.id, "Số đo mới từ PLC mô phỏng"].join(" · ");
          this.log({
            at: now,
            station,
            actor: p.name,
            action: titles.verify,
            ref: t.id,
            result,
            detail: t.command + " · " + job.id,
          });
        }
      }
      if (a === "create") {
        if (!f.description?.trim() || !station) return "Nhập mô tả sự cố.";
        s.incident = "new";
        d.active = this.nextId();
        const ticket: Ticket = {
          id: d.active,
          supervisor: duty.current,
          device: f.command
            ? "Bơm " + pump
            : station === "05"
              ? "Cảm biến mức"
              : station === "04"
                ? "PLC trạm"
                : "Bơm " + (f.pump || "02"),
          owner: p.name,
          station,
          description: f.description,
          status: statuses.new,
          at: now,
          worker: "",
          lead: "",
          result: "",
        };
        if (f.command) {
          const j = this.jobs.find(
            (j) =>
              j.state.fields.reqCmd === f.command &&
              j.state.owner === p.user &&
              !j.state.fields.reqVerified &&
              j.response === "timeout" &&
              device(j) === pumpKey(station, pump),
          );
          if (!j || d.tickets.some((t) => t.command === f.command))
            return "Lệnh không hợp lệ hoặc đã có sự cố liên kết.";
          ticket.command = f.command;
          ticket.occurredAt = d.logs.find((e) => e.ref === f.command)?.at;
        } else if (f.alarmId) {
          const alarm = d.alarmEvents?.[station];
          if (!alarm || alarm.clearedAt || alarm.id !== f.alarmId)
            return "Cảnh báo nguồn đã thay đổi. Mở lại chi tiết.";
          delete alarm.recoverAt;
          ticket.alarmId = alarm.id;
          ticket.alarmSource = captureAlarm(alarm);
          ticket.occurredAt = alarm.occurredAt;
          ticket.device = alarm.device;
        }
        d.tickets.unshift(ticket);
      }
      if (["update", "finish"].includes(a) && !f.result?.trim())
        return "Cần nhập kết quả.";
      if (a === "receive" && f.handover && f.handover !== x.shiftId)
        return "Phiếu bàn giao đã thay đổi.";
      if (a === "handover") {
        if (s.recipient && !s.accepted) return "Đã có phiếu đang chờ nhận.";
        d.handoverSeq =
          Math.max(
            d.handoverSeq || 0,
            108 + d.received.length,
            ...(d.handoverHistory ?? []).map(r => Number(r.id.slice(3))),
            ...d.logs
              .filter((e) => /^SH-\d+$/.test(e.ref))
              .map((e) => Number(e.ref.slice(3))),
          ) + 1;
        x.shiftId = "SH-" + d.handoverSeq;
        x.shiftTime = String(now);
      }
      const error = s.apply(p, a, to, f);
      if (error) return error;
      if (["create", "assign", "update", "finish"].includes(a)) {
        const ticket = a === "create" ? d.tickets[0] : this.selected(p);
        ticket.revision = (ticket.revision || 0) + 1;
        ticket.assignee = s.assignee;
        ticket.status = statuses[s.incident];
        ticket.worker = x.caseWorker || "";
        ticket.lead = x.caseLead || "";
        ticket.result = x.caseResult || "";
        ref = ticket.id;
        station = ticket.station;
        result = ticket.status;
        const source = d.alarmEvents?.[station];
        if (
          a === "finish" &&
          ticket.verifiedBy &&
          source &&
          !source.clearedAt &&
          ticket.alarmId === source.id &&
          !d.tickets.some(
            (other) =>
              other.alarmId === source.id && other.status !== statuses.done,
          )
        ) {
          source.recoverAt = this.demoMode ? now : now + 10000;
        }
        detail = a === "assign" ? ticket.worker : ticket.result || ticket.description;
        if (a === "create" && (ticket.alarmId || ticket.command))
          detail +=
            " · " + (ticket.alarmId || ticket.command) + " · " + ticket.device;
      }
      if (a === "receive") {
        ref = x.shiftId;
        d.onShift = p.name;
        d.handoverHistory = d.handoverHistory?.filter(r => r.id !== ref);
        d.received.unshift({
          id: ref,
          senderId: s.sender,
          recipientId: p.user,
          sender: x.shiftFrom,
          recipient: p.name,
          note: x.shiftNote,
          at: now,
          ...this.handoverContents(),
        });
      }
      if (a === "handover") {
        ref = x.shiftId;
        detail = x.shiftFrom + " → " + x.shiftTo;
        (d.handoverHistory ??= []).unshift({
          id: ref, senderId: s.sender, recipientId: s.recipient,
          sender: x.shiftFrom, recipient: x.shiftTo, note: x.shiftNote,
          at: now, pending: true, ...this.handoverContents(),
        });
      }
      this.log({
        at: now,
        actor: p.name,
        station,
        action: titles[a],
        ref,
        result,
        detail,
      });
      return undefined;
    });
    if (!error && this.demoMode && a === "finish") this.tick();
    if (!error && changed)
      this.workFocus.set(p, { ...focus, [changed.kind]: changed.id });
    if (!error && ["assign", "update", "finish"].includes(a))
      this.focus.set(p, this.selected(p).id);
    if (!error && (a === "create" || (a === "conclude" && f.repair === "yes")))
      this.focus.set(p, this.data.active);
    if (!error && (a === "confirm" || a === "restart") && this.path)
      setTimeout(() => this.tick(), 2500).unref();
    return error;
  }
}
let local: Ledger | undefined;
export function localLedger() {
  if (local) return local;
  local = new Ledger(
    process.env.VERCEL ||
      process.env.C2_TEST === "1" ||
      process.env.VITEST ||
      process.argv.includes("build")
      ? ""
      : resolve(process.env.C2_DATA_DIR || ".c2", "operations.json"),
  );
  if (process.env.C2_SIMULATION)
    local.enableSimulation(process.env.C2_SIMULATION);
  return local;
}
