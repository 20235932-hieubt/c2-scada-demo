import { useRef, useState } from "react";
import { localStamp, parseWindow, type TrendWindow } from "./trendWindow";
import css from "./TrendRange.module.css";

export function TrendRange({ period, range, apply }: {
  period?: TrendWindow;
  range: string;
  apply: (value?: TrendWindow) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  function finish(value?: TrendWindow) {
    panel.current?.hidePopover();
    apply(value);
  }
  return <>
    <button type="button" className={css.trigger} aria-pressed={!!period} aria-haspopup="dialog"
      onClick={e => {
        const box = panel.current!;
        if (box.matches(":popover-open")) return box.hidePopover();
        const now = Date.now();
        const minutes = range === "2 giờ" ? 120 : range === "10 phút" ? 10 : 30;
        setFrom(localStamp(period?.from ?? now - minutes * 60000));
        setTo(localStamp(period?.to ?? now));
        setError("");
        const rect = e.currentTarget.getBoundingClientRect();
        box.style.left = Math.max(8, Math.min(rect.right - 352, innerWidth - 360)) + "px";
        box.style.top = Math.max(8, Math.min(rect.bottom + 6, innerHeight - 328)) + "px";
        box.showPopover();
        box.querySelector("input")?.focus();
      }}>Tùy chỉnh</button>
    <div ref={panel} popover="auto" role="dialog" aria-label="Khoảng thời gian" className={css.panel}
      onKeyDown={e => e.stopPropagation()}>
      <form noValidate onSubmit={e => {
        e.preventDefault();
        const value = parseWindow(from, to, Date.now());
        if (typeof value === "string") setError(value);
        else finish(value);
      }}>
        <strong>Khoảng thời gian</strong>
        <label>Từ<input type="datetime-local" step="1" value={from}
          onChange={e => { setError(""); setFrom(e.target.value); }} /></label>
        <label>Đến<input type="datetime-local" step="1" value={to}
          onChange={e => { setError(""); setTo(e.target.value); }} /></label>
        {error && <span role="alert">{error}</span>}
        <footer>
          <button type="button" onClick={() => finish()}>Đặt lại</button>
          <button type="submit">Áp dụng</button>
        </footer>
      </form>
    </div>
  </>;
}
