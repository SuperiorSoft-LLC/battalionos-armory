// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-3: Browse's shelves. A source with only a few apps is no lonely strip (its apps fold into rows that fill the
// width); a strip that fits shows no ‹ › arrows.
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { isSmallShelf, Shelf, SMALL_SHELF } from "../src/Browse";
import type { BrowseSection } from "../src/catalogView";

afterEach(cleanup);

const sec = (key: string, n: number): BrowseSection => ({ key, title: key, ids: Array.from({ length: n }, (_, i) => `${key}${i}`), kind: "local", hint: null }) as BrowseSection;

describe("shelves", () => {
  it("a source with only a few apps is folded into rows; an empty or bigger one is not", () => {
    expect([sec("pc", 1), sec("exp", SMALL_SHELF), sec("empty", 0), sec("dev", SMALL_SHELF + 1)].map(isSmallShelf)).toEqual([true, true, false, false]);
  });

  it("a strip that fits has no arrows and no fade", () => {
    const { container } = render(<Shelf s={sec("dev", 3)}><div data-card="x" /></Shelf>);
    expect(container.querySelector("[data-strip-arrows]")).toBeNull();
    expect(container.querySelector<HTMLElement>("[data-strip]")!.dataset.stripFade).toBe("none");
    expect(container.querySelector("[data-strip]")!.className).toMatch(/\bsnap-mandatory\b/);
  });
});
