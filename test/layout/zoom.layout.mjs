// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-1: proof shots: the "Local repo · Dev" section at 400 and 1280 px, and one Dev card zoomed 4x with guide lines drawn
// at its inner padding (red: the padding box; cyan: the shared left edge and the footer's centre line). `node test/layout/zoom.layout.mjs <dir>`.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = process.argv[2] ?? "layout-shots";
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL("../..", import.meta.url));
const server = await createServer({ root, mode: "browser", logLevel: "error", server: { host: "127.0.0.1", port: 0, strictPort: false } });
await server.listen();
const page0 = new URL("test/layout/fixture.html", server.resolvedUrls.local[0]).href;
const browser = await chromium.launch();
try {
  for (const width of [400, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: width === 400 ? 2 : 1 });
    await page.goto(page0);
    await page.waitForSelector("[data-card]");
    await page.waitForTimeout(300);
    const sec = page.locator('section[aria-label="Local repo · Dev"]');
    await sec.scrollIntoViewIfNeeded();
    await sec.screenshot({ path: `${out}/dev-section-${width}.png` });
    await page.close();
  }
  for (const width of [400, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 4 });
    await page.goto(page0);
    await page.waitForSelector("[data-card]");
    await page.waitForTimeout(300);
    const id = "files";
    await page.evaluate((id) => {
      const card = document.querySelector(`section[aria-label="Local repo · Dev"] [data-card="${id}"]`);
      card.scrollIntoView({ block: "center" });
      const c = card.getBoundingClientRect();
      const cs = getComputedStyle(card);
      const pad = parseFloat(cs.paddingLeft), b = parseFloat(cs.borderLeftWidth);
      const name = card.querySelector("[data-card-name]").getBoundingClientRect();
      const src = card.querySelector("[data-card-source]")?.getBoundingClientRect();
      const line = (x, y, w, h, color) => { const d = document.createElement("div"); Object.assign(d.style, { position: "fixed", left: x + "px", top: y + "px", width: w + "px", height: h + "px", background: color, zIndex: 9999, pointerEvents: "none" }); document.body.append(d); };
      const L = c.left + b + pad, R = c.right - b - pad, T = c.top + b + pad, B = c.bottom - b - pad;
      for (const [x, y, w, h] of [[L, c.top - 8, 0.5, c.height + 16], [R, c.top - 8, 0.5, c.height + 16], [c.left - 8, T, c.width + 16, 0.5], [c.left - 8, B, c.width + 16, 0.5]]) line(x, y, w, h, "rgba(255,40,40,.9)");
      line(name.left, c.top - 8, 0.5, c.height + 16, "rgba(0,220,255,.9)");
      if (src && card.dataset.cardKind === "tile") line(c.left - 8, (src.top + src.bottom) / 2, c.width + 16, 0.5, "rgba(0,220,255,.9)");
    }, id);
    const box = await page.locator(`section[aria-label="Local repo · Dev"] [data-card="${id}"]`).boundingBox();
    await page.screenshot({ path: `${out}/card-zoom-${width}.png`, clip: { x: box.x - 12, y: box.y - 12, width: box.width + 24, height: box.height + 24 } });
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
