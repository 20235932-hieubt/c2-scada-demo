import { clock, today, titles } from "./records";
import type { Inbox } from "./workflow";
import type { Profile } from "./access";
export function contextual(
  id: number,
  t: string,
  p: string,
  w: Inbox,
  profile: Profile,
) {
  const f = w.fields;
  if ([13, 14, 15, 50, 51, 52, 53, 54, 55].includes(id)) {
    if (id === 53 && f.reqVerified) {
      if (t === "Chưa xác minh")
        return f.reqReading === "running" ? "Đang chạy" : "Đã dừng";
      if (t.startsWith("Chưa xác minh được"))
        return (
          "Đã đối soát lúc " +
          clock(+f.reqVerified) +
          " · Số đo mô phỏng sau khi lệnh quá hạn."
        );
    }
    if (id === 15 && t.startsWith("Chưa gửi"))
      return "Đã duyệt yêu cầu · Chờ bạn xác nhận gửi lệnh PLC";
    if (f.reqType === "start")
      t = t.replace(/dừng bơm/gi, "bật bơm").replace(/lệnh dừng/gi, "lệnh bật");
    if (f.reqId) {
      t = t
        .replace("REQ-101", f.reqId)
        .replace("PLC-109", f.reqCmd || "—")
        .replace("03:02:10", clock(+f.reqAt))
        .replace("03:02:28", clock(+f.reqDecision))
        .replace("03:03:05", clock(+f.reqSent))
        .replace("03:03:08", clock(+f.reqEnd));
      if (t.startsWith("Sau khi được duyệt"))
        return t.replace("Cường", f.reqOwner);
    }
    if (t.startsWith("Cường"))
      return t.replace(
        "Cường",
        id === 13 || id === 55 ? profile.name : f.reqOwner || "Cường",
      );
    if (id !== 13 && id !== 55 && t.startsWith("Thành"))
      return t.replace("Thành", f.reqApprover || "Thành");
    if (id !== 13 && t.startsWith("Kiểm tra rung bất thường"))
      return f.reqReason || t;
    if (id === 54 && t.startsWith("Cần bổ sung")) return f.reqComment || t;
    if (id === 13 && w.request === "waiting") {
      if (t === "Chưa gửi") return "Đã gửi";
      if (t === "Yêu cầu mới") return "Chờ phê duyệt";
      if (t === "Gửi yêu cầu" && p.includes("→14")) return "Đã gửi yêu cầu";
      if (t.startsWith("Chọn trưởng ca"))
        return "Đang chờ " + f.reqApprover + " phê duyệt.";
    }
  }
  if ([22, 23, 24].includes(id)) {
    if (t.includes("SH-108")) return t.replace("SH-108", f.shiftId || "—");
    if (t.startsWith("Đã lưu phiếu"))
      return "Đã lưu phiếu vào lịch sử. Chọn Bàn giao hiện tại để lập phiếu tiếp theo.";
    if (t === "Cường") return f.shiftFrom || t;
    if (t === "An") return f.shiftTo || t;
    if (id !== 22 && t.startsWith("Theo dõi INC")) return f.shiftNote || t;
    if (t === "Gửi bàn giao" && w.shift === "sent") return "Thu hồi phiếu";
    if (t === "Gửi bàn giao" && w.shift === "delivered") return "Bàn giao mới";
  }
  if ([29, 30, 31, 32, 79].includes(id)) {
    if (id === 32 && f.revTicket && t.startsWith("Kết quả đã gửi"))
      return (
        "Xem sự cố " +
        f.revTicket +
        " · " +
        (w.shared?.tickets.find((v) => v.id === f.revTicket)?.status || "")
      );
    if (id === 32 && f.revMore && t.startsWith("Kết quả đã gửi"))
      return "Chờ bổ sung bằng chứng";
    if (f.revId) t = t.replace("REV-106", f.revId);
    if (t.includes("Cường") && !t.includes("REV-105"))
      return t.replaceAll(
        "Cường",
        id === 29 || id === 79 ? profile.name : f.revBy || "Cường",
      );
    if ([29, 79].includes(id) && ["examined", "sent"].includes(w.review)) {
      if (t === "Yêu cầu rà soát mới")
        return (
          f.revId +
          " · " +
          (w.review === "sent" ? "Chờ kỹ sư" : "Chờ trưởng ca")
        );
      if (t === "Chưa gửi yêu cầu") return "Đã gửi yêu cầu";
    }
    if (t === "Gửi rà soát" && ["sent", "examined"].includes(w.review))
      return w.review === "sent" ? "Chờ kiểm tra" : "Chờ trưởng ca";
    if (id === 31 && t.startsWith("Áp suất tăng đột ngột"))
      return f.revEvidence || t;
    if ([31, 32].includes(id) && t.startsWith("Cần đối chiếu"))
      return f.revConclusion || t;
    if (id === 32 && t.startsWith("Đã tiếp nhận.")) return f.revReply || t;
    if (id === 32 && t.includes("Thành"))
      return t.replace("Thành", f.revLead || "Thành");
    if ([30, 31, 32].includes(id) && f.revStation === "05")
      return t
        .replace("Trạm 03", "Trạm 05")
        .replace("Bơm 02", "Cảm biến mức")
        .replace("Áp suất cao", "Mực nước cao")
        .replace("6,2 bar", "2,8 m");
  }
  if ([18, 78].includes(id)) {
    if (t.startsWith("Cường"))
      return t
        .replace("Cường", profile.name)
        .replace(
          "Vận hành",
          profile.role === "lead" ? "Trưởng ca" : "Vận hành",
        );
    if (t.startsWith("Thành")) {
      const current = w.shared?.duty?.current;
      return current === "thanh" ? t : current === "ha" ? t.replace("Thành", "Hà") : "Chưa có trưởng ca trực";
    }
  }
  if ([17, 19, 20, 74, 75, 76, 77].includes(id)) {
    const ticket = w.shared?.tickets.find((e) => e.id === w.shared?.active);
    if (ticket && p === "Chi tiết hồ sơ") {
      const assigned = w.shared?.logs.find(
        (e) => e.ref === ticket.id && e.action === titles.assign,
      );
      if (t.startsWith("Cường   ·"))
        return (
          ticket.owner +
          "   ·   " +
          clock(ticket.at) +
          (id === 17 ? "   ·   " + today(ticket.at) : "")
        );
      if (t.startsWith("Thành   ·") && assigned)
        return assigned.actor + "   ·   " + clock(assigned.at);
      if (t.startsWith("Trạm 03") && ticket.device)
        return "Trạm " + ticket.station + "   /   " + ticket.device;
      if (t.startsWith("Trạm 03"))
        return (
          "Trạm " +
          ticket.station +
          "   /   " +
          (ticket.station === "05"
            ? "Cảm biến mức"
            : ticket.station === "04"
              ? "PLC trạm"
              : "Bơm 02")
        );
    }
    if (t === "Trưởng ca đang trực    /    Thành")
      return (
        "Trưởng ca phụ trách    /    " +
        (ticket?.supervisor === "ha" ? "Hà" : "Thành")
      );
    if (t.startsWith("Cường") || t.endsWith("Cường"))
      return t.replace("Cường", f.caseOwner || "Cường");
    if (t.includes("Thành") && !t.includes("Hoàn thành"))
      return t.replace(
        "Thành",
        f.caseLead || (ticket?.supervisor === "ha" ? "Hà" : "Thành"),
      );
    if (t.startsWith("Minh   ·") && f.caseWorker) return f.caseWorker;
    if (t.startsWith("Áp suất Bơm 02 tăng")) return f.caseDescription || t;
    if (t.startsWith("Đã kiểm tra cụm") && f.caseResult) return f.caseResult;
    if (id === 76) {
      if (w.incident === "new" && t === "Đang xử lý" && p !== "INC-102")
        return "Chờ tiếp nhận";
      if (
        w.incident === "new" &&
        /^(Thành|Minh|Trưởng ca đã tiếp nhận)/.test(t)
      )
        return t.startsWith("Trưởng")
          ? "Đang chờ trưởng ca tiếp nhận và phân công."
          : "—";
      if (t.startsWith("Trưởng ca đã tiếp nhận") && f.caseResult)
        return f.caseResult;
    }
    if (f.caseStation === "05")
      return t
        .replace("Trạm 03", "Trạm 05")
        .replace("Bơm 02", "Cảm biến mức")
        .replace("Áp suất cao", "Mực nước cao");
  }
  return t;
}
