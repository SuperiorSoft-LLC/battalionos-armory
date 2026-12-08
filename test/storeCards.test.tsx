// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-2: the store cards laid out like the Microsoft Store. A tile's art area is the app's first screenshot edge to edge,
// or its icon centred on a tinted ground, with the name and publisher centred and the footer pinned to the bottom; a row has one
// height with its icon and button centred on its middle; the featured banner keeps its buttons in the text's column.
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeroCard, ShelfCard, WideCard } from "../src/AppCard";
import type { ArmoryActions } from "../src/parts";
import { initial, reduce, type Model } from "../src/store";
import type { CatalogEntry } from "../src/types";

afterEach(cleanup);

const SHOT = "data:image/png;base64,iVBORw0KGgo=";
const e = (id: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, source: "local:Dev", fromLocalRepo: true, compatible: true, name: id, publisher: "SuperiorSoft LLC", version: "1.0.0", ...more });
const m: Model = reduce(initial, { type: "catalog-loaded", catalog: { apps: [e("plain"), e("arty", { screenshots: [SHOT], summary: "A line" })], rejected: [], sourceErrors: [], fromCache: false } });
const a = { install: vi.fn(), update: vi.fn(), updateNow: vi.fn(), later: vi.fn(), rollback: vi.fn(), setChannel: vi.fn(), remove: vi.fn(), dismiss: vi.fn(), open: vi.fn(), reload: vi.fn() } as ArmoryActions;

describe("store cards", () => {
  it("a tile without art centres its icon in the art area; with art the screenshot fills it and no icon is drawn", () => {
    const { container } = render(<><ShelfCard m={m} id="plain" a={a} details={vi.fn()} /><ShelfCard m={m} id="arty" a={a} details={vi.fn()} /></>);
    const plain = container.querySelector<HTMLElement>("[data-card=plain] [data-card-art]")!;
    expect(plain.dataset.cardArt).toBe("icon");
    expect(plain.className).toMatch(/\bw-full\b/);
    expect(plain.className).toMatch(/\bplace-items-center\b/);
    // ARMORY-CARD-3: the bare icon on the ground, no bordered tile inside the art area.
    expect(plain.querySelector("[data-tile=art]")).not.toBeNull();
    expect(plain.querySelector("[data-tile]")!.className).not.toMatch(/bborderb/);
    const arty = container.querySelector<HTMLElement>("[data-card=arty] [data-card-art]")!;
    expect(arty.dataset.cardArt).toBe("image");
    expect(arty.querySelector("img")!.getAttribute("src")).toBe(SHOT);
    expect(arty.querySelector("img")!.className).toMatch(/object-cover/);
    expect(arty.querySelector("[data-tile]")).toBeNull();
  });

  it("a tile centres its name and publisher, has no padding around the art, and pins the footer to the bottom", () => {
    const { container } = render(<ShelfCard m={m} id="plain" a={a} details={vi.fn()} />);
    const card = container.querySelector<HTMLElement>("[data-card=plain]")!;
    expect(card.className).not.toMatch(/\bp-3\b/);
    expect(card.className).toMatch(/\boverflow-hidden\b/);
    expect(card.querySelector("[data-card-name]")!.parentElement!.className).toMatch(/\bjustify-center\b/);
    expect(card.querySelector("[data-card-name]")!.closest("span.items-center")).not.toBeNull();
    expect(card.querySelector("[data-card-footer]")!.className).toMatch(/\bmt-auto\b/);
    expect(card.className).toMatch(/\bh-68\b/);
    // ARMORY-CARD-4: the art area has one fixed height (it no longer absorbs what the text leaves), the summary line is reserved
    // even when the app has none, and the footer and its button slot have fixed heights, so the lines of a shelf line up.
    const artCls = card.querySelector("[data-card-art]")!.className;
    expect(artCls).toMatch(/\bh-\[9\.375rem\]/);
    expect(artCls).not.toMatch(/\bflex-1\b/);
    const sum = card.querySelector<HTMLElement>("[data-card-summary]")!;
    expect(sum.textContent).toBe("");
    expect(sum.className).toMatch(/\bh-4\b/);
    expect(card.querySelector("[data-card-footer]")!.className).toMatch(/\bh-13\b/);
    expect(card.querySelector("[data-card-slot]")!.className).toMatch(/\bh-7\b/);
  });

  it("an app with an icon draws it on its tile and in its row (ARMORY-CARD-3)", () => {
    const ICON = "data:image/svg+xml,%3Csvg%2F%3E";
    const withIcon = reduce(m, { type: "installed-loaded", apps: [{ id: "plain", version: "1.0.0", state: "installed", channel: "stable", icon: ICON }] });
    const { container } = render(<><ShelfCard m={withIcon} id="plain" a={a} details={vi.fn()} /><WideCard m={withIcon} id="plain" a={a} details={vi.fn()} /></>);
    const imgs = [...container.querySelectorAll("[data-tile] img")].map((i) => i.getAttribute("src"));
    expect(imgs).toEqual([ICON, ICON]);
  });

  it("a row of a panel (Top picks) has no border of its own", () => {
    const { container } = render(<WideCard m={m} id="plain" a={a} details={vi.fn()} inPanel />);
    expect(container.querySelector<HTMLElement>("[data-card-kind=row]")!.className).not.toMatch(/\bborder\b/);
  });

  it("every row has one height, with the icon and the button centred on it and the button at the end", () => {
    const { container } = render(<><WideCard m={m} id="plain" a={a} details={vi.fn()} /><WideCard m={m} id="arty" a={a} details={vi.fn()} /></>);
    const rows = [...container.querySelectorAll<HTMLElement>("[data-card-kind=row]")];
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.className).toMatch(/\bh-24\b/);
      expect(r.className).toMatch(/\bitems-center\b/);
      expect(r.lastElementChild!.querySelector("[data-card-button]")).not.toBeNull();
    }
  });

  it("the featured banner centres its icon and text, keeps the buttons in the text's column and gives its art its own area", () => {
    const { container } = render(<><HeroCard m={m} id="plain" a={a} details={vi.fn()} /><HeroCard m={m} id="arty" a={a} details={vi.fn()} /><HeroCard m={m} id="arty" a={a} details={vi.fn()} phone /></>);
    const plain = container.querySelector<HTMLElement>("[data-hero=plain]")!;
    expect(plain.querySelector("[data-hero-body]")!.className).toMatch(/\bitems-center\b/);
    expect(plain.querySelector("[data-hero-text] [data-hero-actions] [data-card-button]")).not.toBeNull();
    expect(plain.querySelector("[data-hero-art]")).toBeNull();
    expect(container.querySelector<HTMLImageElement>("[data-hero=arty] [data-hero-art]")!.getAttribute("src")).toBe(SHOT);
    // ARMORY-CARD-3: the art is a sibling of the text, never under it: the right part on a desktop, a band on top on a phone.
    const [desk, phone] = [...container.querySelectorAll<HTMLElement>("[data-hero=arty]")];
    for (const h of [desk!, phone!]) expect(h.querySelector("[data-hero-art-area] [data-hero-text]")).toBeNull();
    expect(desk!.lastElementChild!.hasAttribute("data-hero-art-area")).toBe(true);
    expect(phone!.firstElementChild!.hasAttribute("data-hero-art-area")).toBe(true);
  });
});
