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
  const [month, setMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const shift = (d: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + d, 1));
  const pick = (date: Date) => onPick(date.toLocaleDateString("en-GB"));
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
    </section>
  );
}
