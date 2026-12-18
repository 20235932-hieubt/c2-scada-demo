import type { Profile } from "../src/access.ts";
import type { Inbox } from "../src/workflow.ts";
type Fields = Record<string, string>;
const names: Fields = {
  cuong: "Cường",
  an: "An",
  van: "Vân",
  thanh: "Thành",
  ha: "Hà",
  bao: "Bảo",
  minh: "Minh",
  lan: "Lan",
  dung: "Dung",
};
const leads = ["thanh", "ha"];
export class Shift {
  request: Inbox["request"] = "none";
  owner = "";
  approver = "";
  review: Inbox["review"] = "none";
  reporter = "";
  reviewer = "";
  sender = "";
  recipient = "";
  accepted = false;
  incident: Inbox["incident"] = "new";
  assignee = "";
  fields: Fields = {};
  inbox(p: Profile): Inbox {
    const user = p.user;
    const request =
      user === this.owner || user === this.approver ? this.request : "none";
    const review =
      user === this.reporter || user === this.reviewer || p.role === "engineer"
        ? this.review
        : "none";
    const shift =
      user === this.recipient
        ? this.accepted
          ? "accepted"
          : "incoming"
        : user === this.sender
          ? this.accepted
            ? "delivered"
            : "sent"
          : "none";
    const fields = Object.fromEntries(
      Object.entries(this.fields).filter(
        ([key]) =>
          key.startsWith("case") ||
          (key.startsWith("req") && request !== "none") ||
          (key.startsWith("rev") && review !== "none") ||
          (key.startsWith("shift") && shift !== "none"),
      ),
    );
    return {
      request,
      review,
      shift,
      assigned: user === this.assignee,
      incident: this.incident,
      fields,
    };
  }
  apply(p: Profile, a: string, to: string, f: Fields) {
    const user = p.user,
      invalid = "Thao tác không còn phù hợp với trạng thái hiện tại.";
    switch (a) {
      case "request":
        if (
          ["waiting", "approved"].includes(this.request) ||
          !leads.includes(to)
        )
          return invalid;
        this.request = "waiting";
        this.owner = user;
        this.approver = to;
        Object.assign(this.fields, {
          reqOwner: p.name,
          reqApprover: names[to],
          reqReason: f.reason || "",
          reqComment: "",
        });
        break;
      case "approve":
      case "reject":
        if (user !== this.approver || this.request !== "waiting")
          return invalid;
        if (a === "reject" && !f.comment?.trim())
          return "Cần nhập lý do từ chối.";
        this.request = a === "approve" ? "approved" : "rejected";
        this.fields.reqComment = f.comment || "";
        break;
      case "confirm":
        if (user !== this.owner || this.request !== "approved") return invalid;
        this.request = "confirmed";
        break;
      case "handover":
        if (
          !["cuong", "an", "van"].includes(to) ||
          user === to ||
          (this.recipient && !this.accepted)
        )
          return invalid;
        this.sender = user;
        this.recipient = to;
        this.accepted = false;
        Object.assign(this.fields, {
          shiftFrom: p.name,
          shiftTo: names[to],
          shiftNote: f.note || "",
        });
        break;
      case "receive":
        if (this.recipient !== user || this.accepted) return invalid;
        this.accepted = true;
        break;
      case "review":
        if (this.review === "sent" || this.review === "examined")
          return invalid;
        this.reporter = user;
        this.review = "sent";
        this.reviewer = "";
        Object.assign(this.fields, {
          revBy: p.name,
          revReason: f.reason || "",
          revEvidence: "",
          revConclusion: "",
          revReply: "",
          revStation: f.station || "03",
        });
        break;
      case "inspect":
        if (this.review !== "sent" || !leads.includes(to)) return invalid;
        this.reviewer = to;
        this.fields.revLead = names[to];
        this.review = "examined";
        Object.assign(this.fields, {
          revEvidence: f.evidence || "",
          revConclusion: f.conclusion || "",
        });
        break;
      case "conclude":
        if (this.review !== "examined" || user !== this.reviewer)
          return invalid;
        this.review = "answered";
        this.fields.revReply = f.reply || "";
        break;
      case "create":
        if (["assigned", "saved"].includes(this.incident)) return invalid;
        this.incident = "new";
        this.assignee = "";
        Object.assign(this.fields, {
          caseOwner: p.name,
          caseDescription: f.description,
          caseStation: f.station,
          caseWorker: "",
          caseResult: "",
          caseLead: "",
        });
        break;
      case "assign":
        if (this.incident !== "new" || !["bao", "minh", "lan"].includes(to))
          return invalid;
        this.incident = "assigned";
        this.assignee = to;
        this.fields.caseWorker =
          names[to] +
          (to === "bao" ? "   ·   Kỹ sư tự động hóa" : "   ·   Bảo trì");
        this.fields.caseLead = p.name;
        break;
      case "update":
      case "finish":
        if (
          !["assigned", "saved"].includes(this.incident) ||
          (p.role !== "lead" && this.assignee !== user)
        )
          return invalid;
        this.incident = a === "finish" ? "done" : "saved";
        this.fields.caseResult = f.result || this.fields.caseResult || "";
        break;
    }
  }
}
