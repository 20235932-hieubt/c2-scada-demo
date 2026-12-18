import { flatten, type Item } from "./model";
import type { Values } from "./service";
export const readings: Record<string, string[]> = {
  "01": ["4,2", "82", "2,3"],
  "02": ["4,5", "91", "2,5"],
  "03": ["4,1", "97", "2,4"],
  "05": ["4,1", "86", "2,8"],
  "06": ["4,4", "88", "2,2"],
};
export function stationView(source: Item, id: number, data: Values) {
  const station =
    id === 1 ? data.station : id === 9 ? data["9Trạm"]?.slice(-2) : undefined;
  if (!station || !readings[station] || !source.items || source.w !== 3840)
    return source;
  const model = structuredClone(source);
  const [left, right] = model.items!;
  const [bar, flow, level] = readings[station];
  const cards = flatten(left).filter((c) => c.name?.includes("Thẻ trạm"));
  const current = cards.find((c) =>
    flatten(c).some((v) => v.text === "Đang chọn"),
  );
  const target = cards.find((c) =>
    c.name?.startsWith("→s" + Number(station) + " "),
  );
  if (current && target && current !== target) {
    const a = current.items![0],
      b = target.items![0];
    [current.style, target.style] = [target.style, current.style];
    [a.style, b.style] = [b.style, a.style];
    const mark = a.items?.find((c) => c.text === "Đang chọn");
    if (mark) {
      a.items = a.items?.filter((c) => c !== mark);
      b.items?.push(mark);
    }
  }
  const signal = data["9Tín hiệu"] || "Áp suất Bơm 02";
  const value =
    signal === "Mực nước"
      ? level + " m"
      : signal === "Lưu lượng"
        ? flow + " m³/h"
        : (station === "03" && signal.endsWith("02")
            ? "6,2"
            : station === "03" && signal.endsWith("01")
              ? "4,3"
              : bar) + " bar";
  for (const c of flatten(right)) {
    if (!c.text) continue;
    if (id === 1)
      c.text = c.text
        .replace("Trạm 01", "Trạm " + station)
        .replace("4,2", bar)
        .replace("82 m³/h", flow + " m³/h")
        .replace("2,3 m", level + " m");
    if (id === 9) {
      c.text = c.text.replace("Trạm 03", "Trạm " + station);
      if (c.text.startsWith("Áp suất Bơm 02    ·"))
        c.text = signal + "    ·    " + value;
      if (c.text === "6,2") c.text = value.split(" ")[0];
      if (station !== "03")
        c.text = c.text
          .replace(/(4,3|6,2|4,1) bar/, bar + " bar")
          .replace("97 m³/h", flow + " m³/h")
          .replace("2,4 m", level + " m")
          .replace(
            /▲\s+Áp suất cao.*/,
            station === "05"
              ? "◆   Mực nước cao"
              : "Không có cảnh báo tại trạm",
          );
    }
    if (station === "05" && c.text === "Không có cảnh báo tại trạm")
      c.text = "◆   Mực nước cao";
  }
  return model;
}
