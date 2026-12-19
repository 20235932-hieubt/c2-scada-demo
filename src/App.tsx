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
  return <time>{time}</time>;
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
  const props = ops.bind(node, parent);
  if (props.hidden) return null;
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
  const interactive = action
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": props.title,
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
    (action ? " " + css.action : "");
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
        aria-disabled={node.name === "caseDisabled" || undefined}
        title={node.name === "Giá trị" ? node.text : undefined}
        className={className}
        style={style}
        {...interactive}
      >
        {["Tiêu đề màn giám sát", "Thanh điều hành / C2"].includes(
          parent.name || "",
        ) && /^\d{2}:\d{2}:\d{2}$/.test(node.text) ? (
          <CurrentTime />
        ) : (
          (props.field ?? props.value ?? node.text)
        )}
      </div>
    );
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
      {items.map((child, i) => (
        <Layer
          key={i + ":" + (child.name ?? "")}
          ops={ops}
          node={child}
          parent={node}
          area={{ gridColumn: columns.area(child), gridRow: rows.area(child) }}
        />
      ))}
    </div>
  );
}
type View = { id: number; item: Item; monitor?: Item };
async function loadView(id: number, previous?: Item): Promise<View> {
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
    display === "monitor" && current >= 33 && current <= 49 ? 1 : current;
  const [failed, setFailed] = useState(false);
  const [loaded, setScene] = useState<View>();
  const last = useRef<View | undefined>(undefined);
  const transition = useRef<ViewTransition | undefined>(undefined);
  const id = loaded?.id ?? target;
  const source = loaded?.item;
  const ops = useOperations(id, source, id !== target);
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
    project(source, id, ops.data, ops.shared, diagram, ops.jobs, ops.overview);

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
