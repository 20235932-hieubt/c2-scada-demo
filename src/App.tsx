import { project } from "./project";
import { Trend } from "./Trend";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import { Screen } from "./display";
import { useContext } from "react";
import { flatten, load, tracks, unit, type Item } from "./model";
import styles from "./styles.json";
import css from "./App.module.css";
import { useOperations } from "./operations";
import { stationRoute, clock } from "./records";
function CurrentTime() {
  const [time, setTime] = useState(() => clock());
  useEffect(() => {
    const timer = setInterval(() => setTime(clock()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time dateTime={time} title="Giờ Việt Nam (UTC+7)">{time}</time>;
}
// The grid and type use the width of their own display, even across unequal windows.
const panelStyles = styles.map((raw) => {
  const style: CSSProperties = { ...raw } as CSSProperties;
  if (typeof style.fontSize === "number") style.fontSize = unit(style.fontSize);
  if (typeof style.lineHeight === "string" && style.lineHeight.endsWith("px"))
    style.lineHeight = unit(parseFloat(style.lineHeight));
  if (typeof style.borderRadius === "number")
    style.borderRadius = unit(style.borderRadius);
  return style;
});
type Operations = ReturnType<typeof useOperations>;
function journalInk(result: string) {
  if (/từ chối|quá (hạn|thời gian)|thất bại|chưa xác minh/i.test(result)) return "var(--c2-error)";
  if (/\bchờ\s|^chờ$|^chưa (nhận|phân công)/i.test(result)) return "var(--c2-wait)";
  if (/^đang |^đã phân công/i.test(result)) return "var(--c2-info)";
  if (/^đã (xử lý|nhận|duyệt|xác nhận|khắc phục|hoàn thành|phản hồi|đối soát)/i.test(result)) return "var(--c2-ok)";
  return "var(--c242729)";
}
// Decorate the projected layers only. Workflow state stays in project and operations.
function feedback(node: Item, parent: Item) {
  const name = node.name ?? "";
  const panel = parent.name ?? "";
  const tag = (kind: string, tone: string) => ({
    "data-feedback": kind,
    "data-tone": tone,
  });

  if (node.text !== undefined) {
    const text = node.text;
    if (panel === "Chi tiết hồ sơ") {
      if (text.startsWith("Chỉ xác nhận hoàn thành sau khi kiểm tra"))
        return tag("hint", "warning");
      if (/^(Sau khi gửi, hồ sơ sẽ|Chọn một người để tiếp nhận|Bạn sẽ nhận thông báo khi sự cố)/.test(text))
        return tag("hint", "info");
    }
    if (parent.w === 1106 && node.x === 384) {
      if (/^(Đã kết nối|Đã xác nhận lúc|Đã dừng)/.test(text))
        return tag("value", "success");
      if (/^(PLC từ chối|Quá hạn|Chưa xác minh)/.test(text))
        return tag("value", "error");
      if (/^(Chờ phê duyệt|Chờ xác nhận|Đang chờ PLC)/.test(text) || text.includes("Chờ bạn xác nhận"))
        return tag("value", "waiting");
      if (/^(Chưa gửi|Đang chạy)/.test(text)) return tag("value", "neutral");
    }
    return;
  }

  if (name === "Trạng thái hồ sơ") {
    const status = node.items?.find((child) => child.text)?.name;
    if (status === "status0") return tag("badge", "waiting");
    if (status === "status1") return tag("badge", "active");
    if (status === "status2") return tag("badge", "success");
  }
  if (name === "Thông báo") {
    if (panel === "Xác nhận dừng bơm") return tag("message", "warning");
    if (/từ chối|Quá thời gian chờ/.test(panel)) return tag("message", "error");
    if (panel.startsWith("Đang chờ")) return tag("message", "waiting");
    if (panel.endsWith("đã dừng")) return tag("message", "success");
    return tag("message", "info");
  }
  if (name.startsWith("Phạm vi bàn giao"))
    return tag("message", panel.endsWith("· Đã nhận") ? "success" : "info");
  if (name.startsWith("Đã lưu") && panel === "Chi tiết hồ sơ")
    return tag("saved", "success");

  if (panel.startsWith("Tiến trình /") && node.w === node.h && (node.w === 40 || node.w === 48)) {
    // Reuse the semantic fills from the exported progress markers.
    const fill = panelStyles[node.style]?.backgroundColor;
    if (node.items?.[0]?.text === "✓") return tag("step", "success");
    if (fill === "var(--ca1292b)") return tag("step", "error");
    if (fill === "var(--c805000)") return tag("step", "waiting");
    if (fill === "var(--c205e84)") return tag("step", "active");
    if (fill === "var(--cf2f3f4)") return tag("step", "neutral");
  }
}

const darkFills: Record<string, string> = {
  "var(--c205e84)": "#205e84",
  "var(--c17623c)": "#17623c",
  "var(--c805000)": "#805000",
  "var(--ca1292b)": "#a1292b",
};

// Enlarge the projected diagram in place so live readings, PLC state and
// the current pump selection stay in sync with the originating station.
function StationWorkspace({node, parent, area, ops, diagram}: {
  node: Item;
  parent: Item;
  area: CSSProperties;
  ops: Operations;
  diagram: Item;
}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const english = ops.viewId === 28;
  const code = diagram.name!.slice(-2);
  const label = english ? "Enlarge" : "Xem lớn";
  const close = () => setOpen(false);
  useLayoutEffect(() => {
    if (!open) {
      opener.current?.focus({preventScroll: true});
      opener.current = null;
      return;
    }
    closeButton.current?.focus({preventScroll: true});
    const key = (event: KeyboardEvent) => {
      if (event.key === "Tab") event.preventDefault();
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open]);
  const controls: Operations = {
    ...ops,
    bind(item, owner) {
      if (owner !== node || !/→(?:info|t[1-6]) \| Thông số$/.test(item.name ?? ""))
        return ops.bind(item, owner);
      return {
        title: label, value: label,
        click(event) {
          opener.current = event.currentTarget as HTMLElement;
          setOpen(true);
        },
      };
    },
  };
  const title = english ? "Station " + code + " / Pump and station readings"
    : "Trạm " + code + "   /   Thông số bơm và trạm" +
      (code === "04" && node.items?.some(item => item.text === "Mất kết nối PLC")
        ? "   ·   Mất kết nối PLC" : "");
  const pos = (x: number, y: number, w: number, h: number): CSSProperties => ({
    position: "absolute", left: unit(x), top: unit(y), width: unit(w), height: unit(h),
  });
  return <>
    <div style={{display:"contents"}} inert={open}>
      <Layer node={node} parent={parent} area={area} ops={controls} />
    </div>
    {open && <div role="dialog" aria-modal="true" aria-label={title}
      style={{...area, position:"relative", zIndex:100, pointerEvents:"auto"}}>
      <div style={{...panelStyles[159], position:"absolute", inset:0}} onClick={close} />
      <div style={{...panelStyles[160], ...pos(369,55,1182,906)}}>
        <h2 style={{...panelStyles[161], ...pos(24,12,1130,54), display:"flex", alignItems:"center", justifyContent:"flex-start"}}>{title}</h2>
        <div inert style={{...pos(28,68,diagram.w,diagram.h), transformOrigin:"top left",
          transform:"scale(" + Math.min(1126 / diagram.w, 757 / diagram.h) + ")"}}>
          <Layer node={diagram} parent={node} ops={ops} area={{width:"100%",height:"100%"}} />
        </div>
        <span style={{...panelStyles[181], ...pos(24,851,324,44), display:"flex", alignItems:"center", justifyContent:"flex-start"}}>
          {english ? "Esc to return" : "Esc để quay lại"}
        </span>
        <button ref={closeButton} type="button" onClick={close} className={css.action}
          style={{...panelStyles[125], ...pos(990,852,168,42), color:"var(--c242729)", fontSize:unit(15), fontWeight:600}}>
          {english ? "Close" : "Đóng"}
        </button>
      </div>
    </div>}
  </>;
}

function Layer({
  node,
  parent,
  area,
  ops,
}: {
  node: Item;
  parent: Item;
  area?: CSSProperties;
  ops: Operations;
}) {
  const style = { ...panelStyles[node.style], ...area } as CSSProperties;
  if (ops.data.dark === "yes") {
    // Exported colors can be both ink and paint. Keep solid controls dark
    // when the same token is brightened for labels on a dark surface.
    if (style.color === "var(--cf2f3f4)" || style.color === "var(--cf7f8fa)")
      style.color = "var(--c242729)";
    if (style.backgroundColor) {
      const solid = darkFills[style.backgroundColor];
      if (solid) style.backgroundColor = solid;
    }
    if (node.style === 123 || node.style === 458) {
      style.opacity = 1;
      style.backgroundColor = "var(--cfafbfc)";
      style.boxShadow = "inset 0 0 0 1px var(--ca8adb1)";
    }
  }
  // Journal rows inherit a success color from the first exported sample.
  if (parent.name?.startsWith("Sự kiện ") && node === parent.items?.[5])
    style.color = journalInk(node.text ?? "");
  // Keep the enlarged station diagram above every sibling in the workspace grid.
  const enlarged = parent.name === "02 / Thao tác" &&
    parent.items?.some(item => item.name === "Thông số") &&
    parent.items.some(item => item.name === "Nền hộp thoại");
  const dialog = enlarged && node.name === "Thông số";
  const backdrop = enlarged && node.name === "Nền hộp thoại";
  const behindDialog = enlarged && !dialog && !backdrop;
  if (enlarged) {
    style.zIndex = dialog ? 2 : backdrop ? 1 : 0;
    if (dialog || backdrop) style.pointerEvents = "auto";
  }
  const props = ops.bind(node, parent);
  if (props.hidden) return null;
  if (ops.viewId === 8 && node.items && props.field &&
      ["Trạm", "Thiết bị", "Tình huống"].includes(node.name ?? "")) {
    return <div className={css.live} data-layer={node.name} data-live="guideSelect" style={area}>
      {props.field}
    </div>;
  }
  if (node.name?.startsWith("live:"))
    return <div style={area} className={css.live} data-live={node.name.slice(5)}>
      {ops.renderLive(node.name.slice(5))}
    </div>;
  if (node.image)
    return (
      <img
        alt=""
        src={import.meta.env.BASE_URL + node.image}
        style={style}
        className="block size-full max-w-none pointer-events-none"
      />
    );
  if (
    node.h === 410 &&
    ops.trend &&
    (node.name === "Xu hướng theo thời gian" ||
      node.items?.some((c) => c.text === "Vùng tham chiếu"))
  )
    return (
      <Trend style={style} config={{ ...ops.trend, caption: node.name }} />
    );
  const items = node.items ?? [];
  const scroll = node.name?.startsWith("Vùng cuộn /");
  if (scroll)
    Object.assign(style, {
      overflow: "hidden auto",
      scrollbarWidth: "none",
      pointerEvents: "auto",
    });
  const action = props.click;
  const warm = props.prefetch
    ? () => {
        void load(props.prefetch!).catch(() => {
          /* The next explicit navigation can retry. */
        });
      }
    : undefined;
  const interactive = behindDialog ? { inert: true } : props.disabledControl
    ? { role: "button", "aria-disabled": true, "aria-label": props.title }
    : action
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": props.title,
        "aria-pressed": props.pressed,
        "aria-expanded": props.expanded,
        onClick: action,
        onPointerEnter: warm,
        onFocus: warm,
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.currentTarget.click();
          }
        },
      }
    : {};
  const className =
    (node.text !== undefined ? css.copy : css.cell) +
    (action ? " " + css.action : props.disabledControl ? " " + css.restricted : "");
  if (
    node.text !== undefined &&
    node.h < Number(styles[node.style].fontSize) * 1.7
  ) {
    style.whiteSpace = "pre";
    style.lineHeight = unit(node.h);
  }
  if (node.name === "Mô tả đầy đủ")
    Object.assign(style, {
      overflow: "hidden",
      lineHeight: unit(25),
      whiteSpace: "normal",
    });
  if (node.name === "Giá trị")
    Object.assign(style, {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      display: "block",
    });
  if (node.text !== undefined)
    return (
      <div
        data-layer={
          node.name?.match(
            /^(case|status|→[15] \| (Danh sách cảnh báo|Xem 6 trạm))/,
          )
            ? node.name
            : undefined
        }
        {...feedback(node, parent)}
        aria-disabled={node.name === "caseDisabled" || undefined}
        title={node.name === "Giá trị" ? node.text : undefined}
        className={className}
        style={style}
        {...interactive}
      >
        {["Tiêu đề màn giám sát", "Thanh điều hành / C2", "Thanh điều hành / Phiên làm việc"].includes(
          parent.name || "",
        ) && /^\d{2}:\d{2}:\d{2}$/.test(node.text) ? (
          <CurrentTime />
        ) : (
          (props.field ?? props.value ?? node.text)
        )}
      </div>
    );
  const dropdown = node.w <= 1100 && node.h <= 90 && (
    items.length === 2 && items.some(child => child.text === "⌄" || child.text === "⌃")
  ) && node.name !== "Thu gọn" && !node.name?.includes("account");
  const columns = tracks(items, "x", node.w, unit),
    rows = tracks(items, "y", node.h, unit);
  return (
    <div
      onScroll={
        scroll
          ? (event) => {
              const el = event.currentTarget;
              const thumb = el.parentElement?.querySelector<HTMLElement>(
                '[data-layer="Thanh cuộn"]',
              );
              if (thumb && el.scrollHeight > el.clientHeight)
                thumb.style.transform =
                  "translateY(" +
                  ((thumb.parentElement!.clientHeight - thumb.clientHeight) *
                    el.scrollTop) /
                    (el.scrollHeight - el.clientHeight) +
                  "px)";
            }
          : undefined
      }
      data-layer={node.name}
      data-dropdown={dropdown ? (props.expanded || items.some(c=>c.text==="⌃") ? "open" : "closed") : undefined}
      title={dropdown ? props.title : undefined}
      {...feedback(node, parent)}
      className={className}
      style={{
        ...style,
        gridTemplateColumns: columns.template,
        gridTemplateRows: rows.template,
        paddingLeft: unit(Math.max(0, columns.offset)),
        marginLeft: unit(columns.offset),
        marginTop: unit(rows.offset),
      }}
      {...interactive}
    >
      {items.map((child, i) => {
        const key = i + ":" + (child.name ?? "");
        const cell = { gridColumn: columns.area(child), gridRow: rows.area(child) };
        const diagram = child.name === "02 / Thao tác" &&
          !child.items?.some(item => item.name === "Nền hộp thoại") &&
          child.items?.find(item => item.name?.startsWith("Sơ đồ và số đo / Trạm "));
        return diagram
          ? <StationWorkspace key={key + diagram.name} node={child} parent={node} area={cell} ops={ops} diagram={diagram} />
          : <Layer key={key} node={child} parent={node} area={cell} ops={ops} />;
      })}
    </div>
  );
}
type View = { id: number; item: Item; monitor?: Item; requests?: Record<number,Item> };
async function loadView(id: number, previous?: Item): Promise<View> {
  if (id === 90 || id === 91) return { ...await loadView(id === 90 ? 21 : 29, previous), id };
  if (id === 89) return {...await loadView(17,previous),id};
  if (id === 87) return {...await loadView(13,previous),id};
  if (id === 88) {
    // Keep the monitor in place and switch only the original request workspace.
    const templates = await Promise.all([13,14,15,50,51,52,53,54,86].map(n=>loadView(n,previous)));
    const requests = Object.fromEntries(templates.map(v=>[v.id,v.item]));
    return {...templates[0],id,requests};
  }
  const item = await load(id);
  if (item.w === 3840) return { id, item, monitor: item.items![0] };
  if (item.w !== 1920) return { id, item, monitor: previous };
  // Workflow details in Figma contain only the workspace. Keep the paired display mounted.
  const monitor = previous ?? (await load(1)).items![0];
  return { id, monitor, item: { ...item, w: 3840, items: [monitor, item] } };
}
const menus = new Set([
  10, 11, 21, 22, 55, 56, 57, 58, 59, 60, 61, 64, 66, 67, 68, 69, 73,
]);
export default function App() {
  const { id: current, display } = useContext(Screen);
  const target =
    [66,67,68,69,70,71,72,73].includes(current) ? 89 :
    [56,57,58].includes(current) ? 16 :
    [9,10,11,12,33,34].includes(current) ? (current === 12 ? 3 : 2) : display === "monitor" && current >= 33 && current <= 49 ? 1 : current;
  const [failed, setFailed] = useState(false);
  const [loaded, setScene] = useState<View>();
  const last = useRef<View | undefined>(undefined);
  const transition = useRef<ViewTransition | undefined>(undefined);
  const id = loaded?.id ?? target;
  const ops = useOperations(id, loaded?.item, id !== target, loaded?.requests);
  const source = ops.source;
  const stage = useRef<HTMLElement>(null);
  const pending = id !== target;
  useLayoutEffect(() => {
    let active = true;
    setFailed(false);
    transition.current?.skipTransition();
    if (last.current?.id === target) return;
    loadView(target, last.current?.monitor)
      .then((next) => {
        if (!active) return;
        const previous = last.current;
        const swap = () => {
          if (!active) return;
          last.current = next;
          setScene(next);
        };
        const animate =
          previous &&
          display !== "monitor" &&
          !menus.has(previous.id) &&
          !menus.has(target) &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (
          animate &&
          document.startViewTransition &&
          document.visibilityState === "visible"
        ) {
          const effect = document.startViewTransition(() => {
            if (active) flushSync(swap);
          });
          transition.current = effect;
          effect.finished.then(
            () => {
              if (transition.current === effect) transition.current = undefined;
            },
            () => {
              if (active) setFailed(true);
            },
          );
        } else swap();
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [target, display]);
  useEffect(() => () => transition.current?.skipTransition(), []);
  useEffect(() => {
    if (!source) return;
    document.title =
      display === "monitor"
        ? "C2 · 01 Giám sát"
        : display === "workspace"
          ? "C2 · 02 Thao tác"
          : "C2 · " + source.name;
  }, [source, display]);
  useEffect(() => {
    if (
      !loaded ||
      pending ||
      !menus.has(id) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const element = stage.current?.querySelector(
      '[data-layer^="Danh sách /"],[data-layer="Phiếu đã lưu"],[data-layer^="Lịch /"]',
    );
    const effect = element?.animate([{ opacity: 0.25 }, { opacity: 1 }], {
      duration: 110,
      easing: "ease-out",
    });
    return () => effect?.cancel();
  }, [loaded, pending, id]);
  const [diagram, setDiagram] = useState<Item>();
  const code = id === 9 ? ops.trend?.station : undefined;
  useEffect(() => {
    let active = true;
    if (code && code !== "03" && code !== "04") {
      load(stationRoute(code))
        .then((model) => {
          const diagram = flatten(model).find(
            (n) => n.name === "Sơ đồ và số đo / Trạm " + code,
          );
          if (active) setDiagram(diagram);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    }
    return () => {
      active = false;
    };
  }, [code]);
  const scene =
    source &&
    project(source, ops.viewId, ops.data, ops.shared, diagram, ops.jobs, ops.overview);

  useEffect(() => {
    if (id === 25 && source)
      document
        .querySelector<HTMLInputElement>("input[autocomplete=username]")
        ?.focus();
  }, [id, source]);
  if (failed)
    return (
      <button onClick={() => location.reload()}>
        Không tải được màn hình. Thử lại
      </button>
    );
  if (!scene) return <p role="status">Đang tải…</p>;
  const panels = scene.w === 3840 ? scene.items! : [scene];
  const shown =
    display === "combined"
      ? panels
      : [display === "monitor" ? panels[0] : panels.at(-1)!];
  return (
    <main
      ref={stage}
      aria-busy={pending}
      data-dark={ops.data.dark || undefined}
      data-display={display}
      data-paired={shown.length === 2}
      className={css.stage}
      data-screen={scene.name}
    >
      {shown.map((panel, i) => (
        <section
          key={i}
          aria-label={panel.name}
          className={css.monitor}
          data-pane={panel === panels.at(-1) ? "workspace" : "monitor"}
        >
          <div
            inert={pending && panel === panels.at(-1)}
            className={css.surface}
            style={
              {
                aspectRatio: panel.w + "/" + panel.h,
                "--unit": "calc(100cqw / " + panel.w + ")",
                minWidth: Math.min(960, panel.w),
              } as CSSProperties
            }
          >
            <Layer
              node={panel}
              parent={scene}
              ops={ops}
              area={{ width: "100%", height: "100%" }}
            />
          </div>
        </section>
      ))}
      {ops.overlay}
    </main>
  );
}
