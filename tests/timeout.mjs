import { preview } from "vite";
import { chromium, expect } from "@playwright/test";
process.env.C2_TEST = "1";
process.env.VITE_MOCK_PLC = "timeout";
const server = await preview({
  preview: { port: 5192, strictPort: true },
  logLevel: "error",
});
let b;
try {
  b = await chromium.launch({ channel: process.env.CHANNEL || "msedge" });
  async function make(user) {
    const p = await b.newPage({
      baseURL: "http://localhost:5192",
      viewport: { width: 3840, height: 1080 },
    });
    p.setDefaultTimeout(8000);
    const res = await p.request.post("/api/login", {
      headers: { "X-C2": "1" },
      data: { user, password: "demo" },
    });
    expect(res.status()).toBe(200);
    return p;
  }
  const a = await make("cuong"),
    lead = await make("thanh"),
    v = await make("van");
  const btn = (p, name) =>
    p.getByRole("button", { name, exact: true }).last().click();
  await a.goto("/#/13");
  await a.locator("textarea").fill("Kiểm tra trạm");
  await btn(a, "Gửi yêu cầu");
  await expect(a.getByRole("status")).toContainText("Đã gửi");
  await lead.goto("/#/14");
  await btn(lead, "Phê duyệt");
  await expect(a).toHaveURL(/15$/);
  await btn(a, "Xác nhận dừng Bơm 01");
  await expect(a).toHaveURL(/53$/, { timeout: 9000 });
  console.log("Timeout visible");
  await btn(a, "Lập sự cố");
  await expect(a).toHaveURL(/78$/);
  await expect(a.getByText("Lệnh nguồn", { exact: true })).toBeVisible();
  await expect(a.locator('[data-layer="Nguồn sự cố"]')).toContainText("PLC-");
  await a.locator("textarea").fill("Chưa có tín hiệu xác nhận");
  await btn(a, "Gửi sự cố");
  await expect(a).toHaveURL(/76$/);
  console.log("Ticket linked");
  await a.goto("/#/21");
  await a.locator("textarea").fill("Kiểm tra hồ sơ và phản hồi");
  for (const x of ["Chọn người tiếp nhận", "Vân", "Gửi bàn giao"])
    await btn(a, x);
  await expect(a.getByRole("status")).toContainText("Đã gửi");
  await v.goto("/#/23");
  await expect(v.getByText("Kiểm tra hồ sơ và phản hồi")).toBeVisible();
  await btn(v, "Xác nhận nhận ca");
  await expect(v).toHaveURL(/24$/);
  await btn(v, "Lịch sử bàn giao");
  await btn(v, "Xem chi tiết");
  const receipt = v.locator('[data-layer="Phiếu đã lưu"]');
  await expect(receipt).toContainText("REQ-102");
  await expect(receipt).toContainText("PLC-");
  await expect(receipt).toContainText("Kiểm tra hồ sơ và phản hồi");
  await receipt.getByRole("button", { name: "INC-104" }).click();
  await expect(v).toHaveURL(/76$/);
  await expect(v.getByText("Chưa có tín hiệu xác nhận")).toBeVisible();
  await lead.goto("/#/17");
  await lead.getByRole("button", { name: "INC-104", exact: true }).click();
  await btn(lead, "Tiếp nhận và phân công");
  await expect(lead).toHaveURL(/19$/);
  await lead.locator("textarea").fill("Đã kiểm tra số đo");
  await btn(lead, "Lưu cập nhật");
  await expect(lead).toHaveURL(/75$/);
  await btn(lead, "Xác nhận hoàn thành");
  await expect(lead.getByRole("status")).toContainText("đối soát PLC");
  await btn(lead, "Đối soát PLC mô phỏng");
  await btn(lead, "Đọc trạng thái mô phỏng");
  await expect(lead.getByRole("dialog")).toHaveCount(0);
  await btn(lead, "Xác nhận hoàn thành");
  await lead.locator('input[name="source"]').fill("BB01");
  await lead.getByRole("checkbox").check();
  await lead.getByText("Xác minh và đóng phiếu", { exact: true }).click();
  await expect(lead).toHaveURL(/20$/);
  await a.goto("/#/53");
  await expect(a.getByText(/Đã đối soát lúc/)).toBeVisible();
  const after = (await (await a.request.get("/api/session")).json()).inbox
    .shared;
  expect(after.unverified).toEqual([]);
  expect(after.outstanding).toEqual([]);
  expect(after.received[0].open.join(" ")).toContain("Chưa xác minh");
  console.log(
    "Independent readback, completion and immutable receipt verified",
  );
  console.log(
    "Handover received with note, unresolved command, ticket and history",
  );
} finally {
  await b?.close();
  await server.close();
}
