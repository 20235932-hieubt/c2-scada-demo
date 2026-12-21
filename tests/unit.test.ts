import { test, expect } from "vitest";
import { csv, login, matchLog } from "../src/service";
import { tracks } from "../src/model";
test("authentication fixture", () => {
  expect(login.safeParse({ user: "cuong", password: "demo" }).success).toBe(
    true,
  );
  expect(login.safeParse({ user: "cuong", password: "" }).success).toBe(false);
});
test("spreadsheet escaping", () =>
  expect(csv([["=1", 'a"b']])).toEqual('\ufeff"\'=1","a""b"'));
test("station filter", () =>
  expect(matchLog(["12", "An", "03"], { "16Trạm": "Trạm 04" })).toBe(false));
test("shared grid boundaries", () => {
  const items = [
    { x: 32, y: 0, w: 608, h: 256, style: 0 },
    { x: 656, y: 0, w: 608, h: 256, style: 0 },
  ];
  expect(tracks(items, "x", 1920).template).toBe("32px 608px 16px 608px 656px");
});

import { Shift } from "../server/shift";
import { visible, destination, entryRoute } from "../src/workflow";
test("station home starts each workspace at pump stations and preserves active navigation",()=>{
  for(const mode of ["combined","workspace"] as const) {
    for(const route of [0,14,15,23,26,30,31,50,77,87,88]) {
      expect(entryRoute(mode,route,false)).toBe(1);
      if(route) expect(entryRoute(mode,route,true)).toBe(route);
    }
  }
  expect(entryRoute("monitor",7,false)).toBe(7);
  expect(entryRoute("monitor",0,false)).toBe(1);
});
test("station home is visible across roles with outstanding work",()=>{
  const inbox={...new Shift().inbox(owner),assigned:true,request:"waiting" as const,shift:"incoming" as const};
  for(const role of ["operator","lead","maintenance","engineer","manager"] as const)
    expect(visible(role,inbox,entryRoute("combined",14,false))).toBe(true);
});
import type { Profile, Role } from "../src/access";
function actor(user: string, role: Role): Profile {
  return { user, role, name: user, expires: Date.now() + 10000 };
}
const owner = actor("cuong", "operator"),
  other = actor("van", "operator"),
  lead = actor("thanh", "lead"),
  deputy = actor("ha", "lead");
test("only the chosen supervisor receives a request and the requester receives the decision", () => {
  const s = new Shift();
  s.apply(owner, "request", "ha", { reason: "kiểm tra" });
  expect(visible("lead", s.inbox(lead), 14)).toBe(false);
  expect(s.apply(lead, "approve", "", {})).toBeTruthy();
  expect(destination("lead", s.inbox(deputy), 13)).toBe(14);
  expect(s.inbox(deputy).fields.reqReason).toBe("kiểm tra");
  s.apply(deputy, "approve", "", {});
  expect(destination("operator", s.inbox(owner), 13)).toBe(15);
  expect(visible("operator", s.inbox(other), 15)).toBe(false);
});
test("review has separate author, engineer and lead views", () => {
  const s = new Shift(),
    engineer = actor("bao", "engineer");
  s.apply(owner, "review", "", { reason: "kiểm tra" });
  expect(destination("engineer", s.inbox(engineer), 29)).toBe(30);
  expect(s.apply(lead, "conclude", "", {})).toBeTruthy();
  s.apply(engineer, "inspect", "ha", { evidence: "mẫu" });
  expect(s.inbox(deputy).fields.revEvidence).toBe("mẫu");
  expect(visible("lead", s.inbox(lead), 31)).toBe(false);
  s.apply(deputy, "conclude", "", { reply: "đã xem" });
  expect(visible("operator", s.inbox(other), 32)).toBe(false);
  expect(s.inbox(owner).fields.revReply).toBe("đã xem");
});
test("sender cannot receive and recipient cannot accept twice", () => {
  const s = new Shift();
  s.apply(owner, "handover", "van", { note: "ca 1" });
  expect(visible("operator", s.inbox(owner), 23)).toBe(false);
  expect(s.inbox(other).fields.shiftNote).toBe("ca 1");
  expect(s.apply(other, "receive", "", {})).toBeUndefined();
  expect(s.apply(other, "receive", "", {})).toBeTruthy();
  expect(s.inbox(owner).shift).toBe("delivered");
});

import { Ledger } from "../server/store/ledger";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { report, scope } from "../src/analytics";
import { today } from "../src/records";
test.each(["confirmed", "rejected", "timeout"])(
  "recover pending PLC simulation after restart (%s)",
  (mode) => {
    const dir = mkdtempSync(join(tmpdir(), "c2-demo-"));
    try {
      const file = join(dir, "operations.json");
      const a = new Ledger(file);
      expect(
        a.apply(owner, "request", "ha", {
          station: "02",
          pump: "02",
          reason: "test",
        }),
      ).toBeUndefined();
      expect(a.apply(lead, "approve", "", {})).toBeTruthy();
      expect(a.apply(deputy, "approve", "", {})).toBeUndefined();
      expect(a.apply(owner, "confirm", "", {}, mode)).toBeUndefined();
      expect(a.apply(owner, "confirm", "", {}, mode)).toBeTruthy();
      const b = new Ledger(file);
      b.tick(Date.now() + 4000);
      const c = new Ledger(file);
      expect(c.data.response).toBe(mode);
      expect(c.data.logs).toHaveLength(4);
      expect(c.data.stopped).toEqual(mode === "confirmed" ? ["02-02"] : []);
      expect(c.apply(owner, "request", "ha", { station: "04" })).toBeTruthy();
      if (mode === "confirmed") {
        expect(
          c.apply(owner, "restart", "", { station: "02", pump: "02" }),
        ).toBeUndefined();
        expect(
          c.apply(owner, "restart", "", { station: "02", pump: "02" }),
        ).toBeTruthy();
        c.tick(Date.now() + 4000);
        expect(new Ledger(file).data.stopped).toEqual([]);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
test("ACK is unique and changes statistics only within scope", () => {
  const a = new Ledger("");
  expect(a.apply(owner, "ack", "", { station: "05" })).toBeUndefined();
  expect(a.apply(other, "ack", "", { station: "05" })).toBeTruthy();
  expect(a.data.logs.length).toBe(1);
  expect(report(a.data, { "26Trạm": "Trạm 05", "26Từ ngày": today(a.data.alarmEvents!["05"].occurredAt) })[1][2]).toBe("100,0%");
  expect(report(a.data, { "26Trạm": "Trạm 03" })[1][2]).toBe("0,0%");
  expect(
    report(a.data, { "26Từ ngày": today(Date.now() + 86400000) })[1][2],
  ).toBe("—");
  expect(scope({ "26Trạm": "Trạm 05" }).key).not.toBe(scope({}).key);
});
test("handover keeps a snapshot when status changes", () => {
  const a = new Ledger("");
  a.apply(owner, "handover", "van", { note: "theo dõi" });
  a.apply(other, "receive", "", {});
  const original = structuredClone(a.data.received[0]);
  expect(original.note).toBe("theo dõi");
  a.apply(lead, "assign", "lan", {});
  a.apply(lead, "finish", "", {
    resolution: "resolved",

    result: "done",
  });
  expect(a.data.received[0]).toEqual(original);
});

test("multiple cases have independent assignment, selection and revision", () => {
  const a = new Ledger("");
  a.apply(lead, "assign", "lan", { ticket: "INC-103" });
  a.apply(owner, "create", "", { description: "mới", station: "05" });
  expect(a.inbox(lead).shared.active).toBe("INC-103");
  expect(a.inbox({ ...lead }).shared.active).toBe("INC-104");
  expect(
    a.apply(lead, "selectTicket", "", { ticket: "INC-104" }),
  ).toBeUndefined();
  expect(a.inbox(lead).shared.active).toBe("INC-104");
  a.apply(deputy, "selectTicket", "", { ticket: "INC-103" });
  expect(a.inbox(lead).shared.active).toBe("INC-104");
  expect(
    a.apply(deputy, "finish", "", {
      resolution: "resolved",

      ticket: "INC-103",
      revision: "0",
      result: "cũ",
    }),
  ).toBeTruthy();
  expect(
    a.apply(deputy, "finish", "", {
      resolution: "resolved",

      ticket: "INC-103",
      revision: "1",
      result: "không phụ trách",
    }),
  ).toBeTruthy();
  const duty = actor("thanh", "lead");
  a.apply(duty, "selectTicket", "", { ticket: "INC-103" });
  expect(
    a.apply(duty, "finish", "", {
      resolution: "resolved",

      ticket: "INC-103",
      revision: "1",
      result: "đã xử lý",
    }),
  ).toBeUndefined();
  expect(a.inbox(deputy).incident).toBe("done");
  expect(a.inbox(lead).incident).toBe("new");
});

test("independent approvals, per-pump locking, failed commands and linked receipt", () => {
  const a = new Ledger("");
  const first = { station: "03", pump: "02", reason: "Tiếng rung" };
  expect(a.apply(owner, "request", "thanh", first)).toBeUndefined();
  const request = a.inbox(owner).fields.reqId;
  expect(a.apply(other, "request", "ha", first)).toBeTruthy();
  expect(
    a.apply(other, "request", "ha", { ...first, station: "06" }),
  ).toBeUndefined();
  expect(a.inbox(lead).jobs.map((j) => j.id)).toEqual([request]);
  expect(a.inbox(other).fields.reqId).not.toBe(request);
  expect(a.apply(deputy, "approve", "", { request })).toBeTruthy();
  expect(a.apply(lead, "approve", "", { request })).toBeUndefined();
  expect(a.apply(deputy, "approve", "", {})).toBeUndefined();
  expect(a.apply(other, "confirm", "", { request })).toBeTruthy();
  expect(a.apply(owner, "confirm", "", { request }, "timeout")).toBeUndefined();
  expect(a.apply(other, "confirm", "", {}, "confirmed")).toBeUndefined();
  expect(a.overview().pending).toHaveLength(2);
  a.tick(Date.now() + 5000);
  expect(a.inbox(owner).shared.response).toBe("timeout");
  expect(a.inbox(other).shared.response).toBe("confirmed");
  expect(a.overview().unverified).toEqual(["03-02"]);
  expect(a.overview().stopped).toEqual(["06-02"]);
  expect(a.apply(owner, "request", "thanh", first)).toBeTruthy();
  expect(a.apply(owner, "restart", "", first)).toBeTruthy();
  const command = a.inbox(owner).fields.reqCmd;
  expect(
    a.data.logs.filter((l) => l.ref === command && l.detail.includes(request)),
  ).toHaveLength(2);
  expect(
    a.apply(owner, "create", "", {
      ...first,
      description: "Chưa xác minh",
      command,
    }),
  ).toBeUndefined();
  expect(
    a.apply(owner, "handover", "van", { note: "Chờ xác minh" }),
  ).toBeUndefined();
  const recipient = a.inbox(other);
  expect(recipient.shift).toBe("incoming");
  expect(a.data.received).toHaveLength(0);
  expect(a.apply(other, "receive", "", { handover: "SH-999" })).toBeTruthy();
  expect(
    a.apply(other, "receive", "", { handover: recipient.fields.shiftId }),
  ).toBeUndefined();
  expect(a.data.received[0].open.join(" ")).toContain(command);
  expect(a.data.received[0].open.join(" ")).toContain(request);
  expect(a.inbox(lead).shared.received).toEqual([]);
});
test("independent review of water level and pump pressure returns to the right operator", () => {
  const a = new Ledger(""),
    engineer = actor("bao", "engineer");
  for (const [p, station] of [
    [owner, "05"],
    [other, "03"],
  ] as const)
    expect(
      a.apply(p, "review", "", { station, reason: station }),
    ).toBeUndefined();
  const review = a.inbox(owner).fields.revId;
  expect(a.inbox(engineer).jobs).toHaveLength(2);
  expect(a.apply(other, "selectWork", "", { id: review })).toBeTruthy();
  expect(a.apply(engineer, "selectWork", "", { id: review })).toBeUndefined();
  expect(a.inbox(engineer).fields.revReason).toBe("05");
  expect(
    a.apply(engineer, "inspect", "ha", {
      review,
      evidence: "Thiếu dữ liệu",
      conclusion: "Chưa đủ bằng chứng",
      proposal: "repair",
    }),
  ).toBeUndefined();
  expect(a.inbox(engineer).fields.revStation).toBe("03");
  expect(a.inbox(lead).review).toBe("none");
  expect(a.inbox(deputy).fields.revProposal).toBe("repair");
  expect(
    a.apply(deputy, "conclude", "", { review, reply: "Kiểm tra tại chỗ" }),
  ).toBeUndefined();
  expect(a.inbox(owner).fields.revReply).toBe("Kiểm tra tại chỗ");
  expect(a.inbox(other).review).toBe("sent");
  expect(a.inbox(other).fields.revReply).toBe("");
  expect(a.inbox(other).shared.logs.find((l) => l.ref === review)?.detail).toBe(
    "",
  );
  expect(a.data.ack).toEqual({});
  expect(a.inbox(owner).shared.openReviews).toEqual(["03"]);
});
test("role restrictions and scoped technician assignment survive unrelated new cases", () => {
  const a = new Ledger(""),
    lan = actor("lan", "maintenance"),
    minh = actor("minh", "maintenance"),
    manager = actor("dung", "manager");
  expect(a.apply(manager, "ack", "", { station: "05" })).toBeTruthy();
  expect(a.apply(lead, "ack", "", { station: "05" })).toBeTruthy();
  expect(a.apply(lead, "assign", "lan", {})).toBeUndefined();
  expect(
    a.apply(owner, "create", "", { description: "Sự cố 06", station: "06" }),
  ).toBeUndefined();
  expect(a.inbox(lan).shared.active).toBe("INC-103");
  expect(a.inbox(minh).shared.tickets).toEqual([]);
  expect(a.apply(minh, "selectTicket", "", { ticket: "INC-103" })).toBeTruthy();
  expect(
    a.apply(lan, "finish", "", {
      resolution: "resolved",

      result: "xong",
    }),
  ).toBeTruthy();
  expect(a.apply(lan, "update", "", { result: "Đã kiểm tra" })).toBeUndefined();
  expect(a.inbox(lan).incident).toBe("saved");
  expect(a.apply(manager, "assign", "minh", {})).toBeTruthy();
  expect(report(a.data, {})[1].slice(1)).toEqual(["—", "0,0%", "—"]);
});

test("handover withdrawal invalidates the old receipt and keeps open items", () => {
  const l = new Ledger("");
  expect(l.apply(owner, "handover", "van", {})).toBeUndefined();
  const id = l.inbox(other).fields.shiftId;
  expect(l.apply(other, "withdraw", "", { handover: id })).toBeTruthy();
  expect(l.apply(owner, "withdraw", "", { handover: id })).toBeUndefined();
  expect(l.inbox(other).shift).toBe("none");
  expect(l.apply(owner, "handover", "van", {})).toBeUndefined();
  expect(l.inbox(other).fields.shiftId).not.toBe(id);
  expect(l.apply(other, "receive", "", { handover: id })).toBeTruthy();
  expect(l.data.tickets).toHaveLength(2);
});
test("new duty requires acceptance and preserves named decisions and old assignee history", () => {
  const l = new Ledger("");
  l.apply(owner, "request", "thanh", { reason: "kiểm tra", station: "03" });
  l.apply(lead, "assign", "lan", {});
  expect(
    l.apply(deputy, "offerDuty", "thanh", { dutyRevision: "0" }),
  ).toBeTruthy();
  expect(
    l.apply(lead, "offerDuty", "ha", { dutyRevision: "0" }),
  ).toBeUndefined();
  expect(l.inbox(deputy).canSupervise).toBe(false);
  expect(
    l.apply(deputy, "acceptDuty", "", { dutyRevision: "1" }),
  ).toBeUndefined();
  expect(l.apply(deputy, "approve", "", {})).toBeTruthy();
  expect(l.apply(lead, "approve", "", {})).toBeUndefined();
  expect(
    l.apply(lead, "finish", "", {
      resolution: "resolved",

      result: "Cũ",
    }),
  ).toBeTruthy();
  expect(
    l.apply(deputy, "reassign", "minh", {
      ticket: "INC-103",
      revision: "1",
      note: "Đổi ca",
    }),
  ).toBeTruthy();
  expect(
    l.apply(deputy, "reassign", "minh", {
      ticket: "INC-103",
      revision: "2",
      note: "Đổi ca",
    }),
  ).toBeUndefined();
  expect(l.inbox(actor("lan", "maintenance")).shared.tickets).toEqual([]);
  expect(l.inbox(actor("minh", "maintenance")).assigned).toBe(true);
  expect(
    l.apply(other, "create", "", { description: "Báo mới", station: "06" }),
  ).toBeUndefined();
  expect(l.data.tickets[0].supervisor).toBe("ha");
});
test("a supervisor can turn an engineer repair proposal into exactly one linked ticket", () => {
  const l = new Ledger(""),
    engineer = actor("bao", "engineer");
  const event = l.data.alarmEvents!["05"];
  event.reading = "2,91 m";
  const source = {id:event.id, device:event.device, station:"05", name:"Mực nước cao",
    occurredAt:event.occurredAt, reading:"2,91 m"};
  expect(l.apply(owner, "review", "", {station:"05", alarmId:"old",reason:"Kiểm tra"})).toBeTruthy();
  l.apply(owner, "review", "", { station: "05", alarmId:event.id, reason: "Kiểm tra" });
  l.data.alarmEvents!["05"] = {...event, id:"next", reading:"3,1 m"};
  expect(l.inbox(engineer).jobs?.find(j=>j.kind==="review")?.reviewDetail?.alarmSource).toEqual(source);
  l.apply(engineer, "inspect", "ha", {
    evidence: "Bất thường",
    proposal: "repair",
    conclusion: "Kiểm tra đầu đo",
  });
  const review = l.inbox(deputy).fields.revId;
  const fields = { review, reply: "Đã tiếp nhận", repair: "yes" };
  expect(l.apply(lead, "conclude", "", fields)).toBeTruthy();
  expect(l.apply(deputy, "conclude", "", fields)).toBeUndefined();
  expect(l.apply(deputy, "conclude", "", fields)).toBeTruthy();
  expect(l.inbox(owner).fields.revTicket).toBe("INC-104");
  expect(l.data.tickets.filter((t) => t.review === review)).toHaveLength(1);
  expect(l.data.tickets[0].supervisor).toBe("ha");
  expect(l.data.tickets[0].description).toContain("Bất thường");
  expect(l.data.tickets[0].alarmSource).toEqual(source);
  expect(l.data.tickets[0].occurredAt).toBe(source.occurredAt);
  expect(l.inbox(owner).jobs?.find(j=>j.id===review)?.reviewDetail?.alarmSource).toEqual(source);
  expect(l.inbox(deputy).shared.leadView?.reviews.find(r=>r.id===review)?.alarmSource).toEqual(source);
});
test("timeout cannot be closed prematurely, unavailable readings keep lock, verification persists", () => {
  const dir = mkdtempSync(join(tmpdir(), "c2-readback-")),
    file = join(dir, "operations.json");
  const before = process.env.VITE_MOCK_READBACK;
  try {
    const l = new Ledger(file);
    l.apply(owner, "request", "thanh", {
      station: "03",
      pump: "02",
      reason: "Kiểm tra",
    });
    l.apply(lead, "approve", "", {});
    l.apply(owner, "confirm", "", {}, "timeout");
    l.tick(Date.now() + 3000);
    const command = l.inbox(owner).fields.reqCmd;
    l.apply(owner, "create", "", {
      station: "03",
      pump: "02",
      description: "Mất phản hồi",
      command,
    });
    l.apply(lead, "selectTicket", "", { ticket: "INC-104" });
    l.apply(lead, "assign", "lan", {});
    expect(
      l.apply(lead, "finish", "", {
        resolution: "resolved",

        result: "Chưa có dữ liệu",
      }),
    ).toBeTruthy();
    expect(l.apply(lead, "verify", "", { command })).toBeTruthy();
    l.apply(actor("lan", "maintenance"), "update", "", {
      result: "Đã kiểm tra",
    });
    process.env.VITE_MOCK_READBACK = "unavailable";
    expect(l.apply(lead, "verify", "", { command })).toBeTruthy();
    expect(l.overview().unverified).toContain("03-02");
    process.env.VITE_MOCK_READBACK = "stopped";
    expect(l.apply(deputy, "verify", "", { command })).toBeTruthy();
    expect(l.apply(owner, "verify", "", { command })).toBeTruthy();
    expect(l.apply(lead, "verify", "", { command })).toBeUndefined();
    expect(l.apply(lead, "verify", "", { command })).toBeTruthy();
    expect(
      l.apply(lead, "finish", "", {
        resolution: "resolved",

        result: "Đã đối soát",
      }),
    ).toBeUndefined();
    const reloaded = new Ledger(file);
    expect(reloaded.overview().stopped).toEqual(["03-02"]);
    expect(reloaded.overview().unverified).toEqual([]);
    expect(reloaded.inbox(owner).shared.response).toBe("timeout");
    expect(reloaded.inbox(owner).shared.outstanding).toEqual([]);
    expect(report(reloaded.data, {})[6][2]).toBe("0");
  } finally {
    if (before === undefined) delete process.env.VITE_MOCK_READBACK;
    else process.env.VITE_MOCK_READBACK = before;
    rmSync(dir, { recursive: true, force: true });
  }
});
test("quality events and verified comparison are scoped to one date range, station and shift", () => {
  const l = new Ledger(""),
    manager = actor("dung", "manager"),
    filter = { "26Trạm": "Trạm 03" };
  const key = scope(filter).key;
  for (const category of [
    "Lỗi thao tác",
    "Cảnh báo bị bỏ sót",
    "Cảnh báo tạm gác",
  ]) {
    const f = { station: "03", category, note: "Biên bản 22" };
    expect(l.apply(owner, "quality", "", f)).toBeTruthy();
    expect(l.apply(lead, "quality", "", f)).toBeUndefined();
    expect(l.apply(lead, "quality", "", f)).toBeTruthy();
  }
  const fields = {
    key,
    source: "Biên bản đối chiếu",
    previous: "0",
    v0: "98,5",
    v1: "32",
    v2: "4",
    v3: "0",
    v4: "1",
    v5: "2",
  };
  expect(l.apply(lead, "baseline", "", fields)).toBeTruthy();
  expect(
    l.apply(manager, "baseline", "", { ...fields, v0: "101" }),
  ).toBeTruthy();
  expect(l.apply(manager, "baseline", "", fields)).toBeUndefined();
  expect(l.apply(manager, "baseline", "", fields)).toBeTruthy();
  expect(
    report(l.data, filter)
      .slice(3, 6)
      .map((r) => r[3]),
  ).toEqual(["-3", "+1", "0"]);
  expect(report(l.data, { "26Trạm": "Trạm 05" })[3].slice(1)).toEqual([
    "—",
    "0",
    "—",
  ]);
});

import { demoShift } from "../server/store/demo";
test("demo preserves role-specific queues after JSON storage", () => {
  const l = Ledger.restore(JSON.parse(JSON.stringify(demoShift().ledger)));
  expect(
    l.inbox(actor("lan", "maintenance")).shared.tickets.map((t) => t.id),
  ).toEqual(["INC-103"]);
  expect(
    l.inbox(actor("minh", "maintenance")).shared.tickets.map((t) => t.id),
  ).toEqual(["INC-105", "INC-104"]);
  const first = l.inbox(actor("thanh", "lead")).jobs;
  const second = l.inbox(actor("ha", "lead")).jobs;
  expect(first).toHaveLength(1);
  expect(second).toHaveLength(1);
  expect(first[0].id).not.toBe(second[0].id);
  expect(l.inbox(actor("bao", "engineer")).jobs).toHaveLength(1);
});

test.each(["confirmed", "rejected", "timeout"])(
  "restart waits for PLC %s",
  (mode) => {
    const l = new Ledger("");
    l.data.stopped.push("03-02");
    const fields = { station: "03", pump: "02" };
    expect(l.apply(owner, "restart", "", fields, mode)).toBeUndefined();
    expect(l.inbox(owner).shared?.response).toBe("pending");
    expect(l.apply(other, "restart", "", fields)).toBeTruthy();
    const restored = Ledger.restore(JSON.parse(JSON.stringify(l.snapshot())));
    restored.tick(Date.now() + 3000);
    expect(restored.inbox(owner).shared?.response).toBe(mode);
    expect(restored.data.stopped.includes("03-02")).toBe(mode !== "confirmed");
    if (mode === "timeout") expect(restored.data.unverified).toContain("03-02");
  },
);
test("incomplete evidence keeps review open and case needs confirmation", () => {
  const l = new Ledger("");
  l.apply(lead, "assign", "lan", {});
  expect(
    l.apply(lead, "finish", "", { result: "Chưa nhận phản hồi" }),
  ).toBeTruthy();
  const ticket = l.inbox(lead).shared.active;
  const before = l.data.tickets.find(t=>t.id===ticket)!;
  const revision = String(before.revision || 0);
  expect(l.apply(lead,"escalate","",{ticket,revision})).toBeUndefined();
  const after = l.data.tickets.find(t=>t.id===ticket)!;
  expect(after.assignee).toBe(before.assignee);
  expect(after.status).toBe(before.status);
  expect(after.followUp).toContain("Đã chuyển cấp");
  expect(l.apply(lead,"escalate","",{ticket,revision:String(after.revision)})).toBeTruthy();
  expect(l.data.logs.filter(e=>e.ref===ticket && e.action==="Chuyển cấp")).toHaveLength(1);
  l.apply(owner, "review", "", { station: "05", reason: "Test" });
  const review = l.inbox(owner).fields.revId;
  l.apply(actor("bao", "engineer"), "inspect", "thanh", {
    review,
    evidence: "test",
    conclusion: "test",
  });
  expect(
    l.apply(lead, "conclude", "", {
      review,
      decision: "more",
      reply: "Bổ sung",
    }),
  ).toBeUndefined();
  expect(l.inbox(owner).shared?.openReviews).toContain("05");
  expect(l.inbox(actor("bao", "engineer")).review).toBe("sent");
});

test("a linked alarm stays active until every linked incident is verified", () => {
  const l = new Ledger(""),
    event = l.data.alarmEvents!["03"];
  expect(l.apply(owner, "ack", "", { station: "03" })).toBeUndefined();
  expect(
    l.apply(owner, "create", "", {
      station: "03",
      description: "old",
      alarmId: "stale",
    }),
  ).toBeTruthy();
  expect(
    l.apply(owner, "create", "", {
      station: "03",
      description: "rising",
      alarmId: event.id,
    }),
  ).toBeUndefined();
  expect(l.data.tickets[0]).toMatchObject({
    alarmId: event.id,
    occurredAt: event.occurredAt,
    device: event.device,
    alarmSource: { id:event.id, reading:"6,2 bar", name:"Áp suất cao", occurredAt:event.occurredAt },
  });
  for (const ticket of ["INC-103", "INC-104"]) {
    expect(l.apply(lead, "selectTicket", "", { ticket })).toBeUndefined();
    expect(l.apply(lead, "assign", "lan", { ticket })).toBeUndefined();
    expect(l.data.alarmEvents!["03"].clearedAt).toBeUndefined();
    expect(
      l.apply(lead, "finish", "", {
        ticket,
        result: "ok",
        resolution: "resolved",

      }),
    ).toBeUndefined();
  }
  const due = l.data.alarmEvents!["03"].recoverAt!;
  expect(due).toBeGreaterThan(0);
  l.tick(due - 1);
  expect(l.data.alarmEvents!["03"].clearedAt).toBeUndefined();
  l.tick(due);
  l.tick(due);
  expect(l.data.alarmEvents!["03"].clearedAt).toBe(due);
  expect(
    l.data.logs.filter((e) => e.ref === event.id).map((e) => e.action),
  ).toEqual(["Tín hiệu mô phỏng trở lại bình thường", "Tiếp nhận cảnh báo"]);
  expect(l.data.alarmEvents!["05"].clearedAt).toBeUndefined();
  expect(
    l.apply(owner, "create", "", {
      station: "03",
      description: "retry",
      alarmId: event.id,
    }),
  ).toBeTruthy();
});
test("stale duty versions cannot reroute incidents or approvals", () => {
  const l = new Ledger("");
  l.apply(lead, "offerDuty", "ha", { dutyRevision: "0" });
  l.apply(deputy, "acceptDuty", "", { dutyRevision: "1" });
  expect(
    l.apply(owner, "request", "thanh", {
      station: "03",
      pump: "01",
      reason: "check",
      dutyRevision: "0",
    }),
  ).toBeTruthy();
  expect(
    l.apply(owner, "create", "", {
      station: "04",
      description: "PLC",
      dutyRevision: "0",
    }),
  ).toBeTruthy();
  expect(
    l.apply(owner, "create", "", {
      station: "04",
      description: "PLC",
      dutyRevision: "2",
    }),
  ).toBeUndefined();
  expect(l.data.tickets[0].supervisor).toBe("ha");
  expect(l.apply(owner, "escalate", "", {})).toBeTruthy();
});
test("scenario permissions, multiple runs and isolated rollback", () => {
  const env = { ...process.env };
  try {
    process.env.C2_TEST = "1";
    process.env.C2_SIMULATION = "lab";
    const l = new Ledger("");
    l.enableSimulation("lab");
    const version = l.data.version;
    for (const scenario of ["03", "04", "05", "timeout", "rejected", "pair"]) {
      const fields = { scenario, code: "lab" };
      expect(l.simulate(owner, fields)).toBeTruthy();
      expect(l.simulate(deputy, fields)).toBeTruthy();
      expect(l.simulate(lead, fields)).toBeUndefined();
      const run = l.inbox(lead).shared.simulation!.run!;
      expect(
        l.simulate(lead, { scenario: "restore", code: "other", run }),
      ).toBeTruthy();
      expect(
        l.simulate(lead, { scenario: "restore", code: "lab", run }),
      ).toBeUndefined();
      expect(l.data.tickets).toHaveLength(2);
    }
    expect(l.data.version).toBeGreaterThan(version);
  } finally {
    for (const k of ["C2_TEST", "C2_SIMULATION"])
      if (env[k] === undefined) delete process.env[k];
      else process.env[k] = env[k];
  }
});

test("fixed demo keeps one alarm per type and never spawns on a timer", () => {
  const l = Ledger.restore(demoShift().ledger);
  l.enableFixedDemo();
  const start = Date.now();
  const before = structuredClone(l.data);
  const events = l.data.alarmEvents!;
  expect(Object.keys(events).sort()).toEqual(["03", "04", "05"]);
  expect(events["03"].device).toBe("Bơm 02");
  expect(events["04"].device).toBe("PLC trạm");
  expect(events["05"].device).toBe("Cảm biến mức");
  for (const elapsed of [0, 19999, 20000, 20000, 40000, 60000, 86400000])
    l.tick(start + elapsed);
  expect(l.data).toEqual(before);
});

test("old random demo is converted once without resetting tickets or receipts", () => {
  const l = new Ledger("");
  const now = Date.now();
  const events = l.data.alarmEvents!;
  Object.assign(l.data, { nextAlarmAt: now + 20000 });
  events["01"] = { id: "old-01", station: "01", device: "Bơm 02", occurredAt: now - 5000 };
  events["06"] = { id: "old-06", station: "06", device: "Bơm 02", occurredAt: now - 4000 };
  l.data.ack["01"] = { by: "Vân", at: now - 1000 };
  l.data.ack["03"] = { by: "Cường", at: now - 1000 };
  const old = events["04"].id;
  events["04"].clearedAt = now - 2000;
  const tickets = structuredClone(l.data.tickets);
  const critical = structuredClone(events["03"]);
  l.enableFixedDemo();
  expect(l.data).not.toHaveProperty("nextAlarmAt");
  expect(Object.keys(events).sort()).toEqual(["03", "04", "05"]);
  expect(events["03"]).toEqual(critical);
  expect(events["04"].id).not.toBe(old);
  expect(events["04"].clearedAt).toBeUndefined();
  expect(l.data.ack).toEqual({ "03": { by: "Cường", at: now - 1000 } });
  expect(l.data.alarmHistory).toHaveLength(3);
  expect(l.data.alarmHistory?.find(e => e.id === "old-01")?.acknowledgedAt).toBe(now - 1000);
  expect(l.data.tickets).toEqual(tickets);
  events["04"].recoverAt = now + 10000;
  l.tick(now + 9999);
  expect(l.data.alarmEvents!["04"].clearedAt).toBeUndefined();
  l.tick(now + 10000);
  const snapshot = JSON.parse(JSON.stringify(l.snapshot()));
  const restored = Ledger.restore(structuredClone(snapshot));
  restored.enableFixedDemo();
  restored.tick(now + 86400000);
  expect(restored.data.alarmEvents!["04"].clearedAt).toBe(now + 10000);
  expect(restored.data).toEqual(snapshot.data);
});

test("request workspace separates the read-only queue from detail controls", async ()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const shared=new Ledger("").inbox(owner).shared;
  for (const id of [13,14,15,50,51,52,53,54,86,87,88]) {
    const template=await load(id>=87?13:id);
    const nodes=flatten(project(template,id,{deviceStation:"03",devicePump:"01"},shared));
    expect(nodes.filter(n=>n.name==="live:requests")).toHaveLength(id===87?1:0);
    if(id>=87) {
      expect(nodes.some(n=>n.name?.includes("Gửi yêu cầu")||n.name==="Thông tin yêu cầu")).toBe(false);
      expect(nodes.some(n=>n.name==="live:requestMissing")).toBe(id===88);
      continue;
    }
    expect(nodes.some(n=>n.name==="live:requestHeading")).toBe(true);
    if(id===86) continue;
    expect(nodes.find(n=>n.x===774 && n.w===1106)?.y).toBe(296);
    expect(nodes.find(n=>n.name?.startsWith("Tiến trình /"))?.y).toBe(154);
    expect(nodes.some(n=>n.text?.includes("REQ-098"))).toBe(false);
  }
  const archived=flatten(project(await load(15),15,{archivedRequest:"yes",deviceStation:"03",devicePump:"01"},shared));
  expect(archived.some(n=>n.name==="live:followRequest")).toBe(true);
  expect(archived.some(n=>n.name?.startsWith("→34"))).toBe(false);
});

test("request workspace shows both roles the same status and changes whose turn it is",async()=>{
  const {requestState,RequestList,RequestInfo,FollowRequest}=await import("../src/RequestWorkspace");
  const {createElement}=await import("react");
  const {renderToStaticMarkup}=await import("react-dom/server");
  const a=new Ledger("");
  expect(a.apply(owner,"request","thanh",{station:"03",pump:"02",reason:"Tiếng rung"})).toBeUndefined();
  const job=a.inbox(owner).jobs[0], assigned=a.inbox(lead).jobs[0];
  expect(requestState(job,false).label).toBe(requestState(assigned,true).label);
  expect(requestState(job,false).group).toBe("waiting");
  expect(requestState(assigned,true).group).toBe("mine");
  const html=renderToStaticMarkup(createElement(RequestList,{rows:[assigned],lead:true,
    view:{group:"all",query:"tieng rung",scroll:0},open:()=>{},create:()=>{}}));
  expect(html).toContain("Tiếng rung");
  expect(html).toContain(assigned.id);
  expect(html).not.toContain("Tạo yêu cầu mới");
  expect(html).not.toContain("Phê duyệt");
  expect(html).not.toContain("Từ chối");
  expect(a.apply(lead,"approve","",{request:job.id})).toBeUndefined();
  const approved=a.inbox(owner).jobs[0], reviewed=a.inbox(lead).shared.decisions[0];
  expect(requestState(approved,false).label).toBe(requestState(reviewed,true).label);
  const common=(job:typeof approved)=>renderToStaticMarkup(createElement(RequestInfo,{job,shared:a.inbox(owner).shared}));
  expect(common(approved)).toBe(common(reviewed));
  expect(common(approved)).toContain("Tiếng rung");
  const readOnly=renderToStaticMarkup(createElement(FollowRequest,{job:reviewed,journal:()=>{}}));
  expect(readOnly).toContain("Chờ vận hành xác nhận");
  expect(readOnly).not.toContain("Xác nhận dừng Bơm");
  expect(requestState(approved,false).group).toBe("mine");
  expect(requestState(reviewed,true).group).toBe("waiting");
});

test("request workspace keeps notes and approvals attached to the chosen row", ()=>{
  const a=new Ledger("");
  expect(a.apply(owner,"request","thanh",{station:"03",pump:"02",reason:"Tiếng rung"})).toBeUndefined();
  const request=a.inbox(owner).fields.reqId;
  expect(a.apply(other,"request","thanh",{station:"06",pump:"01",reason:"Kiểm tra động cơ"})).toBeUndefined();
  const otherId=a.inbox(other).fields.reqId;
  const list=a.inbox(lead).jobs;
  expect(list.find(j=>j.id===request)?.requestFields?.reqReason).toBe("Tiếng rung");
  expect(list.find(j=>j.id===otherId)?.requestFields?.reqReason).toBe("Kiểm tra động cơ");
  expect(a.apply(lead,"selectWork","",{id:request})).toBeUndefined();
  expect(a.apply(lead,"approve","",{request})).toBeUndefined();
  expect(a.inbox(lead).shared.decisions?.[0].id).toBe(request);
  expect(a.inbox(other).request).toBe("waiting");
  expect(a.inbox(other).jobs.some(j=>j.id===request)).toBe(false);
});

test("incident toolbar stays with the assignee without touching fields or the footer",async()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const shared=new Ledger("").inbox(lead).shared;
  const ticket=shared.tickets[0];
  shared.active=ticket.id;
  for (const id of [17,74,19,75,76]) {
    const source=await load(id);
    ticket.status=[17,74].includes(id)?"Chờ tiếp nhận":"Đang xử lý";
    const render=(supervise:string,caseBlocked="")=>flatten(project(source,id,{supervise,caseBlocked,verify:"yes"},shared));
    const fields=render("yes").find(n=>n.name==="Chi tiết hồ sơ")!.items!;
    const actions=fields.find(n=>n.name==="live:caseControls")!;
    expect(actions.x+actions.w).toBe(1080);
    expect(fields.filter(n=>n!==actions && n.x<actions.x+actions.w && n.x+n.w>actions.x
      && n.y<actions.y+actions.h && n.y+n.h>actions.y)).toHaveLength(0);
    for(const field of fields) expect(field.y+field.h).toBeLessThanOrEqual(700);
    if(id===75) {
      expect(fields.find(n=>n.name==="Xác nhận hoàn thành")?.y).toBe(600);
      expect(fields.find(n=>n.name==="Đối soát PLC mô phỏng")?.y).toBe(600);
    }
    expect(render("").some(n=>n.name==="live:caseControls")).toBe(false);
    expect(render("yes","Trống").some(n=>n.name==="live:caseControls")).toBe(false);
    ticket.status="Đã xử lý";
    expect(render("yes").some(n=>n.name==="live:caseControls")).toBe(false);
  }
});

test("incident workspace separates the queue from the active ticket in each state",async()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const shared=new Ledger("").inbox(lead).shared;
  shared.active=shared.tickets[0].id;
  for (const id of [89,17,19,20,74,75,76,77]) {
    const src=await load(id===89?17:id);
    const nodes=flatten(project(src,id,{},shared));
    expect(nodes.filter(n=>n.name==="live:incidents")).toHaveLength(id===89?1:0);
    expect(nodes.some(n=>n.name==="Hồ sơ sự cố / Bộ lọc")).toBe(false);
    expect(nodes.some(n=>n.name==="Chi tiết hồ sơ")).toBe(id!==89);
    expect(nodes.some(n=>n.name==="live:incidentSteps")).toBe(id!==89);
    expect(nodes.some(n=>n.name==="live:incidentInfo")).toBe(id!==89);
  }
});
test("incident workspace renders only visible rows and preserves selection during search",async()=>{
  const {incidentMatches,emptyIncidentView,incidentGroup,IncidentList,IncidentSteps}=await import("../src/IncidentWorkspace");
  const {renderToStaticMarkup}=await import("react-dom/server");
  const {createElement}=await import("react");
  const shared=new Ledger("").inbox(lead).shared;
  const t={...shared.tickets[0],status:"Chờ tiếp nhận",supervisor:"thanh",description:"Áp suất bất thường"};
  const view={...emptyIncidentView(),query:"ap suat"};
  expect(incidentMatches(t,view)).toBe(true);
  expect(incidentMatches(t,{...view,status:"Đã xử lý"})).toBe(false);
  expect(incidentGroup(t,lead)).toBe("mine");
  expect(incidentGroup(t,other)).toBe("waiting");
  expect(incidentGroup({...t,status:"Đã xử lý"},lead)).toBe("done");
  const html=renderToStaticMarkup(createElement(IncidentList,{tickets:[t],profile:lead,view,open:()=>{throw Error("Auto select")}}));
  expect(html).toContain(t.id);
  expect(html).toContain(t.description);
  expect(html).not.toContain("Cần tôi xử lý");
  expect(html).toContain("Đang theo dõi");
  for (const label of ["Đổi người xử lý","Chuyển cấp","Xác nhận hoàn thành","Tiếp nhận và phân công"]) expect(html).not.toContain(label);
  const steps=renderToStaticMarkup(createElement(IncidentSteps,{ticket:t}));
  expect(steps.match(/<li /g)).toHaveLength(3);
});

test("pump focus follows the signal across all six stations including stopped and disconnected pumps",async()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const {stations,stationSignal}=await import("../src/records");
  const shared=new Ledger("").inbox(owner).shared;
  for(const id of [1,80,2,3,81,82,84]){
    const template=await load(id);
    const code=stations[id];
    shared.stopped=id===84?["03-01"]:[];
    for(const selected of ["01","02","","01"]){
      const signal=selected?"Áp suất Bơm "+selected:"Lưu lượng";
      const values={["signal:"+code]:signal};
      const nodes=flatten(project(template,id,values,shared));
      const pumps=nodes.filter(n=>n.name?.match(/^→[ps]\d \| Bơm 0[12]$/));
      expect(pumps).toHaveLength(4);
      expect(stationSignal(code,values)).toBe(signal);
      expect(nodes.filter(n=>n.name==="Bơm đang chọn")).toHaveLength(selected?1:0);
      for(const pump of pumps){
        const on=!!selected && pump.name!.endsWith(selected);
        if(pump.h===42){
          expect(pump.style).toBe(on?75:73);
          expect(pump.items![0].style).toBe(on?76:74);
        } else {
          expect(pump.items!.some(c=>c.name==="Bơm đang chọn")).toBe(on);
          expect(pump.items!.find(c=>c.text?.startsWith("Bơm "))?.style).toBe(on?66:61);
          if(id===3) expect(pump.items!.some(c=>c.text==="Chưa rõ")).toBe(true);
          if(id===84 && pump.name!.endsWith("01")) expect(pump.items!.some(c=>c.text==="Đã dừng")).toBe(true);
        }
      }
    }
    const original=flatten(template).find(n=>n.items?.some(c=>c.name==="Bơm đang chọn"));
    expect(original?.name).toContain("Bơm 02");
  }
});

test("completion popup has only cancel and confirm and records the result without a source",async()=>{
  const {createElement}=await import("react");
  const {renderToStaticMarkup}=await import("react-dom/server");
  const {ShiftPanel}=await import("../src/ShiftPanel");
  const l=new Ledger("");
  expect(l.apply(lead,"assign","lan",{})).toBeUndefined();
  const inbox=l.inbox(lead);
  const ticket=inbox.shared.active;
  const result="Đã xử lý xong";
  const html=renderToStaticMarkup(createElement(ShiftPanel,{
    panel:"Xác nhận hoàn thành",account:lead,inbox,shared:inbox.shared,data:{},notice:"",
    pendingText:result,save:async()=>false,open:()=>{},openJob:()=>{},jump:()=>{},close:()=>{}
  }));
  expect(html).toContain(ticket);
  expect(html).toContain("Hủy");
  expect(html).toContain(">Xác nhận</button>");
  expect(html.match(/<button/g)).toHaveLength(2);
  expect(html).not.toMatch(/<input|<textarea|<select|Nguồn báo cáo/);
  expect(l.apply(lead,"finish","",{ticket,result})).toBeTruthy();
  expect(l.apply(lead,"finish","",{ticket,result,resolution:"resolved"})).toBeUndefined();
  expect(l.data.tickets.find(t=>t.id===ticket)).toMatchObject({status:"Đã xử lý",verifiedBy:lead.user,result});
  expect(l.data.logs.find(e=>e.ref===ticket && e.result==="Đã xử lý")?.detail).toBe(result);
});

test("SCADA time uses 24-hour Vietnam clocks, leading zeroes and unbounded elapsed hours",async()=>{
  const {clock,duration}=await import("../src/records");
  expect(clock(Date.parse("2026-12-13T17:00:04Z"))).toBe("00:00:04");
  expect(clock(Date.parse("2026-12-13T16:59:59Z"))).toBe("23:59:59");
  expect(clock(Number.NaN)).toBe("—");
  expect(duration(0)).toBe("00:00:00");
  expect(duration(90061)).toBe("25:01:01");
  expect(duration(-62)).toBe("-00:01:02");
});
test("SCADA time keeps alarm seconds and the actual completion interval across midnight",async()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const {titles}=await import("../src/records");
  const l=new Ledger("");
  const shared=l.inbox(lead).shared;
  const ticket=shared.tickets[0];
  ticket.at=Date.parse("2026-12-13T16:59:57Z");
  shared.active=ticket.id;
  ticket.status="Đã xử lý";
  const finish=ticket.at+125000;
  const base={actor:"Thành",ref:ticket.id,station:ticket.station,detail:"",result:""};
  shared.logs=[{...base,action:titles.finish,at:finish},{...base,action:titles.create,at:ticket.at}];
  const scene=flatten(project(await load(20),20,{},shared));
  expect(scene.some(n=>n.text?.endsWith("00:02:05"))).toBe(true);
  expect(scene.some(n=>n.text==="13/12 23:59:57")).toBe(true);
  expect(scene.some(n=>n.text==="14/12 00:02:02")).toBe(true);
  shared.alarmEvents!["03"].occurredAt=Date.parse("2026-12-13T20:02:39Z");
  const station=flatten(project(await load(2),2,{},shared));
  expect(station.some(n=>n.text?.includes("Áp suất cao") && n.text.endsWith("03:02:39"))).toBe(true);
  const {MonitorAlarms} = await import("../src/AlarmWorkspace");
  const {createElement} = await import("react");
  const {renderToStaticMarkup} = await import("react-dom/server");
  expect(station.some(n => n.name === "live:monitorBanner")).toBe(true);
  const html = renderToStaticMarkup(createElement(MonitorAlarms, {
    active: [shared.alarmEvents!["03"]], shared, open: () => {}, banner: true, english: false,
  }));
  expect(html).toContain("<time>03:02:39</time>");
  expect(station.some(n=>n.text==="03:03:09")).toBe(true);
});
test("SCADA time displays seconds on trend ticks and handover receipts",async()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const {Trend}=await import("../src/Trend");
  const {createElement}=await import("react");
  const {renderToStaticMarkup}=await import("react-dom/server");
  const shared=new Ledger("").inbox(owner).shared;
  shared.received=[{id:"SH-108",sender:"A",recipient:"B",open:[],alarms:[],note:"",at:Date.parse("2026-12-13T17:02:59Z")}];
  for(const id of [62,64]) {
    const nodes=flatten(project(await load(id),id,{},shared));
    expect(nodes.some(n=>n.text==="14/12/2026 · 00:02:59")).toBe(true);
  }
  const html=renderToStaticMarkup(createElement(Trend,{style:{},config:{station:"03",range:"30 phút",signal:"Áp suất Bơm 01",compact:true}}));
  expect(html.match(/>\d\d:\d\d:\d\d<\/text>/g)).toHaveLength(5);
});

test("station actions and readings follow the current alarm through recovery", async () => {
  const { load, flatten } = await import("../src/model");
  const { project } = await import("../src/project");
  const { stations, clock } = await import("../src/records");
  for (const id of [1, 80, 2, 84, 3, 81, 82]) {
    const source = await load(id);
    const shared = new Ledger("").data;
    const station = stations[id];
    const event = shared.alarmEvents![station];
    for (const step of ["initial", "received", "waiting", "cleared", "missing"]) {
      if (event) {
        if (step === "received") shared.ack[station] = { by: "Vân", at: Date.now() };
        if (step === "waiting") event.recoverAt = Date.now() + 10000;
        if (step === "cleared") {
          event.clearedAt = event.recoverAt;
          delete event.recoverAt;
          delete shared.ack[station];
        }
        if (step === "missing") delete shared.alarmEvents![station];
      }
      const active = !!event && !event.clearedAt;
      const right = project(source, id, {}, shared).items![1];
      const workspace = flatten(right).find(n => n.name === "02 / Thao tác")!;
      const buttons = workspace.items!.filter(n => n.items?.some(c => c.name === "Nhãn thao tác trạm"));
      expect(buttons).toHaveLength(active ? 4 : 3);
      expect(buttons.every(b => !!b.items![0].text?.trim())).toBe(true);
      expect(buttons[0].x).toBe(40);
      expect(buttons.at(-1)!.x + buttons.at(-1)!.w).toBeCloseTo(926);
      expect(workspace.items!.some(n => n.y > 800 && n.name?.startsWith("Vùng bấm"))).toBe(false);
      const status = flatten(right).find(n => n.name === "Tình trạng tại trạm")!;
      const text = status.items!.map(n => n.text).join(" ");
      if (active) {
        expect(text).toContain(clock(event.occurredAt));
        expect(text).toContain(step === "initial" ? "Chưa nhận" : step === "waiting" ? "Chờ phục hồi" : "Đã nhận");
        expect(buttons[0].items![0].text).toBe("Xem cảnh báo");
      } else {
        expect(status.style).toBe(72);
        expect(text).not.toMatch(/Chưa nhận|Đã nhận|Áp suất cao|Mực nước cao/);
        if (station === "03" || station === "05")
          expect(flatten(right).some(n => n.text === "6,2 bar" || n.text === "2,8 m")).toBe(false);
      }
    }
  }
});

test("overview keeps the alarm strip and list when station 03 recovers", async () => {
  const {load, flatten} = await import("../src/model");
  const {project} = await import("../src/project");
  const {MonitorAlarms} = await import("../src/AlarmWorkspace");
  const {createElement} = await import("react");
  const {renderToStaticMarkup} = await import("react-dom/server");
  const shared = new Ledger("").data;
  const events = shared.alarmEvents!;
  const scene = await load(1);
  for (const next of ["03", "05", "04", ""]) {
    const monitor = flatten(project(scene, 1, {}, shared).items![0]);
    expect(monitor.some(n => /→(review|cases|history|hci) \|/.test(n.name ?? ""))).toBe(false);
    expect(monitor.find(n => n.name === "live:monitor")?.h).toBe(268);
    for (const name of ["live:monitorBanner","live:monitor"])
      expect(monitor.filter(n => n.name === name)).toHaveLength(1);
    const active = ["03","05","04"].map(k => events[k]).filter(e => !e.clearedAt);
    const html = renderToStaticMarkup(createElement(MonitorAlarms, {
      active, shared, open: () => {}, banner: true, english: false,
    }));
    expect(html).toContain(next ? "Xem cảnh báo Trạm " + next : "Không có cảnh báo hiện hành.");
    if (next) events[next].clearedAt = Date.now();
  }
});

test("lead supervision is independent of handover and review action permissions", () => {
  const ledger = new Ledger("");
  const engineer = actor("bao", "engineer");
  const view = (p: Profile) => ledger.inbox(p).shared.leadView!;
  expect(view(lead)).toEqual({ handovers: [], reviews: [] });
  for (const id of [90, 91]) {
    expect(visible("lead", ledger.inbox(lead), id)).toBe(true);
    expect(visible("operator", ledger.inbox(owner), id)).toBe(false);
  }
  expect(view(owner)).toBeUndefined();
  expect(view(engineer)).toBeUndefined();
  expect(ledger.apply(owner, "handover", "van", { note: "Kiểm tra áp suất" })).toBeUndefined();
  expect(view(lead).handovers[0]).toMatchObject({ pending: true, note: "Kiểm tra áp suất" });
  expect(ledger.apply(lead, "receive", "", {})).toBeTruthy();
  expect(ledger.apply(other, "receive", "", {})).toBeUndefined();
  expect(view(deputy).handovers).toHaveLength(1);
  expect(view(lead).handovers[0].pending).toBeUndefined();
  expect(ledger.apply(lead, "handover", "van", { note: "test" })).toBeTruthy();
  expect(ledger.apply(owner, "review", "", { station: "05", reason: "Tín hiệu dao động" })).toBeUndefined();
  const review = view(lead).reviews[0].id;
  expect(view(lead).reviews[0].status).toBe("Chờ kỹ sư");
  expect(ledger.apply(engineer, "inspect", "ha", { review, evidence: "mẫu", conclusion: "kiểm tra" })).toBeUndefined();
  expect(view(lead).reviews[0].status).toBe("Chờ trưởng ca");
  expect(ledger.apply(lead, "selectWork", "", { id: review })).toBeTruthy();
  expect(ledger.apply(lead, "conclude", "", { review, reply: "test" })).toBeTruthy();
  expect(ledger.apply(deputy, "conclude", "", { review, reply: "đã xem" })).toBeUndefined();
  expect(view(lead).reviews[0]).toMatchObject({ status: "Đã phản hồi", reply: "đã xem" });
});

test("only the on-duty demo lead can replay a recovered alarm without replacing active events",()=>{
  const l=Ledger.restore(demoShift().ledger);
  const fields={station:"04",dutyRevision:"0"};
  const previous=l.data.alarmEvents!["04"];
  const ticket="INC-106";
  expect(l.data.tickets.find(t=>t.id===ticket)?.alarmId).toBe(previous.id);
  expect(l.apply(lead,"demoAlarm","",fields)).toBeTruthy();
  l.enableFixedDemo();
  expect(l.apply(lead,"demoAlarm","",fields)).toBeTruthy();
  expect(l.apply(lead,"selectTicket","",{ticket})).toBeUndefined();
  expect(l.apply(lead,"assign","lan",{ticket})).toBeUndefined();
  expect(l.apply(lead,"finish","",{ticket,result:"ok",resolution:"resolved"})).toBeUndefined();
  expect(l.data.alarmEvents!["04"].clearedAt).toBeTruthy();
  expect(l.data.alarmEvents!["03"].clearedAt).toBeUndefined();
  for (const p of [owner,deputy]) expect(l.apply(p,"demoAlarm","",fields)).toBeTruthy();
  expect(l.apply(lead,"demoAlarm","",{...fields,station:"01"})).toBeTruthy();
  expect(l.apply(lead,"demoAlarm","",{...fields,dutyRevision:"9"})).toBeTruthy();
  expect(l.apply(lead,"demoAlarm","",fields)).toBeUndefined();
  expect(l.data.alarmEvents!["04"].id).not.toBe(previous.id);
  expect(l.data.alarmHistory?.some(e=>e.id===previous.id)).toBe(true);
  expect(l.apply(lead,"demoAlarm","",fields)).toBeTruthy();
});

test("handover history distinguishes pending and withdrawn slips from receipts",async ()=>{
  const {load,flatten}=await import("../src/model");
  const {project}=await import("../src/project");
  const l=new Ledger("");
  const sender={...owner,name:"Cường"}, recipient={...other,name:"Vân"};
  const rows=(p:Profile)=>l.inbox(p).shared.handoverHistory!;
  expect(l.apply(sender,"handover","van",{note:"Theo dõi"})).toBeUndefined();
  const handover=rows(sender)[0].id;
  expect(rows(recipient)[0].pending).toBe(true);
  const snapshot=structuredClone(rows(recipient)[0]);
  const detail=async () => flatten(project(await load(64),64,{receipt:handover},l.inbox(recipient).shared))
    .map(n=>n.text);
  expect(await detail()).toEqual(expect.arrayContaining(["Chờ nhận","Theo dõi",...snapshot.alarms,...snapshot.open]));
  expect(l.apply(sender,"withdraw","",{handover})).toBeUndefined();
  expect(rows(sender)).toHaveLength(1);
  expect(rows(recipient)[0].withdrawn).toBe(true);
  expect(await detail()).toEqual(expect.arrayContaining(["Đã thu hồi","Theo dõi",...snapshot.alarms,...snapshot.open]));
  expect(l.inbox(lead).shared.leadView!.handovers[0].withdrawn).toBe(true);
  expect(rows(actor("an","operator"))).toHaveLength(0);
  expect(l.data.received).toHaveLength(0);
});

test("station incident action follows the exact alarm, independently of acknowledgement", async () => {
  const { canCreateFromStation } = await import("../src/stationAlarms");
  const shared = new Ledger("").data;
  const event = shared.alarmEvents!["03"];
  const ticket = shared.tickets.find(t => t.alarmId === event.id)!;
  expect(canCreateFromStation(undefined, "03")).toBe(false);
  expect(canCreateFromStation(shared, "01")).toBe(false);
  expect(canCreateFromStation(shared, "03")).toBe(false);
  shared.tickets = shared.tickets.filter(t => t.alarmId !== event.id);
  delete shared.ack["03"];
  expect(canCreateFromStation(shared, "03")).toBe(true);
  shared.ack["03"] = {by:"Vân",at:Date.now()};
  expect(canCreateFromStation(shared, "03")).toBe(true);
  shared.tickets.push({...ticket, status:"Đã xử lý"});
  expect(canCreateFromStation(shared, "03")).toBe(false);
  shared.alarmEvents!["03"] = {...event, id:"AL-03-next", recoverAt:Date.now()+10000};
  expect(canCreateFromStation(shared, "03")).toBe(false);
  shared.alarmEvents!["03"] = {...event, id:"AL-03-next", clearedAt:Date.now()};
  expect(canCreateFromStation(shared, "03")).toBe(false);
  shared.alarmEvents!["03"] = {...event, id:"AL-03-next"};
  expect(canCreateFromStation(shared, "03")).toBe(true);
});

test("Bảo can inspect a previous night's archived alarm at its exact Vietnam time", async () => {
  const {localStamp, parseWindow, recordings} = await import("../src/trendWindow");
  const now = Date.parse("2026-12-21T11:05:03+07:00");
  const at = Date.parse("2026-12-20T22:26:30.570+07:00");
  const alarm = {id:"old",station:"03",device:"Bơm 02",reading:"6,2 bar",occurredAt:at,clearedAt:at+60000};
  const events = [{...alarm,id:"new",occurredAt:now,clearedAt:undefined}, {...alarm,station:"01",id:"other"},alarm,alarm];
  const window = parseWindow("2026-12-20T22:00","2026-12-20T23:00",now);
  if (typeof window === "string") throw new Error(window);
  expect(localStamp(at)).toBe("2026-12-20T22:26:30");
  expect(recordings(events,"03","Áp suất Bơm 02",window)).toEqual([alarm]);
  expect(recordings(events,"03","Áp suất Bơm 01",window)).toEqual([]);
  expect(recordings(events,"03","Áp suất Bơm 02",{...window,to:at-570})).toEqual([alarm]);
  expect(recordings(events,"03","Áp suất Bơm 02",{...window,to:at-1570})).toEqual([]);
  expect(recordings(events,"03","Áp suất Bơm 02",window)).toEqual([alarm]);
  expect(parseWindow("2026-12-20T22:00","2026-12-21T01:00",now)).toEqual({from:window.from,to:window.to+7200000});
  expect(typeof parseWindow("2026-12-20T23:00","2026-12-20T22:00",now)).toBe("string");
  expect(typeof parseWindow("2026-12-21T11:00","2026-12-21T11:05:04",now)).toBe("string");
  const {Trend} = await import("../src/Trend");
  const {createElement} = await import("react");
  const {renderToStaticMarkup} = await import("react-dom/server");
  const html = renderToStaticMarkup(createElement(Trend,{style:{},config:{
    station:"03",range:"30 phút",signal:"Áp suất Bơm 02",compact:true,
    period:window,history:events,event:events[0]
  }}));
  expect(html).toContain("22:26:30");
  expect(html).toContain("6,2 bar");
  expect(html).toContain("20/12/2026");
});

test("submit creates the first incident without an existing detail route or a reused journal ID", async () => {
  const { routes } = await import("../src/routes");
  expect(routes["Gửi sự cố"]).toBeUndefined();
  for (const station of ["03","04","05"]) {
    for (const sender of [owner,lead]) {
      const ledger = new Ledger("");
      ledger.data.tickets = [];
      ledger.data.active = "";
      ledger.data.logs = ["INC-104","REV-999","INC-120","INC-119"].map(ref => ({
        at: 1, actor: "demo", station, action: "Lập sự cố", ref, result: "", detail: "",
      }));
      const event = ledger.data.alarmEvents![station];
      const fields = {station, alarmId:event.id, pump:"02", description:"Kiểm tra " + station};
      expect(ledger.apply(sender,"create","",{...fields,description:" "})).toBeTruthy();
      expect(ledger.apply(sender,"create","",{...fields,alarmId:"old"})).toBeTruthy();
      expect(ledger.data.tickets).toHaveLength(0);
      expect(ledger.apply(sender,"create","",fields)).toBeUndefined();
      expect(ledger.data.tickets).toHaveLength(1);
      expect(ledger.data.tickets[0]).toMatchObject({
        id:"INC-121", station, owner:sender.name, device:event.device,
        alarmId:event.id, occurredAt:event.occurredAt, status:"Chờ tiếp nhận",
        supervisor:"thanh", description:fields.description,
      });
      expect(ledger.inbox(sender).shared.active).toBe("INC-121");
      expect(ledger.data.logs.filter(e=>e.ref==="INC-121")).toHaveLength(1);
      ledger.data.tickets = [];
      ledger.data.active = "";
      const restored = Ledger.restore(ledger.snapshot());
      expect(restored.apply(sender,"create","",fields)).toBeUndefined();
      expect(restored.data.active).toBe("INC-122");
    }
  }
});
