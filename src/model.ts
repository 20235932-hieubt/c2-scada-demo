export interface Item {
  journalEntry?: import("./records").EventRow;
  name?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  style: number;
  image?: string;
  text?: string;
  items?: Item[];
}
const sources = import.meta.glob<Item>("./design/*.json", {
  import: "default",
});
const requests = new Map<number, Promise<Item>>();
export function load(id: number) {
  const existing = requests.get(id);
  if (existing) return existing;
  const next = sources["./design/" + id + ".json"]().catch((error) => {
    requests.delete(id);
    throw error;
  });
  requests.set(id, next);
  return next;
}
export const unit = (length: number) =>
  length === 0 ? "0px" : "calc(" + length + " * var(--unit))";
export function flatten(item: Item): Item[] {
  return [item, ...(item.items?.flatMap(flatten) ?? [])];
}
export function label(item: Item): string {
  return item.text ?? item.items?.find((n) => n.text?.trim())?.text ?? "";
}
export function tracks(
  items: Item[],
  axis: "x" | "y",
  size: number,
  length: (n: number) => string = (n) => n + "px",
) {
  const end = (c: Item) => c[axis] + c[axis === "x" ? "w" : "h"];
  const stops = [
    ...new Set([0, size, ...items.flatMap((c) => [c[axis], end(c)])]),
  ].sort((a, b) => a - b);
  return {
    offset: stops[0],
    template: stops
      .slice(1)
      .map((s, i) => length(s - stops[i]))
      .join(" "),
    area: (c: Item) =>
      1 + stops.indexOf(c[axis]) + " / " + (1 + stops.indexOf(end(c))),
  };
}
