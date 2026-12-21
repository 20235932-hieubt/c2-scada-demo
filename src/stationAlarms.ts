import { flatten, type Item } from "./model";
import { alarmNames, clock, type AlarmEvent, type Shared } from "./records";

// Only the station shortcut requires an active, unlinked alarm.
export function canCreateFromStation(shared: Shared | undefined, station: string) {
  const event = shared?.alarmEvents?.[station];
  if (!shared || !event?.id || event.clearedAt != null || event.recoverAt != null) return false;
  return !shared.tickets.some(ticket => ticket.alarmId === event.id);
}

// The export split each action into a hit area and a separate text layer.
// Use one grid cell per action so removing an alarm cannot leave a blank button.
function footer(workspace: Item, active: boolean) {
  const items = workspace.items!;
  const isAction = (n: Item) => n.y >= 876 && n.x < 926 &&
    /→(list|a[345]|note|create|29) \|/.test(n.name ?? "");
  const actions = items.filter(n => isAction(n) && n.name?.startsWith("→") &&
    (active || !/^→(list|a[345]) /.test(n.name)));
  if (!actions.length) return;
  workspace.items = items.filter(n => !isAction(n));
  const gap = 12;
  const width = (886 - gap * (actions.length - 1)) / actions.length;
  actions.forEach((n, index) => {
    const text = n.text ?? n.items?.[0]?.text;
    if (!text) return;
    workspace.items!.push({
      name: n.name, x: 40 + index * (width + gap), y: 850, w: width, h: 52, style: 45,
      items: [{ name: "Nhãn thao tác trạm", x: 0, y: 0, w: width, h: 52, style: 44, text }],
    });
  });
  for (const n of workspace.items) {
    if (n.name === "Divider" && n.y === 854) n.y = 828;
    if (n.y !== 768 || !/^→[ps]\d \| Bơm 0[12]$/.test(n.name ?? "")) continue;
    n.x = n.x === 40 ? 40 : 164;
    n.y = 762;
    n.w = 124;
    n.h = 48;
    for (const child of n.items ?? []) {
      child.x = (n.w - child.w) / 2;
      child.y = (n.h - child.h) / 2;
    }
  }
}

function banner(n: Item, code: string, event: AlarmEvent | undefined, state: string) {
  if (!event || event.clearedAt) {
    n.style = 72;
    const text = event?.clearedAt ? "Đã phục hồi  ·  " + clock(event.clearedAt)
      : "Không có cảnh báo hiện hành tại trạm";
    n.items = [{ x: 22, y: (n.h - 28) / 2, w: n.w - 44, h: 28, style: 29, text }];
    return;
  }
  const [heading, detail, status] = n.items ?? [];
  if (!heading || !detail || !status) return;
  const symbol = code === "03" ? "▲" : code === "04" ? "■" : "◆";
  heading.text = symbol + "  " + alarmNames[code] + "   ·   " + clock(event.occurredAt);
  heading.w = n.w - 260;
  status.text = state;
  status.w = 190;
  status.x = n.w - 212;
  detail.w = n.w - 44;
  detail.text = event.recoverAt
    ? event.device + "   ·   Đã hoàn thành xử lý. Đang chờ tín hiệu phục hồi."
    : code === "03" ? event.device + "   ·   Áp suất tại bơm cao."
    : code === "05" ? event.device + "   ·   Mực nước vượt ngưỡng."
    : "Mất kết nối PLC. Chưa xác minh được trạng thái hai bơm.";
}

export function projectStationAlarm(right: Item, id: number, code: string, shared: Shared) {
  if (![1, 2, 3, 4, 6, 7, 80, 81, 82, 83, 84].includes(id)) return;
  const event = shared.alarmEvents?.[code];
  const active = !!event && !event.clearedAt;
  const received = shared.ack[code] || event?.acknowledgedAt != null;
  const state = !active ? "Đã kết thúc" : event.recoverAt ? "Chờ phục hồi"
    : received ? "Đã nhận" : "Chưa nhận";
  const workspace = right.items?.find(n => n.name === "02 / Thao tác");
  if (workspace?.items) footer(workspace, active);
  for (const n of flatten(right)) {
    if (n.name === "Tình trạng tại trạm") banner(n, code, event, state);
    if (n.items?.some(c => c.text === "Cảnh báo vẫn còn hiệu lực.")) {
      for (const child of n.items) {
        if (child.y === 72 && child.x === 138) {
          child.text = state;
          child.w = 152;
        }
        if (child.x === 278 && child.y === 72) {
          child.x = 312;
          child.w = 520;
          child.text = !active ? "Không còn cảnh báo hiện hành."
            : event.recoverAt ? "Đã hoàn thành xử lý." : child.text;
        }
        if (!active && child.y === 20) {
          child.text = event ? "Cảnh báo đã phục hồi" : "Không có cảnh báo hiện hành";
          child.style = 29;
          child.w = 550;
        }
      }
    }
    if ((!active || event.recoverAt) && n.name === "Quyền · operator") n.items = [];
    if (n.text === "Đã tiếp nhận" && (!active || event.recoverAt)) {
      n.text = state;
      n.w = 160;
    }
    if (active) continue;
    if (code === "03") {
      if (n.style === 131 || n.style === 165) n.style = 54;
      if (n.style === 134 || (n.style === 176 && n.text === "Áp suất")) n.style = 70;
      if (n.text === "6,2 bar") {
        n.text = event ? "4,1 bar" : "— bar";
        n.style = n.w >= 140 ? 64 : 17;
      }
      if (n.text?.match(/^▲\s+Áp suất cao/)) n.text = "";
    }
    if (code === "05") {
      if (n.text === "2,8 m") {
        n.text = event ? "2,4 m" : "— m";
        n.style = n.w >= 140 ? 58 : 17;
      }
      if (n.style === 520) n.style = 67;
      if (n.text?.match(/^◆\s+Mức cao/)) n.text = "";
      if (n.name === "Divider" && n.x === 30 && n.y === 228) {
        n.style = 57;
        n.y = 239;
        n.h = !event ? 0 : n.h === 2 ? 2 : 63;
      }
    }
    if (code === "04" && n.text === "Mất kết nối PLC") {
      n.text = event ? "Đã kết nối PLC" : "Chưa rõ kết nối PLC";
      n.style = 52;
      n.x = 718;
      n.w = 200;
    }
  }
}
