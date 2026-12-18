import { chromium } from "@playwright/test";
import png from "pngjs";
import pixelmatch from "pixelmatch";
import fs from "node:fs";
const { PNG } = png;
fs.mkdirSync("visual-results", { recursive: true });
let browser = await chromium.launch({
  channel: process.env.CHANNEL || "msedge",
});
try {
  let page = await browser.newPage();
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  for (let id of process.argv.length > 2
    ? process.argv.slice(2)
    : Array.from({ length: 73 }, (_, i) => i + 1)) {
    const number = Number(id);
    const user = [14, 17, 19, 31].includes(number)
      ? "thanh"
      : [26, 59, 60].includes(number)
        ? "dung"
        : [30, 61].includes(number)
          ? "bao"
          : [23, 24, 62, 63, 65].includes(number)
            ? "an"
            : "cuong";
    if (page.url().startsWith("http"))
      await page.evaluate(() => sessionStorage.removeItem("c2.user"));
    await page.goto("about:blank");
    const response = await page.request.post(
      "http://localhost:5181/api/" + (number === 25 ? "logout" : "login"),
      {
        headers: { "X-C2": "1" },
        data: { user, password: process.env.C2_DEMO_PASSWORD || "demo" },
      },
    );
    if (!response.ok()) throw Error("Login failed");
    let n = JSON.parse(fs.readFileSync("src/design/" + id + ".json"));
    let ref = PNG.sync.read(fs.readFileSync("references/" + id + ".png"));
    const session = await (
      await page.request.get("http://localhost:5181/api/session")
    ).json();
    if (session) {
      const { visible } = await import("../src/workflow.ts");
      if (!visible(session.role, session.inbox, number)) {
        console.log("State unavailable for current user", id);
        continue;
      }
    }
    await page.setViewportSize({ width: n.w, height: n.h });
    await page.goto("http://localhost:5181/#/" + id);
    await page.waitForFunction(
      (t) => document.querySelector("main")?.dataset.screen === t,
      n.name,
      { timeout: 15000 },
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images, (i) => i.decode()));
    });
    let actual = PNG.sync.read(
      await page.screenshot({
        path: "visual-results/screen" + id + ".png",
        omitBackground: true,
      }),
    );
    if (actual.width !== ref.width || actual.height !== ref.height) {
      console.log(id, ref.width, ref.height);
      continue;
    }
    let diff = new PNG({ width: n.w, height: n.h }),
      count = pixelmatch(ref.data, actual.data, diff.data, n.w, n.h, {
        threshold: 0.1,
      });
    fs.writeFileSync("visual-results/diff" + id + ".png", PNG.sync.write(diff));
    console.log(id, count);
  }
} finally {
  await browser.close();
}
