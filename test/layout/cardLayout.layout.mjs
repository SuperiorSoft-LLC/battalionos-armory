// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-1: the card alignment check, in a real browser (Playwright + Chromium) at phone (400 px) and desktop (1280 px) width.
// Browse on the in-memory Armory (the `pnpm dev` page). For every app card it measures, in CSS pixels:
//   - the left edges of the icon tile, the name, the publisher and the source label (desktop tile) / of the name, publisher and
//     source label (phone row, whose icon sits to their left);
//   - the card's inner padding on all four sides (content box against the border);
//   - the button's right inset against the content's left inset;
//   - the footer row: the source label's text and the button's text sit on one baseline;
// and for every horizontal strip, that its first and last cards are not clipped and that the strip's edges line up with the
// section above it. Any difference over 1 px fails.
// ARMORY-CARD-2 (the cards are laid out like the Microsoft Store now): a tile's art area spans the card edge to edge at its top, the
// icon, the name line and the publisher are centred on the card, and the footer keeps equal insets (source left, button right and
// bottom); a row's icon and button are centred on the row's middle and every row has one height; a strip's first card starts on the
// section title's left edge. `pnpm test:layout`; `--shots <dir>` also saves screenshots.
import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const TOL = 1;
const root = fileURLToPath(new URL("../..", import.meta.url));
const shotsAt = process.argv.indexOf("--shots");
const shots = shotsAt > 0 ? process.argv[shotsAt + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

/** Runs in the page: every measurement, as plain numbers. */
function measure() {
  const r = (el) => (el ? el.getBoundingClientRect() : null);
  // The baseline of an element's first text: the top of its text's content area plus the font's ascent.
  const ctx = document.createElement("canvas").getContext("2d");
  const baseline = (el) => {
    if (!el) return null;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? 1 : 3) });
    const t = w.nextNode();
    if (!t) return null;
    const range = document.createRange();
    range.selectNodeContents(t);
    ctx.font = getComputedStyle(t.parentElement).font;
    return range.getBoundingClientRect().top + ctx.measureText(t.textContent).fontBoundingBoxAscent;
  };
  const cards = [...document.querySelectorAll("[data-card]")].map((card) => {
    const c = r(card);
    const cs = getComputedStyle(card);
    const bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth);
    const inner = { left: c.left + bl, top: c.top + bt, right: c.right - parseFloat(cs.borderRightWidth), bottom: c.bottom - parseFloat(cs.borderBottomWidth) };
    const part = (sel) => r(card.querySelector(sel));
    const tile = part("[data-tile]");
    const art = part("[data-card-art]");
    const nameLine = r(card.querySelector("[data-card-name]")?.parentElement);
    const name = part("[data-card-name]");
    const pub = part("[data-card-publisher]");
    const srcEl = card.querySelector("[data-card-source]");
    const src = r(srcEl);
    const btnEl = card.querySelector("[data-card-button]");
    const btn = r(btnEl);
    // The content box: everything drawn inside the card.
    const kids = [tile, name, pub, src, btn, part("[data-card-summary]")].filter(Boolean);
    const box = { left: Math.min(...kids.map((k) => k.left)), top: Math.min(...kids.map((k) => k.top)), right: Math.max(...kids.map((k) => k.right)), bottom: Math.max(...kids.map((k) => k.bottom)) };
    const strip = card.closest("[data-strip]");
    const mid = (k) => k && (k.left + k.right) / 2;
    const midY = (k) => k && (k.top + k.bottom) / 2;
    return {
      id: card.dataset.card,
      height: c.height,
      centre: (inner.left + inner.right) / 2, middle: (inner.top + inner.bottom) / 2,
      tileMid: mid(tile), nameMid: mid(nameLine), pubMid: mid(pub), tileMidY: midY(tile), btnMidY: midY(btn),
      art: art && { left: art.left - inner.left, right: inner.right - art.right, top: art.top - inner.top },
      srcInset: src && src.left - inner.left, btnBottom: btn && inner.bottom - btn.bottom,
      kind: card.dataset.cardKind ?? "?",
      inStrip: !!strip,
      tile: tile && tile.left, name: name && name.left, pub: pub && pub.left, src: src && src.left,
      srcBase: baseline(srcEl), btnBase: baseline(btnEl),
      pad: { left: box.left - inner.left, right: inner.right - box.right, top: box.top - inner.top, bottom: inner.bottom - box.bottom },
      btnRight: btn && inner.right - btn.right,
    };
  });
  const strips = [...document.querySelectorAll("[data-strip]")].map((s) => {
    const sr = r(s);
    const kids = [...s.querySelectorAll("[data-card]")].map(r);
    const head = r(s.closest("section")?.querySelector("h3"));
    const sec = r(s.closest("section"));
    // What clips the strip: itself (it scrolls) and every ancestor that hides overflow.
    let clipL = sr.left, clipR = sr.right;
    for (let el = s.parentElement; el; el = el.parentElement) {
      const o = getComputedStyle(el).overflowX;
      if (o !== "visible") { const er = r(el); clipL = Math.max(clipL, er.left); clipR = Math.min(clipR, er.right); }
    }
    return { key: s.closest("section")?.getAttribute("aria-label"), firstLeft: kids[0]?.left, clipL, lastRight: kids.at(-1)?.right, clipR, scrollW: s.scrollWidth, clientW: s.clientWidth, stripLeft: sr.left, stripRight: sr.right, headLeft: head?.left, secLeft: sec?.left, secRight: sec?.right };
  });
  return { cards, strips, width: innerWidth };
}

function check(width, { cards, strips }) {
  const errs = [];
  const near = (a, b) => a != null && b != null && Math.abs(a - b) <= TOL;
  if (!cards.length) errs.push("no cards drawn");
  for (const c of cards) {
    const at = `${width}px card ${c.id} (${c.kind})`;
    if (c.kind === "tile") {
      const a = c.art;
      if (!a) errs.push(`${at}: no art area`);
      else if (Math.max(a.left, a.right, a.top) > TOL) errs.push(`${at}: art area not edge to edge ${JSON.stringify(a)}`);
      const mids = { name: c.nameMid, publisher: c.pubMid, ...(c.tileMid != null ? { icon: c.tileMid } : {}) };
      for (const [k, v] of Object.entries(mids)) if (!near(v, c.centre)) errs.push(`${at}: ${k} not centred (${v} vs ${c.centre})`);
      if (!near(c.srcInset, c.btnRight) || !near(c.btnBottom, c.btnRight)) errs.push(`${at}: footer insets differ (source ${c.srcInset}, button right ${c.btnRight}, bottom ${c.btnBottom})`);
      if (!near(c.srcBase, c.btnBase)) errs.push(`${at}: footer not on one baseline (source ${c.srcBase}, button ${c.btnBase})`);
    } else {
      const lefts = { name: c.name, publisher: c.pub, source: c.src };
      const vals = Object.values(lefts);
      if (vals.some((v) => v == null)) errs.push(`${at}: a part is missing ${JSON.stringify(lefts)}`);
      else if (Math.max(...vals) - Math.min(...vals) > TOL) errs.push(`${at}: left edges differ ${JSON.stringify(lefts)}`);
      if (!near(c.tileMidY, c.middle) || !near(c.btnMidY, c.middle)) errs.push(`${at}: icon/button not on the row's middle (icon ${c.tileMidY}, button ${c.btnMidY}, row ${c.middle})`);
      if (!near(c.btnRight, c.pad.left)) errs.push(`${at}: button right inset ${c.btnRight} != left inset ${c.pad.left}`);
    }
  }
  const rows = cards.filter((c) => c.kind === "row").map((c) => c.height);
  if (rows.length && Math.max(...rows) - Math.min(...rows) > TOL) errs.push(`${width}px: rows differ in height ${JSON.stringify([...new Set(rows)])}`);
  for (const s of strips) {
    const at = `${width}px strip "${s.key}"`;
    if (s.firstLeft < s.clipL - 0.01) errs.push(`${at}: first card clipped on the left (${s.firstLeft} < ${s.clipL})`);
    if (s.scrollW <= s.clientW && s.lastRight > s.clipR + 0.01) errs.push(`${at}: last card clipped on the right (${s.lastRight} > ${s.clipR})`);
    if (!near(s.firstLeft, s.headLeft)) errs.push(`${at}: first card ${s.firstLeft} not on the title's left edge ${s.headLeft}`);
    if (!near(s.stripLeft, s.secLeft) || !near(s.stripRight, s.secRight)) errs.push(`${at}: strip edges ${s.stripLeft}..${s.stripRight} not in line with the section ${s.secLeft}..${s.secRight}`);
  }
  return errs;
}

const server = await createServer({ root, mode: "browser", logLevel: "error", server: { host: "127.0.0.1", port: 0, strictPort: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
let failed = 0;
try {
  for (const [width, height] of [[400, 860], [1280, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(new URL("test/layout/fixture.html", url).href);
    await page.waitForSelector("[data-card]", { timeout: 20000 });
    await page.waitForTimeout(300);
    const m = await page.evaluate(measure);
    const errs = check(width, m);
    if (process.argv.includes("--dump")) console.log(JSON.stringify(m, null, 1));
    if (shots) await page.screenshot({ path: `${shots}/browse-${width}.png`, fullPage: true });
    console.log(`${width}px: ${m.cards.length} cards, ${m.strips.length} strips: ${errs.length ? "FAIL" : "PASS"}`);
    for (const e of errs) console.log("  " + e);
    failed += errs.length;
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
