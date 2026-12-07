// SPDX-License-Identifier: Apache-2.0
// The Armory's state, pure so every app state, offline and failed install are tested without a window (ported from the OS shell's
// store.ts: the Armory's part of it). One owner: the model; the views only read it through the selectors below. Nothing here names
// an app.
import type { AppStateName, ArmoryOp, ArmoryProgress, Catalog, CatalogEntry, InstalledApp, InstalledTool, NotReady, TrustAsk } from "./types";

export type InstallPhase = { kind: "installing" } | { kind: "failed"; error: string };
/** An update, rollback or remove of this session: running, or failed with the text the Armory gave (Retry runs it again). */
export type OpPhase = { kind: "working"; op: ArmoryOp } | { kind: "failed"; op: ArmoryOp; error: string } | { kind: "not-ready"; op: ArmoryOp; version: string; reason: string; etaMs: number | null };

export interface Model {
  loaded: boolean;
  installed: InstalledApp[];
  /** ARMORY-TOOLONLY-1: the tools on the BattalionOS Path (empty when the OS cannot list them). */
  tools: InstalledTool[];
  listError: string | null;
  catalog: Catalog | null;
  /** The catalog could not be read at all (no cache either). */
  catalogError: string | null;
  catalogLoading: boolean;
  installs: Record<string, InstallPhase>;
  ops: Record<string, OpPhase>;
  /** The last progress report per app while its action runs. */
  progress: Record<string, ArmoryProgress>;
  /** APP-COMPAT-1: the one-time trust question of a local-build update, per app, until the person answers it. */
  trustAsks: Record<string, TrustAsk>;
}

export const initial: Model = { loaded: false, installed: [], tools: [], listError: null, catalog: null, catalogError: null, catalogLoading: false, installs: {}, ops: {}, progress: {}, trustAsks: {} };

export type Action =
  | { type: "installed-loaded"; apps: InstalledApp[] }
  | { type: "installed-failed"; error: string }
  | { type: "tools-loaded"; tools: InstalledTool[] }
  | { type: "catalog-loading" }
  | { type: "catalog-loaded"; catalog: Catalog }
  | { type: "catalog-failed"; error: string }
  | { type: "install-started"; id: string }
  | { type: "install-done"; id: string }
  | { type: "install-failed"; id: string; error: string }
  | { type: "op-started"; id: string; op: ArmoryOp }
  | { type: "op-done"; id: string }
  | { type: "op-failed"; id: string; op: ArmoryOp; error: string }
  | { type: "op-dismissed"; id: string }
  | { type: "op-not-ready"; id: string; version: string; reason: string; etaMs: number | null }
  | { type: "progress"; p: ArmoryProgress }
  | { type: "trust-asked"; id: string; ask: TrustAsk }
  | { type: "trust-cleared"; id: string };

const without = <T,>(r: Record<string, T>, id: string): Record<string, T> => {
  const { [id]: _gone, ...rest } = r;
  return rest;
};

export function reduce(m: Model, a: Action): Model {
  switch (a.type) {
    case "installed-loaded":
      return { ...m, loaded: true, installed: a.apps, listError: null };
    case "tools-loaded":
      return { ...m, tools: a.tools };
    case "installed-failed":
      return { ...m, loaded: true, listError: a.error };
    case "catalog-loading":
      return { ...m, catalogLoading: true };
    case "catalog-loaded":
      return { ...m, catalog: a.catalog, catalogError: null, catalogLoading: false };
    case "catalog-failed":
      return { ...m, catalogError: a.error, catalogLoading: false };
    case "install-started":
      return { ...m, installs: { ...m.installs, [a.id]: { kind: "installing" } }, progress: without(m.progress, a.id) };
    case "install-done":
      return { ...m, installs: without(m.installs, a.id), progress: without(m.progress, a.id) };
    case "install-failed":
      return { ...m, installs: { ...m.installs, [a.id]: { kind: "failed", error: a.error } }, progress: without(m.progress, a.id) };
    case "op-started":
      return { ...m, ops: { ...m.ops, [a.id]: { kind: "working", op: a.op } }, progress: without(m.progress, a.id) };
    case "op-done":
    case "op-dismissed":
      return { ...m, ops: without(m.ops, a.id), progress: without(m.progress, a.id) };
    case "op-failed":
      return { ...m, ops: { ...m.ops, [a.id]: { kind: "failed", op: a.op, error: a.error } }, progress: without(m.progress, a.id) };
    case "op-not-ready":
      return { ...m, ops: { ...m.ops, [a.id]: { kind: "not-ready", op: "update", version: a.version, reason: a.reason, etaMs: a.etaMs } }, progress: without(m.progress, a.id) };
    case "progress":
      return { ...m, progress: { ...m.progress, [a.p.id]: a.p } };
    case "trust-asked":
      return { ...m, trustAsks: { ...(m.trustAsks ?? {}), [a.id]: a.ask } };
    case "trust-cleared":
      return { ...m, trustAsks: without(m.trustAsks ?? {}, a.id) };
  }
}

/** What one app is, for the Armory and the desktop. An install of this session (installing, failed) wins over the stored state. */
export type AppView =
  | { kind: "available" }
  | { kind: "incompatible"; needs?: string }
  | { kind: "unavailable"; reason: string }
  | { kind: "installing"; stage: string }
  | { kind: "failed"; error: string }
  | { kind: "installed"; running: boolean; version: string };

const STAGE: Partial<Record<AppStateName, string>> = { downloading: "Downloading", verifying: "Verifying", initialising: "Setting up", updating: "Updating", removing: "Removing" };
/** The journal's step names, as the Armory reports them, in words. */
const STEP: Record<string, string> = { download: "Downloading", verify: "Verifying", unpack: "Unpacking", place: "Placing files", prepare: "Waiting for the app", init: "Setting up", stop: "Stopping", switch: "Switching version", start: "Starting", done: "Done", mark: "Removing", delete: "Removing files", forget: "Finishing" };
const mb = (n: number) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0);

/** What the progress bar and its caption show: the stage in words and the percent (null = no measure, a moving bar). */
/** UPDATE-LIVE-1: "about 1 min", "about 20 s"; null when the app gave no estimate. */
export function aboutText(ms: number | null | undefined): string | null {
  if (ms == null || !(ms > 0)) return null;
  const s = Math.ceil(ms / 1000);
  return s < 60 ? `about ${s} s` : `about ${Math.round(s / 60)} min`;
}
/** "Agent Hub will update when its agents finish their current step (about 1 min)." */
export const waitText = (label: string, reason: string, etaMs?: number | null): string => {
  const about = aboutText(etaMs);
  return `${label} will update when ${reason}${about ? ` (${about})` : ""}.`;
};

export function progressOf(m: Model, id: string): { text: string; percent: number | null } | null {
  const p = m.progress[id];
  if (!p) return null;
  if (p.stage === "prepare" && p.reason) return { text: waitText(labelOf(m, id), p.reason, p.etaMs), percent: null };
  const text = STEP[p.stage] ?? p.stage;
  const known = p.percent != null;
  return { text: known && p.total ? `${text}: ${mb(p.bytes ?? 0)} of ${mb(p.total)} MB (${p.percent}%)` : text, percent: known ? p.percent! : null };
}
/** REF-UI-5: the app id of a folder install's live progress. The folder's app id is known only once the host answers, so while it
 *  runs its reports are the ones (install or update) that no catalog install, op of this session or the OS row (`skip`) owns. */
export function folderProgressId(m: Model, skip: string[] = []): string | null {
  const ids = Object.keys(m.progress).filter((id) => !skip.includes(id) && !m.installs[id] && !m.ops[id] && (m.progress[id]!.op === "install" || m.progress[id]!.op === "update"));
  return ids[ids.length - 1] ?? null;
}
const RUNNING: AppStateName[] = ["running", "starting", "stopping"];

export function appView(m: Model, id: string): AppView {
  const phase = m.installs[id];
  if (phase?.kind === "failed") return { kind: "failed", error: phase.error };
  const inst = m.installed.find((a) => a.id === id);
  if (inst?.state === "failed") return { kind: "failed", error: "The app failed. Install it again to repair it." };
  const stage = inst ? STAGE[inst.state] : undefined;
  const live = m.progress[id] ? STEP[m.progress[id]!.stage] : undefined;
  if (stage) return { kind: "installing", stage: live ?? stage };
  if (phase?.kind === "installing") return { kind: "installing", stage: live ?? "Installing" };
  if (inst && inst.state !== "absent") return { kind: "installed", running: RUNNING.includes(inst.state), version: inst.version };
  const entry = m.catalog?.apps.find((c) => c.id === id);
  // APP-COMPAT-1: the OS's verdict on the offered version ("Needs BattalionOS ≥ x"); install is not offered then.
  if (entry?.compat?.status === "needs") return { kind: "incompatible", needs: `Needs ${(entry.compat.needs ?? []).join(", ")}` };
  if (entry && !entry.compatible) return { kind: "incompatible" };
  if (entry?.unavailable) return { kind: "unavailable", reason: entry.unavailable };
  return { kind: "available" };
}

/** The installed apps (any state but absent and being removed): the Installed tab. */
export const desktopIds = (m: Model): string[] => m.installed.filter((a) => a.state !== "absent" && a.state !== "removing").map((a) => a.id);

/** ARMORY-BROWSE-1: newer than (1), older than (-1) or the same as (0); a known version beats an unknown one. */
export const newerThan = (a?: string | null, b?: string | null): number => (a && b ? compareVersions(a, b) : a ? 1 : b ? -1 : 0);

/** ARMORY-BROWSE-1: the entry Browse shows for `id`: of every source that lists it, the newest version (the first listed wins a
 *  tie, which is the OS's own order). */
export function entryOf(m: Model, id: string): CatalogEntry | undefined {
  let best: CatalogEntry | undefined;
  for (const e of m.catalog?.apps ?? []) if (e.id === id && (!best || newerThan(e.version, best.version) > 0)) best = e;
  return best;
}

/** ARMORY-TOOLONLY-1: the OS's record of an app that is on this device, which then says what it ships. A fresh install that is
 *  still downloading or verifying has nothing on disk yet, so the catalog still speaks for it. */
export const onDevice = (m: Model, id: string): InstalledApp | undefined => m.installed.find((a) => a.id === id && !["absent", "downloading", "verifying"].includes(a.state));
/** An app that ships tools only: what the installed version says, else (before an install) what the catalog entry says. */
export const isToolOnly = (m: Model, id: string): boolean => {
  const inst = onDevice(m, id);
  return inst ? !!inst.toolOnly : entryOf(m, id)?.toolOnly === true;
};
/** The tools app `id` put on the BattalionOS Path, or (before an install) the ones its catalog entry says it will. */
export const toolsOf = (m: Model, id: string): InstalledTool[] =>
  onDevice(m, id) ? m.tools.filter((t) => t.app === id) : (entryOf(m, id)?.cli ?? []).map((t) => ({ ...t, app: id }));

/** Offline means the list is a cache, or nothing could be read. A source error beside a live list is only a warning. */
export interface Offline { offline: boolean; reason: string | null }
export function offline(m: Model): Offline {
  if (m.catalogError) return { offline: true, reason: m.catalogError };
  const c = m.catalog;
  if (!c) return { offline: false, reason: null };
  if (c.fromCache) return { offline: true, reason: c.sourceErrors[0] ?? "Showing the last saved list." };
  if (c.sourceErrors.length) return { offline: false, reason: c.sourceErrors[0]! };
  return { offline: false, reason: null };
}

/** Browse list: apps not installed first. */
export const browseIds = (m: Model): string[] => {
  const ids = (m.catalog?.apps ?? []).map((a) => a.id);
  const isIn = (id: string) => m.installed.some((a) => a.id === id && a.state !== "absent");
  return [...ids.filter((i) => !isIn(i)), ...ids.filter(isIn)];
};

/** "battalion-notes" -> "Battalion Notes": the catalog carries ids only, so the label is derived from the id. */
export const appLabel = (id: string): string => id.split("-").filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ");

/** What the Armory shows for an app: its name from the installed manifest, else the catalog, else a label made of the id. */
export const labelOf = (m: Model, id: string): string => m.installed.find((a) => a.id === id)?.name || m.catalog?.apps.find((a) => a.id === id)?.name || appLabel(id);
/** Its icon (a data URL or an https URL), or null for the generic glyph. */
export const iconOf = (m: Model, id: string): string | null => m.installed.find((a) => a.id === id)?.icon || m.catalog?.apps.find((a) => a.id === id)?.icon || null;
/** The newer version on offer for an installed app, or null. */
export const availableOf = (m: Model, id: string): string | null => m.installed.find((a) => a.id === id)?.available ?? null;
/** The version a rollback goes back to, or null. */
export const previousOf = (m: Model, id: string): string | null => m.installed.find((a) => a.id === id)?.previous ?? null;
/** ARMORY-CHANNEL-SWITCH: the channels the picker offers, from the catalog entry: stable, prerelease, nightly first (in that
 *  order, when listed), then any other. Empty when the catalog names none (the picker is hidden). */
export const channelsOf = (m: Model, id: string): string[] => {
  const listed = m.installed.find((a) => a.id === id)?.channels ?? [];
  const known = ["stable", "prerelease", "nightly"];
  return [...known.filter((c) => listed.includes(c)), ...listed.filter((c) => !known.includes(c)).sort()];
};
/** Compare dotted versions numerically ("0.8.10" > "0.8.8"); a pre-release suffix sorts before its release. */
export const compareVersions = (a: string, b: string): number => {
  const [ca, pa = ""] = a.split("-", 2);
  const [cb, pb = ""] = b.split("-", 2);
  const na = ca!.split(".").map(Number), nb = cb!.split(".").map(Number);
  for (let i = 0; i < Math.max(na.length, nb.length); i++) {
    const d = (na[i] ?? 0) - (nb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  if (pa === pb) return 0;
  return pa === "" ? 1 : pb === "" ? -1 : pa < pb ? -1 : 1;
};
/** ARMORY-CHANNEL-SWITCH: what the picker says about the app's current channel. `none`: the channel has no build yet; `stays`:
 *  its build is older than the installed one, so the app stays where it is (never a silent downgrade, no update offered). */
export type ChannelNote = { kind: "none" } | { kind: "stays"; installed: string; channel: string } | null;
export const channelNoteOf = (m: Model, id: string): ChannelNote => {
  const a = m.installed.find((x) => x.id === id);
  if (!a || !(a.channels ?? []).length) return null;
  if (!a.channelVersion) return { kind: "none" };
  return compareVersions(a.channelVersion, a.version) < 0 ? { kind: "stays", installed: a.version, channel: a.channel } : null;
};
export const channelText = (n: ChannelNote): string | null =>
  n?.kind === "none" ? "No builds on this channel yet" : n?.kind === "stays" ? `Stays on ${n.installed} until ${n.channel} passes it` : null;
/** UPDATE-LIVE-1: the version "Later" was chosen for. */
export const pendingOf = (m: Model, id: string): string | null => m.installed.find((a) => a.id === id)?.pendingUpdate ?? null;

/** REF-UI-3: the one runner of an app op (install, update, rollback, remove): run it, ALWAYS reload the installed list (a failed
 *  install too, so the view shows what the host left), and keep the error for Retry when it fails. Only this app's phase changes.
 *  An install keeps its own phase (`installs`: the view's installing / failed); the other ops keep theirs in `ops`. */
export interface OpFlow { run(id: string, op: ArmoryOp): Promise<NotReady | void>; listApps(): Promise<InstalledApp[]> }
export async function runAppOp(f: OpFlow, dispatch: (a: Action) => void, id: string, op: ArmoryOp, errText: (e: unknown) => string): Promise<boolean> {
  const install = op === "install";
  dispatch(install ? { type: "install-started", id } : { type: "op-started", id, op });
  let ok = true;
  try {
    const r = await f.run(id, op);
    if (r && r.notReady) {
      ok = false;
      dispatch({ type: "op-not-ready", id, version: r.version, reason: r.reason, etaMs: r.etaMs ?? null });
    }
  } catch (e) {
    ok = false;
    dispatch(install ? { type: "install-failed", id, error: errText(e) } : { type: "op-failed", id, op, error: errText(e) });
  }
  try {
    dispatch({ type: "installed-loaded", apps: await f.listApps() });
  } catch (e) {
    if (ok) dispatch({ type: "installed-failed", error: errText(e) });
  }
  if (ok) dispatch(install ? { type: "install-done", id } : { type: "op-done", id });
  return ok;
}

/** The install flow ("it auto installs then should appear on the desktop"): install, then reload the installed list so the icon appears. */
export interface Flow { install(id: string): Promise<void>; listApps(): Promise<InstalledApp[]> }
export const runInstall = (f: Flow, dispatch: (a: Action) => void, id: string, errText: (e: unknown) => string): Promise<boolean> =>
  runAppOp({ run: (i) => f.install(i), listApps: () => f.listApps() }, dispatch, id, "install", errText);

/** Update, rollback or remove (REF-UI-3: the same runner as install). */
export const runOp = runAppOp;

