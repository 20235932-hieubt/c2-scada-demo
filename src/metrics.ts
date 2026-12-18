export const indicators = [
  "Tỷ lệ ACK",
  "Thời gian phản hồi trung bình",
  "Cảnh báo bị bỏ sót",
  "Cảnh báo tạm gác",
  "Lỗi thao tác",
  "Lệnh chưa được PLC xác nhận",
];
export const qualityKinds = indicators.slice(2, 5);
export const leadName = (id?: string) => (id === "ha" ? "Hà" : "Thành");
export function validScope(key: string) {
  if (!key?.startsWith("scope:")) return false;
  const parts = key.slice(6).split("|");
  if (parts.length !== 4) return false;
  const [from, to, station, shift] = parts;
  const date = (s: string) => {
    const iso = s.split("/").reverse().join("-");
    const stamp = Date.parse(iso);
    return /^\d{2}\/\d{2}\/\d{4}$/.test(s) &&
      Number.isFinite(stamp) &&
      new Date(stamp).toISOString().slice(0, 10) === iso
      ? stamp
      : NaN;
  };
  return (
    date(from) <= date(to) &&
    /^(Trạm 0[1-6]|Tất cả các trạm|Tất cả)$/.test(station) &&
    ["Ca ngày", "Ca đêm", "Tất cả các ca", "Tất cả"].includes(shift)
  );
}
export function validBaseline(values: number[]) {
  return (
    values.length === 6 &&
    values.every(
      (v, i) =>
        Number.isFinite(v) &&
        v >= 0 &&
        (i === 0
          ? v <= 100
          : i === 1
            ? v <= 8640000
            : Number.isSafeInteger(v) && v <= 9999999),
    )
  );
}
