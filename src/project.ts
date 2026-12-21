import { projectStationAlarm } from "./stationAlarms";
import progress from "./progress.json";
import { origins } from "./routes";
import { flatten, type Item } from "./model";
import { stationView, readings } from "./stations";
import {
  clock,
  duration,
  titles,
  today,
  stations,
  stationSignal,
  alarmNames,
  alarmSummary,
  captureAlarm,
  type Shared,
  type Job,
  type Overview,
  pumpKey,
} from "./records";
import { matchLog, type Values } from "./service";
import { report, comparison } from "./analytics";
function mergeIncidentSteps(bar: Item) {
  const parts = bar.items;
  if (!parts || parts[1]?.text !== "Lập sự cố" || parts[9]?.name !== "Hoàn thành")
    return;

  // The third marker already carries the active or verified state of the case.
  const steps = parts.slice(0, 8);
  for (const [i, part] of steps.entries()) {
    const start = Math.floor(i / 3) * 365;
    part.x = start + [0, 54, 190][i % 3];
    if (i % 3 === 2) part.w = 136;
  }
  steps[6].name = "Xử lý và hoàn thành";
  steps[7].text = steps[6].name;
  steps[7].w = bar.w - steps[7].x;
  bar.items = steps;
}

function alarmView(root: Item, events: Shared["alarmEvents"], ack: string[]) {
  const active = Object.keys(events ?? {}).filter((k) => !events?.[k]?.clearedAt);
  const pending = active.filter(k => !ack.includes(k) && !events?.[k]?.recoverAt &&
    events?.[k]?.acknowledgedAt == null).length;
  for (const n of flatten(root)) {
    if (n.items?.some(c=>c.name?.includes("C2 / Dòng cảnh báo")) && n.w>=1800) {
      // The exported top strip is a sample bound to station 03. Replace it
      // before filtering station-specific links so recovery cannot hide it.
      const strip = n.items.find(c => c.y === 64 && c.w === 1920 && c.name?.startsWith("→a3 |"));
      if (strip) {
        strip.name = "live:monitorBanner";
        delete strip.items;
      }
      // The activity log hit area still uses the original "hci" layer name.
      n.items = n.items.filter(c =>
        !c.name?.includes("C2 / Dòng cảnh báo") &&
        !(c.y >= 1024 && /→(review|cases|history|hci) \|/.test(c.name ?? ""))
      );
      n.items.push({name:"live:monitor",style:0,x:32,y:804,w:1856,h:n.h-804-8});
    }
    if (n.items) {
      const account = n.items.find(c => c.name?.startsWith("→roles |") && c.text && c.text !== "⌄");
      const chevron = n.items.find(c => c.name === "→roles | ⌄");
      if (account && chevron) chevron.y = account.y + (account.h - chevron.h) / 2;
      // Reserve space for eight digits on the live clocks and the alarm detail strip.
      if (["Tiêu đề màn giám sát","Thanh điều hành / C2","Thanh điều hành / Phiên làm việc"].includes(n.name??"")) {
        for (const c of n.items) if (/^\d{2}:\d{2}:\d{2}$/.test(c.text??"")) c.w=134;
      }
      if(n.items.some(c=>c.y===72 && c.x===24 && /^\d{2}:\d{2}$/.test(c.text??""))) {
        for(const c of n.items) if(c.y===72 && c.x===108) c.x=138;
      }
      const site = n.name?.match(/^→s([1-6]) .*Thẻ trạm/)?.[1];
      if (site && active.includes("0"+site) && ["1","2","6"].includes(site)) {
        const badge=flatten(n).find(v=>v.items?.some(t=>t.text==="Không cảnh báo" || t.text==="No alarms"));
        if(badge){
          badge.style=36;
          for(const v of textNodes(badge)){
            v.text=v.text==="No alarms"?"◆ High pressure":"◆ Áp suất cao";
            v.style=10;
          }
        }
      }
      if (site && ["3","4","5"].includes(site) && !active.includes("0" + site)) {
        const restored = !!events?.["0" + site]?.clearedAt;
        for (const item of flatten(n)) {
          if (
            [32, 33, 36].includes(item.style ?? -1) &&
            item.items?.some((v) => v.text?.match(/^[▲◆■]/))
          ) {
            item.style = 25;
            for (const label of item.items)
              if (label.text) {
                label.text = /[à-ỹ]/iu.test(label.text)
                  ? "Không cảnh báo"
                  : "No alarms";
                label.style = 26;
              }
          }
          if (site === "3" && item.text?.match(/^6[,.]2 bar$/)) {
            item.text = !restored ? "— bar" : item.text.includes(",") ? "4,1 bar" : "4.1 bar";
            item.style = 17;
          }
          if (site === "5" && item.text?.match(/^2[,.]8$/)) {
            item.text = !restored ? "—" : item.text.includes(",") ? "2,4" : "2.4";
            item.style = 12;
          }
          if (site === "4" && item.text?.match(/^(Từ |Since )/)) {
            item.text = !restored ? "—" : item.text.startsWith("Từ") ? "Kết nối" : "Online";
            item.style = 17;
          }
        }
      }
      const rows = n.items.filter(
        (c) =>
          c.name?.includes("C2 / Dòng cảnh báo") ||
          c.name?.includes("T07 / AL-"),
      );
      const slots = rows.map((r) => r.y);
      let i = 0;
      let showDetail = true;
      n.items = n.items.filter((c) => {
        if (rows.length && c.text?.match(/^(Chi tiết|Details).*›/)) {
          if (!showDetail) return false;
          c.y = slots[i - 1] + 14;
        }
        const key = c.name?.match(/^(?:Vùng bấm · )?→a([345]) /)?.[1];
        const station = key
          ? "0" + key
          : c.name?.includes("T07 / AL-")
            ? c.name.match(/Trạm (0[345])/)?.[1]
            : undefined;
        if (station) showDetail = active.includes(station);
        if (station && !showDetail) return false;
        if (rows.includes(c)) c.y = slots[i++];
        return true;
      });
      if (rows.length && !i)
        n.items.push({
          x: 38,
          y: slots[0],
          w: 580,
          h: 50,
          style: 130,
          text: "Không có cảnh báo hiện hành.",
        });
    }
    if (!n.text) continue;
    if (n.text.match(/^(Cảnh báo hiện hành|Active alarms) \(3\)$/))
      n.text = n.text.replace("(3)", "(" + active.length + ")");
    if (events?.["04"]?.clearedAt) {
      if (n.text.includes("5/6")) n.text = n.text.replace("5/6", "6/6");
      if (n.text.includes("Trạm 04 mất kết nối PLC"))
        n.text = "Trạm 04 đã có tín hiệu trở lại.";
    }
    if (/^[▲◆■]/.test(n.text)) {
      n.text = n.text
        .replace("1 critical", Number(active.includes("03")) + " critical")
        .replace("1 high", active.filter(k=>k!=="03" && k!=="04").length + " high")
        .replace("1 medium", Number(active.includes("04")) + " medium")
        .replace("1 khẩn cấp", Number(active.includes("03")) + " khẩn cấp")
        .replace("1 cao", active.filter(k=>k!=="03" && k!=="04").length + " cao")
        .replace("1 trung bình", Number(active.includes("04")) + " trung bình");
    }
    if (n.name === "Giá trị" || n.name === "Mô tả đầy đủ") continue;
    n.text = n.text
      .replace(/^3 cảnh báo hiện hành/, active.length + " cảnh báo hiện hành")
      .replace(/^-?\d chưa nhận$/, pending + " chưa nhận")
      .replace(/^-?\d unacknowledged/, pending + " unacknowledged");
    if (n.name === "live:monitor") continue;
    // Match only the standalone minute placeholders in exported alarm layers.
    // Full event times can themselves contain a sequence such as 02:59.
    if (n.text.includes("13/12/2026")) continue;
    const time = n.text.match(/(?<![\d:])(03:02|02:56|02:59)(?![\d:])/)?.[1];
    if (time) {
      const event = events?.[time === "03:02" ? "03" : time === "02:56" ? "05" : "04"];
      const standalone=n.text===time;
      n.text=n.text.replace(time,event ? clock(event.occurredAt) : "—");
      if (standalone) n.w=n.x===36?86:96;
      else if (n.text.startsWith("Từ ") || n.text.startsWith("Since ")) n.w=158;
      else if (n.w<500) n.w+=56;
    }
  }
}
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
      row.journalEntry = e;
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
        {...d, "16Loại thao tác": ""},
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
function receipts(n: Item, d: Values, s: Shared) {
  const history=s.handoverHistory?.length ? s.handoverHistory : s.received;
  if (n.name === "Phiếu đã xác nhận" && n.items?.length) {
    const old = n.items,
      first = old[0];
    n.name = "Vùng cuộn / Phiếu đã xác nhận";
    n.items = [
      ...history.map((r) => {
        const row = structuredClone(first);
        row.name = r.id;
        fill(row, [
          r.id,
          today(r.at) + " · " + clock(r.at),
          r.sender,
          r.recipient,
          r.withdrawn ? "Đã thu hồi" : r.pending ? "Chờ nhận" : "Đã nhận · " + r.alarms.length + " cảnh báo · " + r.open.length + " việc mở",
        ]);
        textNodes(row).at(-1)!.w = 413;
        return row;
      }),
    ].map((c, i) => ({ ...c, y: i * 110 }));
    if (!history.length)
      n.items = [
        {
          x: 36,
          y: 36,
          w: 1500,
          h: 50,
          text: "Chưa có phiếu bàn giao liên quan đến bạn.",
          style: 130,
        },
      ];
  }
  if (n.name === "Phiếu đã lưu") {
    n.items = n.items?.filter(c => c.name !== "×" && !c.text?.startsWith("Nội dung tại thời điểm"));
    const r = d.receipt ? history.find(x => x.id === d.receipt) : history[0];
    if (!r) {
      n.items = (n.items || []).filter(c => c.name === "Đóng");
      n.items.push({ x:42, y:48, w:900, h:50, style:251, text:"Không tìm thấy phiếu bàn giao." });
      return;
    }
    const sent = r.pending || r.withdrawn;
    const rowsFor = (text: string, width: number) =>
      text.split("\n").reduce((sum,line) => sum + Math.max(1, Math.ceil(line.length / width)), 0);
    for (const c of n.items || []) {
      if (sent && c.name === "Đã nhận ca") {
        c.items = [{x:0,y:4,w:154,h:28,style:8,text:r.withdrawn ? "Đã thu hồi" : "Chờ nhận"}];
        c.style = 59;
      }
      if (sent && c.text === "Thời điểm nhận") {
        c.text = r.withdrawn ? "Thời điểm thu hồi" : "Thời điểm gửi";
        c.w = 350;
      }
      if (c.text?.includes("SH-108")) c.text = c.text.replace("SH-108", r.id);
      if (c.y === 168) {
        c.text =
          c.x < 400
            ? r.sender
            : c.x < 800
              ? r.recipient
              : today(r.at) + " · " + clock(r.at);
        c.w = 355;
      }
      if (c.y === 630) {
        const note = r.note || (r.snapshotMissing && r.withdrawn ? "Không có ghi chú đã lưu" : "—");
        c.items = [{x:0,y:0,w:c.w-20,h:32*rowsFor(note,90),text:note,style:c.style}];
        delete c.text;
        c.name = "Vùng cuộn / Ghi chú phiếu";
        c.style = 59;
        c.h = 82;
      }
      if (c.name === "Sự cố khi nhận" || c.name === "Cảnh báo khi nhận") {
        const lines = c.name.startsWith("Sự cố") ? r.open : r.alarms;
        if (c.name.startsWith("Sự cố")) {
          c.items![0].text = sent ? "Việc mở khi gửi" : "Việc mở khi nhận";
          c.items![0].w = 480;
        }
        if (sent && c.name === "Cảnh báo khi nhận") {
          c.items![0].text = "Cảnh báo khi gửi";
          c.items![0].w = 480;
        }
        let top = 0;
        const empty = r.snapshotMissing ? "Phiếu cũ chưa lưu danh sách này." : "Không có";
        c.items = [
          c.items![0],
          {
            x: 24,
            y: 74,
            w: 568,
            h: 210,
            style: 59,
            name: "Vùng cuộn / Nội dung",
            items: (lines.length ? lines : [empty]).map(text => {
              const h = Math.max(64, 32 * rowsFor(text, 42));
              const row = { x:0, y:top, w:554, h, text, style:130 };
              top += h + 10;
              return row;
            }),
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
  const finished = events.find(e=>e.action===titles.finish);
  const multipleDays=events.some(e=>today(e.at)!==today(ticket.at));
  const rows = events.map((e, i) => ({
    x: 0,
    y: i * 56,
    w: 1040,
    h: 56,
    name: "Sự kiện " + ticket.id,
    style: 59,
    items: [multipleDays ? today(e.at).slice(0,5)+" "+clock(e.at) : clock(e.at), e.actor, e.action, e.result].map((text, j) => ({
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
    if (c.y === 418) {
      c.text = multipleDays ? "Ngày / giờ" : today(ticket.at);
      c.w = 136;
    }
    if (c.y === 717) {
      c.w = 1048;
      c.text = "Thời gian xử lý (giờ:phút:giây)    ·    " +
        (finished && finished.at >= ticket.at ? duration((finished.at-ticket.at)/1000) : "—");
    }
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
// The exported diagram embeds the selection frame inside pump 02.
// Move that same frame on the cloned scene without changing the equipment state.
function focusPump(workspace: Item, signal: string) {
  const controls=flatten(workspace).filter(n=>/^→[ps][1-6] \| Bơm 0[12]$/.test(n.name??""));
  const frame=controls.flatMap(n=>n.items??[]).find(n=>n.name==="Bơm đang chọn");
  for(const n of controls) {
    const label=n.items?.find(child=>/^Bơm 0[12]$/.test(child.text??""));
    if(!label || !n.items) continue;
    const active=signal==="Áp suất "+label.text;
    if (n.style===73 || n.style===75) {
      n.style=active?75:73;
      label.style=active?76:74;
    } else if (frame) {
      n.items=n.items.filter(child=>child!==frame);
      label.style=active?66:61;
      if(active) n.items.unshift({...frame,x:label.x,y:label.y,w:label.w,h:label.h});
    }
  }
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
    alarmView(root, overview.alarmEvents, overview.acknowledged);
    return root;
  }
  const model = id === 9 ? stationView(source, id, d) : source;
  const root = model === source ? structuredClone(source) : model;
  const right = root.w === 3840 ? root.items![1] : root;
  if ([18, 78].includes(id) && !d.createStation)
    d = { ...d, createStation: id === 78 ? "03" : "05" };
  const code =
    stations[id] || (id === 9 ? d["9Trạm"]?.slice(-2) : d.station) || "03";
  if ([1,2,3,80,81,82,84].includes(id)) focusPump(right,stationSignal(code,d));
  if (id === 9 && diagram?.name === "Sơ đồ và số đo / Trạm " + code) {
    const slot = flatten(right).find((n) =>
      n.name?.startsWith("Sơ đồ và số đo / Trạm"),
    );
    if (slot)
      Object.assign(slot, structuredClone(diagram), { x: slot.x, y: slot.y });
  }
  const count = Object.keys(s.alarmEvents ?? {}).filter(
    (k) => !s.alarmEvents?.[k]?.clearedAt,
  ).length;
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
        cells[1].text = "Người gắn cờ: " + other.actor + " · " + other.status;
        for (const c of cells) {
          c.name = "Giá trị";
          c.w = 585;
        }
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
      if (/^-?\d chưa nhận$/.test(c.text!))
        c.text = 3 - Object.keys(s.ack).length + " chưa nhận";
      if (c.text?.match(/^-?\d unacknowledged/))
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
          : (s.openCount || 0) + " việc mở · " + count + " cảnh báo";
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
      if (c.text === "Nghi nhiễu (0)")
        c.text = "Nghi nhiễu (" + d.reviewCount + ")";
    }
    if (n.items?.some((c) => c.name === "Bản ghi 1")) journal(n, d, s);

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
      n.items = n.items.filter((c) => !c.name?.startsWith("INC-") && !c.name?.startsWith("T07 / AL-"));
      const sources=Object.values(s.alarmEvents ?? {}).filter(e=>!e.clearedAt);
      sources.forEach((e,i)=>{
        const row=structuredClone(example);
        row.y=90+i*130;
        row.name="alarm:"+e.id;
        const [head,body]=textNodes(row);
        head.text="Trạm "+e.station+" · "+e.device+" · "+clock(e.occurredAt);
        body.text=alarmNames[e.station]+" · "+(e.recoverAt?"Chờ phục hồi":s.ack[e.station]?"Đã nhận":"Chưa nhận");
        n.items!.push(row);
      });
      n.items.push(
        ...open.map((t, i) => {
          const row = structuredClone(example);
          row.y = 90 + count * 130 + i * 130;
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
        row.y = 90 + (n.items.length - 1) * 130;
        row.name = "work:" + line.split(" ")[0];
        const parts = line.split(" · "),
          cells = textNodes(row);
        cells[0].text = parts.slice(0, 2).join(" · ");
        cells[0].w = 590;
        cells[1].text =
          parts.slice(3, 5).join(" · ") +
          (parts[5]?.includes("Chưa phân công") ? " · Chưa phân công" : "");
        cells[1].h = 54;
        cells[1].w = 596;
        n.items.push(row);
      }
      n.name = "Vùng cuộn / Nội dung bàn giao";
    }
  }
  const base = origins[id] ?? id;
  for (const n of flatten(right)) {
    if (n.name?.match(/^→.*(10 phút|30 phút|2 giờ)$/) && n.items) {
      const on = n.name.endsWith(d.range || "30 phút");
      n.style = on ? 75 : 73;
      n.items[0].style = on ? 76 : 74;
    }
    if (
      n.h === 470 &&
      n.items && (n.items.some((c) => c.text === "Vùng tham chiếu") || n.name === "Áp suất Bơm 02")
    ) {
      n.items = [{name:"live:stationTrend",x:0,y:0,w:886,h:470,style:0}];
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
      const unlinked =
        !d.createCommand &&
        (d.createAlarm === "" || s.alarmEvents?.[d.createStation]?.clearedAt);
      if (n.text === "Cảnh báo nguồn" && (unlinked || d.createCommand))
        n.text = d.createCommand ? "Lệnh nguồn" : "Ghi nhận tại trạm";
      if (n.text === "Áp suất cao" || n.text === "Mực nước cao")
        n.text = unlinked
          ? "Không gắn cảnh báo"
          : d.createCommand
            ? "Lệnh chưa xác minh"
            : alarmNames[d.createStation] || "Ghi nhận tại trạm";
      if (["6,2 bar", "2,8 m"].includes(n.text)) {
        const event = s.alarmEvents?.[d.createStation];
        n.text = d.createCommand || (!unlinked && event && (!d.createAlarm || event.id === d.createAlarm)
          ? captureAlarm(event).reading : undefined) || "—";
        n.w = 590;
      }
      if (n.text.includes("13/12/2026") && n.text.includes("·")) {
        const source = s.alarmEvents?.[d.createStation];
        const at = d.createCommand
          ? s.logs.find((e) => e.ref === d.createCommand)?.at
          : source && !source.clearedAt && (d.createAlarm == null || d.createAlarm === source.id)
            ? source.occurredAt
            : undefined;
        n.w = 360;
        n.text = at
          ? clock(at) + " · " + today(at)
          : "Chưa xác định";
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
          .replace("PLC-110", d.requestCommand || s.restart?.ref || "—");
    }
    if ([29, 30, 32, 79].includes(id)) {
      if (n.text.startsWith("Kết quả đã gửi đến"))
        n.text = "Kết quả đã gửi đến Cường.";
    }
    if ([16, 26].includes(base)) {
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
  alarmView(root, s.alarmEvents, Object.keys(s.ack));
  projectStationAlarm(right, id, code, s);
  const workspace = right.items?.find((x) => x.name === "02 / Thao tác");
  const chosen = s.tickets.find((x) => x.id === s.active);
  if (workspace?.items) {
    // Remove redundant header captions only, preserving record and filter counts.
    workspace.items = workspace.items.filter(item => {
      if (!item.text || item.y < 65 || item.y > 160) return true;
      if ([16, 26].includes(base) && item.text.startsWith("Ca đêm   /")) return false;
      if ([30, 32].includes(id) && item.text === "2 yêu cầu") return false;
      if ([21, 22, 63, 65].includes(id) && /^\d+ cảnh báo\s*·\s*\d+ (sự cố|việc còn mở)$/.test(item.text)) return false;
      return true;
    });
    if (id === 26) workspace.items.push({
      x:800, y:979, w:258, h:36, text:"Số liệu hệ thống cũ", style:130, name:"caseAction:Số liệu hệ thống cũ",
    });
    if (id === 8) {
      workspace.items = workspace.items.filter(
        (n) =>
          n.y !== 836 &&
          !(n.name === "Divider" && n.x === 958) &&
          !flatten(n).some((x) => x.text === "Tình hình ca trực"),
      );
      for (const n of workspace.items) {
        if (n.name === "Ngữ cảnh" && n.items) {
          n.items = n.items.filter(c => !/^(Vùng bấm · )?(Xem 6 trạm|Danh sách cảnh báo)$/.test(c.name || c.text || ""));
        }
        if (n.y === 278 && n.x === 40) {
          n.w = 1840;
          if (n.items) n.items = n.items.filter(c => c.name !== "→back | Quay lại");
        }
      }
      workspace.items.push(
        {
          x: 990,
          y: 312,
          w: 810,
          h: 42,
          text: "Quy trình và đầu mối",
          style: 251,
        },
        {
          x: 990,
          y: 380,
          w: 810,
          h: 42,
          style: 130,
          text: "Chưa có quy trình được duyệt · Đầu mối chưa xác minh.",
        },
        {
          x: 990,
          y: 438,
          w: 810,
          h: 48,
          style: 130,
          text: "Liên hệ trưởng ca trực qua kênh đã xác minh trước khi thao tác.",
        },
      );
    }
  }
  for (const node of flatten(right)) {
    if (
      node.name === "Trạng thái hồ sơ" ||
      ["Chờ tiếp nhận", "Đang xử lý", "Đã xử lý"].includes(node.name || "")
    ) {
      const badge = node.items?.find((x) => x.text);
      const status = node.w === 220 ? chosen?.status : badge?.text;
      if (badge && status) {
        const index = ["Chờ tiếp nhận", "Đang xử lý", "Đã xử lý"].indexOf(
          status,
        );
        if (index >= 0) {
          node.name = "Trạng thái hồ sơ";
          node.style = [305, 308, 316][index];
          badge.text = status;
          badge.name = "status" + index;
          badge.x = 0;
          badge.w = node.w;
          badge.style = [306, 309, 317][index];
        }
      }
    }
    if (node.name?.startsWith("Tiến trình /")) {
      if (
        id === 76 &&
        s.tickets.find((x) => x.id === s.active)?.status === "Chờ tiếp nhận"
      )
        Object.assign(node, structuredClone(progress[0]));
      if (id === 13 && d.reqWaiting)
        Object.assign(node, structuredClone(progress[1]));
      mergeIncidentSteps(node);
    }
    if (d.caseBlocked && node.name === "Chi tiết hồ sơ") {
      node.items = [
        { x: 46, y: 58, w: 1000, h: 45, style: 130, text: d.caseBlocked },
      ];
    }
    if (d.caseBlocked && node.name?.startsWith("Tiến trình /")) node.items = [];
    if ((node.name === "Xóa bộ lọc" && (node.w === 162 || base === 26 && node.w === 252)) ||
        (base === 16 && node.name === "→16 | Xóa bộ lọc" && node.w === 180)) {
      node.x += node.w - 136;
      node.w = 136;
      node.y += 4;
      node.h = 40;
      for (const ch of node.items ?? []) {
        ch.x = (136 - ch.w) / 2;
        ch.y = (40 - ch.h) / 2;
      }
    }
  }
  if (workspace?.items) {
    if ([18,78].includes(id) && !d.createCommand && d.createAlarm) {
      const source = workspace.items.find(n => n.name === "Nguồn sự cố");
      const alarm = s.alarmEvents?.[d.createStation];
      if (alarm && !alarm.clearedAt && alarm.id === d.createAlarm) {
        source?.items?.push({x:32,y:604,w:636,h:64,style:130,text:"Mã cảnh báo   ·   " + alarm.id});
      }
    }
    if ([29, 30, 31, 79].includes(id)) {
      const context = workspace.items.find(n => n.name === "Ngữ cảnh và hồ sơ");
      const job = jobs.find(j => j.kind === "review" && j.id === d.activeReview);
      const drafting = (id === 29 || id === 79) && !["sent","examined"].includes(d.reviewState);
      const event = s.alarmEvents?.[id === 79 ? "05" : "03"];
      const source = drafting
        ? event && !event.clearedAt ? captureAlarm(event) : undefined
        : job?.reviewDetail?.alarmSource;
      const first = context?.items?.find(n => n.y === 90);
      const title = id === 29 || id === 79 ? "Gắn cờ nghi nhiễu" : "Rà soát nhiễu";
      const heading = workspace.items.find(n => n.text === title);
      if (heading) {
        const back = {name:"live:reviewBack",x:heading.x,y:96,w:224,h:48,style:0};
        heading.x = back.x + back.w + 20;
        workspace.items.splice(workspace.items.indexOf(heading), 0, back);
      }
      if (first && id === 30) {
        first.name = "live:reviewSource";
        delete first.items;
      } else if (first) {
        const [heading, value] = textNodes(first);
        if (heading && value) {
          if (source) heading.text = "Trạm " + source.station + "   /   " + source.device;
          else if (id !== 31) heading.text = alarmNames[id === 79 ? "05" : "03"];
          value.text = source ? alarmSummary(source) : "Chưa có số đo được lưu";
          heading.w = value.w = 605;
        }
      }
      if (id !== 30 && source && context?.items) {
        const lines = [
          "Phát sinh   ·   " + clock(source.occurredAt) + "   ·   " + today(source.occurredAt),
          "Mã cảnh báo   ·   " + source.id,
        ];
        lines.forEach((text,index) => context.items!.push({
          x: 32, y: (id === 31 ? 500 : 382) + index * 50, w: 638, h: 42,
          style: 130, text,
        }));
      }
    }
    const nav = workspace.items.filter(c=>c.y===0 && c.h===64 && c.w===192 && c.x!==384).sort((a,b)=>a.x-b.x);
    workspace.items = workspace.items.filter(c=>
      !(c.y===0 && c.h===64 && c.x===384) &&
      !/Mở biểu đồ|View trend/.test(c.name ?? "") &&
      !(base===16 && (c.name==="Loại thao tác" || c.text==="Loại thao tác")));
    nav.forEach((c,i)=>{
      c.x=i*1920/9;
      c.w=1920/9;
      for(const ch of c.items ?? []) ch.x=(c.w-ch.w)/2;
    });
    if(id===4 && workspace.items.some(t=>t.y===0&&t.w===240)){
      const template=workspace.items.find(t=>t.y===0&&t.w===240)!;
      workspace.items=workspace.items.filter(t=>t.y!==0||t.w!==240);
      const names=["→2 | Trạm bơm","→5 | Cảnh báo","→13 | Xin quyền","→17 | Sự cố","→29 | Rà soát nhiễu","→21 | Bàn giao","→26 | Báo cáo","→16 | Nhật ký","→8 | Hướng dẫn"];
      workspace.items.unshift(...names.map((name,i)=>{
        const c=structuredClone(template);
        c.name=name;c.x=i*1920/9;c.w=1920/9;
        for(const ch of textNodes(c)){ch.text=name.split(" | ")[1];ch.w=c.w;ch.x=0;}
        return c;
      }));
    }
    if (id === 5) {
      workspace.items = [
        ...nav,
        { name: "live:alarms", style: 0, x: 40, y: 94, w: 1840, h: 880 },
      ];
    }
    if (id === 90 || id === 91) {
      root.name = id === 90 ? "90 · Giám sát bàn giao" : "91 · Giám sát rà soát nhiễu";
      workspace.items = [...nav, {
        name: id === 90 ? "live:leadHandovers" : "live:leadReviews",
        x: 40, y: 94, w: 1840, h: 880, style: 0,
      }];
    }
    if(id===89) {
      root.name="89 · Danh sách sự cố";
      workspace.items=[...nav,{name:"live:incidents",style:0,x:40,y:94,w:1840,h:880}];
    }
    if(id===87 || id===88) {
      root.name=id===87?"87 · Danh sách xin quyền":"88 · Chi tiết xin quyền";
      workspace.items=[...nav,{name:id===87?"live:requests":"live:requestMissing",style:0,x:40,y:94,w:1840,h:880}];
    }
    if ([13,14,15,50,51,52,53,54,86].includes(id)) {
      const info = workspace.items.find(n=>n.name===(id===86?"Ngữ cảnh và hồ sơ":"Thông tin yêu cầu"));
      const action = workspace.items.find(n=>n.x===774 && n.w===1106);
      if (info?.items && action) {
        workspace.items=workspace.items.filter(n=>n.y===0 || n.y>=150 && (id!==86 || n.y>=202));
        workspace.items.push({name:"live:requestHeading",x:40,y:79,w:1840,h:61,style:0});
        if(id===13 && !d.reqWaiting) {
          info.items=info.items.filter(n=>n.y!==108 && n.y!==145);
          info.items.push({name:"live:requestDevice",x:30,y:100,w:642,h:114,style:0});
        } else {
          info.name="Thông tin yêu cầu";
          info.items=[{name:"live:requestInfo",x:30,y:26,w:642,h:info.h-50,style:0}];
          if(d.archivedRequest || id===13) {
            action.name="Theo dõi yêu cầu";
            action.items=[{name:"live:followRequest",x:34,y:26,w:1038,h:action.h-50,style:0}];
          }
        }
      }
    }
    if(base===16) for(const c of workspace.items){
      const index=[40,372,704,1036].indexOf(c.x);
      if(index<0 || ![196,235].includes(c.y)) continue;
      c.x=40+415*index;
      if(c.y===235){
        c.w=393;
        for(const ch of c.items??[]) if(ch.x>240) ch.x+=83;
      }
    }
    for(const c of workspace.items){
      if(c.name==="Chi tiết hồ sơ" && c.items && !d.caseBlocked){
        if([17,74].includes(id)){
          c.items=c.items.filter(z=>z.y<350 || z.y>=680);
          c.items.push({x:32,y:360,w:1048,h:66,name:"live:assignee",style:0});
        }
        if (d.supervise && chosen && chosen.status !== "Đã xử lý" && [17,74,19,75,76].includes(id)) {
          const intake = id === 17 || id === 74;
          // Keep the supervisor controls with the assignee and leave the footer fixed.
          if (!intake) {
            for (const field of c.items) {
              if (field.y >= 266 && field.y < 680) field.y += 60;
            }
          }
          c.items.push({name:"live:caseControls",x:554,y:intake?290:253,w:526,h:54,style:0});
        }
      }
    }
    if ([17,19,20,74,75,76,77].includes(id) && chosen && !d.caseBlocked) {
      const detail=workspace.items.find(n=>n.name==="Chi tiết hồ sơ");
      if(detail?.items) {
        const live=(name:string,x:number,y:number,w:number,h:number):Item=>({name:"live:"+name,x,y,w,h,style:0});
        // Keep the original task controls, verification dialogs and history bindings.
        detail.y=278;
        detail.h=700;
        detail.items=detail.items.filter(n=>n.y>=266 || n.name==="live:caseControls");
        for(const n of detail.items) n.y-=90;
        detail.items.unshift(live("incidentTeam",32,18,1048,140));
        if(d.take && !d.supervise && chosen.status==="Đang xử lý") {
          for (const field of detail.items) if (field.y>=176 && field.y<590) field.y+=60;
          detail.items.push({x:810,y:166,w:270,h:48,text:"Nhận việc",style:130,name:"caseAction:Nhận việc"});
        }
        const info:Item={name:"Thông tin sự cố",style:detail.style,x:40,y:278,w:700,h:700,
          items:[live("incidentInfo",30,26,640,648)]};
        workspace.items=[...nav,live("incidentHeading",40,79,1840,61),
          live("incidentSteps",40,154,1840,104),info,detail];
      }
    }
  }
  return root;
}
