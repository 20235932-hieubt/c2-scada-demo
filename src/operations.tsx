import { stations, stationRoute, today, clock } from "./records";
import { ShiftPanel, type Panel } from "./ShiftPanel";
import { titles, alarmNames, scenarios } from "./records";
import { matches, comparison, report, scope } from "./analytics";
import { destination, visible } from "./workflow";
import { contextual } from "./contextual";
import { Auth } from "./auth";
import { roles, canView, allowed } from "./access";
import { useContext, useRef } from "react";
import Calendar from "./Calendar";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Screen, useScreenNavigation } from "./display";
import { useForm } from "react-hook-form";
import { flatten, label, type Item } from "./model";
import { menus, routes, origins, menuKey } from "./routes";
import { login, read, save, download, outcomes, type Values } from "./service";
import css from "./App.module.css";
type Popup = {
  x: number;
  y: number;
  options: string[];
  pick: (value: string) => void;
};
type Binding = {
  prefetch?: number;
  title?: string;
  value?: string;
  field?: ReactNode;
  hidden?: boolean;
  click?: (e: MouseEvent) => void;
};
const editable =
  /^(Lý do dừng|Ý kiến trưởng ca|Mô tả|Nội dung cập nhật|Ghi chú bàn giao|Kết luận$|Lý do nghi nhiễu|Bằng chứng  |Kết luận kiểm tra|Phản hồi  )/;
export function useOperations(id: number, scene?: Item, navigating = false) {
  const navigate = useScreenNavigation();
  const { display } = useContext(Screen);
  const auth = useContext(Auth)!;
  const profile = auth.profile;
  const user = profile?.user || "guest";
  const w = auth.inbox;
  const [draft, setData] = useState(() => read(user));
  const locked =
    !!w &&
    ((id === 13 && w.request === "waiting") ||
      ([29, 79].includes(id) && ["sent", "examined"].includes(w.review)) ||
      (id === 22 &&
        (w.shift === "sent" || (w.shift === "delivered" && !draft.recipient))));
  const [sending, setSending] = useState(false);

  const busy = useRef(false);
  const shared = w?.shared;
  const sim = shared?.simulation;
  const [preview, setPreview] = useState(false);
  const [scenario, setScenario] = useState<keyof typeof scenarios>("03");
  const f = w?.fields || {};
  const ticket = shared?.tickets.find((t) => t.id === shared.active);
  const resetFilters = (status = "Chưa hoàn thành") =>
    update({
      "17Lọc / Trạng thái": status,
      "17Lọc / Trạm": "",
      "17Lọc / Người lập": "",
      "17Lọc / Thời gian": "",
      start: "",
      end: "",
    });
  const [pendingText, setPendingText] = useState("");
  const [panel, setPanel] = useState<Panel>();
  const panelCase = useRef("");
  const caseKey = ticket?.id + ":" + String(ticket?.revision || 0);
  function openPanel(name: Panel) {
    notify("");
    panelCase.current = [
      "Chuyển cấp",
      "Đổi người xử lý",
      "Nhận việc",
      "Lịch sử hồ sơ",
      "Xác minh kết quả",
      "Đối soát PLC mô phỏng",
    ].includes(name)
      ? caseKey
      : "";
    setPanel(name);
  }
  const showCase = async (t: import("./records").Ticket) => {
    if (
      !profile ||
      !(await permit("selectTicket", undefined, { ticket: t.id }))
    )
      return;
    resetFilters(t.status === "Đã xử lý" ? "Đã xử lý" : "Chưa hoàn thành");
    setPanel(undefined);
    const own = profile.role === "lead" && (t.supervisor || "thanh") === user;
    const worker =
      t.assignee === user ||
      (!t.assignee && t.id === "INC-102" && user === "bao");
    go(
      t.status === "Đã xử lý"
        ? profile.role === "lead"
          ? 20
          : 77
        : t.status === "Chờ tiếp nhận"
          ? own
            ? 17
            : 76
          : own || worker
            ? t.result
              ? 75
              : 19
            : 76,
    );
  };

  const station =
    ([30, 31, 32].includes(id) && f.revStation) ||
    stations[id] ||
    (id === 9 ? draft["9Trạm"]?.slice(-2) : draft.station) ||
    "03";
  const requesting = [13, 55].includes(id) && w?.request !== "waiting";
  const starting = id === 85 || id === 86;
  const deviceStation =
    id === 86
      ? shared?.restart?.station
      : starting
        ? draft.startStation
        : requesting
          ? draft.reqStation
          : f.reqStation;
  const devicePump =
    id === 86
      ? shared?.restart?.pump
      : starting
        ? draft.startPump
        : requesting
          ? draft.reqPump
          : f.reqPump;
  const data: Values = {
    "17Lọc / Trạng thái":
      w?.incident === "done" ? "Đã xử lý" : "Chưa hoàn thành",
    "16Từ ngày": today(shared?.started || Date.now()),
    "16Đến ngày": today(),
    "26Từ ngày": today(),
    "26Đến ngày": today(),
    "26Ca trực": "Tất cả các ca",
    "9Trạm": "Trạm 03",
    ...draft,
    assignee: draft["assignee:" + shared?.active] || "",
    actor: id === 86 ? shared?.restart?.by || "" : profile?.name || "",
    shiftStatus: w?.shift || "",
    repair: f.revProposal === "repair" ? "yes" : "",
    verify: w?.canSupervise && ticket?.command && !ticket.readback ? "yes" : "",
    caseAssigned: w?.fields.caseWorker || "",
    deviceStation: deviceStation || "03",
    devicePump: devicePump || "01",
    reviewCount: String(shared?.openReviews?.length || 0),
    activeReview: f.revId || "",
    activeRequest: f.reqId || "",
    supervise: w?.canSupervise ? "yes" : "",
    take: ticket && ticket.assignee === user && !ticket.takenBy ? "yes" : "",
    reqWaiting: w?.request === "waiting" ? "yes" : "",
    role: profile?.role || "",
    reviewState: w?.review || "",
    reviewReason: f.revReason || "",
  };
  const sourceStation = data.createStation || (id === 78 ? "03" : "05");
  const event = shared?.alarmEvents?.[sourceStation];
  const sourceId = event && !event.clearedAt ? event.id : "";
  const inCases = [17, 19, 20, 74, 75, 76, 77].includes(id);
  const filtered = inCases
    ? (shared?.tickets.filter((t) => matches(t, data)) ?? [])
    : [];
  const blocked = inCases && !filtered.some((t) => t.id === shared?.active);
  const replacement = blocked ? filtered[0]?.id : undefined;
  if (blocked)
    data.caseBlocked = replacement
      ? "Đang mở " + replacement + "…"
      : "Điều chỉnh bộ lọc để xem chi tiết hồ sơ.";
  const reportScope = scope(data);
  const jobs = w?.jobs || [];
  const [comments, setComments] = useState<Record<string,string>>({});
  const [processing, setProcessing] = useState(false);
  const pickJob = async (job: import("./records").Job, resolveTimeout = false) => {
    if (job.kind === "request" && !resolveTimeout) {
      update({selectedRequest:job.id});
      go(87);
      return;
    }
    if (await permit("selectWork", undefined, { id: job.id })) go(job.target);
  };
  const begin = async (
    kind: "request" | "review",
    code: string,
    pump = "01",
  ) => {
    if (code === "04" && kind === "request")
      return notify("Trạm 04 mất kết nối PLC.");
    if (kind === "review" && !["03", "05"].includes(code))
      return notify("Chọn cảnh báo áp suất hoặc mực nước để gắn cờ.");
    const active = jobs.find(
      (j) =>
        j.kind === kind &&
        j.station === code &&
        (kind === "review"
          ? j.target !== 32
          : j.pump === pump && [13, 15, 50].includes(j.target)),
    );
    if (active) return pickJob(active);
    if (kind === "review" && shared?.openReviews?.includes(code))
      return notify("Tín hiệu này đã được chuyển cho kỹ sư.");
    if (kind === "request" && shared?.unverified?.includes(code + "-" + pump))
      return notify("Chưa xác minh trạng thái bơm. Điều khiển đang khóa.");
    if (kind === "request")
      update({ reqStation: code, reqPump: pump, "13Trưởng ca tiếp nhận": "" });
    if (
      await permit("selectWork", undefined, { id: "new", kind, station: code })
    )
      go(kind === "request" ? 13 : code === "05" ? 79 : 29);
  };
  const formKey = (field: string) => {
    if (field === "Kết luận") return reportScope.key;
    if (field === "Nội dung cập nhật")
      return (
        field +
        ":" +
        shared?.active +
        ":" +
        shared?.tickets.find((t) => t.id === shared.active)?.revision
      );
    if (field.startsWith("Ý kiến")) return field + ":" + f.reqId;
    if (field.startsWith("Lý do dừng"))
      return field + ":" + data.deviceStation + data.devicePump;
    if (field.startsWith("Mô tả"))
      return field + ":" + (data.createCommand || data.createStation || id);
    if (field.startsWith("Lý do nghi")) return field + ":" + id;
    if (/^(Bằng chứng|Kết luận kiểm tra|Phản hồi)/.test(field))
      return field + ":" + f.revId;
    return field;
  };
  function fieldValue(field: string) {
    return (
      data[formKey(field)] ??
      (field === "Nội dung cập nhật" ? f.caseResult || "" : "")
    );
  }
  const clearForm = () => {
    const copy = read(user);
    if (id === 13) delete copy["13Trưởng ca tiếp nhận"];
    if (id === 30) delete copy["30Trưởng ca xem xét"];
    if (scene)
      for (const node of flatten(scene))
        if (node.name && editable.test(node.name))
          delete copy[formKey(node.name)];
    save(copy, user);
    setData(copy);
  };

  const note = draft[reportScope.key] ?? shared?.reports[reportScope.key] ?? "";
  const previousRequest = useRef(w?.request);
  const previousReview = useRef(w?.review);
  const priorCase = useRef({ id: shared?.active, status: w?.incident });
  const [detail, showDetail] = useState<string[]>();
  const trend = [1, 2, 3, 6, 7, 9, 12, 80, 81, 82, 83, 84].includes(id)
    ? {
        station,
        range: [6, 7, 83].includes(id) ? "10 phút" : data.range || "30 phút",
        signal:
          id === 83
            ? "Mực nước"
            : id === 9 || id === 12
              ? data["9Tín hiệu"] || "Áp suất Bơm 02"
              : data["signal:"+station] || (station==="05" ? "Mực nước" : "Áp suất Bơm 02"),
        event: shared?.alarmEvents?.[station],
        compact: ![6, 7, 9, 12, 83].includes(id),
        clearedAt: shared?.alarmEvents?.[station]?.clearedAt,
      }
    : undefined;

  useEffect(() => {
    if (display === "combined") return;
    const sync = (e: StorageEvent) => {
      if (e.key === "c2." + user) setData(read(user));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [display, user]);
  useEffect(() => {
    showDetail(undefined);
    setPanel(undefined);
    setCalendar(undefined);
    setPopup(undefined);
  }, [id]);
  const formDuty = useRef(shared?.duty?.revision);
  useEffect(() => {
    formDuty.current = shared?.duty?.revision;

  }, [id]);
  const message = (e: unknown) =>
    notify(e instanceof Error ? e.message : "Không kết nối được máy chủ");
  async function permit(action: string, recipient?: string, fields?: Values) {
    if (
      ["create", "request", "inspect"].includes(action) &&
      formDuty.current !== shared?.duty?.revision
    ) {
      formDuty.current = shared?.duty?.revision;
      update({ "13Trưởng ca tiếp nhận": "", "30Trưởng ca xem xét": "" });
      notify("Ca trực đã thay đổi. Kiểm tra lại người nhận trước khi gửi.");
      return false;
    }
    if (
      blocked &&
      [
        "assign",
        "reassign",
        "update",
        "finish",
        "verify",
        "escalate",
        "takeCase",
      ].includes(action)
    )
      return false;
    if (busy.current) return false;
    busy.current = true;
    if (action === "request") setSending(true);
    try {
      await auth.authorize(action, recipient, {
        ticket: shared?.active || "",
        revision: String(
          shared?.tickets.find((t) => t.id === shared.active)?.revision || 0,
        ),
        dutyRevision: String(shared?.duty?.revision ?? 0),
        request: f.reqId || "",
        review: f.revId || "",
        handover: f.shiftId || "",
        ...fields,
      });
      if (
        [
          "request",
          "approve",
          "reject",
          "inspect",
          "review",
          "conclude",
          "handover",
          "create",
          "finish",
          "update",
        ].includes(action)
      )
        clearForm();
      if (
        [
          "reassign",
          "verify",
          "baseline",
          "quality",
          "offerDuty",
          "acceptDuty",
          "cancelDuty",
          "withdraw",
        ].includes(action)
      )
        notify("Đã lưu · " + titles[action]);
      return true;
    } catch (e) {
      message(e);
      return false;
    } finally {
      if (action === "request") setSending(false);
      busy.current = false;
    }
  }
  useEffect(() => {
    if (!blocked || display === "monitor") return;
    setPanel(undefined);
    showDetail(undefined);
    setPopup(undefined);
    if (!replacement) return;
    let stopped = false;
    const retry = () => {
      if (stopped) return;
      if (busy.current) {
        timer = window.setTimeout(retry, 80);
        return;
      }
      void permit("selectTicket", undefined, { ticket: replacement });
    };
    let timer = window.setTimeout(retry, 30);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [blocked, replacement, display, shared?.active]);
  const [calendar, setCalendar] = useState<{
    x: number;
    y: number;
    key: string;
  }>();
  const [popup, setPopup] = useState<Popup>();
  const [notice, notify] = useState("");
  const { register, getValues, reset } = useForm<{
    user: string;
    password: string;
  }>();
  function update(patch: Values) {
    const next = { ...read(user), ...patch };
    save(next, user);
    setData(next);
  }
  function go(to: number) {
    setPopup(undefined);
    setCalendar(undefined);
    if (profile && !canView(profile.role, to))
      return notify("Tài khoản hiện tại không có quyền mở màn hình này.");
    navigate("/" + to);
  }
  const base = origins[id] || id;
  useEffect(() => {
    const close = (e: Event) => {
      if (
        (e.target as HTMLElement)?.closest?.(
          "[role=button],button,input,textarea",
        )
      )
        return;
      setPopup(undefined);
      setCalendar(undefined);
      if (origins[id] && id !== 73) navigate("/" + origins[id]);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (
          !detail &&
          !popup &&
          !calendar &&
          !panel &&
          (id === 15 || id === 85)
        ) {
          navigate("/" + stationRoute(data.deviceStation, shared));
          return;
        }

        setPreview(false);
        showDetail(undefined);
        setPopup(undefined);
        setCalendar(undefined);
        if (origins[id]) navigate("/" + origins[id]);
        else if (id === 4) navigate("/2");
      }
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", key);
    };
  }, [
    id,
    navigate,
    detail,
    popup,
    calendar,
    panel,
    data.deviceStation,
    shared,
  ]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (
      display !== "monitor" &&
      id === 19 &&
      priorCase.current.id === shared?.active &&
      priorCase.current.status === "assigned" &&
      w?.incident === "saved"
    )
      navigate("/75");
    priorCase.current = { id: shared?.active, status: w?.incident };
    if (display !== "monitor" && id === 13 && w?.request === "approved")
      navigate("/15");
    if (
      display !== "monitor" &&
      id === 13 &&
      w?.request === "rejected" &&
      previousRequest.current === "waiting"
    )
      navigate("/54");
    previousRequest.current = w?.request;
    if (
      display !== "monitor" &&
      [29, 79].includes(id) &&
      (w?.review === "answered" || !!f.revMore) &&
      ["sent", "examined"].includes(previousReview.current || "")
    )
      navigate("/32");
    previousReview.current = w?.review;
    const response = shared?.response;
    if (
      display !== "monitor" &&
      id === 50 &&
      response &&
      response !== "idle" &&
      response !== "pending"
    )
      navigate(
        "/" +
          (response === "confirmed" && f.reqType === "start"
            ? 86
            : outcomes[response]),
      );
  }, [
    display,
    id,
    shared?.response,
    f.reqType,
    f.revMore,
    navigate,
    w?.request,
    w?.review,
    shared?.active,
    w?.incident,
  ]);
  async function submit() {
    if (busy.current) return;
    const result = login.safeParse(getValues());
    if (!result.success) return notify("Nhập tài khoản và mật khẩu.");
    busy.current = true;
    try {
      await auth.signIn(result.data.user, result.data.password);
      reset();
    } catch (e) {
      message(e);
    } finally {
      busy.current = false;
    }
  }
  function bind(n: Item, parent: Item): Binding {
    const name = n.name || "",
      p = parent.name || "",
      t = n.text || "",
      title = label(n).trim() || name;
    const tag = name.match(/→([^ |]+)/)?.[1];
    const key =
      ([17, 19, 20, 70, 71, 72, 74, 75, 76, 77].includes(base) &&
      p.startsWith("Lọc /")
        ? 17
        : base) + p;
    const result: Binding = { title };
    if (sending && id === 13 && (tag === "14" || p.includes("→14")))
      return { value: "Đang gửi…" };
    if (name === "caseDisabled") return {};
    if (name.startsWith("caseAction:"))
      return { title: t, click: () => openPanel(t as Panel) };
    if (profile && ["lead","operator"].includes(profile.role) && (title === "Xin quyền" || tag==="13" && n.y===0 && n.h===64) && n.items)
      return { title, click: () => go(87) };
    if (t === "Báo cáo" && profile?.role !== "manager")
      return {
        field: (
          <span
            tabIndex={0}
            aria-disabled="true"
            title="Chỉ tài khoản Quản lý được xem báo cáo"
            className={css.restricted}
          >
            Báo cáo
          </span>
        ),
      };
    if (name.startsWith("Vùng bấm") && (tag === "mode" || tag === "cases"))
      return {};
    if (tag === "mode" && profile) {
      const en = id === 28;
      const caption = en
        ? data.dark
          ? "Light mode"
          : "Dark mode"
        : data.dark
          ? "Dùng nền sáng"
          : "Dùng nền tối";
      return {
        title: caption,
        value: caption,
        click: () => update({ dark: data.dark ? "" : "yes" }),
      };
    }
    if (
      t &&
      t !== "⌄" &&
      !shared?.duty?.current &&
      ((id === 13 && p === "Trưởng ca tiếp nhận") ||
        (id === 30 && p === "Trưởng ca xem xét")) &&
      !locked
    )
      return { value: "Chưa có trưởng ca trực · Liên hệ quản lý ca" };
    if (
      t &&
      t !== "⌄" &&
      !locked &&
      ((id === 13 && p === "Trưởng ca tiếp nhận") ||
        (id === 30 && p === "Trưởng ca xem xét"))
    )
      return {
        value:
          data[id + p] ||
          (shared?.duty?.current === "ha" ? "Hà" : "Thành") +
            "   ·   Trưởng ca",
      };
    if (id === 62 && !shared?.received.length && t.startsWith("Chưa có"))
      return {
        value: "Chỉ lưu phiếu đã nhận. Xem phiếu chờ ở Bàn giao hiện tại.",
      };
    if (t === "Lịch sử bàn giao" && p === "Phiếu đã xác nhận")
      return { value: "Phiếu đã nhận" };
    if (tag === "cases" && profile && shared && w)
      return {
        title,
        click: () => {
          resetFilters();
          const first = shared.tickets.find((t) => t.status !== "Đã xử lý");
          if (first) void showCase(first);
          else if (shared.active) go(destination(profile.role, w, 17));
          else showDetail(["Không có sự cố mở."]);
        },
      };
    if (
      blocked &&
      (name === "Chi tiết hồ sơ" || name.startsWith("Tiến trình /"))
    )
      return {};
    if (id === 13 && locked && t === "Tạo yêu cầu")
      return { value: "Đã gửi · " + f.reqId };
    if (id === 13 && locked && tag === "14") return { value: "Đã gửi yêu cầu" };
    if (
      profile &&
      (tag === "create" || name === "Lập sự cố") &&
      !allowed(profile.role, "create")
    )
      return {};
    if (id === 25 && tag && /^a[345]$/.test(tag) && n.items) {
      const code = "0" + tag[1];
      return {
        title: "Xem cảnh báo Trạm " + code,
        click: () =>
          showDetail([
            "Trạm " + code + " · " + alarmNames[code],
            code === "03"
              ? "Bơm 02 · 6,2 bar"
              : code === "05"
                ? "Cảm biến mức · 2,8 m"
                : "PLC trạm · Chưa rõ trạng thái 2 bơm",
            auth.overview?.acknowledged.includes(code)
              ? "Đã nhận · Còn hiệu lực"
              : "Chưa nhận",
            "Chỉ xem. Đăng nhập để thao tác.",
          ]),
      };
    }
    if (id === 25 && !t && tag) return {};
    if (name === "Đối soát PLC mô phỏng")
      return { title: name, click: () => openPanel(name) };
    if (name === "Phản hồi và lập sự cố")
      return {
        title: name,
        click: async () => {
          const field =
            scene &&
            flatten(scene).find(
              (c) => c.name?.startsWith("Phản hồi  ") && c.items,
            );
          if (
            await permit("conclude", undefined, {
              repair: "yes",
              reply: field ? fieldValue(field.name!) : "",
            })
          ) {
            notify("Đã phản hồi và lập sự cố.");
            go(17);
          }
        },
      };
    if (id === 32 && name.startsWith("Kết quả đã gửi") && f.revTicket) {
      const linked = shared?.tickets.find((t) => t.id === f.revTicket);
      if (linked)
        return {
          title: "Xem sự cố " + linked.id,
          click: () => void showCase(linked),
        };
    }
    if (id === 22 && w?.shift === "sent" && tag === "23")
      return {
        title: "Thu hồi phiếu",
        click: () => openPanel("Thu hồi phiếu"),
      };
    if (id === 22 && locked && w?.shift === "delivered" && tag === "23")
      return { title: "Bàn giao mới", click: () => go(21) };
    if (id === 26 && n.items && name === "Đối chiếu" && n.h > 500)
      return {
        title: "Số liệu hệ thống cũ",
        click: () => openPanel("Số liệu hệ thống cũ"),
      };
    if (id === 26 && t.startsWith("Chưa có dữ liệu gốc"))
      return { value: "Chưa có số liệu gốc. Chọn bảng đối chiếu để nhập." };
    if (
      [5, 8].includes(id) &&
      t === "Bàn giao ca" &&
      profile?.role === "operator" &&
      w
    )
      return { title: t, click: () => go(destination(profile.role, w, 21)) };

    if (name.startsWith("job:") || name.startsWith("work:")) {
      const id = name.split(":")[1],
        job = jobs.find((j) => j.id === id);
      const item = shared?.workItems?.find((row) => row.id === id);
      if (name.startsWith("work:") && item)
        return {
          title: id,
          click: () =>
            showDetail([
              item.id + " · Trạm " + item.station + " / " + item.device,
              "Người gửi: " + item.sender,
              "Người nhận: " + (item.recipient || "Nhóm kỹ sư"),
              "Chờ ai: " + item.waiting,
              "Người xử lý: " + item.worker,
            ]),
        };
      return {
        title: id,
        click: () =>
          job
            ? void pickJob(job)
            : showDetail([
                shared?.outstanding?.find((line) =>
                  line.startsWith(id + " "),
                ) || id,
              ]),
      };
    }
    if (id === 64 && /^INC-\d+ /.test(t)) {
      const ticket = shared?.tickets.find((c) => t.startsWith(c.id + " "));
      if (ticket)
        return {
          title: ticket.id,
          click: async () => {
            if (await permit("selectTicket", undefined, { ticket: ticket.id }))
              go(ticket.status === "Đã xử lý" ? 77 : 76);
          },
        };
    }
    if (name === "Lập sự cố liên quan")
      return {
        title: "Lập sự cố",
        click: async () => {
          const prior = shared?.tickets.find((c) => c.command === f.reqCmd);
          if (prior) {
            if (await permit("selectTicket", undefined, { ticket: prior.id }))
              go(prior.status === "Đã xử lý" ? 77 : 76);
            return;
          }
          update({
            createStation: f.reqStation,
            createPump: f.reqPump,
            createCommand: f.reqCmd,
          });
          go(78);
        },
      };
    if (
      id === 8 &&
      ["Trạm", "Thiết bị", "Tình huống"].includes(name) &&
      n.items
    ) {
      const choices =
        name === "Trạm"
          ? ["01", "02", "03", "04", "05", "06"].map((c) => "Trạm " + c)
          : name === "Thiết bị"
            ? ["Bơm 01", "Bơm 02", "Cảm biến mức", "PLC trạm"]
            : [
                "Áp suất cao",
                "Mực nước cao",
                "Mất kết nối",
                "Kiểm tra trạng thái",
              ];
      return {
        title: name,
        click: (e) => {
          e.stopPropagation();
          const box = e.currentTarget.getBoundingClientRect();
          setPopup({
            x: box.left,
            y: box.bottom,
            options: choices,
            pick: (v) =>
              update(
                name === "Trạm"
                  ? {
                      guideStation: v.slice(-2),
                      guideIssue: "",
                      guideDevice: "",
                    }
                  : name === "Thiết bị"
                    ? { guideDevice: v }
                    : { guideIssue: v },
              ),
          });
        },
      };
    }
    if (name === "Mô tả đầy đủ" && f.caseDescription)
      return {
        title: "Mô tả sự cố",
        value: f.caseDescription,
        click: () => showDetail([shared?.active || "", f.caseDescription]),
      };
    if (name === "Giá trị" || p === "Trạng thái hồ sơ") return {};
    if (name.startsWith("ticket:")) {
      const ticket = shared?.tickets.find((x) => x.id === name.slice(7));
      if (
        ticket &&
        filtered.some((row) => row.id === ticket.id) &&
        [17, 19, 20, 74, 75, 76, 77].includes(id)
      )
        return {
          title: ticket.id,
          click: () => {
            if (ticket.id !== shared?.active)
              void permit("selectTicket", undefined, { ticket: ticket.id });
          },
        };
      if (inCases) return {};
      if (ticket)
        return {
          title: ticket.id,
          click: () =>
            showDetail(
              [
                ticket.id + " · Trạm " + ticket.station,
                ticket.status,
                ticket.owner +
                  " · " +
                  today(ticket.at) +
                  " " +
                  clock(ticket.at),
                ticket.description,
                ticket.worker,
                ticket.result,
              ].filter(Boolean),
            ),
        };
    }
    if (name.startsWith("Sự kiện ") || /^Bản ghi [1-7]$/.test(name))
      return {
        title: name,
        click: () => showDetail((n.items || []).map((c) => c.text || "")),
      };
    if (name === "Xem chi tiết" && p.startsWith("SH-"))
      return {
        title,
        click: (event) => {
          event.stopPropagation();
          update({ receipt: p });
          go(64);
        },
      };
    if (
      id === 3 &&
      p === "Tình trạng tại trạm" &&
      t === "Chưa nhận" &&
      profile &&
      allowed(profile.role, "ack")
    )
      return {
        title: "Tiếp nhận",
        value: "Tiếp nhận",
        click: () => {
          void permit("ack", undefined, { station: "04",alarmId:shared?.alarmEvents?.["04"]?.id || "" });
        },
      };
    if (
      (tag === "13" || tag === "49") &&
      ["Dừng", "Bật"].includes(title) &&
      profile?.role !== "operator"
    )
      return {};
    if (t === "Chưa nhận" && p.includes("→a") && shared?.ack["0" + p[2]])
      return { value: "Đã nhận" };

    if (profile && tag === "roles" && t && t !== "⌄") {
      result.value = profile.name + "   ·   " + roles[profile.role];
      result.title = result.value;
    }
    if (t && w && profile && tag !== "roles" && !(id === 22 && !locked))
      result.value = contextual(id, t, p, w, profile);
    if (id === 25 && tag) return {};
    if (
      id === 13 &&
      tag === "14" &&
      shared?.stopped.includes(data.deviceStation + "-" + data.devicePump)
    )
      return {
        title,
        click: () => notify("Bơm đã dừng. Mở trạm để chọn thiết bị khác."),
      };
    if ([9, 12, 83].includes(id) && /^Mở Trạm 0/.test(title))
      return {
        title,
        click: () => {
          update({ station });
          go(stationRoute(station, shared));
        },
      };
    if (name === "Đã tiếp nhận" && t === "") return {};

    if (
      id === 5 &&
      p === "Ưu tiên cao nhất trước" &&
      title.trim() === "Chi tiết  ›"
    )
      return {
        title,
        click: () => {
          const code = n.y < 150 ? "03" : n.y < 230 ? "05" : "04";
          update({ station: code, "9Trạm": "Trạm " + code });
          go(
            code === "03"
              ? shared?.ack["03"]
                ? 7
                : 6
              : code === "05"
                ? 83
                : 3,
          );
        },
      };
    if (id === 54 && name === "Tạo yêu cầu mới")
      return {
        title,
        click: () => {
          update({ reqStation: f.reqStation, reqPump: f.reqPump });
          go(13);
        },
      };
    if (name === "Gửi bàn giao · Chưa chọn người nhận") return {};
    if ([63, 65].includes(id) && p === "Ghi chú bàn giao" && t)
      return {
        field: (
          <textarea
            disabled={navigating}
            className={css.input}
            aria-label={p}
            value={draft[p] || ""}
            placeholder={t}
            onChange={(e) => update({ [p]: e.target.value })}
          />
        ),
      };
    if (id === 32 && title === "Xem cảnh báo")
      return {
        title,
        click: () => go(f.revStation === "05" ? 83 : shared?.ack["03"] ? 7 : 6),
      };
    if (id === 32 && title === "Mở trạm")
      return { title, click: () => go(stationRoute(f.revStation, shared)) };

    if (
      id === 5 &&
      (name === "Cảnh báo khẩn cấp" || t === "Cảnh báo khẩn cấp") &&
      shared?.alarmEvents?.["03"]?.clearedAt
    )
      return {
        title: "Danh sách cảnh báo",
        value: "Danh sách cảnh báo",
        click: () =>
          showDetail(
            Object.entries(alarmNames)
              .filter(([k]) => shared?.alarmEvents?.[k] && !shared.alarmEvents[k].clearedAt)
              .map(([k, v]) => "Trạm " + k + " · " + v)
              .concat("Chỉ hiển thị cảnh báo còn hiệu lực."),
          ),
      };
    if (id === 5 && name === "Cảnh báo khẩn cấp" && shared?.ack["03"])
      return { title, click: () => go(7) };
    if (id === 6 && shared?.ack["03"] && tag === "ack3") return {};

    if (tag === "29" && id === 79 && locked && title === "Gửi rà soát")
      return result;
    if (t && p === "Ghi chú bàn giao" && id === 22 && locked)
      return { value: f.shiftNote || "—" };
    if (t && p === "Ghi chú bàn giao" && [23, 24].includes(id))
      return { value: f.shiftNote || "—" };
    if (t && id === 13 && locked && p.startsWith("Lý do dừng"))
      return { value: f.reqReason };
    if (t && id === 13 && locked && p === "Trưởng ca tiếp nhận" && t !== "⌄")
      return { value: f.reqApprover + "   ·   Trưởng ca" };
    if (
      t &&
      [29, 79].includes(id) &&
      locked &&
      p.startsWith("Lý do nghi nhiễu")
    )
      return { value: f.revReason };
    if (name.startsWith("REV-106     ") && f.revReason)
      return {
        title: "Xem lý do nghi nhiễu",
        click: () =>
          showDetail([
            f.revId + " · Trạm " + f.revStation,
            f.revBy,
            f.revReason,
            ...(f.revMore ? [f.revReply] : []),
          ]),
      };
    if (name === "Ghi chú bàn giao" && [23, 24].includes(id))
      return {
        title: "Đọc ghi chú",
        click: () => showDetail(["Ghi chú bàn giao", f.shiftNote || "—"]),
      };
    if (
      id === 22 &&
      w?.shift === "delivered" &&
      locked &&
      name.startsWith("Người tiếp nhận /")
    )
      return { title: "Bàn giao mới", click: () => go(21) };
    if (
      id === 22 &&
      locked &&
      t &&
      p.startsWith("Người tiếp nhận") &&
      t !== "⌄"
    )
      return { value: f.shiftTo };
    if (
      tag === "23" &&
      (!data.recipient || data.recipient === profile?.name) &&
      !locked
    )
      return { title, click: () => notify("Chọn người tiếp nhận") };

    if (profile && w) {
      if (
        name === "Xác nhận hoàn thành" &&
        (profile.role !== "lead" || !w.canSupervise)
      )
        return { hidden: true };
      if (name === "Chỉnh sửa") return { title, click: () => go(19) };
      if (name === "Xem bàn giao")
        return profile.role === "operator"
          ? { title, click: () => go(destination(profile.role, w, 21)) }
          : { hidden: true };
      if (
        locked &&
        (editable.test(p) ||
          ["14", "23", "30"].includes(tag || "") ||
          name.startsWith("Người tiếp nhận /") ||
          name === "Trưởng ca tiếp nhận" ||
          name === "→29 | Gửi rà soát")
      )
        return result;
      if (id === 76 && w.incident === "new" && t.startsWith("Thành"))
        result.value = "—";
    }
    const sample = id >= 33 && id <= 49;
    const selected = data["sample" + id];
    if (
      sample &&
      data["closed" + id] &&
      (name.startsWith("Danh sách /") || name.startsWith("Lịch /"))
    )
      return { hidden: true };
    if (
      origins[id] &&
      p.startsWith("Trường /") &&
      t &&
      !["⌃", "⌄"].includes(t)
    ) {
      result.value = data[base + menuKey(id)] ?? t;
    }
    if (sample && p.startsWith("Trường /") && t) {
      if (t === "⌃" || t === "⌄")
        result.value = data["closed" + id] ? "⌄" : "⌃";
      else if (selected) result.value = selected;
    }

    if (name.startsWith("Vùng bấm") && !tag) return {};
    if (parent.name?.startsWith("Tiến trình")) return { value: result.value };
    if (data.range && title === data.range && name.startsWith("→"))
      result.title = title;
    if (t && p === "Đang chọn" && selected && t === "✓") result.value = "";
    if (t && p.startsWith("Chọn /") && selected === t) result.value = "✓  " + t;
    if (id === 25 && /^Nhập (tên đăng nhập|mật khẩu)/.test(t)) {
      const pass = t.includes("mật khẩu");
      return {
        field: (
          <input
            className={css.input}
            aria-label={pass ? "Mật khẩu" : "Tài khoản"}
            type={pass ? "password" : "text"}
            autoComplete={pass ? "current-password" : "username"}
            placeholder={t}
            {...register(pass ? "password" : "user")}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
            }}
          />
        ),
      };
    }
    if (
      t &&
      editable.test(p) &&
      parent.h >= 60 &&
      [13, 14, 18, 19, 21, 22, 26, 29, 30, 31, 78, 79].includes(base) &&
      parent.items?.filter((c) => c.text).length === 1
    ) {
      const hint = t.startsWith("Ghi ý kiến");
      const fieldKey = formKey(p);
      const value = p === "Kết luận" ? note : fieldValue(p);
      return {
        field: (
          <textarea
            disabled={navigating || id === 55 || id === 61}
            aria-label={p}
            className={css.input}
            placeholder={
              hint
                ? t
                : p === "Ghi chú bàn giao"
                  ? "Nhập ghi chú cho ca sau…"
                  : "Nhập " + p.replace(/\s*\*$/, "").toLowerCase() + "…"
            }
            value={value}
            onChange={(e) => update({ [fieldKey]: e.target.value })}
            onClick={(e) => e.stopPropagation()}
          />
        ),
      };
    }
    if (t && data[key] && !["⌄", "⌃"].includes(t)) result.value = data[key];
    if (t && p.startsWith("Người tiếp nhận /") && t !== "⌄" && !locked)
      result.value = data.recipient || "Chọn người tiếp nhận";
    if (
      [17, 74].includes(id) &&
      t.startsWith("Minh   ·") &&
      !p.startsWith("Chọn ") &&
      data.assignee
    )
      result.value = data.assignee;
    if (t && data.audio && tag === "audio") result.value = "Tắt âm báo";
    if (t && data["9Trạm"] && base === 9 && t === "Trạm 03")
      result.value = data["9Trạm"];
    if (t && data["9Tín hiệu"] && base === 9 && t.startsWith("Áp suất Bơm 02"))
      result.value = t.replace("Áp suất Bơm 02", data["9Tín hiệu"]);
    const choice = name.startsWith("Chọn / ");
    const field = base === 26 && name === "Trạm" ? 59 : menus[name];
    const selector =
      field && n.items?.some((c) => c.text === "⌄" || c.text === "⌃");
    const date = name === "Từ ngày" || name === "Đến ngày";
    const special =
      /^(Đăng nhập|Xóa bộ lọc|Xuất CSV|Lưu kết luận|Lưu cập nhật|Chọn (Bảo|Minh|Lan)|Người tiếp nhận \/|Ngày \d+|Trường \/|Đối chiếu|Hôm nay|Đăng xuất|Xem chi tiết|Tiếp nhận và phân công|Xác nhận hoàn thành|Gửi sự cố|Bàn giao hiện tại|Lịch sử bàn giao|Xem nhật ký|Mở trạm|Đóng|Áp dụng|Hủy)$/;
    const cmd = tag || name || t.trim();
    const target =
      routes[cmd] ?? (tag && /^\d+$/.test(tag) ? Number(tag) : undefined);
    const textAction =
      !name &&
      !!t &&
      !!routes[t.trim()] &&
      !parent.name?.startsWith("→") &&
      n.h >= 30;
    const button =
      name === "×" ||
      !!tag ||
      choice ||
      selector ||
      date ||
      name.startsWith("Người tiếp nhận /") ||
      /^Chọn (Bảo|Lan|Minh)|^Trường \/|^Ngày \d+/.test(name) ||
      special.test(name) ||
      textAction ||
      !!(target && name && n.items && n.h <= 150) ||
      t === "Hôm nay";
    if (
      (["Đăng nhập", "Lịch sử bàn giao", "Bàn giao hiện tại"].includes(name) &&
        n.h > 100) ||
      !button ||
      (name.startsWith("Vùng bấm") &&
        parent.items?.some((c) => c.text && c.x === n.x && c.y === n.y))
    )
      return result;
    if (
      profile &&
      w &&
      target &&
      [13, 17, 21, 26, 29].includes(target) &&
      !["79:29"].includes(id + ":" + tag)
    ) {
      const dest = destination(profile.role, w, target);
      if (!dest || !canView(profile.role, dest)) return result;
    }
    if (tag?.startsWith("ack") && profile && !allowed(profile.role, "ack"))
      return result;
    if (profile && w) {
      const next = selector
        ? field
        : target
          ? destination(profile.role, w, target)
          : 0;
      if (next && next !== id && visible(profile.role, w, next))
        result.prefetch = next;
    }
    result.click = async (e) => {
      e.stopPropagation();
      if (!profile && name !== "Đăng nhập")
        return notify("Đăng nhập để thực hiện thao tác.");
      const menu = (options: string[], pick: Popup["pick"]) => {
        const box = e.currentTarget.getBoundingClientRect();
        setPopup({
          x: Math.max(0, Math.min(box.left, innerWidth - 240)),
          y: Math.max(
            0,
            Math.min(
              box.bottom,
              innerHeight - Math.min(350, options.length * 52),
            ),
          ),
          options,
          pick,
        });
      };
      const openStation = (code: string) => {
        update({ station: code, "9Trạm": "Trạm " + code, ["signal:"+code]:code==="05"?"Mực nước":"Áp suất Bơm 02" });
        go(stationRoute(code, shared));
      };
      if (tag && /^s[1-6]$/.test(tag) && name.includes("Thẻ trạm"))
        return openStation("0" + tag.slice(1));
      if (tag?.match(/^ack[35]$/)) {
        const code = "0" + tag.slice(-1);
        if (
          !shared?.ack[code] &&
          !(await permit("ack", undefined, { station: code, alarmId:shared?.alarmEvents?.[code]?.id || "" }))
        )
          return;
        if (code === "03") return go(7);
        return notify("Đã tiếp nhận cảnh báo Trạm " + code);
      }
      if (tag?.match(/^a[345]$/)) {
        const code = "0" + tag.slice(-1);
        update({ station: code, "9Trạm": "Trạm " + code });
        if (code === "03") return go(shared?.ack[code] ? 7 : 6);
        if (code === "04" && id === 3) return go(5);
        return go(code === "04" ? 3 : 83);
      }
      if (tag === "choose")
        return menu(
          ["01", "02", "03", "04", "05", "06"].map((c) => "Trạm " + c),
          (v) => {
            update({ "9Trạm": v, station: v.slice(-2) });
            if (v.endsWith("04") || id === 12) go(v.endsWith("04") ? 12 : 9);
          },
        );
      if (tag === "signal3" || tag === "signal4")
        return menu(
          [
            "Áp suất Bơm 01",
            "Áp suất Bơm 02",
            "Áp suất đường xả chung",
            "Lưu lượng",
            "Mực nước",
          ],
          (v) => update({ "9Tín hiệu": v }),
        );
      if (["10 phút", "30 phút", "2 giờ"].includes(title))
        return update({ range: title });
      if (tag?.match(/^t[1-6]$/) || tag === "9") {
        update({ "9Trạm": "Trạm " + station, station });
        return go(stationRoute(station,shared));
      }
      if (tag === "49" && title === "Bật") {
        update({ startStation: station, startPump: n.y > 160 ? "02" : "01" });
        return go(85);
      }
      if (id === 85 && tag === "50") {
        if (
          await permit("restart", undefined, {
            station: data.deviceStation,
            pump: data.devicePump,
          })
        )
          go(50);
        return;
      }
      if ((id === 15 && tag === "2") || (id === 85 && tag === "48"))
        return openStation(data.deviceStation);
      if ((tag === "help" || target === 8) && id !== 8)
        update({ guideStation: station, guideDevice: "", guideIssue: "" });
      if (tag === "back") return openStation(data.guideStation || station);
      if (tag === "13" && title === "Dừng" && profile?.role === "operator")
        return begin("request", station, n.y > 160 ? "02" : "01");
      if (
        (tag === "flagged" || title === "Gắn cờ nghi nhiễu") &&
        profile?.role === "operator"
      )
        return begin("review", station);
      if (
        (title === "Xin quyền" ||
          title === "Rà soát nhiễu" ||
          tag === "confirm" ||
          tag === "review") &&
        profile &&
        w
      ) {
        const kind =
          title === "Xin quyền" || tag === "confirm" ? "request" : "review";
        if(kind==="request") return go(87);
        const tasks = jobs.filter((j) => j.kind === kind);
        const code = stations[id] || data.station || "03";
        const create = () =>
          begin(
            kind,
            !["03", "05"].includes(code) ? "03" : code,
            shared?.stopped.includes(code + "-01") ? "02" : "01",
          );
        if (!tasks.length)
          return profile.role === "operator"
            ? create()
            : notify("Không có công việc được giao.");
        if (tasks.length === 1) return pickJob(tasks[0]);
        const labels = tasks.map((j) =>
          [
            j.id,
            "Trạm " + j.station,
            j.pump ? "Bơm " + j.pump : "",
            j.actor,
            j.status,
          ]
            .filter(Boolean)
            .join(" · "),
        );
        if (profile.role === "operator") labels.push("Tạo yêu cầu mới");
        return menu(labels, (v) => {
          const job = tasks[labels.indexOf(v)];
          if (job) void pickJob(job);
          else void create();
        });
      }
      if (
        (target === 2 || tag === "s5" || /^Mở Trạm 0/.test(title)) &&
        [
          "Mở trạm",
          "Mở sơ đồ trạm",
          "Sơ đồ trạm",
          "Trạm bơm",
          "Quay lại",
          "Hủy",
          "Quay lại trạm",
          "Mở Trạm 03",
          "Mở Trạm 05",
        ].includes(title)
      )
        return openStation(
          [13, 14, 15, 50, 51, 52, 53, 54, 85, 86].includes(id)
            ? data.deviceStation
            : station,
        );
      if (tag?.match(/^[ps][1-6]$/) && title.startsWith("Bơm ")) {
        update({ ["signal:"+station]: "Áp suất " + title });
        return go(stationRoute(station,shared));
      }
      if (tag === "audio") {
        if (!data.audio) {
          const ctx = new AudioContext(),
            osc = ctx.createOscillator(),
            gain = ctx.createGain();
          gain.gain.value = 0.06;
          osc.connect(gain).connect(ctx.destination);
          osc.onended = () => void ctx.close();
          osc.start();
          osc.stop(ctx.currentTime + 0.25);
        }
        return update({ audio: data.audio ? "" : "on" });
      }
      if (tag === "roles" && profile) {
        const options: Panel[] = [];
        if (profile.role !== "manager") options.push("Công việc của tôi");
        if (profile.role === "lead") options.push("Trưởng ca trực","Ghi nhận ngoại lệ");
        return menu([...options, "Nhật ký thao tác", "Đăng xuất"], (v) => {
          if (options.includes(v as Panel)) return openPanel(v as Panel);
          if (v === "Đăng xuất") {
            return void auth.signOut().catch(message);
          }
          update({ "16Hồ sơ": "" });
          go(routes[v]);
        });
      }
      if (name === "Đăng nhập") return submit();
      if (!profile) return;
      if (!w) return;
      const readField = (prefix: string) => {
        const field =
          scene &&
          flatten(scene).find(
            (c) => c.name?.startsWith(prefix) && c.items?.some((x) => x.text),
          );
        return field?.name ? fieldValue(field.name) : "";
      };
      if (name === "Tiếp nhận và phân công") {
        const assignee = data.assignee;
        if (!["bao","minh","lan"].includes(assignee)) return notify("Chọn người xử lý");
        if (await permit("assign", assignee)) go(19);
        return;
      }
      if (name === "Xác nhận hoàn thành" || name === "Lưu cập nhật") {
        const finish = name === "Xác nhận hoàn thành";
        const result =
          id === 75 ? w.fields.caseResult : readField("Nội dung cập nhật");
        if (!result?.trim()) return notify("Nhập nội dung cập nhật");
        if (finish && ticket && (!ticket.command || ticket.readback)) {
          setPendingText(result);
          openPanel("Xác minh kết quả");
          return;
        }
        if (await permit(finish ? "finish" : "update", undefined, { result }))
          go(finish ? 20 : 75);
        return;
      }
      if (
        name.startsWith("Chọn ") &&
        !choice &&
        !allowed(profile.role, "assign")
      )
        return notify("Chỉ trưởng ca được phân công.");
      if (tag === "23") {
        const person =
          data.recipient === "Vân"
            ? "van"
            : data.recipient === "Cường"
              ? "cuong"
              : "an";
        if (
          await permit("handover", person, {
            note: readField("Ghi chú bàn giao"),
          })
        ) {
          update({ recipient: "" });
          notify("Đã gửi bàn giao. Chờ người nhận xác nhận.");
        }
        return;
      }
      if (tag === "24") {
        if (await permit("receive")) go(24);
        return;
      }
      if (name === "Gửi sự cố") {
        resetFilters("Tất cả");
        const description = readField("Mô tả");
        if (!description.trim()) return notify("Nhập mô tả sự cố");
        if (
          await permit("create", undefined, {
            description,
            station: data.createStation || (id === 78 ? "03" : "05"),
            pump: data.createPump || "02",
            alarmId: data.createCommand
              ? ""
              : data.createStation
                ? data.createAlarm || ""
                : sourceId,
            command: data.createCommand || "",
          })
        )
          go(profile.role === "lead" ? 17 : 76);
        return;
      }
      if (name === "Bàn giao hiện tại" && w.shift === "accepted")
        return go(w.incident === "done" ? 65 : 63);
      if (name.startsWith("Người tiếp nhận /"))
        return menu(
          ["An", "Vân", "Cường"].filter((v) => v !== profile.name),
          (v) => {
            update({ recipient: v });
            go(22);
          },
        );
      if (name.startsWith("Chọn ") && !choice) {
        update({ ["assignee:" + shared?.active]: name.slice(5) });
        go(74);
        return;
      }
      if (date) {
        const r = e.currentTarget.getBoundingClientRect();
        setCalendar({ x: r.left, y: r.bottom, key: base + name });
        return;
      }
      if (selector && name.startsWith("Lọc /")) {
        const opts: Record<number, string[]> = {
          66: [
            "Chưa hoàn thành",
            "Chờ tiếp nhận",
            "Đang xử lý",
            "Đã xử lý",
            "Tất cả",
          ],
          67: [
            "Tất cả thời gian",
            "Ca hiện tại",
            "Hôm nay",
            "7 ngày qua",
            "Khoảng tùy chọn",
          ],
          68: [
            "Tất cả các trạm",
            ...["01", "02", "03", "04", "05", "06"].map((c) => "Trạm " + c),
          ],
          69: ["Tất cả", "An", "Cường", "Vân", "Thành", "Hà"],
        };
        return menu(opts[field], (v) => {
          if (v === "Khoảng tùy chọn")
            return setCalendar({ key: "start", x: e.clientX, y: e.clientY });
          update({ ["17" + name]: v });
        });
      }
      if (selector && field === 58)
        return menu(
          [
            "Tất cả",
            "Xin quyền dừng",
            "Phê duyệt",
            "Từ chối",
            "Dừng bơm",
            "Bật bơm",
            "Tiếp nhận cảnh báo",
            "Lập sự cố",
            "Phân công",
            "Cập nhật sự cố",
            "Hoàn thành sự cố",
            "Gửi bàn giao",
            "Nhận ca",
            "Gắn cờ nghi nhiễu",
            "Kiểm tra tín hiệu",
            "Kết luận rà soát",
            "Lưu kết luận",
            titles.quality,
            titles.baseline,
            titles.reassign,
            titles.withdraw,
            titles.verify,
            titles.offerDuty,
            titles.acceptDuty,
            titles.cancelDuty,
          ],
          (v) => update({ "16Loại thao tác": v }),
        );
      if (selector) return go(field);
      if (choice) {
        const v = name.slice(7);
        if (v === "Đăng xuất") return auth.signOut().catch(message);
        if (v === "Nhật ký thao tác") return go(routes[v]);
        if (sample) {
          update({ ["sample" + id]: v, ["closed" + id]: "yes" });
          return;
        }
        const k = menuKey(id);
        update({ [base + k]: v });
        if (v === "Khoảng tùy chọn") return go(73);
        if (id === 10) return go(v === "Trạm 04" ? 12 : 9);
        if (id === 66)
          return go(v === "Đã xử lý" ? 71 : v === "Đang xử lý" ? 70 : 17);
        if (id === 68)
          return go(
            v === "Trạm 05"
              ? 70
              : ["Trạm 03", "Tất cả các trạm"].includes(v)
                ? 17
                : 72,
          );
        if (id === 69)
          return go(
            v === "Vân" ? 70 : ["Tất cả", "Cường"].includes(v) ? 17 : 72,
          );
        return go(base);
      }
      if (name.startsWith("Trường /")) {
        if (id === 48) return go(45);
        if (sample)
          return update({ ["closed" + id]: data["closed" + id] ? "" : "yes" });
        return go(base);
      }
      if (name.startsWith("Ngày ") || t === "Hôm nay") {
        const day =
          t === "Hôm nay"
            ? new Date().toLocaleDateString("vi-VN")
            : title.padStart(2, "0") + "/12/2026";
        if (sample)
          return update({ ["sample" + id]: day, ["closed" + id]: "yes" });
        update({ [data.start && !data.end ? "end" : "start"]: day });
        return notify(day);
      }
      if (
        title === "Xem nhật ký" &&
        [50, 51, 52, 53, 54].includes(id) &&
        f.reqId
      ) {
        update({
          "16Hồ sơ": [f.reqId, f.reqCmd].filter(Boolean).join("|"),
          "16Từ ngày": today(+f.reqAt),
          "16Đến ngày": today(),
          "16Trạm": "Trạm " + f.reqStation,
          "16Người thực hiện": "",
          "16Loại thao tác": "",
        });
        return go(16);
      }
      if (target === 16 && data["16Hồ sơ"]) update({ "16Hồ sơ": "" });
      if (name === "Xóa bộ lọc" || title === "Xóa bộ lọc") {
        if (inCases) return resetFilters();
        const next = Object.fromEntries(
          Object.entries(draft).filter(
            ([k]) =>
              !k.startsWith(String(base === 16 || base === 26 ? base : 17)),
          ),
        );
        setData(next);
        save(next, user);
        return;
      }
      if (shared && (name === "Xuất CSV" || name === "Lưu kết luận")) {
        const { key, from, to, station, shift, valid } = reportScope;
        if (!valid) return notify("Khoảng thời gian không hợp lệ");
        if (name === "Xuất CSV")
          return download([
            ["Từ ngày", from],
            ["Đến ngày", to],
            ["Trạm", station],
            ["Ca trực", shift],
            ...report(shared, data),
            ["Kết luận", note],
            [comparison(shared, data)],
            ["Các ngoại lệ được tính theo số bản ghi đã xác nhận."],
          ]);
        if (await permit("report", undefined, { key, note })) {
          const next = { ...draft };
          delete next[key];
          save(next, user);
          setData(next);
          notify("Đã lưu kết luận");
        }
        return;
      }
      if (name === "Đối chiếu")
        return document
          .querySelector('[data-layer="Chỉ số"]')
          ?.scrollIntoView();
      if (["10 phút", "30 phút", "2 giờ"].includes(title))
        return update({ range: title });
      if (id === 64 && (name === "Đóng" || name === "×")) return go(62);

      if (tag === "33" && !readField("Ý kiến trưởng ca").trim())
        return notify("Nhập ý kiến trưởng ca trước khi từ chối");
      if (
        target &&
        [14, 17, 20, 30, 31, 32].includes(target) &&
        scene &&
        flatten(scene).some(
          (c) => c.name?.includes("*") && data[c.name]?.trim() === "",
        )
      )
        return notify("Vui lòng nhập đầy đủ trường bắt buộc");
      const lead = (key: string) =>
        data[key]
          ? data[key].startsWith("Hà")
            ? "ha"
            : "thanh"
          : shared?.duty?.current || "";
      if (id === 13 && tag === "14") {
        if (
          await permit("request", lead("13Trưởng ca tiếp nhận"), {
            reason: readField("Lý do dừng"),
            station: data.deviceStation,
            pump: data.devicePump,
          })
        )
          notify("Đã gửi yêu cầu. Chờ trưởng ca phê duyệt.");
        return;
      }
      if (id === 14 && (tag === "15" || tag === "33")) {
        if (
          await permit(tag === "15" ? "approve" : "reject", undefined, {
            comment: readField("Ý kiến trưởng ca"),
          })
        ) {
          notify(tag === "15" ? "Đã phê duyệt." : "Đã từ chối.");
          go(87);
        }
        return;
      }
      if (
        (id === 29 && tag === "30") ||
        (id === 79 && tag === "29" && title === "Gửi rà soát")
      ) {
        if (
          await permit("review", undefined, {
            reason: readField("Lý do nghi nhiễu"),
            station: id === 79 ? "05" : "03",
          })
        )
          notify("Đã gửi rà soát. Chờ kỹ sư kiểm tra.");
        return;
      }
      if (id === 30 && tag === "31") {
        if (
          await permit("inspect", lead("30Trưởng ca xem xét"), {
            proposal: title === "Đề xuất sửa chữa" ? "repair" : "review",
            evidence: readField("Bằng chứng"),
            conclusion: readField("Kết luận kiểm tra"),
          })
        ) {
          notify("Đã chuyển trưởng ca xem xét.");
          go(stationRoute(station,shared));
        }
        return;
      }
      if (id === 31 && tag === "32") {
        const reply = readField("Phản hồi  ");
        if (!reply.trim()) return notify("Nhập phản hồi");
        setPendingText(reply);
        openPanel("Kết luận rà soát");
        return;
      }
      if (tag === "34" && !(await permit("confirm"))) return;
      if (tag === "34") return go(50);
      if (id === 73 && name === "Hủy") return go(17);
      if (id === 73 && name === "Áp dụng" && data.start && data.end) {
        const norm = (v: string) => v.split("/").reverse().join("");
        if (norm(data.start) > norm(data.end))
          return notify("Khoảng thời gian không hợp lệ");
        return go(
          norm(data.start) > "20261213" || norm(data.end) < "20261212"
            ? 72
            : 17,
        );
      }
      if (tag === "create" || title === "Lập sự cố") {
        update({
          createAlarm: shared?.alarmEvents?.[station]?.clearedAt
            ? ""
            : shared?.alarmEvents?.[station]?.id || "",
          createStation: station,
          createPump: "02",
          createCommand: "",
        });
        return go(station === "05" ? 18 : 78);
      }
      if (
        target === 29 &&
        station === "05" &&
        profile.role === "operator" &&
        w.review === "none"
      )
        return go(79);

      if (target === 6 && shared?.ack["03"]) return go(7);
      if (target) {
        const dest = destination(profile.role, w, target);
        if (dest && visible(profile.role, w, dest)) return go(dest);
        return notify("Không có công việc phù hợp trong phiên này.");
      }
      if (routes[title]) return go(routes[title]);
    };
    return result;
  }
  function renderLive(kind: string) {
    const active = Object.values<import("./records").AlarmEvent>(shared?.alarmEvents ?? auth.overview?.alarmEvents ?? {})
      .filter(e=>!e.clearedAt).sort((a,b)=>Number(b.station==="03")-Number(a.station==="03") || b.occurredAt-a.occurredAt);
    if(kind==="signal") return <select aria-label="Tín hiệu" value={trend?.signal}
      onChange={e=>update({["signal:"+station]:e.target.value})}>
      {["Áp suất Bơm 01","Áp suất Bơm 02","Áp suất đường xả chung","Lưu lượng","Mực nước"].map(v=><option key={v}>{v}</option>)}
    </select>;
    if(kind==="assignee") return <select aria-label="Người trực tiếp xử lý" value={data.assignee}
      onChange={e=>update({["assignee:"+shared?.active]:e.target.value})}>
      <option value="">Chọn người xử lý</option>
      <option value="bao">Bảo · Kỹ sư tự động hóa</option>
      <option value="minh">Minh · Bảo trì</option>
      <option value="lan">Lan · Bảo trì</option>
    </select>;
    if(kind==="requests"){
      const lead = profile?.role==="lead";
      const pending=jobs.filter(j=>j.kind==="request");
      const decisions=shared?.decisions??[];
      const rows=[...pending,...decisions];
      const selected=rows.find(j=>j.id===data.selectedRequest)??rows[0];
      const history=shared?.logs??[];
      const event=history.find(l=>l.ref===selected?.id && l.action===titles.request);
      const decision=history.find(l=>l.ref===selected?.id && (l.action===titles.approve||l.action===titles.reject));
      const command=history.find(l=>l.action===titles.confirm && l.detail.startsWith(selected?.id+" ·"));
      const comment=selected ? comments[selected.id]??"" : "";
      const decide=async (action:"approve"|"reject"|"confirm")=>{
        if(!selected || processing || busy.current) return;
        if(action==="reject" && !comment.trim()) return notify("Nhập lý do từ chối trong ô ý kiến.");
        setProcessing(true);
        try {
          if(!(await permit("selectWork",undefined,{id:selected.id}))) return;
          if(await permit(action,undefined,{request:selected.id,comment:comment.trim()})){
            update({selectedRequest:selected.id});
            setComments(prev=>({...prev,[selected.id]:""}));
            notify(action==="confirm"?"Đã gửi lệnh. Đang chờ PLC.":action==="approve"?"Đã phê duyệt.":"Đã từ chối.");
          }
        } finally { setProcessing(false); }
      };
      const list=(items:typeof rows)=>items.map(j=><button key={j.id} aria-pressed={selected?.id===j.id}
        disabled={processing} onClick={()=>update({selectedRequest:j.id})}>
        <strong>{j.id} · Trạm {j.station} / Bơm {j.pump}</strong>
        <span>{j.actor} · {j.status}</span>
      </button>);
      return <section className={css.requestDesk}>
        <header><h1>Xin quyền</h1>{!lead && <button disabled={processing} onClick={()=>void begin("request",station,
          shared?.stopped.includes(station+"-01")?"02":"01")}>Tạo yêu cầu mới</button>}</header>
        <article key={selected?.id??"empty"} aria-label="Chi tiết yêu cầu" aria-live="polite">
          {selected?<>
            <div className={css.requestTitle}><h2>{selected.id}</h2><span>{selected.status}</span></div>
            <h1>Trạm {selected.station} / Bơm {selected.pump}</h1>
            <p>Người gửi · {selected.actor}{event && " · "+clock(event.at)+" · "+today(event.at)}</p>
            <div className={css.requestNote}><strong>Nội dung yêu cầu</strong>
              <p>{event?.detail || (selected.target===86?"Bật lại bơm":"Yêu cầu dừng bơm")}</p>
            </div>
            {decision && <p>{decision.actor} · {decision.result} · {clock(decision.at)}{decision.detail && " — "+decision.detail}</p>}
            {lead && selected.target===14 && <label>Ý kiến trưởng ca
              <textarea value={comment} disabled={processing} placeholder="Nhập ý kiến hoặc lý do từ chối"
                onChange={e=>setComments({...comments,[selected.id]:e.target.value})}/>
            </label>}
            {!lead && selected.target===13 && <p>Đang chờ trưởng ca phê duyệt.</p>}
            {!lead && selected.target===15 && <p>Kiểm tra đúng trạm và bơm trước khi xác nhận dừng.</p>}
            <div className={css.requestActions}>
              {lead && selected.target===14 && <>
                <button disabled={processing} onClick={()=>void decide("approve")}>Phê duyệt</button>
                <button disabled={processing} data-reject onClick={()=>void decide("reject")}>Từ chối</button>
              </>}
              {!lead && selected.target===15 && <button disabled={processing} onClick={()=>void decide("confirm")}>Xác nhận dừng Bơm {selected.pump}</button>}
              {!lead && selected.target===53 && selected.status==="Chưa xác minh" &&
                <button disabled={processing} onClick={()=>void pickJob(selected,true)}>Đối soát PLC</button>}
              {!lead && [51,52,53,86].includes(selected.target) &&
                <button disabled={processing} onClick={()=>go(stationRoute(selected.station,shared))}>Mở trạm</button>}
              {(decisions.includes(selected)||[51,52,53,54,86].includes(selected.target)) && <button disabled={processing} onClick={()=>{
                update({"16Hồ sơ":[selected.id,command?.ref].filter(Boolean).join("|"),"16Trạm":"","16Người thực hiện":"","16Từ ngày":today(event?.at??shared?.started),"16Đến ngày":today()});
                go(16);
              }}>Xem nhật ký</button>}
            </div>
          </>:<p>Chưa có yêu cầu để hiển thị.</p>}
        </article>
        <article aria-label="Danh sách yêu cầu"><h2>{lead?"Chờ phê duyệt":"Yêu cầu của tôi"} · {pending.length}</h2>
          {pending.length?list(pending):<p>{lead?"Không còn yêu cầu chờ duyệt.":"Chưa có yêu cầu. Chọn Tạo yêu cầu mới để bắt đầu."}</p>}
          {lead && <><h2>Đã xem xét · {decisions.length}</h2>{list(decisions)}</>}</article>
      </section>;
    }
    if(kind==="history") return <article><strong>Lịch sử tiếp nhận</strong>
      {[...Object.values<import("./records").AlarmEvent>(shared?.alarmEvents??{}),...(shared?.alarmHistory??[])].map(e=>{
        const ack=shared?.alarmEvents?.[e.station]?.id===e.id?shared?.ack[e.station]:undefined;
        const at=e.acknowledgedAt??ack?.at;
        return at?<p key={e.id}>Trạm {e.station} · {ack?.by??shared?.logs.find(l=>l.ref===e.id&&l.action===titles.ack)?.actor} · {clock(at)}</p>:null;
      })}</article>;
    return <div className={css.alarmRows} data-compact={kind==="monitor"}>
      {!active.length && <p>Không có cảnh báo hiện hành.</p>}
      {active.map(e=>{
        const k=e.station, ack=shared?.ack[k]||auth.overview?.acknowledged.includes(k);
        return <div key={e.id} data-layer={"→a"+Number(k)+" | C2 / Dòng cảnh báo"}><button onClick={()=>{
          if (!profile) return showDetail(["Trạm "+k+" · "+alarmNames[k],clock(e.occurredAt),"Chỉ xem. Đăng nhập để thao tác."]);
          update({station:k,["signal:"+k]:k==="05"?"Mực nước":"Áp suất Bơm 02"});
          go(k==="03"?(ack?7:6):k==="05"?83:stationRoute(k,shared));
        }}><b>{k==="03"?"▲ Khẩn cấp":k==="04"?"■ Trung bình":"◆ Cao"}</b>
          <span>{clock(e.occurredAt)}</span><span>Trạm {k} / {e.device}</span>
          <strong>{alarmNames[k]}</strong></button>
          {e.recoverAt?"Chờ phục hồi":ack?"Đã nhận":profile?.role==="operator" && kind!=="monitor"?
            <button onClick={()=>void permit("ack",undefined,{station:k,alarmId:e.id})}>Tiếp nhận</button>:"Chưa nhận"}
        </div>
      })}
    </div>;
  }
  return {
    renderLive,
    data,
    shared,
    overview: auth.overview,
    jobs: w?.jobs,
    trend,
    bind,
    overlay: (
      <>
        {sim && (
          <aside className={css.sim}>
            {sim.scenario
              ? "Đang mô phỏng · " + scenarios[sim.scenario]
              : "Ca thử"}{" "}
            · {sim.code}
            {profile?.role === "lead" &&
              profile.user === shared?.duty?.current && (
                <button onClick={() => setPreview(true)}>
                  {sim.scenario ? "Kết thúc" : "Mô phỏng"}
                </button>
              )}
          </aside>
        )}
        {sim && preview && (
          <div className={css.detail} role="dialog" aria-label="Mô phỏng">
            <article>
              <h3>Ca thử · {sim.code}</h3>
              {sim.scenario ? (
                <p>
                  Khôi phục dữ liệu trước khi chạy và bỏ các thay đổi trong ca
                  thử này?
                </p>
              ) : (
                <>
                  <select
                    aria-label="Kịch bản"
                    value={scenario}
                    onChange={(e) =>
                      setScenario(e.target.value as keyof typeof scenarios)
                    }
                  >
                    {Object.entries(scenarios).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <p>
                    Ảnh hưởng trong ca {sim.code} · {scenarios[scenario]}. Chỉ
                    dùng dữ liệu mô phỏng.
                  </p>
                </>
              )}
              <button
                onClick={async () => {
                  if (
                    await permit("simulate", undefined, {
                      scenario: sim.scenario ? "restore" : scenario,
                      code: sim.code,
                      run: sim.run || "",
                    })
                  )
                    setPreview(false);
                }}
              >
                {sim.scenario ? "Xác nhận khôi phục" : "Chạy"}
              </button>
              <button onClick={() => setPreview(false)}>Hủy</button>
            </article>
          </div>
        )}
        {panel &&
          (!panelCase.current || (!blocked && panelCase.current === caseKey)) &&
          shared &&
          profile &&
          w && (
            <ShiftPanel
              pendingText={pendingText}
              panel={panel}
              account={profile}
              inbox={w}
              shared={shared}
              data={data}
              close={() => setPanel(undefined)}
              save={permit}
              notice={notice}
              jump={go}
              open={showCase}
              openJob={(j) => {
                setPanel(undefined);
                void pickJob(j);
              }}
            />
          )}
        {detail && (
          <div className={css.detail} role="dialog" aria-label="Chi tiết">
            <article>
              {detail.map((v, i) => (
                <p key={i}>{v}</p>
              ))}
              {shared?.received
                .filter((r) => detail.includes(r.id))
                .map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      showDetail(undefined);
                      update({ receipt: r.id });
                      go(64);
                    }}
                  >
                    Xem phiếu đã nhận · {r.id}
                  </button>
                ))}
              <button onClick={() => showDetail(undefined)}>Đóng</button>
            </article>
          </div>
        )}
        {calendar && (
          <Calendar
            x={calendar.x}
            y={calendar.y}
            onPick={(v) => {
              if (calendar.key === "start") {
                update({ start: v });
                setCalendar({ ...calendar, key: "end" });
                notify("Chọn ngày kết thúc");
                return;
              }
              if (
                calendar.key === "end" &&
                data.start.split("/").reverse().join("") >
                  v.split("/").reverse().join("")
              )
                return notify("Khoảng thời gian không hợp lệ");
              update(
                calendar.key === "end"
                  ? { end: v, "17Lọc / Thời gian": "Khoảng tùy chọn" }
                  : { [calendar.key]: v },
              );
              setCalendar(undefined);
            }}
          />
        )}
        {popup && (
          <div className={css.popup} style={{ left: popup.x, top: popup.y }}>
            {popup.options.map((v) => (
              <button
                key={v}
                onClick={() => {
                  setPopup(undefined);
                  setCalendar(undefined);
                  popup.pick(v);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        {notice && !panel && (
          <div role="status" className={css.notice}>
            {notice}
          </div>
        )}
      </>
    ),
  };
}
