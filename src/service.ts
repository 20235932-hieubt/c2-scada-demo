import { iso, today } from "./records";
import { z } from "zod";
export const login = z.object({
  user: z.string().trim().min(1).max(32),
  password: z.string().min(1).max(128),
});
export type Values = Record<string, string>;
export const outcomes = { confirmed: 51, rejected: 52, timeout: 53 };
export function read(user: string): Values {
  try {
    return z
      .record(z.string(), z.string())
      .parse(JSON.parse(localStorage.getItem("c2." + user) || "{}"));
  } catch {
    return {};
  }
}
export function save(data: Values, user: string) {
  localStorage.setItem("c2." + user, JSON.stringify(data));
}
export function csv(rows: string[][]) {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              (/^[+-]?\d+(?:,\d+)?(?: điểm %| s|%)?$/.test(v)
                ? v
                : v.replace(/^(?=\s*[=+@-])/, "'")
              ).replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
export function download(rows: string[][]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "C2.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function matchLog(row: string[], filters: Values, day = today()) {
  if (
    iso(filters["16Từ ngày"] || today()) > iso(day) ||
    iso(filters["16Đến ngày"] || today()) < iso(day)
  )
    return false;
  return ["Người thực hiện", "Trạm", "Loại thao tác"].every((k, i) => {
    const v = filters["16" + k]?.replace("Trạm ", "");
    const normalized = row[i + 1]?.toLowerCase().replace(/bơm 0[12]/, "bơm");
    return !v || v === "Tất cả" || normalized === v.toLowerCase();
  });
}
