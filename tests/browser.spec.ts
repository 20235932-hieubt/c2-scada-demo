import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { workflowFallback, visible, incidentView } from "../src/workflow";
import type { Page } from "@playwright/test";
async function sign(page: Page, user: string) {
  if (page.url().startsWith("http")) {
    await page.evaluate(() =>
      addEventListener("pagehide", () => sessionStorage.removeItem("c2.user"), {
        once: true,
      }),
    );
  }
  await page.goto("about:blank");
  const res = await page.request.post("/api/login", {
    headers: { "X-C2": "1" },
    data: { user, password: "demo" },
  });
  expect(res.status()).toBe(200);
  // Establish the authenticated workspace before navigating to a workflow under test.
  await page.goto("/");
  await expect(page).toHaveURL(/#\/1$/);
  await expect(page.locator("main")).toHaveAttribute("data-screen", /^01/);
}
async function action(page: Page, action: string, recipient?: string) {
  return (
    await page.request.post("/api/action", {
      headers: { "X-C2": "1" },
      data: {
        action,
        recipient: action === "request" ? "thanh" : recipient,
        fields:
          action === "request"
            ? { reason: "Kiểm tra tại trạm", station: "03", pump: "01" }
            : undefined,
      },
    })
  ).status();
}
for (const [id, steps] of Object.entries({
  1: ["Cảnh báo", "Nhật ký"],
  6: ["Tiếp nhận"],

  17: ["Tiếp nhận và phân công", "Xác nhận hoàn thành"],
})) {
  if (id === "17")
    test("paired windows keep navigation, identity and alarm state in sync", async ({
      page,
    }) => {
      test.setTimeout(60000);
      const errors: string[] = [];
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto("/#/dual");
      const opened = page.waitForEvent("popup");
      await page.getByRole("button", { name: "Mở hai màn hình" }).click();
      const monitor = await opened;
      await monitor.setViewportSize({ width: 1920, height: 1080 });
      for (const p of [page, monitor])
        p.on("pageerror", (e) => errors.push(e.message));
      const panel = page.locator("main"),
        board = monitor.locator("main");
      await expect(page).toHaveURL(/workspace$/);
      await expect(monitor).toHaveURL(/monitor$/);
      await expect(board).toHaveAttribute("data-screen", /^25/);
      await expect(monitor.locator("input")).toHaveCount(0);
      await page.getByLabel("Tài khoản").fill("cuong");
      await page.getByLabel("Mật khẩu").fill("demo");
      await page.getByLabel("Mật khẩu").press("Enter");
      for (const p of [page, monitor]) {
        await expect(p.locator("main")).toHaveAttribute("data-screen", /^01/);
        await expect(p.locator("section")).toHaveCount(1);
        expect(await p.locator("section").boundingBox()).toMatchObject({
          width: 1920,
          height: 1080,
        });
      }
      await monitor.locator('[data-layer^="→s2 | C2"]').click();
      await expect(page.getByText("Trạm 02", { exact: true })).toBeVisible();
      await monitor.locator('[data-layer^="→s3 | C2"]').click();
      await expect(panel).toHaveAttribute("data-screen", /^02/);
      await monitor.locator('[data-layer^="→a3 | C2"]').click();
      const alarms = await (await page.request.get("/api/overview")).json();
      if (!alarms.acknowledged.includes("03")) {
        await expect(panel).toHaveAttribute("data-screen", /^06/);
        await page
          .getByRole("button", { name: "Tiếp nhận", exact: true })
          .last()
          .click();
      }
      await expect(panel).toHaveAttribute("data-screen", /^07/);
      await expect(
        page.getByRole("button", { name: "Tiếp nhận", exact: true }),
      ).toHaveCount(0);
      expect(await action(page, "ack")).toBe(409);
      await expect(board).toHaveAttribute("data-screen", /^07/);
      await expect(
        monitor.getByText("2 chưa nhận", { exact: true }).first(),
      ).toBeVisible();
      await page.getByRole("button", { name: "Dùng nền tối" }).click();
      await expect(board).toHaveAttribute("data-screen", /^07/);
      await expect(monitor.locator('[data-dark="yes"]')).toBeVisible();
      await page.getByRole("button", { name: "English" }).click();
      await expect(board).toHaveAttribute("data-screen", /^28/);
      await monitor.reload();
      await expect(board).toHaveAttribute("data-screen", /^28/);
      await page.getByRole("button", { name: "Tiếng Việt" }).click();
      await page
        .getByRole("button", { name: "Nhật ký", exact: true })
        .last()
        .click();
      await page.locator('[data-layer="Người thực hiện"]').click();
      await expect(panel).toHaveAttribute("data-screen", /^16/);
      await expect(page.locator('[data-journal="Người thực hiện"]')).toBeVisible();
      await expect(monitor.locator('[data-layer^="→s3 | C2"]')).toBeVisible();
      await monitor.locator('[data-layer^="→s4 | C2"]').click();
      await expect(panel).toHaveAttribute("data-screen", /^03/);
      await page.getByRole("button", { name: /Cường.*Vận hành/ }).click();
      await page.getByRole("button", { name: "Đăng xuất" }).click();
      await expect(board).toHaveAttribute("data-screen", /^25/);
      await expect(panel).toHaveAttribute("data-screen", /^25/);
      await page.getByLabel("Tài khoản").fill("dung");
      await page.getByLabel("Mật khẩu").fill("demo");
      await page.getByLabel("Mật khẩu").press("Enter");
      await expect(board).toHaveAttribute("data-screen", /^01/);
      await expect(panel).toHaveAttribute("data-screen", /^01/);
      await expect(
        page.getByRole("button", { name: /Dung.*Quản lý/ }),
      ).toBeVisible();
      expect(errors).toEqual([]);
    });

  test("flow " + id, async ({ page }) => {
    await sign(page, id === "17" ? "thanh" : "cuong");
    await page.goto("/#/" + id);
    for (const step of steps) {
      const before = page.url();
      if (step === "Tiếp nhận và phân công") await page.getByLabel("Người trực tiếp xử lý").selectOption("minh");
      if (step === "Xác nhận hoàn thành")
        await page
          .locator("textarea")
          .fill("Đã nhận và kiểm tra báo cáo tại trạm.");
      await page
        .getByRole("button", { name: step, exact: true })
        .last()
        .click();
      if (step === "Xác nhận hoàn thành") {
        const popup=page.getByRole("dialog",{name:"Xác nhận hoàn thành"});
        await expect(popup.locator("input, textarea, select")).toHaveCount(0);
        await popup.getByRole("button",{name:"Xác nhận",exact:true}).click();
      }
      if (step !== "Chọn người tiếp nhận")
        await expect.poll(() => page.url(), { timeout: 3000 }).not.toBe(before);
    }
  });
}
test("login", async ({ page }) => {
  await page.goto("/#/25");
  await page.getByLabel("Tài khoản").fill("cuong");
  await page.getByLabel("Mật khẩu").fill("demo");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/1$/);
});
test("CSV", async ({ page }) => {
  await sign(page, "dung");
  await page.goto("/#/26");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất CSV" }).click();
  expect((await file).suggestedFilename()).toBe("C2.csv");
});
test("all screens", async ({ page }) => {
  test.setTimeout(200000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.location().url + " " + m.text());
  });
  for (let id = 1; id <= 86; id++) {
    if (id === 25) {
      await page.evaluate(() => sessionStorage.removeItem("c2.user"));
      await page.goto("about:blank");
    }
    if (id === 25)
      await page.request.post("/api/logout", { headers: { "X-C2": "1" } });
    else
      await sign(
        page,
        [14, 19, 31].includes(id)
          ? "thanh"
          : [26, 59, 60].includes(id)
            ? "dung"
            : [30, 61].includes(id)
              ? "bao"
              : "cuong",
      );
    const session = await (await page.request.get("/api/session")).json();
    const expected =
      session && !visible(session.role, session.inbox, id)
        ? workflowFallback(session.role, session.inbox)
        : id;
    const model = JSON.parse(
      readFileSync("src/design/" + expected + ".json", "utf8"),
    );
    await page.goto("/#/" + id);
    await expect(page.locator("main")).toHaveAttribute(
      "data-screen",
      model.name,
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (i) => i.decode()));
    });
    expect(
      await page
        .locator("img")
        .evaluateAll((images) =>
          images.every((i) => i.clientWidth > 0 && i.clientHeight > 0),
        ),
    ).toBeTruthy();
  }
  expect(errors).toEqual([]);
});

test("station selection", async ({ page }) => {
  await sign(page, "cuong");
  await page.goto("/#/1");
  await page.locator('[data-layer^="→s2 | C2"]').click();
  await expect(
    page.locator("section").last().getByText("Trạm 02", { exact: true }),
  ).toBeVisible();
});
test("select person and filter", async ({ page }) => {
  await sign(page, "thanh");
  const res = await page.request.post("/api/action", {
    headers: { "X-C2": "1" },
    data: {
      action: "quality",
      fields: {
        category: "Cảnh báo tạm gác",
        station: "05",
        note: "Kiểm thử lọc theo người thực hiện",
      },
    },
  });
  expect(res.status()).toBe(200);
  await page.goto("/#/16");
  await page.locator('[data-layer="Người thực hiện"]').click();
  await page.locator('[data-layer="Chọn / Vân"]').click();
  await expect(page.locator('[data-layer^="Sự kiện "]')).toHaveCount(0);
  await page.locator('[data-layer="Người thực hiện"]').click();
  await page.locator('[data-layer="Chọn / Thành"]').click();
  await expect(
    page.locator('[data-layer^="Sự kiện EV-"]').first(),
  ).toContainText("Thành");
  const row = page.locator('[data-layer^="Sự kiện EV-"]').filter({hasText:"Kiểm thử lọc theo người thực hiện"}).first();
  await row.click();
  const dialog = page.getByRole("dialog",{name:"Chi tiết nhật ký"});
  await expect(dialog).toHaveAttribute("data-size","large");
  await expect(dialog.locator("footer button").last()).toHaveCSS("min-height","48px");
  await expect(dialog.locator("time")).toHaveText(/\d{2}:\d{2}:\d{2} · \d{2}\/\d{2}\/\d{4}/);
  await expect(dialog.locator("dd")).toHaveText(["Thành","Trạm 05",/^EV-/,"Cảnh báo tạm gác","Kiểm thử lọc theo người thực hiện"]);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(row).toBeFocused();
  await row.click();
  await dialog.getByRole("button",{name:"Đóng"}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-layer="Bản ghi 1"]')).toHaveCount(0);
});
test("approval rejection requires a comment", async ({ page }) => {
  await sign(page, "cuong");
  expect(await action(page, "request")).toBe(200);
  await sign(page, "thanh");
  await page.goto("/#/14");
  await expect(page.locator("main")).toHaveAttribute("data-screen", /^14/);
  await page.reload();
  await expect(page).toHaveURL(/#\/1$/);
  await page.goto("/#/14");
  const reject = page.locator('[data-layer^="→33"]');
  await reject.click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.locator("textarea").fill("Cần kiểm tra lại");
  await reject.click();
  await expect(page).toHaveURL(/87$/);
  await expect(
    page.getByRole("button", { name: /Thành.*Trưởng ca/ }),
  ).toBeVisible();
  await sign(page, "cuong");
  await page.goto("/#/54");
  await expect(page.getByText("Cần kiểm tra lại")).toBeVisible();
});
test("narrow viewport keeps monitors accessible", async ({ page }) => {
  for (const width of [390, 768, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await sign(page, "cuong");
    await page.goto("/#/1");
    await expect(page.locator("section")).toHaveCount(2);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});

test("login required, recovery, refresh and logout", async ({ page }) => {
  await page.goto("/#/26");
  await expect(page).toHaveURL(/25$/);
  await page
    .getByRole("button", { name: "Xem cảnh báo Trạm 05" })
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("Cảm biến mức");
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(page).toHaveURL(/25$/);
  await page.getByLabel("Tài khoản").fill("dung");
  await page.getByLabel("Mật khẩu").fill("incorrect");
  await page.getByLabel("Mật khẩu").press("Enter");
  await expect(page.getByRole("status")).toContainText("không đúng");
  await page.getByLabel("Mật khẩu").fill("demo");
  await page.getByLabel("Mật khẩu").press("Enter");
  await expect(page).toHaveURL(/#\/1$/);
  await page.goto("/#/26");
  await expect(page.locator("main")).toHaveAttribute("data-screen", /^26/);
  await page.reload();
  await expect(page).toHaveURL(/#\/1$/);
  await page.getByRole("button", { name: /Dung.*Quản lý/ }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/25$/);
  expect(await action(page, "report")).toBe(401);
  await page.goto("/#/14");
  await expect(page).toHaveURL(/25$/);
});
test("nine accounts and five roles", async ({ page }) => {
  for (const user of ["cuong","an","van","thanh","ha","bao","minh","lan","dung"]) {
    await sign(page,user);
    await expect(page.locator('[data-layer="→2 | Trạm bơm"]')).toBeVisible();
  }
  await sign(page, "minh");
  await page.goto("/#/26");
  await expect(page).toHaveURL(/77$/);
  expect(await action(page, "finish")).toBe(403);
});
test("separate operator and lead sessions", async ({ page, browser }) => {
  const lead = await browser.newPage(),
    other = await browser.newPage();
  try {
    await sign(page, "cuong");
    await sign(lead, "thanh");
    await sign(other, "an");
    await page.goto("/#/13");
    await page.locator("textarea").fill("Cần kiểm tra tại trạm");
    await page
      .getByRole("button", { name: "Gửi yêu cầu", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Đã gửi");
    expect(await action(page, "approve")).toBe(403);
    await lead.goto("/#/87");
    const list = lead.getByRole("region", {name:"Danh sách yêu cầu"});
    await expect(list).toContainText("Cần kiểm tra tại trạm");
    await expect(list.getByRole("button",{name:/^(Phê duyệt|Từ chối|Gửi yêu cầu)$/})).toHaveCount(0);
    await list.getByRole("button",{name:/Cần kiểm tra tại trạm/}).first().click();
    await expect(lead).toHaveURL(/88\?request=REQ-/);
    await expect(list).toHaveCount(0);
    await expect(lead.getByRole("region",{name:"Thông tin yêu cầu"})).toContainText("Cần kiểm tra tại trạm");
    await expect(lead.locator('[data-layer^="Tiến trình /"]')).toBeVisible();
    await lead.getByRole("button", { name: "Từ chối", exact: true }).click();
    await expect(lead.getByRole("status")).toContainText("Nhập ý kiến");
    await lead.getByRole("button", { name: "Phê duyệt", exact: true }).click();
    await expect(lead.getByRole("heading",{name:"Đã phê duyệt"})).toBeVisible();
    await expect(lead).toHaveURL(/88\?request=REQ-/);
    await lead.getByRole("button",{name:"Danh sách xin quyền"}).click();
    await expect(lead).toHaveURL(/87$/);
    await expect(list).toContainText("Chờ vận hành xác nhận");
    await expect(
      lead.getByRole("button", { name: /Thành.*Trưởng ca/ }),
    ).toBeVisible();
    expect(await action(other, "confirm")).toBe(409);
    await expect(page).toHaveURL(/\/15$/);
    await page.reload();
    await expect(page).toHaveURL(/#\/1$/);
    await page.goto("/#/15");
    await page.getByRole("button", { name: "Xác nhận dừng Bơm 01" }).click();
    await expect(page).toHaveURL(/51$/);
    await page
      .getByRole("button", { name: "Xem nhật ký", exact: true })
      .click();
    await expect(page).toHaveURL(/16$/);
    await expect(page.locator('[data-layer^="Sự kiện REQ-"]')).toHaveCount(2);
    await expect(page.locator('[data-layer^="Sự kiện PLC-"]')).toHaveCount(2);
    await expect(page.locator('[data-layer="Bản ghi 1"]')).toHaveCount(0);
    await page.goto("/#/51");
    await page
      .getByRole("button", { name: "Mở trạm", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(/84$/);
    await expect(
      lead
        .locator('[data-layer^="→s3 | C2"]')
        .getByText("Dừng", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Bật", exact: true }).last().click();
    await expect(page).toHaveURL(/85$/);
    await page.getByRole("button", { name: "Bật Bơm 01", exact: true }).click();
    await expect(page).toHaveURL(/86$/);
    await page
      .getByRole("button", { name: "Mở trạm", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(/\/2$/);
    await expect(
      page
        .locator('[data-layer^="→s3 | C2"]')
        .getByText("Chạy", { exact: true }),
    ).toHaveCount(2);
  } finally {
    await lead.close();
    await other.close();
  }
});
test("handover only to designated recipient", async ({ page }) => {
  await sign(page, "cuong");
  await page.goto("/#/21");
  for (const name of ["Chọn người tiếp nhận", "An", "Gửi bàn giao"])
    await page.getByRole("button", { name, exact: true }).last().click();
  await expect(page.getByRole("status")).toContainText("Đã gửi");
  await sign(page, "van");
  expect(await action(page, "receive")).toBe(409);
  await sign(page, "an");
  await page.goto("/#/23");
  await page.getByRole("button", { name: "Xác nhận nhận ca" }).click();
  await expect(page).toHaveURL(/64$/);
  const slip = page.locator('[data-layer="Phiếu đã lưu"]');
  await expect(slip).toContainText(/Phiếu bàn giao.*SH-109/);
  await slip.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(page).toHaveURL(/62$/);
  await page
    .locator('[data-layer="SH-109"]')
    .getByRole("button", { name: "Xem chi tiết" })
    .click();
  await expect(page.getByText(/Phiếu bàn giao.*SH-109/)).toBeVisible();
  await expect(page.locator('[data-layer="Phiếu đã lưu"]')).toContainText(
    "Cường",
  );
  await expect(slip).toContainText("An");
  await slip.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("button", { name: "Bàn giao hiện tại", exact: true }).last().click();
  await expect(page).toHaveURL(/21$/);
  await page.getByRole("button", { name: "Chọn người tiếp nhận", exact: true }).last().click();
  await page.getByRole("button", { name: "Vân", exact: true }).last().click();
  await expect(page).toHaveURL(/22$/);
  await expect(page.getByRole("button", { name: "Gửi bàn giao", exact: true }).last()).toBeEnabled();
});
async function checkReviewCard(page: Page) {
    const source = page.getByRole("region",{name:"Thông tin yêu cầu rà soát"});
    await expect(source).toBeVisible();
    await expect(source.locator("button,[role=button]")).toHaveCount(0);
    await expect(source).not.toContainText(/Xem lý do|Đang kiểm tra/);
    const initial = page.viewportSize();
    const panel = page.locator('[data-layer="Ngữ cảnh và hồ sơ"]');
    await expect(panel.locator(':scope > *')).toHaveCount(2);
    await expect(panel.locator('[data-layer^="job:"]')).toHaveCount(0);
    const code = source.locator("dt").filter({hasText:"Mã cảnh báo"}).locator("xpath=following-sibling::dd[1]");
    const original = await code.count() ? await code.innerText() : "";
    for (const width of [1920,1536,1366,960]) {
      if (original && width === 960)
        await code.evaluate(el => { el.textContent = "AL-05-" + "1234567890".repeat(12); });
      await page.setViewportSize({width,height:Math.round(width*9/16)});
      await expect(source).toBeVisible();
      expect(await source.evaluate(card => {
        const box = card.getBoundingClientRect();
        const host = card.parentElement!;
        const bounds = host.getBoundingClientRect();
        const fields = Array.from(host.querySelectorAll("strong,dt,dd"));
        const rects = fields.map(field=>field.getBoundingClientRect());
        return host.scrollHeight <= host.clientHeight+1 && host.scrollWidth <= host.clientWidth+1 &&
          box.bottom <= bounds.bottom+1 && box.right <= bounds.right+1 &&
          rects.every((r,i) => r.left>=box.left-1 && r.top>=box.top-1 && r.right<=box.right+1 && r.bottom<=box.bottom+1 &&
            rects.slice(i+1).every(t=>r.right<=t.left || r.bottom<=t.top));
      })).toBe(true);
    }
    if (original) await code.evaluate((el,text) => { el.textContent = text; },original);
    if (initial) await page.setViewportSize(initial);
    return source;
}

test("review role separation", async ({ page }) => {
  let sent = "";
  for (const [user, id, name] of [
    ["cuong", "29", "Gửi rà soát"],
    ["bao", "30", "Chuyển trưởng ca"],
    ["thanh", "31", "Gửi kết quả"],
  ]) {
    await sign(page, user);
    await page.goto("/#/" + id);
    const card = await checkReviewCard(page);
    if (user === "cuong") await expect(card).not.toContainText("REV-");
    else await expect(card).toContainText(sent);
    if (user === "thanh") {
      const people = card.locator("dl").last();
      await expect(people).toContainText("Cường");
      await expect(people).toContainText("Bảo");
    }
    await page
      .locator("textarea")
      .first()
      .fill(
        user === "cuong"
          ? "Tín hiệu thay đổi bất thường"
          : user === "bao"
            ? "Có khoảng thiếu dữ liệu"
            : "Tiếp tục theo dõi",
      );
    if (user === "bao")
      await page.locator("textarea").last().fill("Chưa đủ bằng chứng");
    await page.getByRole("button", { name, exact: true }).click();
    if (user === "thanh") {
      await page.locator('select[name="decision"]').selectOption("accepted");
      await page.getByText("Gửi phản hồi", { exact: true }).click();
    }
    if (user === "cuong") {
      await expect(page.getByRole("status")).toContainText("Đã");
      await expect(card).toContainText(/REV-\d+/);
      sent = await card.textContent() || "";
    } else await expect(page).toHaveURL(user === "bao" ? /1$/ : /16$/);
  }
});

test("unauthorized workflow views never render", async ({ page }) => {
  await sign(page, "van");
  for (const id of [14, 15, 17, 19, 23, 24, 26, 30, 31, 32, 54, 74, 75]) {
    await page.goto("/#/" + id);
    await expect(page).toHaveURL(/\/1$/);
    await expect(
      page.getByRole("button", { name: /Vân.*Vận hành/ }),
    ).toBeVisible();
  }
  await sign(page, "cuong");
  await page.goto("/#/32");
  await expect(page).toHaveURL(/91$/);
  await expect(page.getByRole("region", { name: "Chi tiết" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Xem phản hồi/ })).toHaveCount(0);
});
test("operator creates and tracks while only the assignee updates", async ({
  page,
  browser,
}) => {
  await sign(page, "cuong");
  await page.goto("/#/78");
  const checkSteps = async (view: Page, completed: number) => {
    const bar = view.locator('[data-layer^="Tiến trình /"],ol[aria-label="Tiến trình sự cố"]');
    await expect(bar).toHaveText(
      ["Lập sự cố", "Tiếp nhận", "Xử lý và hoàn thành"]
        .map((name, i) => (i < completed ? "✓" : String(i + 1)) + name)
        .join(""),
    );
  };
  await checkSteps(page, 0);
  await page.locator("textarea").fill("Áp suất cần kiểm tra");
  await page.getByRole("button", { name: "Gửi sự cố", exact: true }).click();
  await expect(page).toHaveURL(/76$/);
  await expect(page.getByRole("region",{name:"Thông tin sự cố"})).toBeVisible();
  await checkSteps(page, 1);
  await expect(
    page.getByRole("button", { name: "Tiếp nhận và phân công" }),
  ).toHaveCount(0);
  const lead = await browser.newPage();
  try {
    await sign(lead, "thanh");
    await lead.goto("/#/17");
    await expect(lead.getByText("Áp suất cần kiểm tra")).toBeVisible();
    await checkSteps(lead, 1);
    await lead.getByLabel("Người trực tiếp xử lý").selectOption("lan");
    await lead.getByRole("button", { name: "Tiếp nhận và phân công" }).click();
    await expect(lead).toHaveURL(/19$/);
    const minh = await browser.newPage(),
      lan = await browser.newPage();
    try {
      await sign(minh, "minh");
      expect(await action(minh, "update")).toBe(409);
      await sign(lan, "lan");
      await lan.goto("/#/19");
      await expect(
        lan.getByRole("button", { name: "Xác nhận hoàn thành" }),
      ).toHaveCount(0);
      await checkSteps(lan, 2);
      await lan.locator("textarea").fill("Đã kiểm tra");
      await lan.getByRole("button", { name: "Lưu cập nhật" }).click();
      await expect(lan).toHaveURL(/75$/);
    } finally {
      await minh.close();
      await lan.close();
    }
    await expect(lead).toHaveURL(/75$/);
    await checkSteps(lead, 2);
    await lead.getByRole("button", { name: "Xác nhận hoàn thành" }).click();
    const popup=lead.getByRole("dialog",{name:"Xác nhận hoàn thành"});
    await expect(popup.locator("input, textarea, select")).toHaveCount(0);
    await expect(popup).toHaveAttribute("data-size","small");
    await popup.getByRole("button",{name:"Hủy"}).click();
    await expect(popup).toHaveCount(0);
    await expect(lead).toHaveURL(/75$/);
    await lead.getByRole("button",{name:"Xác nhận hoàn thành",exact:true}).click();
    await popup.getByRole("button",{name:"Xác nhận",exact:true}).click();
    await expect(lead).toHaveURL(/20$/);
    await expect(page).toHaveURL(/77$/);
    await checkSteps(page, 3);
    await checkSteps(lead, 3);
    await expect(page.getByText("Đã kiểm tra", { exact: true })).toBeVisible();
  } finally {
    await lead.close();
  }
});

test("login in another tab never substitutes identity", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByLabel("Tài khoản").fill("cuong");
  await page.getByLabel("Mật khẩu").fill("demo");
  await page.getByLabel("Mật khẩu").press("Enter");
  await expect(page).toHaveURL(/1$/);
  const second = await context.newPage();
  await second.goto("/");
  await second.getByRole("button", { name: /Cường.*Vận hành/ }).click();
  await second.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page).toHaveURL(/25$/);
  await second.getByLabel("Tài khoản").fill("dung");
  await second.getByLabel("Mật khẩu").fill("demo");
  await second.getByLabel("Mật khẩu").press("Enter");
  await expect(second).toHaveURL(/#\/1$/);
  await page.bringToFront();
  await page.reload();
  await expect(page).toHaveURL(/25$/);
  await expect(page.getByLabel("Tài khoản")).toBeVisible();
});

test("acknowledgement at station 05 is shared and survives reload", async ({
  page,
  browser,
}) => {
  const watcher = await browser.newPage();
  try {
    await sign(page, "cuong");
    await sign(watcher, "ha");
    await watcher.goto("/#/5");
    await page.goto("/#/1");
    await page.locator('[data-layer^="→a5 | C2"]').click();
    await expect(page).toHaveURL(/83$/);
    await page.getByRole("button", { name: "Tiếp nhận", exact: true }).click();
    await expect(
      watcher.locator('[data-layer^="→a5 | C2"]').first(),
    ).toContainText("Đã nhận");
    await page.reload();
    await expect(
      page.locator('[data-layer^="→a5 | C2"]').first(),
    ).toContainText("Đã nhận");
  } finally {
    await watcher.close();
  }
});
test("in-place signal and time range selection", async ({ page }) => {
  await sign(page, "bao");
  await page.goto("/#/1");
  await page.locator('[data-layer^="→s5 | C2"]').click();
  await page.getByLabel("Tín hiệu", {exact:true}).selectOption("Mực nước");
  const area = page.locator('[data-live="stationTrend"]');
  const from = area.getByRole("button",{name:"Từ ngày giờ"});
  const to = area.getByRole("button",{name:"Đến ngày giờ"});
  await expect(area.getByRole("img")).toHaveAccessibleName("Mực nước · 30 phút");
  await expect(area.getByRole("button",{name:/^(10 phút|30 phút|2 giờ|Tùy chỉnh)$/})).toHaveCount(0);
  for (const width of [1920,1536,1366,1280,960,768]) {
    await page.setViewportSize({width,height:Math.round(width*9/16)});
    const geometry = await area.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const fields = Array.from(el.querySelectorAll("select,button[data-dropdown]"));
      const boxes = fields.map(field => field.getBoundingClientRect());
      const chart = el.querySelector("svg")!.getBoundingClientRect();
      return {
        count: fields.length,
        fits: el.scrollHeight <= el.clientHeight+1 && el.scrollWidth <= el.clientWidth+1 &&
          fields.every(field=>field.scrollWidth <= field.clientWidth+1 && field.scrollHeight <= field.clientHeight+1) &&
          boxes.every(b=>b.left >= bounds.left-1 && b.right <= bounds.right+1 && b.bottom <= chart.top) &&
          chart.bottom <= bounds.bottom+1 && chart.height > 0,
        separate: boxes.every((a,i)=>boxes.slice(i+1).every(b=>a.right<=b.left || a.bottom<=b.top)),
        aligned: Math.abs(boxes[1].top-boxes[2].top)<1 &&
          (bounds.width<=560 || Math.abs(boxes[0].top-boxes[1].top)<1)
      };
    });
    expect(geometry).toEqual({count:3,fits:true,separate:true,aligned:true});
    await to.click();
    const popup = area.getByRole("dialog");
    await expect(popup.getByLabel("Giờ",{exact:true})).toBeVisible();
    await expect.poll(()=>popup.evaluate(el=>{
      const b=el.getBoundingClientRect();
      return b.top>=0 && b.bottom<=innerHeight && b.left>=0 && b.right<=innerWidth;
    })).toBe(true);
    await page.keyboard.press("Escape");
    await expect(popup).toBeHidden();
  }
  await from.click();
  const popup = area.getByRole("dialog");
  await popup.getByRole("button",{name:"Trước",exact:true}).click();
  await popup.getByRole("button",{name:"1",exact:true}).click();
  await popup.getByLabel("Giờ",{exact:true}).fill("22:26:30");
  await page.keyboard.press("Escape");
  await expect(from).toContainText("22:26:30");
  await area.getByLabel("Tín hiệu",{exact:true}).selectOption("Lưu lượng");
  await expect(area.getByRole("img")).toHaveAccessibleName(/Lưu lượng .*22:26:30/);
  await expect(page).toHaveURL(/\/81$/);
});
test("conclusion is available in another manager session and exported", async ({
  page,
}) => {
  await sign(page, "dung");
  await page.goto("/#/26");
  await page
    .getByLabel("Kết luận", { exact: true })
    .fill("Đối chiếu cảm biến mức");
  await page.getByRole("button", { name: "Lưu kết luận" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu");
  await page.evaluate(() => localStorage.removeItem("c2.dung"));
  await page.reload();
  await expect(page).toHaveURL(/#\/1$/);
  await page.goto("/#/26");
  await expect(page.getByLabel("Kết luận", { exact: true })).toHaveValue(
    "Đối chiếu cảm biến mức",
  );
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất CSV" }).click();
  expect(readFileSync(await (await file).path(), "utf8")).toContain(
    "Đối chiếu cảm biến mức",
  );
});

test("switch between filtered incidents without changing the selected case of another user", async ({
  page,
  browser,
}) => {
  await sign(page, "thanh");
  const inbox = await (await page.request.get("/api/session")).json();
  const other = await browser.newPage();
  try {
    await sign(other, "ha");
    const initialOther = (
      await (await other.request.get("/api/session")).json()
    ).inbox.shared.active;
    await page.locator('[data-layer="→17 | Sự cố"]').click();
    await expect(page).toHaveURL(/89$/);
    await page.getByLabel("Tìm sự cố").fill("INC-102");
    await page.locator('[data-layer="ticket:INC-102"]').click();
    await expect(page.locator('[data-layer="Chi tiết hồ sơ"]')).toContainText(
      "INC-102",
    );
    expect(
      (await (await other.request.get("/api/session")).json()).inbox.shared
        .active,
    ).toBe(initialOther);
    await page.reload();
    await expect(page).toHaveURL(/#\/1$/);
    await page.goto("/#/"+incidentView("lead",(await (await page.request.get("/api/session")).json()).inbox));
    await expect(page.locator('[data-layer="Chi tiết hồ sơ"]')).toContainText(
      "INC-102",
    );
  } finally {
    await other.close();
  }
});
test("a second pump request retains station and pump through rejection", async ({
  page,
  browser,
}) => {
  const lead = await browser.newPage();
  try {
    await sign(page, "van");
    await sign(lead, "ha");
    await page.goto("/#/80");
    await page
      .getByRole("button", { name: "Dừng", exact: true })
      .last()
      .click();
    await expect(page.getByText(/Trạm 02.*Bơm 02/).first()).toBeVisible();
    await page.locator('[data-layer="Trưởng ca tiếp nhận"]').click();
    await page.locator('[data-layer^="Chọn / Hà"]').click();
    await page.locator("textarea").fill("Cần kiểm tra tại trạm");
    await page
      .getByRole("button", { name: "Gửi yêu cầu", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Đã gửi");
    await lead.goto("/#/14");
    await expect(lead.getByText(/Trạm 02.*Bơm 02/).first()).toBeVisible();
    await lead.locator("textarea").fill("Kiểm tra tại trạm 02");
    await lead.locator('[data-layer^="→33"]').click();
    await expect(page.getByText("Kiểm tra tại trạm 02")).toBeVisible();
    await page.getByRole("button", { name: "Tạo yêu cầu mới" }).click();
    await expect(page).toHaveURL(/13$/);
  } finally {
    await lead.close();
  }
});

test("independent window widths fit the complete panels and chart after resize", async ({
  page,
}) => {
  await sign(page, "cuong");
  for (const display of ["workspace", "monitor"]) {
    await page.goto("/#/" + display);
    await page.locator("main>section").waitFor();
    for (const [width, height] of [
      [2560, 1440],
      [1536, 864],
      [1366, 768],
      [1920, 1080],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      const dims = await page.locator("main>section").evaluate((el) => {
        const bounds = el
          .querySelector("[data-layer]")!
          .getBoundingClientRect();
        return [
          document.documentElement.clientWidth,
          el.clientWidth,
          el.scrollWidth,
          bounds.right,
        ];
      });
      expect(dims[1]).toBe(dims[0]);
      expect(dims[2]).toBe(dims[0]);
      expect(Math.abs(dims[3] - dims[0])).toBeLessThan(1);
    }
    if (display === "workspace") {
      const chart = page.locator("svg[role=img]").first();
      await chart.hover();
      await expect(chart.locator("path[stroke-dasharray]")).toHaveAttribute(
        "d",
        /^M4[0-9]{2}.* 56v266/,
      );
    }
  }
});
test("slow navigation keeps the current screen and its paired monitor mounted", async ({
  page,
}) => {
  await sign(page, "cuong");
  let release!: () => void;
  const waiting = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/design/16.json*", async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto("/#/1");
  const start = page.locator("main");
  await start.waitFor();
  await page
    .getByRole("button", { name: "Nhật ký", exact: true })
    .last()
    .click();
  try {
    await expect(page).toHaveURL(/\/16$/);
    await expect(start).toHaveAttribute("aria-busy", "true");
    await expect(start).toHaveAttribute("data-screen", /^01/);
    await expect(page.locator("main>section")).toHaveCount(2);
    await expect(page.getByText("Đang tải…")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(start).toHaveAttribute("data-screen", /^16/);
  const monitor = page.locator('[data-pane="monitor"]');
  const original = await monitor.boundingBox();
  const dates = page.getByText(/\d{2}\/\d{2}\/\d{4} – \d{2}\/\d{2}\/\d{4}/);
  const initialDates = await dates.innerText();
  await page.locator('[data-layer="Người thực hiện"]').click();
  await expect(page.locator('[data-layer="Chọn / Vân"]')).toBeVisible();
  expect(await monitor.boundingBox()).toEqual(original);
  await expect(dates).toHaveText(initialDates);
  expect((await page.locator('[data-pane="workspace"]').boundingBox())?.x).toBe(
    1920,
  );
  await page.keyboard.press("Escape");
  await expect(start).toHaveAttribute("data-screen", /^16/);
});
test("rapid navigation respects reduced motion and the last selected page", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await sign(page, "cuong");
  await page.goto("/#/1");
  await page.locator('main[data-screen^="01"]').waitFor();
  await page.evaluate(() => {
    location.hash = "/2";
    location.hash = "/16";
    location.hash = "/9";
  });
  await expect(page.locator("main")).toHaveAttribute("data-screen", /^02/);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("station 05 review preserves evidence and replies to the reporting operator", async ({
  page,
  browser,
}) => {
  const engineer = await browser.newPage(),
    supervisor = await browser.newPage();
  try {
    await sign(page, "van");
    await page.goto("/#/83");
    await page
      .getByRole("button", { name: "Gắn cờ nghi nhiễu", exact: true })
      .click();
    await expect(page).toHaveURL(/79$/);
    const draftCard = await checkReviewCard(page);
    await expect(draftCard).toContainText("Trạm 05 / Cảm biến mức");
    await expect(draftCard).not.toContainText("REV-");
    await page.locator("textarea").fill("Mực nước thay đổi bất thường");
    await page
      .getByRole("button", { name: "Gửi rà soát", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Đã gửi");
    await sign(engineer, "bao");
    await engineer.goto("/#/30");
    const source = engineer.getByRole("region", {name:"Thông tin yêu cầu rà soát"});
    await expect(source).toContainText(/REV-\d+ · Trạm 05 \/ Cảm biến mức/);
    await expect(source).not.toContainText(/Xem lý do|Đang kiểm tra/);
    await expect(source.locator("button,[role=button]")).toHaveCount(0);
    await expect(engineer.getByRole("button",{name:"Xem lý do nghi nhiễu"})).toHaveCount(0);
    await checkReviewCard(engineer);
    await engineer.locator("textarea").first().fill("Thiếu mẫu tại Trạm 05");
    await engineer.locator("textarea").last().fill("Cần kiểm tra cảm biến");
    await engineer.getByRole("button", { name: "Đề xuất sửa chữa" }).click();
    await expect(engineer).toHaveURL(/81$/);
    await sign(supervisor, "thanh");
    await supervisor.goto("/#/31");
    const leadCard = await checkReviewCard(supervisor);
    await expect(leadCard).toContainText(await draftCard.textContent() || "");
    await expect(supervisor.getByText("Thiếu mẫu tại Trạm 05")).toBeVisible();
    await expect(
      supervisor.getByText(/Đề xuất sửa chữa. Cần kiểm tra cảm biến/),
    ).toBeVisible();
    await supervisor.locator("textarea").fill("Đã chuyển kiểm tra Trạm 05");
    await supervisor
      .getByRole("button", { name: "Phản hồi và lập sự cố" })
      .click();
    await expect(supervisor).toHaveURL(/17$/);
    await expect(page).toHaveURL(/91$/);
    const reviewDetail = page.getByRole("region", { name: "Chi tiết" });
    await expect(reviewDetail).toContainText("Đã chuyển kiểm tra Trạm 05");
    await expect(reviewDetail).toContainText("Thiếu mẫu tại Trạm 05");
    await expect(reviewDetail.getByRole("button", { name: /Xem phản hồi/ })).toHaveCount(0);
  } finally {
    await engineer.close();
    await supervisor.close();
  }
});

const clickButton = async (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).last().click();
async function setupLeadAction(p: Page, action: string, fields: Record<string, string>, recipient = "") {
  const response = await p.request.post("/api/action", {
    headers: { "X-C2": "1" }, data: { action, fields, recipient },
  });
  expect(response.status()).toBe(200);
}

test("the account menu only offers sign out", async ({page}) => {
  await sign(page, "thanh");
  await page.getByRole("button", {name: /Thành.*Trưởng ca/}).first().click();
  const menu = page.getByRole("button", {name:"Đăng xuất", exact:true}).locator("..");
  await expect(menu.getByRole("button")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await page.getByRole("button", {name: /Thành.*Trưởng ca/}).first().click();
  await clickButton(page, "Đăng xuất");
  await expect(page).toHaveURL(/25$/);
});

test("additional report evidence and comparison appear in the same CSV", async ({
  page,
  browser,
}) => {
  await sign(page, "thanh");
  await page.goto("/#/5");
  await setupLeadAction(page, "quality", { station: "05", category: "Lỗi thao tác", note: "BB-502" });
  const manager = await browser.newPage();
  try {
    await sign(manager, "dung");
    await manager.goto("/#/26");
    await clickButton(manager, "Số liệu hệ thống cũ");
    await manager.getByLabel("Nguồn số liệu").fill("Đối chiếu ca A");
    for (const [i, num] of ["88,4", "12", "2", "1", "3", "0"].entries())
      await manager.locator('input[name="v' + i + '"]').fill(num);
    await clickButton(manager, "Lưu số đối chiếu");
    await expect(manager.getByRole("dialog")).toHaveCount(0);
    await expect(
      manager.getByText(/Nguồn đối chiếu · Đối chiếu ca A/),
    ).toBeVisible();
    const file = manager.waitForEvent("download");
    await clickButton(manager, "Xuất CSV");
    const csv = readFileSync(await (await file).path(), "utf8");
    expect(csv).toContain("Đối chiếu ca A");
    expect(csv).toContain('"Lỗi thao tác","3","1","-2"');
  } finally {
    await manager.close();
  }
});
test("additional handover can be withdrawn only while awaiting receipt", async ({
  page,
}) => {
  await sign(page, "cuong");
  await page.goto("/#/21");
  await clickButton(page, "Chọn người tiếp nhận");
  await clickButton(page, "Vân");
  await clickButton(page, "Gửi bàn giao");
  await clickButton(page, "Thu hồi phiếu");
  await clickButton(page, "Xác nhận thu hồi");
  await expect(page).toHaveURL(/21$/);
  for (const id of [5, 8]) {
    await page.goto("/#/" + id);
    if (id === 5) {
      const workspace = page.locator('[data-pane="workspace"]');
      await expect(workspace.getByRole("region", { name: "Cảnh báo hiện hành" })).toBeVisible();
      await expect(workspace.getByRole("heading", { name: "Lịch sử tiếp nhận" })).toHaveCount(0);
    }
    await expect(page.getByText("Tình hình ca trực", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Chưa có việc cần bàn giao.")).toHaveCount(0);
  }
});
test("additional supervisor accepts the shift and assigns a job without changing accounts", async ({
  page,
  browser,
}) => {
  await sign(page, "thanh");
  await page.goto("/#/5");
  const revision = (await (await page.request.get("/api/session")).json()).inbox.shared.duty.revision;
  await setupLeadAction(page, "offerDuty", { dutyRevision: String(revision) }, "ha");
  const ha = await browser.newPage(),
    van = await browser.newPage();
  try {
    await sign(ha, "ha");
    await ha.goto("/#/5");
    await setupLeadAction(ha, "acceptDuty", { dutyRevision: String(revision + 1) });
    await sign(van, "van");
    await van.goto("/#/78");
    await expect(van.getByText(/Hà.*Trưởng ca/)).toBeVisible();
    await van.locator("textarea").fill("Kiểm tra sau bàn giao");
    await clickButton(van, "Gửi sự cố");
    await expect(van).toHaveURL(/76$/);
    const id = (await (await van.request.get("/api/session")).json()).inbox
      .shared.active;
    await ha.locator('[data-layer="→17 | Sự cố"]').click();
    await ha.locator('[data-layer="ticket:' + id + '"]').click();
    await expect(ha).toHaveURL(/17$/);
    await ha.getByLabel("Người trực tiếp xử lý").selectOption("minh");
    await clickButton(ha, "Tiếp nhận và phân công");
    await expect(ha).toHaveURL(/19$/);
    await clickButton(ha, "Chuyển cấp");
    await expect(ha.getByRole("button",{name:"Đã chuyển cấp",exact:true})).toBeDisabled();
    await expect(ha.getByRole("dialog")).toHaveCount(0);
    await clickButton(ha, "Đổi người xử lý");
    await expect(ha.getByRole("dialog", {name:"Đổi người xử lý"})).toHaveAttribute("data-size","medium");
    await ha.getByLabel("Người xử lý mới").selectOption("lan");
    await ha.getByLabel("Lý do thay đổi").fill("Đổi ca");
    await clickButton(ha, "Xác nhận đổi người");
    await expect(ha.getByRole("dialog")).toHaveCount(0);
    await expect(van.getByText(/Lan.*Bảo trì/).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Thành.*Trưởng ca/ }),
    ).toBeVisible();
  } finally {
    await ha.close();
    await van.close();
  }
});

test("incident filters do not select a case or expose workflow controls", async ({page})=>{
  await sign(page,"thanh");
  const read=async()=>(await (await page.request.get("/api/session")).json()).inbox.shared;
  const start=await read();
  await page.locator('[data-layer="→17 | Sự cố"]').click();
  await expect(page).toHaveURL(/89$/);
  const list=page.getByRole("region",{name:"Danh sách sự cố"});
  await list.getByLabel("Tìm sự cố").fill("NO-MATCH");
  await expect(list).toContainText("Không có sự cố phù hợp");
  await expect(page.locator('[data-layer="Chi tiết hồ sơ"]')).toHaveCount(0);
  expect((await read()).active).toBe(start.active);
  await list.getByRole("button",{name:"Xóa bộ lọc"}).click();
  await list.getByLabel("Tìm sự cố").fill("INC-102");
  await list.locator('[data-layer="ticket:INC-102"]').click();
  await expect(page.getByRole("region",{name:"Thông tin sự cố"})).toBeVisible();
  await expect(list).toHaveCount(0);
  await page.getByRole("button",{name:"Danh sách sự cố",exact:true}).click();
  await expect(list.getByLabel("Tìm sự cố")).toHaveValue("INC-102");
  await list.getByLabel("Trạng thái",{exact:true}).selectOption("Đã xử lý");
  await page.locator('[data-layer="→5 | Cảnh báo"]').click();
  const monitor = page.locator("section").first();
  await expect(monitor.getByRole("button",{name:/^(Nghi nhiễu|Sự cố mở|Nhật ký thao tác)/})).toHaveCount(0);
  await page.locator('[data-layer="→17 | Sự cố"]').click();
  await list.getByRole("button",{name:"Xóa bộ lọc"}).click();
  await expect(list.getByLabel("Tìm sự cố")).toHaveValue("");
  await expect(list.locator('[data-layer="ticket:INC-102"]')).toBeVisible();
  expect((await read()).tickets).toEqual(start.tickets);
});

test("theme changes both ways without leaving the guide", async ({ page }) => {
  await sign(page, "cuong");
  await page.goto("/#/8");
  await clickButton(page, "Dùng nền tối");
  await page.reload();
  await expect(page).toHaveURL(/#\/1$/);
  await expect(page.locator("main")).toHaveAttribute("data-dark", "yes");
  const contrast = await page.locator("main").evaluate(root => {
    const ratio = (ink: string, paper: string) => {
      const luminance = (rgb: string) => {
        const [r, g, b] = (rgb.match(/\d+/g) ?? []).map(n => Number(n) / 255)
          .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
        return .2126 * r + .7152 * g + .0722 * b;
      };
      const a = luminance(ink), b = luminance(paper);
      return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    };
    const pairs = [
      ['[data-layer="Tiêu đề màn giám sát"] time', '[data-layer="Tiêu đề màn giám sát"]'],
      ['[data-layer="02 / Thao tác"] > [aria-pressed="true"] > div', '[data-layer="02 / Thao tác"] > [aria-pressed="true"]'],
      ['svg[role="img"] text', '[data-layer="02 / Thao tác"]'],
    ];
    return pairs.map(([label, background]) => {
      const el = root.querySelector(label)!;
      const style = getComputedStyle(el);
      const surface = getComputedStyle(root.querySelector(background)!);
      return ratio(el instanceof SVGElement ? style.fill : style.color, surface.backgroundColor);
    });
  });
  expect(Math.min(...contrast)).toBeGreaterThanOrEqual(4.5);
  await page.goto("/#/8");
  await clickButton(page, "Dùng nền sáng");
  await expect(page.locator("main")).not.toHaveAttribute("data-dark", "yes");
  await expect(page).toHaveURL(/8$/);
});

test("monitor totals and visible alarm rows agree with the active source events", async ({
  page,
}) => {
  await sign(page, "cuong");
  await page.goto("/#/5");
  const { alarmEvents } = await (
    await page.request.get("/api/overview")
  ).json();
  const active = Object.values<{ clearedAt?: number }>(alarmEvents).filter(
    (e) => !e.clearedAt,
  ).length;
  const left = page.locator("section").first(),
    right = page.locator("section").last();
  await expect(
    left.getByText("Cảnh báo hiện hành (" + active + ")", { exact: true }),
  ).toBeVisible();
  await expect(
    right.getByRole("heading", { name: "Cảnh báo", exact: true }),
  ).toBeVisible();
  const current = right.getByRole("region", { name: "Cảnh báo hiện hành" });
  const history = right.getByRole("region", { name: "Lịch sử tiếp nhận" });
  await expect(current).toBeVisible();
  await expect(history).toHaveCount(0);
  await expect(right.getByText("Tình hình ca trực")).toHaveCount(0);
  const pane = (await right.boundingBox())!;
  const box = (await current.boundingBox())!;
  expect(box.width).toBeGreaterThan(pane.width * .9);
  expect(box.height).toBeGreaterThan(pane.height * .55);
  expect(await current.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(right.getByRole("button", { name: "Nhật ký thao tác" })).toHaveCount(0);
  for (const p of [left, right])
    await expect(p.locator('[data-layer*="C2 / Dòng cảnh báo"]')).toHaveCount(
      active,
    );
  const strip = left.locator('[data-live="monitorBanner"]');
  const list = left.locator('[data-live="monitor"]');
  await expect(strip).toBeVisible();
  await expect(list).toBeVisible();
  if (active) {
    const highest = ["03", "05", "04"].find(k => alarmEvents[k] && !alarmEvents[k].clearedAt);
    await expect(strip).toContainText("Trạm " + highest);
    await expect(list.getByRole("button").first()).toContainText("Trạm " + highest);
    await list.getByRole("button").first().click({trial:true});
    await strip.getByRole("button").click({trial:true});
  } else {
    await expect(strip).toContainText("Không có cảnh báo hiện hành.");
    await expect(list).toContainText("Không có cảnh báo hiện hành.");
  }
  if (alarmEvents["03"].clearedAt)
    await expect(left.locator('[data-layer^="→s3 | C2"]')).toContainText(
      "Không cảnh báo",
    );
});

test("requests tab and four log filters are accessible in place", async ({ page }) => {
  await sign(page, "cuong");
  await page.goto("/#/1");
  await page.locator('[data-layer="→13 | Xin quyền"]').click();
  await expect(page.getByRole("heading",{name:/Danh sách xin quyền/})).toBeVisible();
  await expect(page.getByRole("button",{name:"Tạo yêu cầu mới"})).toBeVisible();
  await page.locator('[data-layer="→16 | Nhật ký"]').click();
  await expect(page.locator('[data-layer="Trạm"]')).toBeVisible();
  await expect(page.locator('[data-layer="Loại thao tác"]')).toHaveCount(0);
});

test("pump focus switches between diagram, buttons and signal dropdown",async({page})=>{
  await sign(page,"cuong");
  await page.goto("/#/2");
  const pane=page.locator('[data-pane="workspace"]');
  const first=pane.getByRole("button",{name:"Bơm 01",exact:true});
  const second=pane.getByRole("button",{name:"Bơm 02",exact:true});
  const frame=pane.locator('[data-layer="Bơm đang chọn"]');
  await first.first().click();
  await expect(first.first().locator('[data-layer="Bơm đang chọn"]')).toBeVisible();
  await expect(first.last()).toHaveAttribute("aria-pressed","true");
  await expect(pane.getByLabel("Tín hiệu",{exact:true})).toHaveValue("Áp suất Bơm 01");
  await second.last().click();
  await expect(second.first().locator('[data-layer="Bơm đang chọn"]')).toBeVisible();
  await expect(first.last()).toHaveAttribute("aria-pressed","false");
  await pane.getByLabel("Tín hiệu",{exact:true}).selectOption("Lưu lượng");
  await expect(frame).toHaveCount(0);
});

test("journal filters stay with the trigger during resize and close without routing", async ({ page }) => {
  await sign(page, "cuong");
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/#/workspace");
  const workspace = page.locator('[data-pane="workspace"]');
  await workspace.locator('[data-layer="→16 | Nhật ký"]').click();
  const open = page.locator("[data-journal]");
  for (const name of ["Người thực hiện", "Trạm", "Từ ngày", "Đến ngày"]) {
    const field = workspace.locator('[data-layer="' + name + '"]');
    await field.click();
    await expect(open).toHaveCount(1);
    await expect(open).toHaveAttribute("data-journal", name);
    await expect(page.locator("main")).toHaveAttribute("data-screen", /^16/);
    for (const [width, height] of [[1366, 768], [1536, 864], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await field.scrollIntoViewIfNeeded();
      await expect.poll(async () => {
        const a = await field.boundingBox(), b = await open.boundingBox();
        return !!a && !!b && b.x >= 0 && b.y >= 0 &&
          b.x + b.width <= width + 1 && b.y + b.height <= height + 1 &&
          (Math.abs(a.y + a.height + 6 - b.y) <= 1 || Math.abs(b.y + b.height + 6 - a.y) <= 1) &&
          (name.endsWith("ngày") || Math.abs(a.x - b.x) <= 1 && Math.abs(a.width - b.width) <= 1);
      }).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(open).toHaveCount(0);
    await expect(field).toBeFocused();
  }
  await workspace.locator('[data-layer="Trạm"]').click();
  await workspace.locator('[data-layer="Người thực hiện"]').click();
  await expect(open).toHaveCount(1);
  await page.locator('[data-layer="Chọn / Vân"]').click();
  await expect(workspace.locator('[data-layer="Người thực hiện"]')).toContainText("Vân");
  await workspace.locator('[data-layer="Trạm"]').click();
  await page.mouse.click(2, 2);
  await expect(open).toHaveCount(0);
});

test("journal applies a range together and cancels edits without changing other filters", async ({ page }) => {
  await sign(page, "cuong");
  await page.goto("/#/workspace");
  const workspace=page.locator('[data-pane="workspace"]');
  await workspace.locator('[data-layer="→16 | Nhật ký"]').click();
  const filter=(name:string)=>workspace.locator('[data-layer="'+name+'"]');
  const popup=page.locator('[data-journal]');
  await filter("Trạm").click();
  await popup.getByRole("button",{name:"Trạm 03"}).click();
  await filter("Từ ngày").click();
  await popup.getByRole("button",{name:"Tháng trước"}).click();
  const day=(d:string)=>popup.locator('td[data-day$="-'+d+'"] button');
  const expected=await day("03").getAttribute("aria-label");
  await day("03").click();
  await popup.getByRole("button",{name:"Tháng sau"}).click();
  const last=await day("06").getAttribute("aria-label");
  await day("06").click();
  await popup.getByRole("button",{name:"Áp dụng"}).click();
  await expect(filter("Từ ngày")).toContainText(expected!);
  await expect(filter("Đến ngày")).toContainText(last!);
  await filter("Đến ngày").click();
  await day("12").click();
  await popup.getByRole("button",{name:"Hủy"}).click();
  await expect(filter("Đến ngày")).toContainText(last!);
  await expect(filter("Trạm")).toContainText("Trạm 03");
});

test("alarm filters keep the history hidden and open the current critical alarm", async ({ page }) => {
  await sign(page, "cuong");
  await page.goto("/#/5");
  const pane = page.locator('[data-pane="workspace"]');
  const filters = pane.getByRole("group", { name: "Lọc cảnh báo" });
  const board = pane.getByRole("region", { name: "Cảnh báo hiện hành" });
  await expect(filters.getByRole("button")).toHaveCount(5);
  const initial = await board.locator("[data-layer]").count();
  for (const key of ["critical", "high", "medium", "pending"]) {
    const button = filters.locator('[data-level="' + key + '"]');
    const count = Number(await button.locator("b").innerText());
    await button.click();
    await expect(board.locator("[data-layer]")).toHaveCount(count);
    await expect(pane.getByRole("region", {name: "Lịch sử tiếp nhận"})).toHaveCount(0);
    if (key !== "pending") await expect(board.locator('[data-level="' + key + '"]')).toHaveCount(count);
  }
  await filters.getByRole("button", { name: "Tất cả" }).click();
  await expect(board.locator("[data-layer]")).toHaveCount(initial);
  const urgent = pane.getByRole("button", { name: "Cảnh báo khẩn cấp" });
  if (await board.locator('[data-level="critical"]').count()) {
    await urgent.click();
    await expect(page.locator("main")).toHaveAttribute("data-screen", /^0[67]/);
  } else await expect(urgent).toHaveCount(0);
});

test("lead can always open both supervision tabs without operator controls", async ({ page }) => {
  await sign(page, "thanh");
  const pane = page.locator('[data-pane="workspace"]');
  for (const label of ["Bàn giao", "Rà soát nhiễu"]) {
    await pane.getByRole("button", { name: label, exact: true }).click();
    await expect(pane.getByRole("heading", { name: label, exact: true })).toBeVisible();
    await expect(pane.getByRole("button", { name: /Gửi bàn giao|Xác nhận nhận ca|Thu hồi phiếu|Gửi rà soát/ })).toHaveCount(0);
  }
});

const navCases = [
  ["cuong", [26]], ["an", [26]], ["van", [26]],
  ["thanh", [26]], ["ha", [26]], ["bao", [13, 21, 26]],
  ["minh", [13, 29, 21, 26]], ["lan", [13, 29, 21, 26]],
  ["dung", [13, 29, 21]],
] as const;
for (const [user, disabled] of navCases) {
  test("workspace navigation permissions for " + user, async ({page}) => {
    await sign(page, user);
    const pane = page.locator('[data-pane="workspace"]');
    const arrow = pane.getByRole("button", {name:"Menu tài khoản", exact:true});
    await expect(arrow.locator("svg")).toBeVisible();
    const locked = new Set<number>(disabled);
    for (const id of [2, 5, 13, 17, 29, 21, 26, 16, 8]) {
      const tab = pane.locator('[data-layer="02 / Thao tác"] > [data-layer^="→' + id + ' |"]').first();
      await expect(tab).toBeVisible();
      if (locked.has(id)) {
        await expect(tab).toHaveAttribute("aria-disabled","true");
        await expect(tab).not.toHaveAttribute("tabindex","0");
      } else {
        await expect(tab).not.toHaveAttribute("aria-disabled","true");
      }
    }
    await arrow.click();
    await expect(page.getByText("Đăng xuất",{exact:true}).last()).toBeVisible();
    for (const id of locked) {
      const target = id === 13 ? 87 : id === 29 ? 91 : id;
      await page.goto("/#/" + target);
      await expect(page).not.toHaveURL(new RegExp("/" + target + "$"));
    }
  });
}

test("reset filters use the same rendered button on each workspace", async ({page})=>{
  const sizes: number[][] = [];
  for (const [user,route] of [["thanh",89],["thanh",16],["dung",26]] as const) {
    await sign(page,user);
    await page.goto("/#/"+route);
    const reset = page.locator('[data-pane="workspace"]').getByRole("button",{name:"Xóa bộ lọc",exact:true}).first();
    await expect(reset).toBeVisible();
    await reset.click({trial:true});
    const box=(await reset.boundingBox())!;
    sizes.push([box.width,box.height]);
  }
  for (const [w,h] of sizes) {
    expect(Math.abs(w-sizes[0][0])).toBeLessThan(2);
    expect(Math.abs(h-sizes[0][1])).toBeLessThan(2);
  }
});
