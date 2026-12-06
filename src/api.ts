// SPDX-License-Identifier: Apache-2.0
// What the Armory asks of BattalionOS. Under the OS every call is an `os_armory_*` frame call (docs/commands.md, "The Armory
// app's calls"): the OS checks that this app holds `armory.manage` and is signed by BattalionOS, then runs the same code as its
// own commands. Folders and files are picked with the OS's pickers (`os_pick_folder` / `os_pick_file`, `files.user`). The OS
// tells this page about progress, changed apps and its own update as `os_armory_*` events.
import { connect, frameTransport, type Transport } from "@battalionos/app-api";
import type { ArmoryProgress, Catalog, FolderRequest, FolderResult, InstalledApp, LocalRepo, NotReady, TrustAsk } from "./types";
import type { OsUpdateInfo } from "./osUpdate";

/** SOURCES-LIVE-1: what the OS says changed in where apps come from (`os_sources_changed`). */
export interface SourcesChange {
  /** `settings`, `local`, `remote`, `updates`. */
  what: string[];
  /** A catalog url, `local:<repo name>` or `os.json`. */
  sources: string[];
  /** Installed apps now offered a newer version. */
  updates: { id: string; installed: string; available: string }[];
}

export interface ArmoryApi {
  listApps(): Promise<InstalledApp[]>;
  catalog(): Promise<Catalog>;
  install(id: string, channel?: string): Promise<void>;
  /** `now` = "Update now" (the app checkpoints at once). A running app that did not get ready in time answers NotReady. */
  update(id: string, now?: boolean): Promise<NotReady | undefined>;
  updateLater(id: string): Promise<void>;
  /** APP-COMPAT-1 "Update x (local build: <repo>)". The first build from a repo under another key answers the trust question
   *  (nothing changed); called again with its `fingerprint`, the repo is trusted from then on. */
  updateLocal?(id: string, source: string, fingerprint?: string): Promise<TrustAsk | NotReady | undefined>;
  /** APP-COMPAT-1 "Back to release": the release the local build replaced, data kept. */
  backToRelease?(id: string): Promise<NotReady | undefined>;
  rollback(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  setChannel(id: string, channel: string): Promise<void>;
  /** "Install from folder…" / "Package file…": no `path` = the OS picker first (a cancelled picker is `{cancelled}`). */
  installFromFolder(req: FolderRequest): Promise<FolderResult>;
  localRepos(): Promise<LocalRepo[]>;
  addLocalRepo(name: string): Promise<void>;
  renameLocalRepo(name: string, newName: string): Promise<void>;
  removeLocalRepo(name: string): Promise<void>;
  /** A folder kept elsewhere (with catalog.json); no `path` = the OS folder picker. */
  linkLocalRepo(name: string, path?: string): Promise<void>;
  osUpdateState(): Promise<OsUpdateInfo>;
  osUpdateCheck(): Promise<OsUpdateInfo>;
  osUpdateSetChannel(channel: string): Promise<OsUpdateInfo>;
  /** The OS stops its apps, runs its installer and starts again; a return means it did not. */
  osUpdateInstall(): Promise<void>;
  /** Open an installed app (the OS opens it as from its icon). */
  open(id: string): Promise<void>;
  onProgress(cb: (p: ArmoryProgress) => void): () => void;
  /** An app was installed, updated, rolled back or removed (by this page, the OS, or an agent). */
  onChanged(cb: () => void): () => void;
  onOsUpdate(cb: (i: OsUpdateInfo) => void): () => void;
  /** SOURCES-LIVE-1: where apps come from changed, however it changed (a local repo or linked folder written, os.json edited, a
   *  remote catalog or an installed app's feed updated): the OS noticed it by itself and tells every app page the same generic
   *  `os_sources_changed` (`{what, sources, updates}`). An OS from before it never says so. */
  onSourcesChanged?(cb: (change: SourcesChange) => void): () => void;
}

export const errText = (e: unknown): string => (typeof e === "string" ? e : e instanceof Error ? e.message : JSON.stringify(e));

/** The host sends `fromCache` as the list of sources served from the cache (an empty list is "none"); the page wants a flag. */
export function normalizeCatalog(c: Catalog): Catalog {
  const f = c.fromCache as unknown;
  return { ...c, fromCache: Array.isArray(f) ? f.length > 0 : Boolean(f) };
}

/** The Armory over `t` (the frame transport under the OS); pickers through `pick`. */
export function armoryOver(t: Transport, pick: { folder(title: string): Promise<string | null>; file(title: string): Promise<string | null> }): ArmoryApi {
  const call = <T,>(cmd: string, args: Record<string, unknown> = {}) => t.send(cmd, args) as Promise<T>;
  const on = (event: string, cb: (m: Record<string, unknown>) => void) => t.listen((m) => void (m.event === event && cb(m)));
  const strip = (m: Record<string, unknown>) => {
    const { bos: _b, event: _e, ...rest } = m;
    return rest;
  };
  return {
    listApps: () => call("os_armory_list"),
    catalog: async () => normalizeCatalog(await call<Catalog>("os_armory_catalog")),
    install: async (app, channel) => void (await call("os_armory_install", { app, ...(channel ? { channel } : {}) })),
    update: async (app, now) => {
      const r = await call<Record<string, unknown> | null>("os_armory_update", { app, now: now ?? false });
      return r && r.notReady ? (r as unknown as NotReady) : undefined;
    },
    updateLater: async (app) => void (await call("os_armory_update_later", { app })),
    updateLocal: async (app, source, fingerprint) => {
      const r = await call<Record<string, unknown> | null>("os_armory_update_local", { app, source, ...(fingerprint ? { fingerprint } : {}) });
      if (r && r.confirm === "trustsSource") return { source: String(r.source), fingerprint: String(r.fingerprint), keeps: (r.keeps as string[]) ?? [], message: String(r.message ?? "") };
      return r && r.notReady ? (r as unknown as NotReady) : undefined;
    },
    backToRelease: async (app) => {
      const r = await call<Record<string, unknown> | null>("os_armory_back_to_release", { app });
      return r && r.notReady ? (r as unknown as NotReady) : undefined;
    },
    rollback: async (app) => void (await call("os_armory_rollback", { app })),
    remove: async (app) => void (await call("os_armory_remove", { app })),
    setChannel: async (app, channel) => void (await call("os_armory_set_channel", { app, channel })),
    installFromFolder: async (req) => {
      const path = req.path ?? (req.file ? await pick.file("Install an app package (.bosapp)") : await pick.folder("Install an app from a folder"));
      if (!path) return { cancelled: true };
      return call<FolderResult>("os_armory_install_from_folder", { path, ...(req.allowUnsigned ? { allowUnsigned: true } : {}), ...(req.replaceCatalog ? { replaceCatalog: true } : {}) });
    },
    localRepos: async () => (await call<{ repos: LocalRepo[] }>("os_armory_local_repos")).repos,
    addLocalRepo: async (name) => void (await call("os_armory_local_repo_add", { name })),
    renameLocalRepo: async (name, newName) => void (await call("os_armory_local_repo_rename", { name, newName })),
    removeLocalRepo: async (name) => void (await call("os_armory_local_repo_remove", { name })),
    linkLocalRepo: async (name, path) => {
      const p = path ?? (await pick.folder("Choose a local repo folder (with catalog.json)"));
      if (p) await call("os_armory_local_repo_link", { name, path: p });
    },
    osUpdateState: () => call("os_armory_os_state"),
    osUpdateCheck: () => call("os_armory_os_check"),
    osUpdateSetChannel: (channel) => call("os_armory_os_set_channel", { channel }),
    osUpdateInstall: async () => void (await call("os_armory_os_install")),
    open: async (app) => void (await call("os_armory_open", { app })),
    onProgress: (cb) => on("os_armory_progress", (m) => cb(strip(m) as unknown as ArmoryProgress)),
    onChanged: (cb) => on("os_armory_changed", () => cb()),
    onOsUpdate: (cb) => on("os_armory_os_update", (m) => cb(strip(m) as unknown as OsUpdateInfo)),
    onSourcesChanged: (cb) => on("os_sources_changed", (m) => cb(strip(m) as unknown as SourcesChange)),
  };
}

/** The Armory of this page: the OS when it runs in an OS frame (installs can take minutes: no time limit), else null. */
export function osArmory(): ArmoryApi | null {
  const w = globalThis as unknown as { window?: Window & typeof globalThis };
  if (!w.window || w.window.parent === w.window) return null;
  const bos = connect({ backend: "os" });
  return armoryOver(frameTransport(w.window.parent, w.window, { idPrefix: "armory" }), { folder: (t) => bos.pickFolder(t), file: (t) => bos.pickFile(t) });
}
