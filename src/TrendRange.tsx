import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { CalendarGrid } from "./Calendar";
import { Trend } from "./Trend";
import { clock, today } from "./records";
import { localStamp, parseWindow, type TrendWindow } from "./trendWindow";
import css from "./TrendRange.module.css";

function DateField({label, at, change}: {
  label: string;
  at: number;
  change: (stamp: string) => string;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const date = draft.slice(0,10).split("-").reverse().join("/");
  function edit(value: string) {
    setDraft(value);
    setError(change(value));
  }
  function place() {
    const box = panel.current;
    if (!box || !trigger.current || !box.matches(":popover-open")) return;
    const r = trigger.current.getBoundingClientRect();
    const below = r.bottom + 6;
    const top = below + box.offsetHeight <= innerHeight - 8 ? below : r.top - box.offsetHeight - 6;
    box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + "px";
    box.style.top = Math.max(8, top < 8 ? innerHeight - box.offsetHeight - 8 : top) + "px";
  }
  useEffect(() => {
    if (!open) return;
    const observer = new ResizeObserver(place);
    observer.observe(panel.current!);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  return <div className={css.field}>
    <span>{label}</span>
    <button ref={trigger} type="button" data-dropdown={open ? "open" : "closed"}
      aria-haspopup="dialog" aria-expanded={open} aria-label={label}
      popoverTarget={id}
      onClick={() => { setDraft(localStamp(at)); setError(""); }}>
      {today(at)} {clock(at)}
    </button>
    <div ref={panel} id={id} popover="auto"
      role="dialog" aria-label={label} className={css.panel}
      onToggle={e => { setOpen(e.currentTarget.matches(":popover-open")); place(); }}
      onKeyDown={e => e.stopPropagation()}>
      {open && <CalendarGrid value={date}
        onPick={day => edit(day.split("/").reverse().join("-") + draft.slice(10))} />}
      <label>Giờ<input type="time" step="1" value={draft.slice(11)}
        onChange={e => edit(draft.slice(0,11) + e.target.value)} /></label>
      {error && <span role="alert">{error}</span>}
    </div>
  </div>;
}

export function TrendRange({config, onSignal}: {
  config: ComponentProps<typeof Trend>["config"];
  onSignal: (signal: string) => void;
}) {
  const [period, setPeriod] = useState<TrendWindow>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (period) return;
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, [period]);
  const {from,to} = period ?? {from: now - 1800000, to: now};
  function edit(start: string, end: string) {
    const value = parseWindow(start, end, Date.now());
    if (typeof value === "string") return value;
    setPeriod(value);
    return "";
  }
  return <div className={css.workspace}>
    <div className={css.controls}>
      <label className={css.field}>
        <span>Thông số</span>
        <select aria-label="Tín hiệu" value={config.signal} onChange={e => onSignal(e.target.value)}>
          {["Áp suất Bơm 01","Áp suất Bơm 02","Áp suất đường xả chung","Lưu lượng","Mực nước"]
            .map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
      <DateField label="Từ ngày giờ" at={from} change={s => edit(s, localStamp(to))} />
      <DateField label="Đến ngày giờ" at={to} change={s => edit(localStamp(from), s)} />
    </div>
    <Trend style={{width:"100%",height:"100%",minHeight:0,minWidth:0,display:"block"}}
      config={{...config, range:"30 phút", liveEnd:now, period}} />
  </div>;
}
