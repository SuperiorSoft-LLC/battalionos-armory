// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: what the store-style Browse page shows, pure so it is tested without a window: where each app comes from (its
// source badge and the source filter), the search, the featured row and the rows by category, the one button a card offers, and
// the detail page's plain words (permissions, size). The views only read the model through these and store.ts. Nothing here names
// an app or a source.
// ARMORY-BROWSE-1: Browse merges every linked source into one view, in sections (each paired PC, each local repo, then the remote
// catalogs); an app several sources list shows once, as its newest version, the others under Details.
import type { CatalogEntry, LocalRepo } from "./types";
import { appView, availableOf, compareVersions, entryOf, isToolOnly, labelOf, newerThan, type Model } from "./store";

export { entryOf };
import { PC_OFFLINE } from "./pcLink";
import { score, suggestionsFor, type Suggestions } from "./search";

export type SourceKind = "github" | "local" | "pc" | "web" | "file";
/** Where an app comes from, as its badge says it. `key` is what the source filter picks; `short` fits on a card. */
export interface SourceInfo { key: string; kind: SourceKind; label: string; short: string }

const host = (url: string): string | null => {
  try {
    return new URL(url).host || null;
  } catch {
    return null;
  }
};

/** The badge of a catalog entry: GitHub, the local repo's name (local repos have no channels: they offer what is in the repo),
 *  a paired PC, or the web host the catalog is served from. */
export function sourceOf(e: Pick<CatalogEntry, "source" | "fromLocalRepo" | "fromPc">): SourceInfo {
  const s = e.source;
  if (e.fromPc || s.startsWith("pc:")) return { key: s, kind: "pc", label: s.slice(3) ? `PC: ${s.slice(3)}` : "Your PC", short: s.slice(3) || "Your PC" };
  if (e.fromLocalRepo || s.startsWith("local:")) {
    const name = s.replace(/^local:/, "");
    return { key: s, kind: "local", label: name || "Local repo", short: name || "Local repo" };
  }
  const h = host(s);
  if (h && /(^|\.)github(usercontent)?\.com$/i.test(h)) {
    // raw.githubusercontent.com/<owner>/<repo>/... or github.com/<owner>/<repo>/...: the badge names the repo.
    const parts = new URL(s).pathname.split("/").filter(Boolean);
    return { key: s, kind: "github", label: parts.length >= 2 ? `GitHub · ${parts[1]}` : "GitHub", short: "GitHub" };
  }
  if (h && /^https?:/i.test(s)) return { key: s, kind: "web", label: h, short: h.replace(/^www\./, "") };
  const folder = s.split(/[\\/]/).filter(Boolean).slice(-2, -1)[0] ?? (s || "Catalog");
  return { key: s, kind: "file", label: folder, short: folder };
}

/** The source filter's choices: every source the catalog lists, once, with how many apps it offers (the order the catalog has). */
export function sourceOptions(m: Model): (SourceInfo & { count: number })[] {
  const out = new Map<string, SourceInfo & { count: number }>();
  for (const e of mergedEntries(m)) {
    const s = sourceOf(e);
    const had = out.get(s.key);
    out.set(s.key, had ? { ...had, count: had.count + 1 } : { ...s, count: 1 });
  }
  return [...out.values()];
}

/** ARMORY-SEARCH-1: the search (search.ts): every word of the query is found, forgivingly, in the name, id, publisher, summary,
 *  description, category, keywords and tags, the commands the app ships, or the source badge. */
export function matches(m: Model, e: CatalogEntry, query: string): boolean {
  return searchScore(m, e, query) > 0;
}
const searchScore = (m: Model, e: CatalogEntry, query: string): number => score(e, { name: labelOf(m, e.id), source: sourceOf(e).label }, query);

/** ARMORY-SEARCH-1: what a search that found nothing offers (a nearby word, the catalog's words to try), over the filtered apps. */
export function searchSuggestions(m: Model, f: BrowseFilter): Suggestions {
  const all = mergedEntries(m);
  return suggestionsFor(f.source ? all.filter((e) => sourceOf(e).key === f.source) : all, f.query);
}

/** ARMORY-BROWSE-1: each app once (catalog order of its first listing), as the entry `entryOf` picks. */
export function mergedEntries(m: Model): CatalogEntry[] {
  const seen = new Set<string>();
  const out: CatalogEntry[] = [];
  for (const e of m.catalog?.apps ?? []) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(entryOf(m, e.id)!);
  }
  return out;
}

/** ARMORY-BROWSE-1: one source that offers an app: a catalog listing, or a newer build a linked local repo has for an installed app. */
export interface Offer { source: SourceInfo; version: string | null; localBuild: boolean }

/** Every source that offers `id`, once each, newest version first: what the detail page lists under "Also offered by". */
export function offersOf(m: Model, id: string): Offer[] {
  const out: Offer[] = [];
  const seen = new Set<string>();
  const put = (o: Offer) => {
    if (seen.has(o.source.key)) return;
    seen.add(o.source.key);
    out.push(o);
  };
  for (const e of m.catalog?.apps ?? []) if (e.id === id) put({ source: sourceOf(e), version: e.version ?? null, localBuild: false });
  for (const b of m.catalog?.localBuilds?.[id] ?? []) put({ source: sourceOf({ source: b.source, fromLocalRepo: b.fromLocalRepo }), version: b.version ?? null, localBuild: true });
  return out.map((o, i) => ({ o, i })).sort((a, b) => newerThan(b.o.version, a.o.version) || a.i - b.i).map((x) => x.o);
}

/** ARMORY-BROWSE-1: the newest compatible build a linked local repo offers for installed app `id` (same id, local newer), or null. */
function localNewer(m: Model, id: string): { version: string; source: string } | null {
  const builds = (m.catalog?.localBuilds?.[id] ?? []).filter((b) => b.newer && b.version && !b.unavailable && b.compat?.status !== "needs");
  builds.sort((a, b) => compareVersions(b.version!, a.version!));
  return builds[0] ? { version: builds[0].version!, source: builds[0].source } : null;
}

/** A row of the Browse page. */
export interface Shelf { key: string; title: string; ids: string[] }
/** ARMORY-BROWSE-1: one source's section: its apps, or a short hint when it has none. */
export interface BrowseSection extends Shelf { kind: SourceKind; hint: string | null }
export interface BrowseView {
  /** The hero: the first app of the featured row (null when nothing is listed). */
  hero: string | null;
  /** The featured row beside the hero. */
  featured: string[];
  /** ARMORY-BROWSE-1: one section per source: each paired PC, each local repo, then the remote catalogs. */
  sections: BrowseSection[];
  /** A search or a filter is on: the flat results instead of the rows. */
  results: string[] | null;
  /** How many apps the filter leaves (before the search). */
  total: number;
}
export interface BrowseFilter { query: string; source: string | null }

/** How many apps the source filter must leave before Browse shows a featured banner (fewer: the rows alone, no app twice). */
export const HERO_MIN = 3;
/** How many apps the featured row shows. */
export const FEATURED_MAX = 6;

const installedIds = (m: Model) => new Set(m.installed.filter((a) => a.state !== "absent").map((a) => a.id));

/** Featured: what can be installed now, the apps with a picture and a line about them first; installed apps last. */
function featuredOf(m: Model, apps: CatalogEntry[]): string[] {
  const inst = installedIds(m);
  const score = (e: CatalogEntry) => (inst.has(e.id) ? 0 : 4) + (e.compatible && !e.unavailable ? 2 : 0) + (e.icon ? 1 : 0) + (e.summary ? 1 : 0);
  return apps
    .map((e, i) => ({ e, i, s: score(e) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, FEATURED_MAX)
    .map((x) => x.e.id);
}

/** ARMORY-BROWSE-1: the hint of a source with no apps. */
export const EMPTY_PC = "No apps from this PC yet. Apps in its My apps show here.";
export const emptyRepoHint = (name: string): string => `Nothing published to ${name} yet.`;
export const EMPTY_REMOTE = "This catalog lists no apps yet.";

const ORDER: Record<SourceKind, number> = { pc: 0, local: 1, github: 2, web: 2, file: 2 };

/** ARMORY-BROWSE-1: a section's title: "Your PC · Desk PC", "Local repo · Dev", "GitHub · apps-repo", "From apps.example.org". */
function sectionTitle(m: Model, s: SourceInfo): string {
  if (s.kind === "pc") return `Your PC · ${m.catalog?.pc?.find((p) => p.source === s.key)?.name || s.short}`;
  if (s.kind === "local") return `Local repo · ${s.label}`;
  if (s.kind === "github") return s.label;
  return `From ${s.label}`;
}

/** ARMORY-BROWSE-1: the sections. Every paired PC and every local repo has one even when it offers nothing (it shows a hint then),
 *  so a source never silently disappears; each app sits in the section of the source whose version Browse shows. */
function sectionsOf(m: Model, apps: CatalogEntry[], repos: LocalRepo[] | null | undefined, only: string | null): BrowseSection[] {
  const out = new Map<string, BrowseSection>();
  const add = (s: SourceInfo, hint: string | null): BrowseSection => {
    let sec = out.get(s.key);
    if (!sec) {
      sec = { key: s.key, kind: s.kind, title: sectionTitle(m, s), ids: [], hint };
      out.set(s.key, sec);
    }
    return sec;
  };
  for (const p of m.catalog?.pc ?? []) if (!p.unpaired) add(sourceOf({ source: p.source, fromPc: true }), !p.online && (p.stale || p.error) ? PC_OFFLINE : EMPTY_PC);
  for (const r of repos ?? []) add(sourceOf({ source: `local:${r.name}`, fromLocalRepo: true }), emptyRepoHint(r.name));
  for (const e of apps) {
    const s = sourceOf(e);
    add(s, s.kind === "local" ? emptyRepoHint(s.label) : s.kind === "pc" ? EMPTY_PC : EMPTY_REMOTE).ids.push(e.id);
  }
  const all = [...out.values()].map((s, i) => ({ s, i })).sort((a, b) => ORDER[a.s.kind] - ORDER[b.s.kind] || a.i - b.i).map((x) => x.s);
  return only ? all.filter((s) => s.key === only) : all;
}

/** `repos`: the linked local repos (each gets a section even when empty); without them only the repos that list an app show. */
export function browseView(m: Model, f: BrowseFilter, repos?: LocalRepo[] | null): BrowseView {
  const all = mergedEntries(m);
  const bySource = f.source ? all.filter((e) => sourceOf(e).key === f.source) : all;
  const searching = f.query.trim().length > 0;
  // ARMORY-SEARCH-1: best match first; an equal match keeps the catalog order.
  const found = searching
    ? bySource
        .map((e, i) => ({ e, i, s: searchScore(m, e, f.query) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s || a.i - b.i)
        .map((x) => x.e)
    : bySource;
  const featured = featuredOf(m, bySource);
  return {
    hero: searching || bySource.length < HERO_MIN ? null : (featured[0] ?? null),
    featured: searching || bySource.length < HERO_MIN ? [] : featured,
    sections: searching || !m.catalog ? [] : sectionsOf(m, bySource, repos, f.source),
    results: searching ? found.map((e) => e.id) : null,
    total: bySource.length,
  };
}

/** The one button a card shows. */
export type CardAction =
  | { kind: "get" }
  | { kind: "open" }
  /** `source`: ARMORY-BROWSE-1, the newer version is a build of a linked local repo (its page offers "Update x (local build)"). */
  | { kind: "update"; version: string; source?: string }
  | { kind: "working"; text: string }
  | { kind: "retry" }
  | { kind: "none"; text: string };

export function cardAction(m: Model, id: string): CardAction {
  const v = appView(m, id);
  const op = m.ops[id];
  if (op?.kind === "working" || v.kind === "installing") return { kind: "working", text: v.kind === "installing" ? v.stage : "Working" };
  if (v.kind === "failed") return { kind: "retry" };
  if (v.kind === "installed") {
    const newer = availableOf(m, id);
    // ARMORY-BROWSE-1: the local-repo compare rule: same id, a local build newer than what is offered elsewhere -> Update.
    const local = localNewer(m, id);
    if (local && (!newer || compareVersions(local.version, newer) > 0)) return { kind: "update", version: local.version, source: local.source };
    if (newer) return { kind: "update", version: newer };
    // ARMORY-TOOLONLY-1: tools only: there is nothing to open.
    return isToolOnly(m, id) ? { kind: "none", text: "Installed" } : { kind: "open" };
  }
  if (v.kind === "incompatible") return { kind: "none", text: v.needs ?? "Not compatible" };
  if (v.kind === "unavailable") return { kind: "none", text: "Not available" };
  return { kind: "get" };
}

/** The OS's permission names (battalion-app-api manifest.rs `PERMISSIONS`) in plain words; an unknown one is shown as it is. */
const PERMISSION: Record<string, string> = {
  "process.spawn": "Run programs on this device",
  network: "Use the internet",
  "files.user": "Open the files and folders you pick",
  window: "Open its own windows",
  "login.window": "Open a sign-in window",
  notifications: "Show notifications",
  "scan.code": "Scan QR codes with the camera",
  "files.read": "Read your files",
  "files.write": "Change, move and delete your files",
  "armory.manage": "Install, update and remove apps and BattalionOS",
  "phone.call": "Place phone calls (you confirm each one)",
};
export const permissionText = (p: string): string => PERMISSION[p] ?? p;

/** "3.4 MB", "820 KB"; null when the size is not known. */
export function sizeText(bytes: number | null | undefined): string | null {
  if (bytes == null || !(bytes >= 0)) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
  const mb = bytes / 1048576;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** The trust line of the detail page, in words. */
export function trustText(s: SourceInfo, signing?: "trusted" | "ownKey" | "unsigned"): string {
  if (signing === "unsigned") return "Unsigned: installed from a folder on this machine. Install it only if you built it.";
  if (s.kind === "local") return "Signed with this device's own key when it was published to the local repo.";
  if (s.kind === "pc") return "Offered by a PC you paired with this device; checked against that PC's key.";
  return "Signed by its publisher; the key is pinned at the first install and every update must match it.";
}
