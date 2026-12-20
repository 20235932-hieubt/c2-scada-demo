import { useState } from "react";
import css from "./App.module.css";
export default function Calendar({
  x,
  y,
  onPick,
}: {
  x: number;
  y: number;
  onPick: (s: string) => void;
}) {
  return (
    <section
      className={css.popup}
      style={{
        left: Math.max(0, Math.min(innerWidth - 350, x)),
        top: Math.max(0, Math.min(innerHeight - 400, y)),
        width: 350,
        padding: 12,
      }}
    >
      <CalendarGrid onPick={onPick} />
    </section>
  );
}

export function CalendarGrid({ onPick, value }: {
  onPick: (s: string) => void;
  value?: string;
}) {
  const [month, setMonth] = useState(() => {
    const [, m, y] = (value || "").split("/").map(Number);
    const now = new Date();
    return y && m ? new Date(y, m - 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const shift = (d: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + d, 1));
  const pick = (date: Date) => onPick(date.toLocaleDateString("en-GB"));
  return (
    <>
      <div className="flex items-center">
        <button aria-label="Trước" onClick={() => shift(-1)}>
          ‹
        </button>
        <strong className="whitespace-nowrap">
          Tháng {month.getMonth() + 1}, {month.getFullYear()}
        </strong>
        <button aria-label="Sau" onClick={() => shift(1)}>
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
          <span key={d}>{d}</span>
        ))}
        {Array.from(
          {
            length: new Date(
              month.getFullYear(),
              month.getMonth() + 1,
              0,
            ).getDate(),
          },
          (_, i) => (
            <button
              style={{
                gridColumn:
                  i === 0 ? ((month.getDay() + 6) % 7) + 1 : undefined,
                padding: 8,
                textAlign: "center",
              }}
              key={i}
              aria-pressed={value ? new Date(month.getFullYear(), month.getMonth(), i + 1)
                .toLocaleDateString("en-GB") === value : undefined}
              onClick={() =>
                pick(new Date(month.getFullYear(), month.getMonth(), i + 1))
              }
            >
              {i + 1}
            </button>
          ),
        )}
      </div>
      <button onClick={() => pick(new Date())}>Hôm nay</button>
    </>
  );
}
