import { useLayoutEffect, useRef, type ReactNode } from "react";
import css from "./Dialog.module.css";

type Props = {
  label: string;
  size: "small" | "medium" | "large";
  close: () => void;
  children: ReactNode;
  busy?: boolean;
  description?: string;
  dismissOutside?: boolean;
  className?: string;
};

export function Dialog({label, size, close, children, busy, description, dismissOutside, className}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function dismiss() {
    const el = ref.current;
    if (!el || busy || el.inert) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !el.animate) {
      close();
      return;
    }
    el.inert = true;
    el.animate([{opacity:1}, {opacity:0, transform:"translateY(4px)"}],
      {duration:150, easing:"ease-in", fill:"forwards"}).onfinish = () => {
      if (ref.current === el) close();
    };
  }
  return <dialog ref={ref} className={[css.panel, className].filter(Boolean).join(" ")}
      data-size={size} aria-label={label} aria-describedby={description}
      onCancel={e=>{e.preventDefault();dismiss()}}
      onKeyDown={e=>e.stopPropagation()}
      onClick={e=>{
        e.stopPropagation();
        if (e.target instanceof Element && e.target.closest("button[data-dismiss]")) dismiss();
        if (dismissOutside && e.target === e.currentTarget) dismiss();
      }}>
    {children}
  </dialog>;
}
