// SPDX-License-Identifier: Apache-2.0
// The "My apps" tab: the personal apps an agent made for this person (ported from the OS shell's personal.ts, PERSONAL-APPS-1).
import type { InstalledApp } from "./types";

/** The personal apps of the installed list, in the "My apps" tab. */
export function personalIds(installed: InstalledApp[]): string[] {
  return installed.filter((a) => a.personal).map((a) => a.id);
}

/** "Share to Armory…" is not built yet: the way to share is the catalog's CONTRIBUTING. Nothing is published from here. */
export const SHARE_URL = "https://github.com/SuperiorSoft-LLC/battalionOS-apps/blob/main/CONTRIBUTING.md";
export const SHARE_TEXT = "Sharing a personal app in the Armory catalog is not built into BattalionOS yet, and nothing is published from here. To offer it to others, follow CONTRIBUTING.md of the BattalionOS apps catalog:";
