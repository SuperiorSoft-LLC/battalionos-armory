// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-3: Browse's shelves. A source with only a few apps is no lonely strip (its apps fold into rows that fill the
// width); a strip that fits shows no ‹ › arrows.
// ARMORY-CARD-4: no strip fades (it snaps to whole cards); Home and End jump to a focused strip's ends; a small source's grid
// has two columns from 624px up, so one app is a half-width row.
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Browse, isSmallShelf, Shelf, SMALL_SHELF } from "../src/Browse";
import type { BrowseSection } from "../src/catalogView";
import { initial, reduce } from "../src/store";
import type { CatalogEntry } from "../src/types";

afterEach(cleanup);

const sec = (key: string, n: number): BrowseSection => ({ key, title: key, ids: Array.from({ length: n }, (_, i) => `${key}${i}`), kind: "local", hint: null }) as BrowseSection;

const app = (id: string, source: string): CatalogEntry => ({ id, name: id, source, compatible: true, publisher: "P", version: "1.0.0", ...(source.startsWith("pc:") ? { fromPc: true } : { fromLocalRepo: true }) });
const m1 = reduce(initial, { type: "catalog-loaded", catalog: { apps: [app("a", "local:Dev"), app("b", "local:Dev"), app("c", "local:Dev"), app("d", "local:Dev"), app("solo", "pc:Desk")], rejected: [], sourceErrors: [], fromCache: false } });

describe("shelves", () => {
  it("a source with only a few apps is folded into rows; an empty or bigger one is not", () => {
    expect([sec("pc", 1), sec("exp", SMALL_SHELF), sec("empty", 0), sec("dev", SMALL_SHELF + 1)].map(isSmallShelf)).toEqual([true, true, false, false]);
  });

  it("a strip that fits has no arrows and no fade", () => {
    const { container } = render(<Shelf s={sec("dev", 3)}><div data-card="x" /></Shelf>);
    expect(container.querySelector("[data-strip-arrows]")).toBeNull();
    expect(container.querySelector<HTMLElement>("[data-strip]")!.dataset.stripMore).toBe("none");
    expect(container.querySelector("[data-strip]")!.className).toMatch(/\bsnap-mandatory\b/);
    expect(container.querySelector("[data-strip]")!.className).not.toMatch(/mask/);
  });

  it("Home and End jump to the start and end of the focused strip", () => {
    const { container } = render(<Shelf s={sec("dev", 3)}><div data-card="x" /></Shelf>);
    const strip = container.querySelector<HTMLElement>("[data-strip]")!;
    Object.defineProperty(strip, "scrollWidth", { value: 1000, configurable: true });
    Object.defineProperty(strip, "clientWidth", { value: 400, configurable: true });
    const to = vi.fn();
    strip.scrollTo = to as unknown as HTMLElement["scrollTo"];
    fireEvent.keyDown(strip, { key: "End" });
    fireEvent.keyDown(strip, { key: "Home" });
    expect(to.mock.calls.map((c) => (c[0] as ScrollToOptions).left)).toEqual([600, 0]);
  });

  it("a small source's grid has two columns from 624px up, so one app is a half-width row", () => {
    const { container } = render(<Browse m={m1} a={{} as never} filter={{ query: "", source: null }} setFilter={vi.fn()} details={vi.fn()} />);
    const grid = container.querySelector("[data-shelf-grid]")!;
    expect(grid.className).toMatch(/@min-\[624px\]:grid-cols-2/);
    expect(grid.className).not.toMatch(/auto-fit/);
  });
});
