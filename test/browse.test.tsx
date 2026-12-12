// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-BROWSE-1: Browse merges every source into one view, one section per source (Your PC, each local repo, the remote
// catalogs), each card with its source badge, an app in several sources once, and a hint for an empty source. Rendered at phone
// width (a full-width list, no fixed-width tile left alone in a corner) and at desktop width (the rows of cards).
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Browse } from "../src/Browse";
import { BrowsePhone } from "../src/Browse.phone";
import { App } from "../src/App";
import { localArmory } from "../src/local";
import type { BrowseFilter } from "../src/catalogView";
import type { ArmoryActions } from "../src/parts";
import { initial, reduce, type Model } from "../src/store";
import type { Catalog, CatalogEntry, InstalledApp, LocalRepo } from "../src/types";

afterEach(cleanup);

const GH = "https://raw.githubusercontent.com/someone/battalionOS-apps/main/catalog.json";
const e = (id: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, source: GH, compatible: true, name: id[0]!.toUpperCase() + id.slice(1), publisher: "SuperiorSoft", version: "1.0.0", ...more });
const CATALOG: Catalog = {
  apps: [
    e("infantry"),
    e("services", { source: "pc:desk", fromPc: true }),
    e("writer", { source: "pc:desk", fromPc: true }),
    e("files", { source: "local:Dev", fromLocalRepo: true }),
    e("blog", { source: "local:Dev", fromLocalRepo: true }),
    e("calendar", { source: "local:Dev", fromLocalRepo: true, version: "0.3.0" }),
    // The same app in two sources: shown once, as the newest (the local repo's 0.3.0).
    e("calendar", { version: "0.2.0" }),
  ],
  rejected: [],
  sourceErrors: [],
  fromCache: false,
  pc: [{ id: "desk", name: "Desk PC", source: "pc:desk", online: true, unpaired: false }],
};
const REPOS: LocalRepo[] = [
  { name: "Dev", path: "D:/local-repo", registered: false, linked: true },
  { name: "Experiments", path: "D:/exp", registered: false },
];
const model = (installed: InstalledApp[] = []): Model => reduce(reduce(initial, { type: "catalog-loaded", catalog: CATALOG }), { type: "installed-loaded", apps: installed });
const actions = (): ArmoryActions => ({ install: vi.fn(), update: vi.fn(), updateNow: vi.fn(), later: vi.fn(), rollback: vi.fn(), setChannel: vi.fn(), remove: vi.fn(), dismiss: vi.fn(), open: vi.fn(), reload: vi.fn() });
const props = (filter: BrowseFilter = { query: "", source: null }) => ({ m: model(), a: actions(), filter, setFilter: vi.fn(), details: vi.fn(), repos: REPOS });

const sections = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-section]")];
const cardsIn = (s: HTMLElement) => [...s.querySelectorAll<HTMLElement>("[data-card]")].map((c) => c.dataset.card);

describe("Browse at phone width", () => {
  it("shows every source in its own section, in order, each as a full-width list", () => {
    const { container } = render(<BrowsePhone {...props()} />);
    const secs = sections(container);
    expect(secs.map((s) => s.getAttribute("aria-label"))).toEqual(["Your PC · Desk PC", "Local repo · Dev", "Local repo · Experiments", "GitHub · battalionOS-apps"]);
    expect(secs.map(cardsIn)).toEqual([["services", "writer"], ["files", "blog", "calendar"], [], ["infantry"]]);
    // No fixed-width tile: every card stretches across the screen (the old phone tile was w-32, top left, the rest empty).
    for (const c of container.querySelectorAll<HTMLElement>("[data-card]")) {
      expect(c.className).not.toMatch(/\bw-(32|44)\b/);
      expect(c.className).toMatch(/\bmin-w-0\b/);
    }
    expect(container.querySelector("[data-browse=phone]")!.className).toMatch(/\bw-full\b/);
  });
  it("puts a source badge on every card and a hint in an empty source", () => {
    const { container } = render(<BrowsePhone {...props()} />);
    const [pcSec, devSec, expSec] = sections(container);
    expect(within(pcSec!).getAllByTitle(/PC: desk/)).toHaveLength(2);
    expect(within(devSec!).getAllByTitle(/^Dev \(local:Dev\)$/)).toHaveLength(3);
    expect(within(expSec!).getByText("Nothing published to Experiments yet.")).toBeTruthy();
  });
  it("lists an app found in two sources once", () => {
    const { container } = render(<BrowsePhone {...props()} />);
    expect(container.querySelectorAll("[data-card=calendar]")).toHaveLength(1);
  });
  it("searches across every source", () => {
    const ids = (query: string) => {
      const { container } = render(<BrowsePhone {...props({ query, source: null })} />);
      const out = [...container.querySelectorAll<HTMLElement>("[data-card]")].map((c) => c.dataset.card);
      cleanup();
      return out;
    };
    expect([ids("writer"), ids("blog"), ids("infantry"), ids("calendar")]).toEqual([["writer"], ["blog"], ["infantry"], ["calendar"]]);
    expect(ids("superiorsoft").sort()).toEqual(["blog", "calendar", "files", "infantry", "services", "writer"]);
  });
});

describe("Browse at desktop width", () => {
  it("keeps the rows of cards, one per source, merged and deduplicated", () => {
    const { container } = render(<Browse {...props()} />);
    const secs = sections(container);
    expect(secs.map((s) => s.dataset.sourceKind)).toEqual(["pc", "local", "local", "github"]);
    expect(secs.map(cardsIn)).toEqual([["services", "writer"], ["files", "blog", "calendar"], [], ["infantry"]]);
    expect(within(secs[2]!).getByText("Nothing published to Experiments yet.")).toBeTruthy();
  });
  it("shows the other source of a deduplicated app under Details", async () => {
    const api = localArmory({ catalog: CATALOG, stepMs: 0 });
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Calendar page" }));
    const also = await waitFor(() => {
      const el = document.querySelector<HTMLElement>("[data-also-offered=calendar]");
      if (!el) throw new Error("no Also offered by");
      return el;
    });
    expect(within(also).getByText("0.2.0")).toBeTruthy();
    expect(also.querySelector(`[data-offer="${GH}"]`)).toBeTruthy();
  });
  it("gives a local repo with nothing in it its section in the running app (the repos come from the OS)", async () => {
    const api = localArmory({ catalog: CATALOG, stepMs: 0 });
    await api.addLocalRepo("Experiments");
    const { container } = render(<App api={api} />);
    await screen.findByText("Nothing published to Experiments yet.");
    expect(sections(container).map((s) => s.getAttribute("aria-label"))).toContain("Local repo · Experiments");
  });
});
