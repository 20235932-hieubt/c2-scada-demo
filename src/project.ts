import { origins } from "./routes";
import { flatten, type Item } from "./model";
import { stationView, readings } from "./stations";
import {
  clock,
  today,
  stations,
  alarmNames,
  type Shared,
  type Job,
  type Overview,
  pumpKey,
} from "./records";
import { matchLog, type Values } from "./service";
import { matches, report, scope, comparison } from "./analytics";
const textNodes = (n: Item) =>
  n.items?.filter((x) => x.text !== undefined) ?? [];
function fill(row: Item, values: string[]) {
  const cells = textNodes(row);
  cells.forEach((c, i) => {
    if (values[i] !== undefined) {
      c.text = values[i];
      c.name = "Giá trị";
      c.w = (cells[i + 1]?.x ?? row.w) - c.x - 12;
    }
  });
}
function journal(n: Item, d: Values, s: Shared) {
  const old = n.items!.filter((x) => /^Bản ghi [1-7]$/.test(x.name || ""));
  const first = old[0];
  const refs = d["16Hồ sơ"]?.split("|");
  const live = s.logs
    .filter((e) => !d["16Hồ sơ"] || refs?.includes(e.ref))
    .map((e) => {
      const row = structuredClone(first);
      row.name = "Sự kiện " + e.ref;
      fill(row, [
        clock(e.at),
        e.actor,
        e.station || "—",
        e.action,
        e.ref,
        e.result,
        e.detail || "—",
      ]);
      return { row, day: today(e.at) };
    });
  const rows = live
    .filter(({ row, day }) =>
      matchLog(
        textNodes(row).map((x) => x.text!),
        d,
        day,
      ),
    )
    .map(({ row }, index) => ({ ...row, x: 0, y: index * 74 }));
  if (!rows.length)
    rows.push({
      ...first,
      x: 0,
      y: 0,
      name: "Trống",
      items: [
        {
          ...textNodes(first)[0],
          w: 1000,
          text: "Không có bản ghi trong phạm vi đã chọn.",
        },
      ],
    });
  n.items = n.items!.filter((c) => !old.includes(c));
  n.items.push({
    ...first,
    h: 518,
    style: 59,
    name: "Vùng cuộn / Nhật ký",
    items: rows,
  });
}
function cases(n: Item, d: Values, s: Shared) {
  const template = n.items?.find((c) => c.name === "INC-103");
  if (!template) return;
  n.name = "Vùng cuộn / Sự cố";
  n.items = s.tickets
    .filter((t) => matches(t, d))
    .map((t, i) => {
      const row = structuredClone(template);
      row.y = i * 140;
      row.name = "ticket:" + t.id;
      const cells = textNodes(row);
      const labels = [
        t.id,
        "Trạm " +
          t.station +
          "   /   " +
          (t.device ||
            (t.station === "05"
              ? "Cảm biến mức"
              : t.station === "04"
                ? "PLC trạm"
                : "Bơm 02")),
        t.command
          ? "Chưa xác minh " + t.command
          : alarmNames[t.station] || "Sự cố tại trạm",
        "Lập lúc " +
          today(t.at).slice(0, 5) +
          "   " +
          clock(t.at).slice(0, 5) +
          "    ·    " +
          t.owner,
      ];
      cells.forEach((c, j) => {
        if (labels[j]) {
          c.name = "Giá trị";
          c.text = labels[j];
          c.w = [110, 320, 590, 590][j];
        }
      });
      for (const c of row.items || []) {
        if (c.x === 465 && c.items) {
          c.name = "Trạng thái hồ sơ";
          const badge = textNodes(c)[0];
          if (badge) {
            badge.text = t.status;
            badge.x = 10;
            badge.w = 152;
          }
        }
      }
      if (t.id !== s.active)
        row.items = row.items?.filter((x) => x.name !== "Đang xem");
      return row;
    });
  if (!n.items.length)
    n.items.push({
      x: 18,
      y: 20,
      w: 580,
      h: 32,
      style: 130,
      text: "Không tìm thấy sự cố phù hợp.",
    });
}
function receipts(n: Item, d: Values, s: Shared) {
  if (n.name === "Phiếu đã xác nhận" && n.items?.length) {
    const old = n.items,
      first = old[0];
    n.name = "Vùng cuộn / Phiếu đã xác nhận";
    n.items = [
      ...s.received.map((r) => {
        const row = structuredClone(first);
        row.name = r.id;
        fill(row, [
          r.id,
          today(r.at) + "    " + clock(r.at).slice(0, 5),
          r.sender,
          r.recipient,
          r.alarms.length + " cảnh báo   ·   " + r.open.length + " việc mở",
        ]);
        textNodes(row).at(-1)!.w = 413;
        return row;
      }),
    ].map((c, i) => ({ ...c, y: i * 110 }));
  }
  if (n.name === "Phiếu đã lưu") {
    const r = s.received.find((x) => x.id === d.receipt) ?? s.received[0];
    if (!r) return;
    for (const c of n.items || []) {
      if (c.text?.includes("SH-108")) c.text = c.text.replace("SH-108", r.id);
      if (c.y === 168) {
        c.text =
          c.x < 400
            ? r.sender
            : c.x < 800
              ? r.recipient
              : today(r.at) + "    " + clock(r.at).slice(0, 5);
        c.w = 355;
      }
      if (c.y === 630) {
        c.text = r.note || "—";
        c.h = 82;
      }
      if (c.name === "Sự cố khi nhận" || c.name === "Cảnh báo khi nhận") {
        const lines = c.name.startsWith("Sự cố") ? r.open : r.alarms;
        if (c.name.startsWith("Sự cố")) {
          c.items![0].text = "Việc mở khi nhận";
          c.items![0].w = 480;
        }
        c.items = [
          c.items![0],
          {
            x: 24,
            y: 74,
            w: 568,
            h: 210,
            style: 59,
            name: "Vùng cuộn / Nội dung",
            items: (lines.length ? lines : ["Không có"]).map((text, i) => ({
              x: 0,
              y: i * 52,
              w: 554,
              h: 48,
              text,
              style: 130,
            })),
          },
        ];
      }
    }
  }
}
function caseHistory(n: Item, s: Shared) {
  const ticket = s.tickets.find((t) => t.id === s.active)!;
  const events = s.logs.filter((e) => e.ref === ticket.id).reverse();
  if (!events.some((e) => e.action === "Lập sự cố"))
    events.unshift({
      at: ticket.at,
      action: "Lập sự cố",
      actor: ticket.owner,
      ref: ticket.id,
      station: ticket.station,
      detail: "",
      result: "",
    });
  const rows = events.map((e, i) => ({
    x: 0,
    y: i * 56,
    w: 1040,
    h: 56,
    name: "Sự kiện " + ticket.id,
    style: 59,
    items: [clock(e.at), e.actor, e.action, e.result].map((text, j) => ({
      x: [0, 188, 404, 745][j],
      y: 10,
      w: [170, 200, 328, 280][j],
      h: 30,
      style: 130,
      name: "Giá trị",
      text,
    })),
  }));
  n.items = n.items?.filter((c) => c.y < 470 || c.y > 700);
  n.items?.push({
    name: "Vùng cuộn / Lịch sử sự cố",
    x: 34,
    y: 470,
    w: 1046,
    h: 232,
    style: 59,
    items: rows,
  });
  for (const c of textNodes(n)) {
    if (c.y === 418) c.text = today(ticket.at);
    if (c.y === 717)
      c.text =
        "Thời gian từ khi lập đến khi hoàn thành    ·    " +
        Math.max(0, Math.round((events.at(-1)!.at - ticket.at) / 60000)) +
        " phút";
  }
}
function equipment(
  n: Item,
  s: Pick<Shared, "stopped" | "pending" | "unverified">,
  code: string,
  role: string,
) {
  const label = (key: string) =>
    s.unverified?.includes(key)
      ? "Chưa rõ"
      : s.pending?.includes(key)
        ? "Đang chờ"
        : "";
  const card = n.name?.match(/→s(\d).*Thẻ trạm/);
  if (card) {
    for (const c of textNodes(n)) {
      if (!["Chạy", "Dừng", "Running", "Stopped"].includes(c.text!)) continue;
      const k = pumpKey("0" + card[1], c.x < 200 ? "01" : "02");
      if (label(k)) {
        c.text = label(k);
        c.w = 100;
      } else if (s.stopped.includes(k))
        c.text = c.text === "Running" ? "Stopped" : "Dừng";
    }
  }
  if (n.name?.includes("Điều khiển ·") && code !== "04") {
    for (const c of n.items || []) {
      if (c.y < 110 || c.y > 240) continue;
      const pump = c.y < 180 ? "01" : "02",
        off = s.stopped.includes(pumpKey(code, pump));
      const unknown = label(pumpKey(code, pump));
      if (c.x === 160) c.text = unknown || (off ? "Đã dừng" : "Đang chạy");
      if (c.x === 440) c.text = unknown || off ? "—" : "Cần xin quyền";
      if (c.x === 656 || c.x === 760) {
        const start = c.x === 656,
          enabled = role === "operator" && !unknown && start === off;
        c.name = enabled
          ? start
            ? "→49 | Bật"
            : "→13 | Dừng"
          : "Vô hiệu · " + (start ? "Bật" : "Dừng");
        c.style = enabled ? 125 : 123;
      }
    }
  }
  const motor = n.name?.match(/Bơm (0[12])$/);
  if (motor && code !== "04")
    for (const c of textNodes(n))
      if (["Đã dừng", "Đang chạy"].includes(c.text!))
        c.text =
          label(pumpKey(code, motor[1])) ||
          (s.stopped.includes(pumpKey(code, motor[1]))
            ? "Đã dừng"
            : "Đang chạy");
}
export function project(
  source: Item,
  id: number,
  d: Values,
  s?: Shared,
  diagram?: Item,
  jobs: Job[] = [],
  overview?: Overview,
) {
  if (!s) {
    if (!overview) return source;
    const root = structuredClone(source);
    for (const n of flatten(root)) {
      equipment(n, overview, "", "");
      const station = n.name?.match(/→a([345]) /)?.[1];
      for (const c of textNodes(n)) {
        if (
          station &&
          overview.acknowledged.includes("0" + station) &&
          c.text === "Chưa nhận"
        )
          c.text = "Đã nhận";
        if (c.text === "3 chưa nhận")
          c.text = 3 - overview.acknowledged.length + " chưa nhận";
      }
    }
    return root;
  }
  const model = id === 9 ? stationView(source, id, d) : source;
  const root = model === source ? structuredClone(source) : model;
  const right = root.w === 3840 ? root.items![1] : root;
  const code =
    stations[id] || (id === 9 ? d["9Trạm"]?.slice(-2) : d.station) || "03";
  if (id === 9 && diagram?.name === "Sơ đồ và số đo / Trạm " + code) {
    const slot = flatten(right).find((n) =>
      n.name?.startsWith("Sơ đồ và số đo / Trạm"),
    );
    if (slot)
      Object.assign(slot, structuredClone(diagram), { x: slot.x, y: slot.y });
  }
  const open = s.tickets.filter((t) => t.status !== "Đã xử lý");
  for (const n of flatten(root)) {
    equipment(n, s, code, d.role);
    if (n.name === "Chi tiết hồ sơ" && [20, 77].includes(id)) caseHistory(n, s);
    if (n.name === "Chi tiết hồ sơ") {
      for (const c of textNodes(n)) {
        if (c.x === 694) c.w = 385;
        if (c.x === 209) c.w = 625;
        if (c.y === 114) {
          c.h = 52;
          c.name = "Mô tả đầy đủ";
        }
      }
    }
    if (n.name?.startsWith("→signal") && n.items) n.items[0].w = 282;
    if (
      n.name === "Tình trạng tại trạm" &&
      id === 9 &&
      code !== "03" &&
      diagram?.name !== "Sơ đồ và số đo / Trạm " + code
    ) {
      for (const c of textNodes(n)) {
        if (c.y === 54)
          c.text =
            code === "05"
              ? "Cảm biến mức   ·   2,8 m   ·   3 lần trong 15 phút."
              : "";
        if (c.y === 14 && code === "05")
          c.text = "◆   Mực nước cao    /    02:56";
        if (c.x === 702 && !alarmNames[code]) c.text = "";
      }
    }
    if (n.name === "→signal4 | Tín hiệu" && n.items)
      n.items[0].text = d["9Tín hiệu"] || "Áp suất Bơm 02";
    if (n.name === "→signal3 | Tín hiệu" && n.items)
      n.items[0].text = d["9Tín hiệu"] || "Áp suất Bơm 02";
    if (n.name?.startsWith("REV-105     ") && [29, 30, 32, 79].includes(id)) {
      const other = jobs.find(
        (j) => j.kind === "review" && j.id !== d.activeReview,
      );
      if (!other) {
        n.items = [];
        n.style = 59;
      } else {
        n.name = "job:" + other.id;
        const cells = textNodes(n);
        cells[0].text = other.id + " · Trạm " + other.station;
        cells[1].text = other.actor + " · " + other.status;
        for (const c of cells) {
          c.name = "Giá trị";
          c.w = 585;
        }
      }
    }
    if (id === 14 && n.name === "Thông tin yêu cầu") {
      const other = jobs.find(
        (j) => j.kind === "request" && j.id !== d.activeRequest,
      );
      for (const c of textNodes(n).filter((c) => c.y >= 582)) {
        c.text = other
          ? c.y === 582
            ? other.id + " · Trạm " + other.station + " / Bơm " + other.pump
            : other.actor + " · " + other.status
          : "";
        c.w = 600;
        c.name = other ? "job:" + other.id : "Giá trị";
      }
    }
    if (
      id === 31 &&
      d.repair === "yes" &&
      n.items?.some((c) => c.name === "→32 | Gửi kết quả")
    ) {
      const button = structuredClone(
        n.items.find((c) => c.name === "→32 | Gửi kết quả")!,
      );
      button.x = 34;
      button.w = 460;
      button.name = "Phản hồi và lập sự cố";
      const cell = textNodes(button)[0];
      cell.text = button.name;
      cell.x = 24;
      cell.w = 412;
      n.items.push(button);
    }
    if (
      id === 75 &&
      n.name === "Chi tiết hồ sơ" &&
      d.verify === "yes" &&
      n.items
    ) {
      const button = structuredClone(
        n.items.find((c) => c.name === "Chỉnh sửa")!,
      );
      button.x = 32;
      button.w = 384;
      button.name = "Đối soát PLC mô phỏng";
      const cell = textNodes(button)[0];
      cell.text = button.name;
      cell.x = 16;
      cell.w = 352;
      n.items.push(button);
    }
    if (id === 53 && n.name === "Quá thời gian chờ" && n.items) {
      const journal = n.items.find((c) => c.name === "Xem nhật ký");
      if (journal) {
        const button = structuredClone(journal);
        button.x = 516;
        button.name = "Lập sự cố liên quan";
        textNodes(button)[0].text = "Lập sự cố";
        n.items.push(button);
      }
    }

    const a = n.name?.match(/→a([345]) /)?.[1];
    for (const c of textNodes(n)) {
      let alarm = a ? "0" + a : code;
      if (n.name === "Lịch sử tiếp nhận")
        alarm = c.y < 120 ? "03" : c.y < 190 ? "05" : "04";
      const ack = s.ack[alarm];
      if (ack && c.text === "Chưa nhận") {
        c.text =
          n.name === "Lịch sử tiếp nhận"
            ? ack.by + "  ·  " + clock(ack.at)
            : "Đã nhận";
        if (n.name === "Lịch sử tiếp nhận") c.w = 320;
      }
      if (ack && c.text === "Pending") c.text = "Acknowledged";
      if (ack && c.text === "Tiếp nhận" && n.name?.startsWith("→ack")) {
        c.text = "Đã nhận";
        n.name = "Đã tiếp nhận";
      }
      if (/^\d chưa nhận$/.test(c.text!))
        c.text = 3 - Object.keys(s.ack).length + " chưa nhận";
      if (c.text?.match(/^\d unacknowledged/))
        c.text = 3 - Object.keys(s.ack).length + " unacknowledged";
      if (c.text?.startsWith("Sự cố mở ("))
        c.text = "Sự cố mở (" + open.length + ")";
      if ([5, 8].includes(id) && c.text === "Chờ tiếp nhận") {
        const waiting = open.filter((t) => t.status === "Chờ tiếp nhận").length;
        c.text = waiting
          ? waiting + " chờ nhận"
          : open.length
            ? "Đang xử lý"
            : "Đã xử lý";
        c.w = 205;
      }
      if (c.text === "Đối chiếu người nhận và việc còn mở khi đổi ca.") {
        c.text =
          "Trưởng ca · " +
          (s.duty?.current === "ha" ? "Hà" : "Thành") +
          (s.onShift ? "    /    Vận hành · " + s.onShift : "");
        c.w = 450;
      }
      if (c.text === "Chưa có việc cần bàn giao." && d.shiftStatus === "none") {
        c.text = s.pendingShift
          ? "Có phiếu đang chờ nhận"
          : (s.openCount || 0) +
            " việc mở · " +
            Object.keys(alarmNames).length +
            " cảnh báo";
        c.w = 450;
      }
      if (c.text === "Chưa có việc cần bàn giao." && d.shiftStatus !== "none") {
        c.w = 414;
        c.text =
          (
            {
              incoming: "Có phiếu chờ nhận",
              sent: "Đang chờ nhận ca",
              accepted: "Đã nhận ca",
              delivered: "Đã bàn giao",
            } as Values
          )[d.shiftStatus] +
          " · " +
          (s.openCount || 0) +
          " việc mở";
      }
      if (c.text?.startsWith("Trạm 05 / Bể chứa")) {
        c.text = c.text.replace("Bể chứa", "Cảm biến mức");
        c.w = 285;
      }
      if (c.text === "Chưa có hồ sơ." && open.length) {
        c.text = open.length + " sự cố đang mở";
        c.w = 270;
      }
      if (
        [21, 22, 23, 24, 63, 65].includes(id) &&
        c.text?.match(/^3 cảnh báo.*sự cố$/)
      )
        c.text =
          "3 cảnh báo   ·   " +
          (open.length + (s.outstanding?.length || 0)) +
          " việc mở";
      if (c.text === "Nghi nhiễu (0)")
        c.text = "Nghi nhiễu (" + d.reviewCount + ")";
    }
    if (n.items?.some((c) => c.name === "Bản ghi 1")) journal(n, d, s);
    if (n.name === "Kết quả lọc") cases(n, d, s);
    if (n.name === "Đối chiếu" && n.h > 500) {
      const rows = report(s, d);
      n.items!.slice(1).forEach((row, i) => fill(row, rows[i]));
    }
    receipts(n, d, s);
    if (
      n.name?.startsWith("Nội dung bàn giao") &&
      n.items?.some((x) => x.name?.startsWith("INC-"))
    ) {
      const example = n.items.find((x) => x.name?.startsWith("INC-"))!;
      n.items = n.items.filter((c) => !c.name?.startsWith("INC-"));
      n.items.push(
        ...open.map((t, i) => {
          const row = structuredClone(example);
          row.y = 480 + i * 130;
          row.name = "ticket:" + t.id;
          const texts = textNodes(row);
          if (texts[0]) {
            texts[0].text =
              t.id +
              "     Trạm " +
              t.station +
              "   /   " +
              (t.device || alarmNames[t.station] || "Sự cố");
            texts[0].w = 560;
          }
          if (texts[1]) {
            texts[1].text =
              (t.followUp ? "Cần theo dõi" : "") +
              (t.followUp ? " · " : "") +
              t.status +
              "   ·   " +
              (t.worker || t.owner);
            texts[1].w = 540;
          }
          return row;
        }),
      );
      for (const line of s.outstanding || []) {
        const row = structuredClone(example);
        row.y = 480 + (n.items.length - 4) * 130;
        row.name = "work:" + line.split(" ")[0];
        const parts = line.split(" · "),
          cells = textNodes(row);
        cells[0].text = parts.slice(0, 2).join(" · ");
        cells[0].w = 590;
        cells[1].text = parts.slice(2).join(" · ");
        cells[1].w = 596;
        n.items.push(row);
      }
      n.name = "Vùng cuộn / Nội dung bàn giao";
    }
  }
  const base = origins[id] ?? id;
  const metrics = scope(d, base);
  for (const n of flatten(right)) {
    if (n.name?.match(/^→.*(10 phút|30 phút|2 giờ)$/) && n.items) {
      const on = n.name.endsWith(d.range || "30 phút");
      n.style = on ? 75 : 73;
      n.items[0].style = on ? 76 : 74;
    }
    if (
      n.h === 470 &&
      n.items?.some((c) => c.text === "Vùng tham chiếu") &&
      code !== "04"
    ) {
      n.items = [
        ...n.items.slice(0, 4),
        {
          name: "Xu hướng theo thời gian",
          x: 0,
          y: 60,
          w: 886,
          h: 410,
          style: 59,
        },
      ];
    }
    if (!n.text || n.name === "Giá trị") continue;
    if (id === 8) {
      const site = d.guideStation || d.station || "03",
        device =
          d.guideDevice ||
          (site === "05"
            ? "Cảm biến mức"
            : site === "04"
              ? "PLC trạm"
              : "Bơm 02"),
        issue = d.guideIssue || alarmNames[site] || "Kiểm tra trạng thái";
      if (n.text === "Trạm 03") n.text = "Trạm " + site;
      if (n.text === "Bơm 02") {
        n.text = device;
        n.w = 210;
      }
      if (n.text === "Áp suất cao") {
        n.text = issue;
        n.w = 345;
      }
      if (n.text.startsWith("Áp suất cao ·")) {
        n.text = issue + " · Trạm " + site + " / " + device;
        n.w = 770;
      }
      if (n.text.startsWith("1. "))
        n.text =
          "1.     Kiểm tra nguồn và thời điểm cập nhật tại Trạm " + site + ".";
      if (n.text.startsWith("2. ")) {
        n.text =
          "2.     " +
          (site === "04" || issue === "Mất kết nối"
            ? "Dữ liệu bị gián đoạn. Kiểm tra mốc cuối của " + device + "."
            : issue === "Mực nước cao"
              ? "Đối chiếu mực nước với chỉ báo của " + device + "."
              : issue === "Áp suất cao"
                ? "So sánh áp suất và lưu lượng tại " + device + "."
                : "Đối chiếu số đo và trạng thái của " + device + ".");
      }
      if (n.text.startsWith("3. "))
        n.text =
          "3.     " +
          (site === "04" || issue === "Mất kết nối"
            ? "Không suy ra trạng thái từ dữ liệu cũ."
            : s.unverified?.includes(pumpKey(site, device.slice(-2)))
              ? "Trạng thái chưa xác minh. Xem hồ sơ đối soát."
              : "Kiểm tra khoảng thiếu dữ liệu và quyền thao tác.");
      if (n.text.startsWith("Chưa có quy trình"))
        n.text = "Chưa có quy trình được duyệt · Đầu mối chưa xác minh.";
      if (n.text.startsWith("4. "))
        n.text = "4.     Kiểm tra việc mở tại trạm và ghi chú khi bàn giao.";
    }
    if ([18, 78].includes(id) && d.createStation) {
      if (n.text === "Áp suất cao")
        n.text = d.createCommand
          ? "Lệnh chưa xác minh"
          : alarmNames[d.createStation] || "Ghi nhận tại trạm";
      if (
        (n.text === "6,2 bar" && d.createStation !== "03") ||
        (n.text === "6,2 bar" && d.createCommand)
      ) {
        n.text = d.createCommand || "—";
        n.w = 360;
      }
      if (n.text.includes("13/12/2026") && n.text.includes("·")) {
        const at =
          (d.createCommand &&
            s.logs.find((e) => e.ref === d.createCommand)?.at) ||
          s.started;
        n.text = clock(at).slice(0, 5) + " · " + today(at);
      }
    }

    if ([9, 12].includes(id) && n.text.includes("    ·    ") && n.y === 296)
      n.w = 800;
    if (id === 12 && n.text.startsWith("Áp suất Bơm 02    ·")) {
      const signal = d["9Tín hiệu"] || "Áp suất Bơm 02";
      n.text =
        signal +
        "    ·    — " +
        (signal === "Mực nước" ? "m" : signal === "Lưu lượng" ? "m³/h" : "bar");
    }
    if (id === 30 && n.text === "Đang kiểm tra   ·   Bảo") {
      n.text = "Đang kiểm tra   ·   Xem lý do";
      n.w = 580;
    }
    if (
      id === 13 &&
      n.text.startsWith("Đang chạy   ·") &&
      s.stopped.includes(pumpKey(d.deviceStation, d.devicePump))
    )
      n.text = "Đã dừng";
    if (id === 13 && n.text.startsWith("Đang chạy   ·")) {
      const key = pumpKey(d.deviceStation, d.devicePump);
      if (s.unverified?.includes(key) || d.deviceStation === "04")
        n.text = "Chưa xác minh";
      else if (s.pending?.includes(key)) n.text = "Đang chờ PLC";
    }
    if (id === 13 && n.text === "Đã kết nối" && d.deviceStation === "04")
      n.text = "Mất kết nối";

    if ([13, 14, 15, 50, 51, 52, 53, 54, 55, 85, 86].includes(id)) {
      const pump = d.devicePump,
        station = d.deviceStation;
      const bar =
        station === "03"
          ? pump === "02"
            ? "6,2"
            : "4,3"
          : readings[station]?.[0] || "—";
      n.text = n.text
        .replaceAll("Trạm 03", "Trạm " + station)
        .replaceAll("Bơm 01", "Bơm " + pump)
        .replaceAll("4,3 bar", bar + " bar");
      if (id >= 85)
        n.text = n.text
          .replace("Cường", d.actor)
          .replace("PLC-110", s.restart?.ref || "—");
    }
    if ([29, 30, 32, 79].includes(id)) {
      if (n.text === "2 yêu cầu")
        n.text = jobs.filter((j) => j.kind === "review").length + " yêu cầu";
      if (n.text.startsWith("Kết quả đã gửi đến"))
        n.text = "Kết quả đã gửi đến Cường.";
    }
    if ([16, 26].includes(base)) {
      if (n.text.startsWith("Ca đêm   /")) {
        n.text = metrics.from + " – " + metrics.to;
        n.w = 310;
        n.x = Math.min(n.x, 1570);
      }
      if (n.text.startsWith("Đã có đủ 6")) n.text = comparison(s, d);
    }
    if ([17, 19, 20, 74, 75, 76, 77].includes(id) && n.text === "INC-103")
      n.text = s.active;
    if ([18, 78].includes(id) && d.createStation)
      n.text = n.text.replace(
        /Trạm 0[35]   \/   .*/,
        "Trạm " +
          d.createStation +
          "   /   " +
          (d.createCommand
            ? "Bơm " + d.createPump
            : d.createStation === "05"
              ? "Cảm biến mức"
              : d.createStation === "04"
                ? "PLC trạm"
                : "Bơm " + (d.createPump || "02")),
      );
  }
  return root;
}
