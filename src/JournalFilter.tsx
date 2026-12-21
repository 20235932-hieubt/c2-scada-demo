import { useLayoutEffect, useRef, type ReactNode } from "react";
import { JournalRange } from "./JournalRange";
import css from "./App.module.css";

export type JournalAnchor = { anchor: HTMLElement; name: string };

export function JournalFilter({ field: { anchor, name }, value, actors, pick, close, from, to, applyRange }: {
  from: string;
  to: string;
  applyRange: (from:string, to:string) => void;
  field: JournalAnchor;
  value: string;
  actors: string[];
  pick: (value: string) => void;
  close: (next: undefined) => void;
}) {
  const calendar = name === "Từ ngày" || name === "Đến ngày";
  const options = name === "Trạm"
    ? ["Tất cả", "Trạm 01", "Trạm 02", "Trạm 03", "Trạm 04", "Trạm 05", "Trạm 06"]
    : [...new Set(["Tất cả", "An", "Bảo", "Cường", "Dũng", "Hà", "Lan", "Minh", "Thành", "Vân", ...actors.filter(Boolean)])];

  return <DropdownMenu anchor={anchor} name={name} journal options={options}
    value={value} pick={pick} close={close}>
    {calendar && <JournalRange start={from} end={to} editStart={name==="Từ ngày"}
      cancel={()=>{ close(undefined); anchor.focus({preventScroll:true}); }}
      apply={(a,b)=>{ applyRange(a,b); close(undefined); anchor.focus({preventScroll:true}); }} />}
  </DropdownMenu>;
}

export function DropdownMenu({anchor,name,options,value,pick,close,children,journal,width}: {
  anchor: HTMLElement; name: string; options: string[]; value?: string;
  pick: (value: string) => void; close: (next: undefined) => void;
  children?: ReactNode; journal?: boolean; width?: number;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const calendar = Boolean(children);
  useLayoutEffect(() => {
    const el = panel.current!;
    const position = () => {
      const r = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      if (!anchor.isConnected || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) {
        close(undefined);
        return;
      }
      const menuWidth = Math.min(vw - 16, calendar ? Math.max(320, Math.min(376, r.width)) : width ?? r.width);
      el.style.width = menuWidth + "px";
      const gap = calendar ? 6 : 0;
      const limit = calendar ? 460 : Math.min(vh * .55, 392);
      if (!calendar && !width) el.style.fontSize = getComputedStyle(anchor).fontSize;
      const below = vh - r.bottom - 8 - gap;
      const above = r.top - 8 - gap;
      const up = below < Math.min(el.scrollHeight + 2, limit) && above > below;
      Object.assign(el.style, {
        left: Math.max(8, Math.min(width ? r.right - menuWidth : r.left, vw - menuWidth - 8)) + "px",
        top: up ? "auto" : r.bottom + gap + "px",
        bottom: up ? vh - r.top + gap + "px" : "auto",
        maxHeight: Math.max(0, Math.min(up ? above : below, limit)) + "px",
      });
    };
    const outside = (e: Event) => {
      const target = e.target as Node;
      if (!anchor.contains(target) && !el.contains(target)) close(undefined);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close(undefined);
      anchor.focus({ preventScroll: true });
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    const initial = el.querySelector<HTMLButtonElement>(calendar ? 'td button[tabindex="0"]' : 'button[aria-pressed="true"]') ??
      el.querySelector<HTMLButtonElement>("button");
    initial?.focus({ preventScroll: true });
    if (initial && !calendar) el.scrollTop = Math.max(0, initial.offsetTop - el.clientHeight / 2);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [anchor, calendar, close, width, options.length]);

  const dismiss = () => {
    close(undefined);
    anchor.focus({ preventScroll: true });
  };
  return (
    <div ref={panel} className={css.popup + " " + css.journalPopup}
      role="group" aria-label={name} data-journal={journal ? name : undefined} data-calendar={calendar}
      onKeyDown={e => {
        if (calendar || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
        e.preventDefault();
        const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
        const index = buttons.indexOf(e.target as HTMLButtonElement);
        buttons[(index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }}>
      {calendar ? children :
        options.map(v => (
          <button key={v} type="button" data-layer={"Chọn / " + v}
            aria-pressed={value === v} onClick={() => { pick(v); dismiss(); }}>{v}</button>
        ))}
    </div>
  );
}
