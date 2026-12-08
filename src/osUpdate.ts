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

export type OsPhase = { kind: "idle" } | { kind: "working" } | { kind: "failed"; error: string };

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

/** Run the update. The host ends this process when it works, so a return means it did not: the text, with Try again. */
export async function runOsUpdate(api: OsUpdateApi, set: (p: OsPhase) => void, errText: (e: unknown) => string): Promise<void> {
  set({ kind: "working" });
  try {
    await api.osUpdateInstall();
  } catch (e) {
    set({ kind: "failed", error: errText(e) });
  }
}
