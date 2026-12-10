// SPDX-License-Identifier: Apache-2.0
// BattalionOS's own update, as the Armory shows it (ported from the OS shell's osUpdate.ts, BOS-30). The OS is not an app: one row in Installed, "Update to X", no Open,
// no Remove. The host does the work (os_update_*); this is only what the row needs to say and do.
import type { InstalledApp } from "./types";

export const OS_ROW = "battalionos";

export interface OsUpdateInfo {
  current: string;
  available: { version: string; notes: string } | null;
  installing: boolean;
  /** Running apps that are still doing something (health `busy` above 0). */
  busy: { id: string; name: string; busy: number }[];
  running: string[];
  /** BOS-AND-SELFUPDATE-1: what the host adds to the confirm (Android: its own installer asks once more). */
  confirmNote?: string;
  /** BOS-NIGHTLY-CHANNEL-1: the OS's update channel and the ones it offers (absent where the host has no channels, e.g. Android). */
  channel?: string;
  channels?: string[];
  /** OS-LOCAL-CHANNEL-2: what the OS's last check could not read, in short words (a refused feed url, a broken feed); null when
   *  clean. Absent on an older OS. */
  error?: string | null;
  /** OS-LOCAL-CHANNEL-2: the last installer the OS refused (wrong signing key, broken signature): its version and the reason. */
  refused?: { version: string; reason: string } | null;
  /** UPDATE-CHANNELS-2: a check is reading the feeds now. Absent on an older OS. */
  checking?: boolean;
  /** UPDATE-CHANNELS-2: when the last check ended (ms since the epoch); null before the first. Absent on an older OS. */
  lastChecked?: number | null;
}

/** UPDATE-CHANNELS-2: "Last checked 5 min ago" for the OS row; null when the OS never said. */
export function lastCheckedText(info: OsUpdateInfo | null, now: number = Date.now()): string | null {
  const t = info?.lastChecked;
  if (typeof t !== "number" || t <= 0) return null;
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 1) return "Last checked just now";
  if (min < 60) return `Last checked ${min} min ago`;
  const h = Math.floor(min / 60);
  return h < 24 ? `Last checked ${h} h ago` : `Last checked ${Math.floor(h / 24)} d ago`;
}

/** OS-LOCAL-CHANNEL-2: the code a failed OS update ends with: `update_refused` (the installer was refused, so the OS dropped the
 *  offer) or `update_failed` (a download, an app that would not stop). */
const UPDATE_OUTCOME = /\s*\[update_(refused|failed)\]\s*$/;

/** The update was refused (its signature or key): there is nothing to try again. */
export function isRefusal(error: string): boolean {
  return UPDATE_OUTCOME.exec(error)?.[1] === "refused";
}

/** The error as the person reads it: without the trailing code. */
export function withoutCode(error: string): string {
  return error.replace(UPDATE_OUTCOME, "");
}

/** ARMORY-OSUPD-1: the refusal as the person reads it (the same words as the OS shell's notice). */
export function refusedText(version: string, reason: string): string {
  return `The BattalionOS ${version ? `${version} ` : ""}update was refused: ${reason}`;
}

/** OS-LOCAL-CHANNEL-2 (ported in ARMORY-OSUPD-1): the refusal the OS reports in its state, and the key that shows it once. */
export function refusedNotice(info: OsUpdateInfo | null): { key: string; text: string } | null {
  const r = info?.refused;
  if (!r) return null;
  return { key: `${r.version}|${r.reason}`, text: refusedText(r.version, r.reason) };
}

/** ARMORY-OSUPD-1: a refused build is never offered again: the offer goes when its version was refused here (`refused`) or the
 *  OS says it refused it (`info.refused`). An older valid build the OS offers instead stays. */
export function withoutRefused(info: OsUpdateInfo | null, refused: ReadonlySet<string>): OsUpdateInfo | null {
  const v = info?.available?.version;
  if (!info || !v) return info;
  return refused.has(v) || info.refused?.version === v ? { ...info, available: null } : info;
}

/** `refused`: the installer was refused (ARMORY-OSUPD-1): no Try again, the offer is gone, the row says why. */
export type OsPhase = { kind: "idle" } | { kind: "working" } | { kind: "failed"; error: string } | { kind: "refused"; version: string; reason: string };

/** The row's one button. Never Open, never Remove: the OS is not an app. After a failure the same button reads "Try again"
 *  (ARMORY-OSROW-1: one action, never Update and Retry side by side). */
export function osRowActions(info: OsUpdateInfo | null, phase: OsPhase): string[] {
  if (phase.kind === "working" || info?.installing) return [];
  // OS-LOCAL-CHANNEL-2: a refused installer is gone; the row offers what the OS offers now (an older valid build, or nothing).
  if (phase.kind === "failed" && !isRefusal(phase.error)) return ["Try again"];
  return info?.available ? [`Update to ${info.available.version}`] : [];
}

/** A small mark on the Armory icon when the OS or an app has an update. */
export function armoryHasUpdate(installed: InstalledApp[], info: OsUpdateInfo | null): boolean {
  return !!info?.available || installed.some((a) => !!a.available);
}

/** The confirm, in words: the restart, the apps that stop first, and, by name, the apps still busy. */
export function confirmText(info: OsUpdateInfo): string {
  const stop = info.running.length > 0 ? "BattalionOS restarts; every running app stops first and starts again." : "BattalionOS restarts.";
  const note = info.confirmNote ? ` ${info.confirmNote}` : "";
  if (info.busy.length === 0) return stop + note;
  const names = info.busy.map((b) => b.name).join(", ");
  return `${stop} ${names} ${info.busy.length === 1 ? "is" : "are"} finishing current work, which would be cut short.${note}`;
}

export interface OsUpdateApi {
  osUpdateInstall(): Promise<void>;
}

/** Run the update. The host ends this process when it works, so a return means it did not: the text, with Try again; or, for a
 *  refused installer (`[update_refused]`, ARMORY-OSUPD-1), the refusal of `version` with its reason and no Try again. */
export async function runOsUpdate(api: OsUpdateApi, set: (p: OsPhase) => void, errText: (e: unknown) => string, version = ""): Promise<void> {
  set({ kind: "working" });
  try {
    await api.osUpdateInstall();
  } catch (e) {
    const error = errText(e);
    set(isRefusal(error) ? { kind: "refused", version, reason: withoutCode(error) } : { kind: "failed", error });
  }
}
