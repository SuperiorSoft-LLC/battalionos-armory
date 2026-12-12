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
// ARMORY-CARD-3 (QA-ARMORY-CARD-2): no card is sliced at a strip's edge (every card is wholly in view or wholly out, at the start
// and after a › page), a strip with more than fits has ‹ › and a faded right edge, one with none has neither; a source with one or two apps fills its row with rows; every tile has one
// height and width; the art area holds the bare icon (no bordered box); a tile leaves no gap above its footer and does not
// truncate its source label; the featured art never overlaps the text; Top picks is one panel of borderless rows; Armory and
// Services draw their own icons. Widths 400, 800, 1280 and 1440.
// ARMORY-CARD-4 (QA-ARMORY-CARD-3): in every shelf the tiles' art top, art bottom, name baseline and footer top are within 1 px
// (the fixture mixes a summary, none, Not compatible and Tool in one shelf); no strip is masked (no fade); a small source's rows
// all have one width, half the section from 624px up (one app is no full-width bar); › pages every overflowing strip; Home and
// End jump to a focused strip's start and end.
// ARMORY-CARD-5 (QA-ARMORY-CARD-4): every width runs twice, the featured app with art and without (`?hero=noart`). The featured
// source label's left edge is on the hero text's left edge; with no art the hero's content group is centred in the banner (2 px).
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
    // ARMORY-CARD-4: a tile's button sits in a slot of one height; the footer insets are the slot's.
    const slot = r(card.querySelector("[data-card-slot]") ?? btnEl);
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
      srcInset: src && src.left - inner.left, btnBottom: slot && inner.bottom - slot.bottom,
      kind: card.dataset.cardKind ?? "?",
      inStrip: !!strip,
      tile: tile && tile.left, name: name && name.left, pub: pub && pub.left, src: src && src.left,
      srcBase: baseline(srcEl), btnBase: baseline(btnEl),
      pad: { left: box.left - inner.left, right: inner.right - box.right, top: box.top - inner.top, bottom: inner.bottom - box.bottom },
      btnRight: btn && inner.right - btn.right,
      width: c.width,
      iconImg: !!card.querySelector("[data-tile] img"),
      artBoxBorder: (() => { const t = card.querySelector("[data-card-art] [data-tile]"); return t ? parseFloat(getComputedStyle(t).borderTopWidth) : 0; })(),
      footerGap: (() => { const f = card.querySelector("[data-card-footer]"); const last = card.querySelector("[data-card-summary]") ?? card.querySelector("[data-card-publisher]"); return f && last && card.dataset.cardKind === "tile" ? f.getBoundingClientRect().top - last.getBoundingClientRect().bottom : null; })(),
      srcCut: (() => { const t = srcEl?.querySelector("span.truncate"); return t ? t.scrollWidth > t.clientWidth + 0.5 : false; })(),
      inPanel: !!card.closest("[data-picks]"),
      strip: strip?.closest("section")?.getAttribute("aria-label") ?? null,
      artTop: art?.top ?? null, artBottom: art?.bottom ?? null,
      nameBase: baseline(card.querySelector("[data-card-name]")),
      footerTop: r(card.querySelector("[data-card-footer]"))?.top ?? null,
      ownBorder: parseFloat(cs.borderTopWidth),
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
    // ARMORY-CARD-3: each card wholly in view or wholly out of it (nothing sliced at an edge).
    const sliced = [...s.querySelectorAll("[data-card]")].filter((k) => { const b = r(k); return b.right > clipL + 1 && b.left < clipL - 1 || b.left < clipR - 1 && b.right > clipR + 1; }).map((k) => k.dataset.card);
    const sec2 = s.closest("section");
    const cs = getComputedStyle(s);
    const mask = [cs.maskImage, cs.webkitMaskImage].some((v) => v && v !== "none");
    return { mask, more: s.dataset.stripMore ?? null, scrollLeft: s.scrollLeft, arrows: !!sec2?.querySelector("[data-strip-arrows]"), small: s.hasAttribute("data-strip-small"), sliced, key: s.closest("section")?.getAttribute("aria-label"), firstLeft: kids[0]?.left, clipL, lastRight: kids.at(-1)?.right, clipR, scrollW: s.scrollWidth, clientW: s.clientWidth, stripLeft: sr.left, stripRight: sr.right, headLeft: head?.left, secLeft: sec?.left, secRight: sec?.right };
  });
  const hero = document.querySelector("[data-hero]");
  const heroArt = r(hero?.querySelector("[data-hero-art-area]"));
  const heroText = r(hero?.querySelector("[data-hero-text]"));
  const heroSource = r(hero?.querySelector("[data-hero-source]"));
  const heroContent = r(hero?.querySelector("[data-hero-content]"));
  // The banner's inner box (inside its border), whose centre the art-less content group sits on.
  const heroBox = (() => {
    if (!hero) return null;
    const b = r(hero), cs = getComputedStyle(hero);
    return { left: b.left + parseFloat(cs.borderLeftWidth), right: b.right - parseFloat(cs.borderRightWidth), top: b.top + parseFloat(cs.borderTopWidth), bottom: b.bottom - parseFloat(cs.borderBottomWidth) };
  })();
  const mid = (b) => (b ? { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 } : null);
  const overlap = (a, b) => !!a && !!b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const picks = document.querySelector('[aria-label="Top picks"]');
  return {
    cards, strips, width: innerWidth,
    hero: hero ? { art: !!heroArt, overlap: overlap(heroArt, heroText), textLeft: heroText?.left ?? null, sourceLeft: heroSource?.left ?? null, contentMid: mid(heroContent), bannerMid: mid(heroBox) } : null,
    // A small source's rows fill its section's width (no lonely card at the left of an empty row).
    // ARMORY-CARD-4: every small source's grid: its width, its column count and its rows' widths.
    grids: [...document.querySelectorAll("[data-shelf-grid]")].map((g) => ({ key: g.closest("section").getAttribute("aria-label"), width: r(g).width, gap: parseFloat(getComputedStyle(g).columnGap) || 0, cols: getComputedStyle(g).gridTemplateColumns.split(" ").filter(Boolean).length, rows: [...g.querySelectorAll("[data-card]")].map((k) => r(k).width) })),
    picks: picks ? { panels: picks.querySelectorAll("[data-picks]").length, rows: picks.querySelectorAll("[data-card]").length } : null,
  };
}

function check(width, { cards, strips, hero, picks, grids }, variant) {
  const errs = [];
  const near = (a, b) => a != null && b != null && Math.abs(a - b) <= TOL;
  // ARMORY-CARD-5: the featured banner (the desktop one carries the source label; the phone banner, at 400, does not).
  if (!hero) errs.push(`${width}px ${variant}: no featured banner`);
  else if (width >= 800) {
    const at = `${width}px ${variant} featured`;
    if (variant === "art" && !hero.art) errs.push(`${at}: the fixture's featured app has no art`);
    if (variant === "noart" && hero.art) errs.push(`${at}: art drawn though the fixture strips it`);
    if (hero.sourceLeft == null) errs.push(`${at}: no source label`);
    else if (!near(hero.sourceLeft, hero.textLeft)) errs.push(`${at}: source label left ${hero.sourceLeft} not on the text's left edge ${hero.textLeft}`);
    if (!hero.art) {
      const c = hero.contentMid, b = hero.bannerMid;
      if (!c || Math.abs(c.x - b.x) > 2 || Math.abs(c.y - b.y) > 2) errs.push(`${at}: content centre ${JSON.stringify(c)} not on the banner centre ${JSON.stringify(b)} (2 px)`);
    }
  }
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
  // ARMORY-CARD-3
  const tiles = cards.filter((c) => c.kind === "tile");
  for (const [k, vals] of [["height", tiles.map((c) => c.height)], ["width", tiles.map((c) => c.width)]])
    if (vals.length && Math.max(...vals) - Math.min(...vals) > TOL) errs.push(`${width}px: tiles differ in ${k} ${JSON.stringify([...new Set(vals.map(Math.round))])}`);
  for (const c of tiles) {
    const at = `${width}px card ${c.id}`;
    if (c.artBoxBorder > 0) errs.push(`${at}: a bordered icon box inside the art area`);
    if (c.footerGap != null && c.footerGap > TOL) errs.push(`${at}: ${c.footerGap}px gap above the footer`);
    if (c.srcCut) errs.push(`${at}: source label truncated`);
  }
  for (const id of ["armory", "services"]) {
    const c = cards.find((k) => k.id === id);
    if (c && !c.iconImg) errs.push(`${width}px card ${id}: draws the generic glyph, not its own icon`);
  }
  // ARMORY-CARD-4: a small source's rows are one width everywhere: half the section from 624px up, the full width below.
  const rowW = grids.flatMap((g) => g.rows);
  if (rowW.length && Math.max(...rowW) - Math.min(...rowW) > TOL) errs.push(`${width}px: small-source rows differ in width ${JSON.stringify(grids)}`);
  for (const g of grids) {
    const want = width >= 800 ? 2 : g.cols;
    const colW = (g.width - (want - 1) * g.gap) / want;
    if (g.cols !== want || g.rows.some((w) => Math.abs(w - colW) > TOL)) errs.push(`${width}px: small source "${g.key}" rows are not ${want === 2 ? "half" : "full"} width (${g.cols} cols, rows ${JSON.stringify(g.rows)}, want ${colW})`);
  }
  // ARMORY-CARD-4: in every shelf the art top and bottom, the name baseline and the footer top sit on one line across the tiles.
  for (const key of new Set(tiles.filter((c) => c.strip).map((c) => c.strip))) {
    const ts = tiles.filter((c) => c.strip === key);
    for (const k of ["artTop", "artBottom", "nameBase", "footerTop"]) {
      const vals = ts.map((c) => c[k]);
      if (vals.some((v) => v == null)) errs.push(`${width}px shelf "${key}": ${k} missing on a tile`);
      else if (Math.max(...vals) - Math.min(...vals) > TOL) errs.push(`${width}px shelf "${key}": ${k} differs across tiles ${JSON.stringify(Object.fromEntries(ts.map((c) => [c.id, Math.round(c[k] * 10) / 10])))}`);
    }
  }
  if (hero?.overlap) errs.push(`${width}px: the featured art overlaps the text`);
  if (picks && (picks.panels !== 1 || cards.some((c) => c.inPanel && c.ownBorder > 0))) errs.push(`${width}px: Top picks is not one panel of borderless rows ${JSON.stringify(picks)}`);
  for (const s of strips) {
    const at = `${width}px strip "${s.key}"`;
    if (s.sliced.length) errs.push(`${at}: sliced at the edge: ${s.sliced.join(", ")}`);
    const over = s.scrollW > s.clientW + 1;
    if (over !== s.arrows) errs.push(`${at}: ${over ? "overflows without" : "fits but shows"} ‹ › arrows`);
    if (over && s.more !== "right") errs.push(`${at}: overflows but does not report more to its right (${s.more})`);
    if (s.mask) errs.push(`${at}: the strip is masked (an edge fade dims cards that are fully in view)`);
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
  for (const [width, height, variant] of [[400, 860], [800, 900], [1280, 900], [1440, 900]].flatMap(([w, h]) => [[w, h, "art"], [w, h, "noart"]])) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(new URL(`test/layout/fixture.html${variant === "noart" ? "?hero=noart" : ""}`, url).href);
    await page.waitForSelector("[data-card]", { timeout: 20000 });
    await page.waitForTimeout(300);
    const m = await page.evaluate(measure);
    const errs = check(width, m, variant);
    if (process.argv.includes("--dump")) console.log(JSON.stringify(m, null, 1));
    // ARMORY-CARD-3: page each strip that overflows with ›, then check again that no card is sliced (ARMORY-CARD-4: every strip,
    // not just the first). ARMORY-CARD-4: End and Home on the focused strip jump to its end and start.
    const nexts = page.locator("[data-strip-arrows] button:last-child");
    for (let i = 0; i < (await nexts.count()); i++) {
      await nexts.nth(i).click();
      await page.waitForTimeout(900);
      const after = await page.evaluate(measure);
      for (const st of after.strips) if (st.sliced.length) errs.push(`${width}px strip "${st.key}" after ›: sliced at the edge: ${st.sliced.join(", ")}`);
      if (!after.strips.some((st, j) => st.more !== m.strips[j]?.more)) errs.push(`${width}px: › #${i + 1} did not scroll its strip`);
    }
    const stripsWithMore = page.locator("[data-strip][tabindex='0']");
    for (let i = 0; i < (await stripsWithMore.count()); i++) {
      const st = stripsWithMore.nth(i);
      await st.focus();
      for (const [key, want] of [["End", "end"], ["Home", "start"]]) {
        await page.keyboard.press(key);
        await page.waitForTimeout(900);
        const pos = await st.evaluate((s) => ({ left: s.scrollLeft, max: s.scrollWidth - s.clientWidth }));
        const ok = want === "end" ? pos.left >= pos.max - 1 : pos.left <= 1;
        if (!ok) errs.push(`${width}px strip #${i + 1}: ${key} did not jump to its ${want} (${pos.left} of ${pos.max})`);
      }
    }
    if (shots) await page.screenshot({ path: `${shots}/browse-${width}-${variant}.png`, fullPage: true });
    console.log(`${width}px ${variant}: ${m.cards.length} cards, ${m.strips.length} strips: ${errs.length ? "FAIL" : "PASS"}`);
    for (const e of errs) console.log("  " + e);
    failed += errs.length;
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
