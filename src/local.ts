// SPDX-License-Identifier: Apache-2.0
// An Armory in memory, for `pnpm dev` in a plain browser and for the tests: a small catalog, installs that take a moment and
// report progress, the BattalionOS row. Nothing here touches a disk or a network.
import type { ArmoryApi, PcApi } from "./api";
import type { OsUpdateInfo } from "./osUpdate";
import type { ArmoryProgress, ArmoryRoute, Catalog, CatalogEntry, InstalledApp, InstalledTool, LocalRepo, NoticesState, PcListing } from "./types";

export interface LocalOptions {
  catalog?: Catalog;
  installed?: InstalledApp[];
  /** ARMORY-TOOLONLY-1: the tools of the apps, listed while their app is installed. */
  tools?: InstalledTool[];
  os?: OsUpdateInfo;
  /** ms per progress step (0 in tests). */
  stepMs?: number;
  /** ARMORY-PC-1: a PC this phone can pair with (the OS serves Your PC: the Armory is marked `armoryPc`). */
  pc?: PcFixture;
}

/** ARMORY-PC-1: a PC to pair with in memory: its name, the pairing code it shows, its My apps (signed by the PC) and the test apps
 *  of its local repos (shown with Developer installs on, each with its own key's fingerprint). */
export interface PcFixture {
  name: string;
  code: string;
  apps: CatalogEntry[];
  testApps?: CatalogEntry[];
  /** The device has the Android pieces: a scanner (it reads `code`), PC notices and the package picker. */
  android?: boolean;
}

/** ARMORY-PC-1: the in-memory Armory's extra handles for the tests and the dev harness: hand it a route (as the OS would), publish a
 *  newer build on the PC. */
export interface LocalHandles {
  route(r: ArmoryRoute): void;
  publishOnPc(id: string, version: string): void;
}

const PC_SOURCE = "pc:desk";
/** ARMORY-PC-1: the owner's Dev local repo on the PC, as the phone sees it through the paired PC (test apps, own keys). */
export const DEV_REPO_APPS: CatalogEntry[] = [
  ["battalion-blog", "Blog", "0.4.1"],
  ["calendar", "Calendar", "0.3.0"],
  ["writer", "Writer", "0.1.1"],
  ["files", "Files", "0.2.0"],
  ["armory", "Armory", "1.2.0"],
  ["services", "Services", "0.4.1"],
].map(([id, name, version], i) => ({ id: id!, name, version, source: PC_SOURCE, fromPc: true, compatible: true, publisher: "SuperiorSoft LLC", summary: `${name} from the Dev local repo`, testKey: `RWQ${(1000 + i * 137).toString(16).toUpperCase()}…DEV` }));
export const DESK_PC: PcFixture = {
  name: "Desk PC",
  code: "battalion://pair?v=2&n=Desk%20PC&c=123456",
  apps: [{ id: "desk-notes", name: "Desk Notes", version: "1.0.0", source: PC_SOURCE, fromPc: true, compatible: true, publisher: "You", summary: "Notes shared from your PC" }],
  testApps: DEV_REPO_APPS,
  android: true,
};

const sample: Catalog = {
  apps: [
    { id: "files", source: "local", compatible: true, name: "Files", publisher: "SuperiorSoft LLC", summary: "Browse and edit your files", version: "0.2.0" },
    { id: "notes", source: "local", compatible: true, name: "Notes", publisher: "Example", summary: "Plain notes", version: "1.0.0" },
  ],
  rejected: [],
  sourceErrors: [],
  fromCache: false,
};

// ARMORY-UI-1: the store page needs more than two apps to show its rows, so `pnpm dev` draws this made-up catalog: categories,
// three kinds of source (a GitHub catalog, a local repo with no channels, a paired PC), pictures, permissions, sizes and notes.
const tile = (letter: string, hue: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 75% 58%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 70% 42%)"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><text x="32" y="42" font-family="Segoe UI,sans-serif" font-size="28" font-weight="700" fill="white" text-anchor="middle">${letter}</text></svg>`)}`;
const shot = (hue: number, title: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200"><rect width="320" height="200" fill="hsl(${hue} 30% 14%)"/><rect width="320" height="26" fill="hsl(${hue} 30% 20%)"/><rect x="10" y="38" width="80" height="150" rx="6" fill="hsl(${hue} 30% 20%)"/><rect x="102" y="38" width="208" height="20" rx="4" fill="hsl(${hue} 60% 55%)"/><rect x="102" y="68" width="180" height="10" rx="3" fill="hsl(${hue} 20% 40%)"/><rect x="102" y="86" width="196" height="10" rx="3" fill="hsl(${hue} 20% 40%)"/><rect x="102" y="104" width="150" height="10" rx="3" fill="hsl(${hue} 20% 40%)"/><text x="12" y="18" font-family="Segoe UI,sans-serif" font-size="12" fill="white">${title}</text></svg>`)}`;
const GH = "https://raw.githubusercontent.com/example/demo-apps/main/catalog.json";
const demo = (id: string, name: string, hue: number, category: string, summary: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({
  id, name, summary, category, source: GH, compatible: true, publisher: "Demo Publisher", icon: tile(name[0]!, hue), version: "1.0.0", permissions: ["window"], size: 2_400_000, license: "MPL-2.0", channels: ["stable"], ...more,
});
export const DEMO_CATALOG: Catalog = {
  apps: [
    demo("demo-notes", "Notebook", 210, "Productivity", "Fast notes with folders and search", { description: "Write notes, file them in folders and find any of them in a keystroke. Everything stays on this device.", permissions: ["files.read", "files.write"], notes: "Folders can be renamed.\nSearch is faster on big notebooks.", screenshots: [shot(210, "All notes"), shot(250, "A folder"), shot(170, "Search")] }),
    demo("demo-tasks", "Checklist", 140, "Productivity", "Daily to-dos that carry over", { version: "2.3.1" }),
    demo("demo-cal", "Planner", 0, "Productivity", "Your week at a glance", { permissions: ["notifications", "window"] }),
    demo("demo-term", "Shell Box", 260, "Developer", "A terminal for this device", { permissions: ["process.spawn", "window"], size: 8_900_000 }),
    demo("demo-git", "Branches", 20, "Developer", "See your repos and their branches", { permissions: ["files.read", "process.spawn"] }),
    demo("demo-api", "Request Lab", 300, "Developer", "Try HTTP APIs and keep the requests", { permissions: ["network"] }),
    demo("demo-host", "Site Host", 180, "Services", "Put a site on a server you own", { permissions: ["network", "login.window"] }),
    demo("demo-music", "Tuner", 330, "Media", "Play the music on this device", { permissions: ["files.read"], size: 14_000_000 }),
    demo("demo-photos", "Gallery", 45, "Media", "Your photos, by day", { compatible: false }),
    demo("demo-lab", "Sketch Pad", 100, "Developer", "An app an agent built on this machine", { source: "local:Experiments", fromLocalRepo: true, label: "Local, built on this machine", publisher: "You", channels: null, license: null }),
    demo("demo-pc", "Desk Tools", 230, "Services", "Shared from your desktop PC", { source: "pc:Desk", fromPc: true, publisher: "SuperiorSoft LLC" }),
  ],
  rejected: [],
  sourceErrors: [],
  fromCache: false,
};

export function localArmory(o: LocalOptions = {}): ArmoryApi & { calls: string[] } & LocalHandles {
  const calls: string[] = [];
  const base = o.catalog ?? sample;
  let installed: InstalledApp[] = (o.installed ?? [{ id: "armory", version: "1.0.0", state: "installed", channel: "stable", name: "Armory", manager: true, channels: ["stable"] }]).map((a) => (a.manager && o.pc ? { ...a, armoryPc: true } : a));
  // ARMORY-PC-1: the paired PC and what it offers. The catalog lists its apps only while it is paired (its test apps only with
  // Developer installs on); an installed app from it gets `available` when the PC has a newer build.
  const fx = o.pc;
  let paired: PcListing | null = null;
  let devInstalls = false;
  const pcApps = new Map<string, CatalogEntry>([...(fx?.apps ?? []), ...(fx?.testApps ?? [])].map((e) => [e.id, { ...e }]));
  const pcOffer = (): CatalogEntry[] => (paired ? [...pcApps.values()].filter((e) => !e.testKey || devInstalls) : []);
  const catalogNow = (): Catalog => {
    const offer = pcOffer();
    const ids = new Set(offer.map((e) => e.id));
    return { ...base, apps: [...base.apps.filter((e) => !ids.has(e.id)), ...offer], ...(fx ? { pc: paired ? [paired] : [] } : {}) };
  };
  const routes: ArmoryRoute[] = [];
  const routeSubs = new Set<() => void>();
  let notices: NoticesState = { fast: false, permitted: false, minutes: 15, fastSeconds: 60 };
  const noticeSubs = new Set<(s: NoticesState) => void>();
  let os: OsUpdateInfo = o.os ?? { current: "0.8.18", available: null, installing: false, busy: [], running: [], channel: "stable", channels: ["stable", "prerelease"] };
  let repos: LocalRepo[] = [];
  const progress = new Set<(p: ArmoryProgress) => void>();
  const changed = new Set<() => void>();
  const osSubs = new Set<(i: OsUpdateInfo) => void>();
  const wait = () => new Promise((r) => setTimeout(r, o.stepMs ?? 300));
  const steps = async (id: string, op: ArmoryProgress["op"], names: string[]) => {
    for (const stage of names) {
      for (const f of progress) f({ id, op, stage, ...(stage === "download" ? { bytes: 1, total: 2, percent: 50 } : {}) });
      await wait();
    }
  };
  const tell = () => changed.forEach((f) => f());
  const find = (id: string) => installed.find((a) => a.id === id);
  return {
    calls,
    listApps: async () => (calls.push("list"), installed.map((a) => ({ ...a }))),
    tools: async () => (o.tools ?? []).filter((t) => installed.some((a) => a.id === t.app)),
    catalog: async () => (calls.push("catalog"), catalogNow()),
    install: async (id) => {
      calls.push(`install ${id}`);
      const e = catalogNow().apps.find((a) => a.id === id);
      if (!e) throw new Error(`app '${id}' is not in any catalog`);
      await steps(id, "install", ["download", "verify", "unpack", "place"]);
      installed = [...installed.filter((a) => a.id !== id), { id, version: e.version ?? "1.0.0", state: "installed", channel: "stable", name: e.name ?? id, ...(e.fromPc ? { origin: { kind: "pc" as const, source: e.source, version: e.version ?? "1.0.0", fingerprint: e.testKey ?? null } } : {}) }];
      tell();
    },
    update: async (id) => {
      calls.push(`update ${id}`);
      await steps(id, "update", ["download", "verify", "switch"]);
      installed = installed.map((a) => (a.id === id && a.available ? { ...a, previous: a.version, version: a.available, available: null } : a));
      tell();
      return undefined;
    },
    updateLater: async (id) => void calls.push(`later ${id}`),
    rollback: async (id) => {
      calls.push(`rollback ${id}`);
      installed = installed.map((a) => (a.id === id && a.previous ? { ...a, version: a.previous, previous: null } : a));
      tell();
    },
    remove: async (id) => {
      calls.push(`remove ${id}`);
      if (!find(id)) throw new Error(`app '${id}' is not installed`);
      installed = installed.filter((a) => a.id !== id);
      tell();
    },
    setChannel: async (id, channel) => {
      calls.push(`channel ${id} ${channel}`);
      installed = installed.map((a) => (a.id === id ? { ...a, channel } : a));
    },
    installFromFolder: async (req) => {
      calls.push(`folder ${req.path ?? (req.file ? "<file picker>" : "<folder picker>")}`);
      if (!req.path) return { cancelled: true };
      if (!req.allowUnsigned) return { confirm: "unsigned", message: "unsigned local app: install it only if you built it", path: req.path };
      installed = [...installed, { id: "local-app", version: "0.1.0", state: "installed", channel: "local", local: { path: req.path, signing: "unsigned" } }];
      tell();
      return { ok: true, id: "local-app", version: "0.1.0", signing: "unsigned" };
    },
    localRepos: async () => repos,
    addLocalRepo: async (name) => void (repos = [...repos, { name, path: `local-repos/${name}`, registered: false }]),
    renameLocalRepo: async (name, newName) => void (repos = repos.map((r) => (r.name === name ? { ...r, name: newName } : r))),
    removeLocalRepo: async (name) => void (repos = repos.filter((r) => r.name !== name)),
    linkLocalRepo: async (name, path) => void (repos = [...repos, { name, path: path ?? "picked", registered: false, linked: true }]),
    osUpdateState: async () => os,
    osUpdateCheck: async () => (calls.push("os check"), os),
    osUpdateSetChannel: async (channel) => {
      calls.push(`os channel ${channel}`);
      os = { ...os, channel };
      osSubs.forEach((f) => f(os));
      return os;
    },
    osUpdateInstall: async () => {
      calls.push("os install");
      throw new Error("a plain browser cannot update BattalionOS");
    },
    open: async (id) => void calls.push(`open ${id}`),
    onProgress: (cb) => (progress.add(cb), () => void progress.delete(cb)),
    onChanged: (cb) => (changed.add(cb), () => void changed.delete(cb)),
    onOsUpdate: (cb) => (osSubs.add(cb), () => void osSubs.delete(cb)),
    pc: fx ? pcApi() : undefined,
    route: (r) => {
      routes.push(r);
      routeSubs.forEach((f) => f());
    },
    publishOnPc: (id, version) => {
      const e = pcApps.get(id);
      if (!e) throw new Error(`the PC has no app '${id}'`);
      pcApps.set(id, { ...e, version });
      installed = installed.map((a) => (a.id === id && a.origin?.kind === "pc" ? { ...a, available: version } : a));
      tell();
    },
  };

  function pcApi(): PcApi {
    const f = fx!;
    const isCode = (t: string) => t.trim() === f.code;
    return {
      sources: async () => (calls.push("pc sources"), { sources: paired ? [paired] : [], autoUpdate: false, pollMinutes: 15, developerInstalls: devInstalls }),
      check: async (payload) => {
        calls.push("pc check");
        if (!isCode(payload)) throw new Error("the pairing code is not valid or has expired");
        return { name: f.name };
      },
      pair: async (payload, deviceName) => {
        calls.push(`pc pair ${deviceName}`);
        if (!isCode(payload)) throw new Error("the pairing code is not valid or has expired");
        paired = { id: "desk", name: f.name, source: PC_SOURCE, online: true, unpaired: false, lastSeenMs: null };
      },
      unpair: async (id) => {
        calls.push(`pc unpair ${id}`);
        paired = null;
      },
      autoUpdate: async () => void calls.push("pc auto update"),
      developerInstalls: async (on) => {
        if (on !== undefined) {
          calls.push(`pc developer installs ${on}`);
          devInstalls = on;
        }
        return devInstalls;
      },
      device: async () => ({ scan: !!f.android, notices: !!f.android, pick: !!f.android }),
      takeRoutes: async () => routes.splice(0),
      onRoute: (cb) => (routeSubs.add(cb), () => void routeSubs.delete(cb)),
      scan: async () => {
        calls.push("pc scan");
        if (!f.android) throw new Error("this device has no code scanner [unavailable]");
        return f.code;
      },
      notices: async () => (f.android ? notices : null),
      noticesFast: async (on) => {
        notices = { ...notices, fast: on };
        noticeSubs.forEach((s) => s(notices));
      },
      noticesPermission: async () => {
        notices = { ...notices, permitted: true };
        noticeSubs.forEach((s) => s(notices));
      },
      onNotices: (cb) => (noticeSubs.add(cb), () => void noticeSubs.delete(cb)),
      pickPackage: async () => {
        calls.push("pc pick package");
        routes.push({ kind: "package", path: "content://downloads/hello.bosapp", name: "hello.bosapp" });
        routeSubs.forEach((s) => s());
      },
    };
  }
}
