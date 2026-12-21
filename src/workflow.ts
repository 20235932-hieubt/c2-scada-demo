import type { Shared, Job } from "./records";
import { canView, type Role } from "./access.ts";
export interface Inbox {
  jobs?: Job[];
  canSupervise?: boolean;
  shared?: Shared;
  request: "none" | "waiting" | "approved" | "rejected" | "confirmed";
  review: "none" | "sent" | "examined" | "answered";
  shift: "none" | "sent" | "incoming" | "accepted" | "delivered";
  incident: "new" | "assigned" | "saved" | "done";
  assigned: boolean;
  fields: Record<string, string>;
}
export function incidentView(role: Role, w: Inbox) {
  if (w.incident === "done") return role === "lead" ? 20 : 77;
  if (role === "lead" && w.canSupervise === false) return 76;
  if (role === "lead" && w.incident === "new") return 17;
  if (role === "lead" || w.assigned) return w.incident === "saved" ? 75 : 19;
  return 76;
}
export function destination(role: Role, w: Inbox, id: number) {
  if (id === 17)
    return w.shared && !w.shared.active ? 0 : incidentView(role, w);
  if (id === 13) {
    if (role === "lead") return w.request === "waiting" ? 14 : 0;
    if (role !== "operator") return 0;
    if (w.request === "confirmed" && w.shared?.response === "pending")
      return 50;
    return w.request === "approved" ? 15 : w.request === "rejected" ? 54 : 13;
  }
  if (id === 29) {
    if (role === "operator")
      return w.review === "answered"
        ? 32
        : w.fields.revStation === "05"
          ? 79
          : 29;
    if (role === "engineer" && w.review === "sent") return 30;
    if (role === "lead" && w.review === "examined") return 31;
    return 0;
  }
  if (id === 21 && role === "operator")
    return w.shift === "incoming"
      ? 23
      : w.shift === "accepted"
        ? 24
        : w.shift === "sent" || w.shift === "delivered"
          ? 22
          : 21;
  return id;
}
export function visible(role: Role, w: Inbox, id: number) {
  if (!canView(role, id)) return false;
  if ([17, 19, 20, 74, 75, 76, 77].includes(id) && w.shared && !w.shared.active)
    return false;
  if (id === 64) return !!w.shared?.handoverHistory?.length || !!w.shared?.received.length;
  if (id === 55) return !["approved", "waiting"].includes(w.request);
  if (id === 21 || id === 22)
    return w.shift !== "incoming" && !(id === 21 && w.shift === "sent");
  if (id === 13)
    return w.request !== "approved" && w.shared?.response !== "pending";
  if (id === 29 || id === 79)
    return (
      role === "operator" &&
      (!["sent", "examined"].includes(w.review) ||
        id === (w.fields.revStation === "05" ? 79 : 29))
    );
  if (id === 71 || id === 70 || id === 72 || id === 73) return false;

  if ([35, 49].includes(id)) return role === "operator";
  if (id === 36) return role === "engineer";
  if ([41, 42, 43].includes(id)) return role === "manager";
  if (id === 14) return w.request === "waiting";
  if (id === 15) return w.request === "approved";
  if (id === 54) return w.request === "rejected";
  if (id === 7) return !!w.shared?.ack["03"];
  if (id === 84) return !!w.shared?.stopped.includes("03-01");
  if (id === 85) return !!w.shared?.stopped.length;
  if (id === 86) return !!w.shared?.restart;
  if (id >= 50 && id <= 53)
    return (
      w.request === "confirmed" &&
      (id === 50 ||
        w.shared?.response ===
          ["", "confirmed", "rejected", "timeout"][id - 50])
    );
  if (id === 23) return w.shift === "incoming";
  if ([24, 63, 65].includes(id)) return w.shift === "accepted";
  if (id === 30 || id === 61) return w.review === "sent";
  if (id === 31) return w.review === "examined";
  if (id === 32) return w.review === "answered" || !!w.fields.revMore;
  if ([17, 19, 20, 75, 76, 77].includes(id))
    return (
      incidentView(role, w) === id ||
      (id === 19 &&
        w.incident === "saved" &&
        ((role === "lead" && w.canSupervise !== false) || w.assigned))
    );
  if (id === 74)
    return role === "lead" && w.canSupervise !== false && w.incident === "new";
  if ([66, 67, 68, 69, 70, 72, 73].includes(id))
    return role === "lead" && w.canSupervise !== false && w.incident === "new";
  if (id === 78) return role === "operator" || role === "lead";
  return true;
}
export const STATION_HOME = 1;

// Only the interactive window owns startup navigation. A monitor must follow its workspace.
export function entryRoute(mode:"combined"|"workspace"|"monitor", requested:number, opened:boolean) {
  if (mode !== "monitor" && !opened) return STATION_HOME;
  return requested || STATION_HOME;
}

// Once inside the app, preserve redirects for workflow steps that have just become invalid.
export function workflowFallback(role: Role, w: Inbox) {
  if (role === "manager") return 26;
  if (role === "lead")
    return w.request === "waiting"
      ? 14
      : w.review === "examined"
        ? 31
        : incidentView(role, w);
  if (role === "maintenance") return w.assigned ? incidentView(role, w) : 1;
  if (role === "engineer") return w.review === "sent" ? 30 : 1;
  return w.shift === "incoming"
    ? 23
    : w.request === "approved"
      ? 15
      : w.shared?.response === "pending"
        ? 50
        : 1;
}
