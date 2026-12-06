// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: the store-style Browse page's pure parts: source badges and filter, search, featured and rows, a card's button,
// plain-word permissions and sizes.
import { describe, expect, it } from "vitest";
import { browseView, cardAction, FEATURED_MAX, OTHER_SHELF, permissionText, sizeText, sourceOf, sourceOptions } from "../src/catalogView";
import { initial, reduce, type Model } from "../src/store";
import type { Catalog, CatalogEntry, InstalledApp } from "../src/types";

const GH = "https://raw.githubusercontent.com/someone/apps-repo/main/catalog.json";
const e = (id: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, source: GH, compatible: true, name: id, ...more });
const model = (apps: CatalogEntry[], installed: InstalledApp[] = []): Model => {
  const catalog: Catalog = { apps, rejected: [], sourceErrors: [], fromCache: false };
  return reduce(reduce(initial, { type: "catalog-loaded", catalog }), { type: "installed-loaded", apps: installed });
};
const inst = (id: string, more: Partial<InstalledApp> = {}): InstalledApp => ({ id, version: "1.0.0", state: "installed", channel: "stable", ...more });

describe("sourceOf", () => {
  it("names GitHub with the repo, a local repo by its name, a paired PC, and any other host", () => {
    expect(sourceOf({ source: GH })).toMatchObject({ kind: "github", label: "GitHub · apps-repo" });
    expect(sourceOf({ source: "https://github.com/o/r/releases/download/x/catalog.json" })).toMatchObject({ kind: "github", label: "GitHub · r" });
    expect(sourceOf({ source: "local:Experiments", fromLocalRepo: true })).toMatchObject({ kind: "local", label: "Experiments" });
    expect(sourceOf({ source: "pc:Desk", fromPc: true })).toMatchObject({ kind: "pc", label: "PC: Desk" });
    expect(sourceOf({ source: "https://apps.example.org/catalog.json" })).toMatchObject({ kind: "web", label: "apps.example.org" });
  });
  it("lists each source once with its count, in catalog order", () => {
    const m = model([e("a"), e("b", { source: "local:Mine", fromLocalRepo: true }), e("c")]);
    expect(sourceOptions(m).map((o) => [o.label, o.count])).toEqual([
      ["GitHub · apps-repo", 2],
      ["Mine", 1],
    ]);
  });
});

describe("browseView", () => {
  it("groups by category in catalog order, uncategorised apps last", () => {
    const m = model([e("a", { category: "Developer" }), e("b"), e("c", { category: "Media" }), e("d", { category: "developer" })]);
    const v = browseView(m, { query: "", source: null });
    expect(v.shelves.map((s) => [s.title, s.ids])).toEqual([
      ["Developer", ["a", "d"]],
      ["Media", ["c"]],
      [OTHER_SHELF, ["b"]],
    ]);
  });
  it("falls back to one row per source when no app names a category (an OS that sends no category)", () => {
    const m = model([e("a"), e("b", { source: "local:Mine", fromLocalRepo: true })]);
    expect(browseView(m, { query: "", source: null }).shelves.map((s) => s.title)).toEqual(["From GitHub · apps-repo", "Built on this machine · Mine"]);
  });
  it("features installable apps with a picture first, installed ones last, at most FEATURED_MAX", () => {
    const apps = [e("plain"), e("pretty", { icon: "data:x", summary: "s" }), e("mine", { icon: "data:x", summary: "s" }), ...Array.from({ length: 10 }, (_, i) => e(`x${i}`))];
    const v = browseView(model(apps, [inst("mine")]), { query: "", source: null });
    expect(v.hero).toBe("pretty");
    expect(v.featured).toHaveLength(FEATURED_MAX);
    expect(v.featured).not.toContain("mine");
  });
  it("searches every word over name, publisher and summary, and filters by source", () => {
    const m = model([e("notes", { publisher: "Acme", summary: "Plain notes" }), e("files", { summary: "Browse files" }), e("local-notes", { source: "local:Mine", fromLocalRepo: true, summary: "notes" })]);
    expect(browseView(m, { query: "acme plain", source: null }).results).toEqual(["notes"]);
    expect(browseView(m, { query: "notes", source: "local:Mine" }).results).toEqual(["local-notes"]);
    const filtered = browseView(m, { query: "", source: "local:Mine" });
    // One app left: no banner, so the app is not shown twice (HERO_MIN).
    expect([filtered.results, filtered.total, filtered.hero, filtered.shelves.map((s) => s.ids)]).toEqual([null, 1, null, [["local-notes"]]]);
    expect(browseView(m, { query: "nothing-like-it", source: null }).results).toEqual([]);
  });
  it("draws nothing (and does not throw) before the catalog is read", () => {
    expect(browseView(initial, { query: "", source: null })).toEqual({ hero: null, featured: [], shelves: [], results: null, total: 0 });
  });
});

describe("cardAction", () => {
  it("is Get, Open, Update, the running stage, Retry, or why not", () => {
    const m = model([e("new"), e("have"), e("old"), e("bad", { compatible: false }), e("far", { unavailable: "Not available on phones yet." })], [inst("have"), inst("old", { available: "2.0.0" })]);
    expect(cardAction(m, "new")).toEqual({ kind: "get" });
    expect(cardAction(m, "have")).toEqual({ kind: "open" });
    expect(cardAction(m, "old")).toEqual({ kind: "update", version: "2.0.0" });
    expect(cardAction(m, "bad")).toEqual({ kind: "none", text: "Not compatible" });
    expect(cardAction(m, "far")).toEqual({ kind: "none", text: "Not available" });
    expect(cardAction(reduce(m, { type: "install-started", id: "new" }), "new")).toEqual({ kind: "working", text: "Installing" });
    expect(cardAction(reduce(m, { type: "install-failed", id: "new", error: "x" }), "new")).toEqual({ kind: "retry" });
  });
});

describe("plain words", () => {
  it("says the OS permissions in words and keeps an unknown one as it is", () => {
    expect(permissionText("files.read")).toBe("Read your files");
    expect(permissionText("network")).toBe("Use the internet");
    expect(permissionText("something.new")).toBe("something.new");
  });
  it("sizes in B, KB and MB; null when unknown", () => {
    expect([sizeText(500), sizeText(2048), sizeText(3.5 * 1048576), sizeText(42 * 1048576), sizeText(null)]).toEqual(["500 B", "2 KB", "3.5 MB", "42 MB", null]);
  });
});
