// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: the store-style Browse page's pure parts: source badges and filter, search, featured and rows, a card's button,
// plain-word permissions and sizes.
import { describe, expect, it } from "vitest";
import { browseView, cardAction, EMPTY_PC, emptyRepoHint, entryOf, FEATURED_MAX, mergedEntries, offersOf, permissionText, sizeText, sourceOf, sourceOptions } from "../src/catalogView";
import { initial, reduce, type Model } from "../src/store";
import type { Catalog, CatalogEntry, InstalledApp, LocalBuild, PcListing } from "../src/types";

const GH = "https://raw.githubusercontent.com/someone/apps-repo/main/catalog.json";
const e = (id: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, source: GH, compatible: true, name: id, ...more });
const model = (apps: CatalogEntry[], installed: InstalledApp[] = [], more: Partial<Catalog> = {}): Model => {
  const catalog: Catalog = { apps, rejected: [], sourceErrors: [], fromCache: false, ...more };
  return reduce(reduce(initial, { type: "catalog-loaded", catalog }), { type: "installed-loaded", apps: installed });
};
const pc = (more: Partial<PcListing> = {}): PcListing => ({ id: "desk", name: "Desk PC", source: "pc:desk", online: true, unpaired: false, ...more });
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
  it("ARMORY-BROWSE-1: one section per source, Your PC first, then each local repo, then the remote catalogs", () => {
    const m = model([e("a"), e("b", { source: "local:Mine", fromLocalRepo: true }), e("c", { source: "pc:desk", fromPc: true }), e("d", { source: "https://apps.example.org/catalog.json" })], [], { pc: [pc()] });
    expect(browseView(m, { query: "", source: null }).sections.map((s) => [s.title, s.kind, s.ids])).toEqual([
      ["Your PC · Desk PC", "pc", ["c"]],
      ["Local repo · Mine", "local", ["b"]],
      ["GitHub · apps-repo", "github", ["a"]],
      ["From apps.example.org", "web", ["d"]],
    ]);
  });
  it("ARMORY-BROWSE-1: a linked repo or paired PC that offers nothing keeps its section, with a short hint", () => {
    const repos = [{ name: "Mine", path: "x", registered: false }, { name: "Empty", path: "y", registered: false }];
    const m = model([e("a"), e("b", { source: "local:Mine", fromLocalRepo: true })], [], { pc: [pc(), pc({ id: "gone", source: "pc:gone", unpaired: true })] });
    const v = browseView(m, { query: "", source: null }, repos);
    expect(v.sections.map((s) => [s.key, s.ids, s.ids.length ? null : s.hint])).toEqual([
      ["pc:desk", [], EMPTY_PC],
      ["local:Mine", ["b"], null],
      ["local:Empty", [], emptyRepoHint("Empty")],
      [GH, ["a"], null],
    ]);
    const off = model([], [], { pc: [pc({ online: false, stale: true })] });
    expect(browseView(off, { query: "", source: null }).sections[0]!.hint).toBe("Your PC is offline");
    // The source filter leaves that one section.
    expect(browseView(m, { query: "", source: "local:Empty" }, repos).sections.map((s) => s.key)).toEqual(["local:Empty"]);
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
    expect([filtered.results, filtered.total, filtered.hero, filtered.sections.map((s) => s.ids)]).toEqual([null, 1, null, [["local-notes"]]]);
    expect(browseView(m, { query: "nothing-like-it", source: null }).results).toEqual([]);
  });
  it("draws nothing (and does not throw) before the catalog is read", () => {
    expect(browseView(initial, { query: "", source: null })).toEqual({ hero: null, featured: [], sections: [], results: null, total: 0 });
  });
});

describe("ARMORY-BROWSE-1: an app in several sources", () => {
  const local = (v: string) => e("notes", { source: "local:Dev", fromLocalRepo: true, version: v });
  const pcNotes = (v: string) => e("notes", { source: "pc:desk", fromPc: true, version: v });
  it("shows once, as the newest version, in that source's section; a tie keeps the first listed", () => {
    const m = model([e("notes", { version: "1.0.0" }), local("1.2.0"), pcNotes("1.1.0"), e("other")]);
    expect(mergedEntries(m).map((x) => [x.id, x.source])).toEqual([["notes", "local:Dev"], ["other", GH]]);
    expect(entryOf(m, "notes")?.version).toBe("1.2.0");
    const v = browseView(m, { query: "", source: null });
    expect(v.sections.map((s) => [s.key, s.ids])).toEqual([["local:Dev", ["notes"]], [GH, ["other"]]]);
    expect(v.total).toBe(2);
    expect(entryOf(model([e("notes", { version: "1.0.0" }), local("1.0.0")]), "notes")?.source).toBe(GH);
    expect(entryOf(model([e("notes"), local("0.1.0")]), "notes")?.source).toBe("local:Dev");
  });
  it("lists the other sources newest first for Details, a newer local build of an installed app too", () => {
    const build: LocalBuild = { source: "local:Work", fromLocalRepo: true, channel: "stable", version: "2.0.0", newer: true, sameKey: true, trusted: true };
    const m = model([e("notes", { version: "1.0.0" }), pcNotes("1.5.0")], [inst("notes")], { localBuilds: { notes: [build] } });
    expect(offersOf(m, "notes").map((o) => [o.source.key, o.version, o.localBuild])).toEqual([
      ["local:Work", "2.0.0", true],
      ["pc:desk", "1.5.0", false],
      [GH, "1.0.0", false],
    ]);
  });
  it("searches across every source, and counts each app once in the source filter", () => {
    const m = model([e("notes", { version: "1.0.0" }), local("1.2.0"), e("blog", { source: "pc:desk", fromPc: true, summary: "Write posts" })]);
    expect(browseView(m, { query: "posts", source: null }).results).toEqual(["blog"]);
    expect(browseView(m, { query: "notes", source: null }).results).toEqual(["notes"]);
    expect(sourceOptions(m).map((o) => [o.key, o.count])).toEqual([["local:Dev", 1], ["pc:desk", 1]]);
  });
  it("offers Update when a linked local repo has a newer build of an installed app (same id, local newer)", () => {
    const build = (version: string, more: Partial<LocalBuild> = {}): LocalBuild => ({ source: "local:Dev", fromLocalRepo: true, channel: "stable", version, newer: true, sameKey: true, trusted: true, ...more });
    const m = (available: string | null, b: LocalBuild[]) => model([e("notes")], [inst("notes", { available })], { localBuilds: { notes: b } });
    expect(cardAction(m(null, [build("1.1.0")]), "notes")).toEqual({ kind: "update", version: "1.1.0", source: "local:Dev" });
    expect(cardAction(m("1.2.0", [build("1.1.0")]), "notes")).toEqual({ kind: "update", version: "1.2.0" });
    expect(cardAction(m(null, [build("1.1.0", { compat: { status: "needs", needs: ["bos.net 2.0.0"] } })]), "notes")).toEqual({ kind: "open" });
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
