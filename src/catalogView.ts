// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: what the store-style Browse page shows, pure so it is tested without a window: where each app comes from (its
// source badge and the source filter), the search, the featured row and the rows by category, the one button a card offers, and
// the detail page's plain words (permissions, size). The views only read the model through these and store.ts. Nothing here names
// an app or a source.
import type { CatalogEntry } from "./types";
import { appView, availableOf, labelOf, type Model } from "./store";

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
  for (const e of m.catalog?.apps ?? []) {
    const s = sourceOf(e);
    const had = out.get(s.key);
    out.set(s.key, had ? { ...had, count: had.count + 1 } : { ...s, count: 1 });
  }
  return [...out.values()];
}

/** The search: every word of the query is found in the name, id, publisher, summary or category. */
export function matches(m: Model, e: CatalogEntry, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [labelOf(m, e.id), e.id, e.publisher, e.summary, e.category, sourceOf(e).label].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** A row of the Browse page. */
export interface Shelf { key: string; title: string; ids: string[] }
export interface BrowseView {
  /** The hero: the first app of the featured row (null when nothing is listed). */
  hero: string | null;
  /** The featured row beside the hero. */
  featured: string[];
  /** The rows by category; without categories, by source. */
  shelves: Shelf[];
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
/** The row of apps whose catalog names no category, when other apps do. */
export const OTHER_SHELF = "More apps";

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

/** The rows. With categories: one row per category (catalog order), the rest in "More apps". Without any: one row per source. */
function shelvesOf(apps: CatalogEntry[]): Shelf[] {
  const cat = (e: CatalogEntry) => e.category?.trim() || null;
  const rows = new Map<string, Shelf>();
  const put = (key: string, title: string, id: string) => {
    const r = rows.get(key) ?? { key, title, ids: [] };
    r.ids.push(id);
    rows.set(key, r);
  };
  if (apps.some(cat)) {
    for (const e of apps) {
      const c = cat(e);
      put(c ? `cat:${c.toLowerCase()}` : "cat:", c ?? OTHER_SHELF, e.id);
    }
    const other = rows.get("cat:");
    rows.delete("cat:");
    return other ? [...rows.values(), other] : [...rows.values()];
  }
  for (const e of apps) {
    const s = sourceOf(e);
    put(`src:${s.key}`, s.kind === "local" ? `Built on this machine · ${s.label}` : `From ${s.label}`, e.id);
  }
  return [...rows.values()];
}

export function browseView(m: Model, f: BrowseFilter): BrowseView {
  const all = m.catalog?.apps ?? [];
  const bySource = f.source ? all.filter((e) => sourceOf(e).key === f.source) : all;
  const searching = f.query.trim().length > 0;
  const found = searching ? bySource.filter((e) => matches(m, e, f.query)) : bySource;
  const featured = featuredOf(m, bySource);
  return {
    hero: searching || bySource.length < HERO_MIN ? null : (featured[0] ?? null),
    featured: searching || bySource.length < HERO_MIN ? [] : featured,
    shelves: searching ? [] : shelvesOf(bySource),
    results: searching ? found.map((e) => e.id) : null,
    total: bySource.length,
  };
}

/** The one button a card shows. */
export type CardAction =
  | { kind: "get" }
  | { kind: "open" }
  | { kind: "update"; version: string }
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
    return newer ? { kind: "update", version: newer } : { kind: "open" };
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
