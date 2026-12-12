// SPDX-License-Identifier: Apache-2.0
// ARMORY-PC-1: "Your PC", the phone's paired PC as an Armory source. The words and the pure pieces of the tab (YourPc.tsx), ported
// from the OS shell's built-in panel (PCREPO-4/5/6, DEV-INSTALL-1, PUSH-1: yourPc.ts, pairLink.ts, phoneNotices.ts), so the tab
// reads the same in the app as it did in the OS.
import type { ArmoryRoute, Catalog, NoticesState, PcListing } from "./types";

export const PC_OFFLINE = "Your PC is offline";
export const PC_INTRO = "Apps from your own PC (its My apps), sent straight to this phone over your Wi-Fi or Tailscale. Only apps signed by your PC are shown (with Developer installs on, also the test apps of its local repos), and every install is checked before it runs.";
export const PC_HOW = "On the PC: Settings > Your phone > Pair a phone. Paste the text under its QR code here.";
/** Where the phone can scan (an Android OS). */
export const PC_HOW_SCAN = "On the PC: Settings > Your phone > Pair a phone. Scan its QR code (here or with the camera app), or paste the text under it.";
export const DEFAULT_DEVICE_NAME = "My phone";

/** A pasted text that can be a pairing code (the OS checks it fully). */
export const looksLikePair = (t: string): boolean => t.trim().startsWith("battalion://pair?");

/** The longest pairing text the tab takes (the OS's own limit). */
export const MAX_PAIR_TEXT = 4096;
export const NOT_A_PAIR_CODE = "This is not a BattalionOS pairing code. On the PC: Settings > Your phone > Pair a phone, then scan its QR code.";

export type PairOffer = { kind: "confirm"; text: string; name: string } | { kind: "refused"; error: string } | { kind: "none" };

/** Check `text` (untrusted: a deep link or a scan) with the OS's `check` and turn it into the confirm, or the refusal. Never pairs. */
export async function offerOf(text: string | null | undefined, check: (payload: string) => Promise<{ name: string }>): Promise<PairOffer> {
  if (text == null || text.trim() === "") return { kind: "none" };
  const t = text.trim();
  if (t.length > MAX_PAIR_TEXT || !looksLikePair(t)) return { kind: "refused", error: NOT_A_PAIR_CODE };
  try {
    const { name } = await check(t);
    return { kind: "confirm", text: t, name: name || "your PC" };
  } catch (e) {
    return { kind: "refused", error: `This pairing code was refused: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export const pairConfirmText = (name: string): string => `Pair with ${name}? This phone gets the apps in ${name}'s My apps.`;

const time = (ms: number): string => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** The status line under the PC's name. */
export function pcStatusText(p: PcListing): string {
  if (p.unpaired) return "This phone is no longer paired. Pair it again from the PC.";
  const seen = p.lastSeenMs ? `, last seen ${time(p.lastSeenMs)}` : "";
  if (p.online && !p.stale) return `Online${seen}`;
  if (!p.online && (p.stale || p.lastSeenMs || p.error)) return `${PC_OFFLINE}${seen}`;
  return "Not checked yet";
}

/** The PC is away: shown with the last list it sent. */
export const pcOffline = (p: PcListing): boolean => !p.online && !p.unpaired && (!!p.stale || !!p.error);

/** The live status from the catalog read wins over the one read before it. */
export const liveStatus = (c: Catalog | null | undefined, p: PcListing): PcListing => c?.pc?.find((x) => x.id === p.id) ?? p;

/** The ids of the apps the catalog lists from this PC (its My apps, and with Developer installs on its local repos' test apps). */
export const pcAppIds = (c: Catalog | null | undefined, source: string): string[] => (c?.apps ?? []).filter((a) => a.source === source).map((a) => a.id);

/** The confirm before a new app from the PC is installed (a new app always asks). A test app from one of the PC's local repos is
 *  signed by its own key: the confirm names that key's fingerprint, trusted for this app only once the person says yes. */
export const pcInstallText = (app: string, version: string | null | undefined, pc: string, testKey?: string | null): string =>
  testKey
    ? `Install the test app ${app}${version ? ` ${version}` : ""} from ${pc}'s local repo? It is signed by its own publisher key, fingerprint ${testKey}. Check it matches the key on your PC: once you install, this app trusts that key for its updates, and every install is still checked before it runs.`
    : `Install ${app}${version ? ` ${version}` : ""} from ${pc}? It is signed by ${pc}'s key and checked before it runs.`;

export const DEV_INSTALLS_LABEL = "Developer installs";
export const DEV_INSTALLS_HINT =
  "Lets this phone install test apps from your PC's local repos, before they are released. They are signed by their own keys, not your PC's: only turn this on for apps you build or trust. You confirm each app's key before its first install. Turning it off hides them again; installed apps stay.";

/** The line under "Check every minute". */
export function noticesText(s: NoticesState): string {
  const how = s.fast ? `BattalionOS checks your PC every ${s.fastSeconds} seconds and keeps a small notice in the status bar.` : `BattalionOS checks your PC for notices about every ${s.minutes} minutes, even while it is closed.`;
  return s.permitted ? how : `${how} Notifications are off for BattalionOS: allow them to see these.`;
}

/** What the Armory does with what the OS handed it: the tab to show, the app page to open, a pairing text to check, a package to
 *  install. Pure: App.tsx applies it. Later routes win (the last tap is what the person wants to see). */
export interface RouteEffect {
  tab?: "pc" | "installed";
  page?: string | null;
  pair?: string;
  pkg?: { path: string; name: string } | { error: string };
}
export function routeEffect(routes: readonly ArmoryRoute[]): RouteEffect {
  const out: RouteEffect = {};
  for (const r of routes) {
    if (r.kind === "pc") Object.assign(out, { tab: "pc", page: null });
    else if (r.kind === "pair") Object.assign(out, { tab: "pc", page: null, pair: r.text });
    else if (r.kind === "pcApp") Object.assign(out, { tab: "pc", page: r.app });
    else if (r.kind === "package") Object.assign(out, { tab: "installed", page: null, pkg: { path: r.path, name: r.name } });
    else if (r.kind === "packageError") Object.assign(out, { tab: "installed", page: null, pkg: { error: r.error } });
  }
  return out;
}
