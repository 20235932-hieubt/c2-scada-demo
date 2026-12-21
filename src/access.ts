export const roles = {
  operator: "Vận hành",
  lead: "Trưởng ca",
  engineer: "Kỹ sư",
  maintenance: "Bảo trì",
  manager: "Quản lý",
};
export type Role = keyof typeof roles;
export interface Profile {
  user: string;
  name: string;
  role: Role;
  expires: number;
}
const restrictions: Record<number, Role[]> = {
  90: ["lead"],
  91: ["lead", "operator", "engineer"],
  87: ["operator", "lead"],
  88: ["operator", "lead"],
  62: ["operator"],
  64: ["operator"],
  13: ["operator"],
  17: ["lead"],
  74: ["lead"],
  14: ["lead"],
  15: ["operator"],
  18: ["operator", "lead"],
  19: ["maintenance", "engineer", "lead"],
  21: ["operator"],
  22: ["operator"],
  23: ["operator"],
  24: ["operator"],
  26: ["manager"],
  29: ["operator"],
  30: ["engineer"],
  31: ["lead"],
  32: [], // Retired review result screen
  85: ["operator"],
  86: ["operator"],
  51: ["operator"],
  52: ["operator"],
  53: ["operator"],
  54: ["operator"],
  50: ["operator"],
  55: ["operator"],
  59: ["manager"],
  60: ["manager"],
  61: ["engineer"],
  63: ["operator"],
  65: ["operator"],
};
export function canView(role: Role, id: number) {
  return (
    Number.isInteger(id) &&
    id >= 1 &&
    id <= 91 &&
    (!restrictions[id] || restrictions[id].includes(role))
  );
}
// Navigation opens lists and role-specific workspaces, not the legacy form IDs.
export function canOpenTab(role: Role, tab: number) {
  const page = tab === 13 ? 87 : tab === 17 ? 89 : tab === 29 ? 91
    : tab === 21 && role === "lead" ? 90 : tab;
  return canView(role, page);
}
export const actions: Record<string, Role[]> = {
  selectWork: ["operator", "lead", "engineer"],
  selectTicket: ["operator", "lead", "engineer", "maintenance", "manager"],
  create: ["operator", "lead"],
  takeCase: ["maintenance", "engineer"],
  escalate: ["lead"],
  restart: ["operator"],
  request: ["operator"],
  approve: ["lead"],
  reject: ["lead"],
  confirm: ["operator"],
  assign: ["lead"],
  finish: ["lead"],
  update: ["maintenance", "engineer", "lead"],
  review: ["operator"],
  inspect: ["engineer"],
  conclude: ["lead"],
  handover: ["operator"],
  receive: ["operator"],
  ack: ["operator"],
  demoAlarm: ["lead"],
  report: ["manager"],
  baseline: ["manager"],
  quality: ["lead"],
  verify: ["lead"],
  reassign: ["lead"],
  withdraw: ["operator"],
  offerDuty: ["lead"],
  acceptDuty: ["lead"],
  cancelDuty: ["lead"],
};
export function allowed(role: Role, action: string) {
  return Object.hasOwn(actions, action) && actions[action].includes(role);
}
