// SPDX-License-Identifier: Apache-2.0
// APP-COMPAT-1: what the Armory shows about compatibility, local builds and an app's origin, pure so it is tested without a window.
// The OS judges (os_armory_catalog `compat`, `localBuilds`, `origins`; os_armory_list `compat`, `needs`, `origin`); this only
// picks what to show. An OS from before APP-COMPAT-1 sends none of it: then nothing here shows. Nothing here names an app.
import type { Compat, LocalBuild } from "./types";
import { compareVersions, type Model } from "./store";
import { sourceOf } from "./catalogView";

/** "Needs BattalionOS ≥ 0.3.0, bos.net 2.0.0"; null when the version runs here (or the OS did not say). */
export function needsText(c: Compat | null | undefined): string | null {
  if (!c || c.status !== "needs") return null;
  return `Needs ${(c.needs ?? []).join(", ") || "a newer BattalionOS"}`;
}

/** The muted line of an app that declares nothing (legacy: treated as compatible). */
export const NO_COMPAT_INFO = "No compatibility info";
export const isLegacy = (c: Compat | null | undefined): boolean => c?.status === "legacy";

/** What a newer offered version of an installed app needs that this OS lacks (no Update is offered then). */
export const installedNeedsOf = (m: Model, id: string): string | null => m.installed.find((a) => a.id === id)?.needs ?? null;

/** The local repo's name of a `local:<name>` source. */
export const repoName = (source: string): string => source.replace(/^local:/, "");

/** The newest compatible build the linked local repos offer for installed app `id` (one this device can install), or null. */
export function localBuildOf(m: Model, id: string): LocalBuild | null {
  const builds = (m.catalog?.localBuilds?.[id] ?? []).filter((b) => b.newer && b.version && !b.unavailable && b.compat?.status !== "needs");
  builds.sort((a, b) => compareVersions(b.version!, a.version!));
  return builds[0] ?? null;
}

/** The newest local build this OS cannot run, for "Needs …" beside it (only when no compatible one is offered). */
export function localBuildNeeds(m: Model, id: string): { build: LocalBuild; text: string } | null {
  if (localBuildOf(m, id)) return null;
  const b = (m.catalog?.localBuilds?.[id] ?? []).find((x) => x.newer && needsText(x.compat));
  return b ? { build: b, text: needsText(b.compat)! } : null;
}

/** "Update 1.1.0 (local build: Dev)". */
export const localUpdateLabel = (b: LocalBuild): string => `Update ${b.version} (local build: ${repoName(b.source)})`;

/** The origin of installed app `id`, from the list or the catalog. */
export const originOf = (m: Model, id: string) => m.installed.find((a) => a.id === id)?.origin ?? m.catalog?.origins?.[id]?.origin ?? null;

/** "Back to release (GitHub · apps-repo 1.0.0)" when the app runs a local build and its release is listed; else null. */
export function releaseOf(m: Model, id: string): { label: string; source: string } | null {
  const r = m.catalog?.origins?.[id]?.release;
  if (!r) return null;
  const s = sourceOf({ source: r.source });
  return { label: `Back to release (${s.label}${r.version ? ` ${r.version}` : ""})`, source: r.source };
}

/** Where the installed version came from, in words ("Local build: Dev", "GitHub · apps-repo"); null when unknown. */
export function originText(m: Model, id: string): string | null {
  const o = originOf(m, id);
  if (!o) return null;
  if (o.kind === "local") return `Local build: ${repoName(o.source)}`;
  if (o.kind === "file") return "A folder on this machine";
  return sourceOf({ source: o.source, fromPc: o.kind === "pc" }).label;
}

/** The plain Update stays hidden when it is the same build the local-build button offers (the app already follows that repo). */
export function plainUpdateShown(m: Model, id: string, newer: string | null): boolean {
  if (!newer) return false;
  const b = localBuildOf(m, id);
  return !(b && b.version === newer);
}
