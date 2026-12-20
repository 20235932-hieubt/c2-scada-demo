import { Ledger } from "./ledger.ts";
import type { Profile } from "../../src/access.ts";

export const demoDatabase = "c2_demo_roles";
export function demoShift() {
  const ledger = new Ledger("");
  const actor = (
    user: string,
    name: string,
    role: Profile["role"],
  ): Profile => ({ user, name, role, expires: Date.now() + 3600000 });
  const cuong = actor("cuong", "Cường", "operator"),
    van = actor("van", "Vân", "operator"),
    an = actor("an", "An", "operator"),
    thanh = actor("thanh", "Thành", "lead"),
    lan = actor("lan", "Lan", "maintenance"),
    minh = actor("minh", "Minh", "maintenance");
  function act(
    p: Profile,
    action: string,
    fields: Record<string, string>,
    to = "",
  ) {
    const error = ledger.apply(p, action, to, fields);
    if (error) throw Error(action + " " + p.user + " " + error);
  }
  const old = ledger.data.tickets.find((t) => t.id === "INC-102")!;
  old.assignee = "bao";
  old.device = "Cảm biến mức";
  old.supervisor = "thanh";
  act(van, "ack", { station: "05" });
  act(van, "review", {
    station: "05",
    reason:
      "Mực nước hiển thị dao động. Đề nghị đối chiếu lịch sử cảm biến với số đo tại trạm.",
  });
  act(cuong, "ack", { station: "03" });
  act(thanh, "assign", { ticket: "INC-103" }, "lan");
  act(lan, "update", {
    ticket: "INC-103",
    result:
      "Đã ghi nhận áp suất tại chỗ và gửi biên bản kiểm tra cho trưởng ca.",
  });
  act(an, "create", {
    station: "01",
    description: "Đèn báo trạng thái Bơm 02 hiển thị chập chờn.",
  });
  const done = ledger.data.active;
  act(thanh, "selectTicket", { ticket: done });
  act(thanh, "assign", { ticket: done }, "minh");
  act(minh, "update", {
    ticket: done,
    result: "Đã kiểm tra đèn báo. Hiển thị ổn định sau khi bảo trì.",
  });
  act(thanh, "finish", {
    resolution: "resolved",
    source: "Biên bản mô phỏng · Minh",
    ticket: done,
    result: "Đã đối chiếu hiển thị và xác nhận hoàn tất.",
  });
  act(an, "create", {
    station: "06",
    description: "Bơm 02 có tiếng rung bất thường. Cần kiểm tra tại trạm.",
  });
  const active = ledger.data.active;
  act(thanh, "selectTicket", { ticket: active });
  act(thanh, "assign", { ticket: active }, "minh");
  act(van, "create", {
    station: "04",
    alarmId: ledger.data.alarmEvents!["04"].id,
    description:
      "Tín hiệu từ PLC trạm 04 cập nhật gián đoạn. Chờ phân công kiểm tra.",
  });
  act(
    cuong,
    "request",
    {
      station: "03",
      pump: "02",
      reason:
        "Áp suất tăng cao. Đề nghị duyệt yêu cầu dừng bơm mô phỏng để kiểm tra.",
    },
    "thanh",
  );
  act(
    an,
    "request",
    {
      station: "06",
      pump: "02",
      reason: "Đề nghị kiểm tra tiếng rung bất thường của Bơm 02.",
    },
    "ha",
  );
  act(
    an,
    "handover",
    { note: "Theo dõi phiếu trạm 06 và phản hồi của trưởng ca." },
    "van",
  );
  return { ledger: ledger.snapshot(), sessions: [], failures: [] };
}
