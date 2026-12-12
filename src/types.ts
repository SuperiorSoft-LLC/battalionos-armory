// SPDX-License-Identifier: Apache-2.0
// The shapes the OS answers (docs/commands.md: os_list_apps, os_catalog, os_install_from_folder, ...), as the Armory reads them.
export type AppStateName = "absent" | "downloading" | "verifying" | "installed" | "initialising" | "stopped" | "starting" | "running" | "stopping" | "updating" | "failed" | "removing";
export type Signing = "trusted" | "ownKey" | "unsigned";
export interface InstalledApp {
  id: string;
  version: string;
  state: AppStateName;
  channel: string;
  name?: string | null;
  /** A data URL of the manifest icon. */
  icon?: string | null;
  /** The newer version the last feed read offered. */
  available?: string | null;
  /** The version a rollback goes back to. */
  previous?: string | null;
  badge?: string | null;
  /** "Later" was chosen for this version; it applies by itself at the next start or idle moment. */
  pendingUpdate?: string | null;
  /** The channels the app's catalog entry lists (empty when unknown). */
  channels?: string[];
  /** The version the app's channel offers; null when the channel has no build yet. */
  channelVersion?: string | null;
  /** Installed from a folder on this machine ("Local"). */
  local?: { path: string; signing: Signing } | null;
  /** A personal app (an agent built it for this person; private, never published). */
  personal?: { agent: string; repo: string } | null;
  /** The app holds `armory.manage` (this Armory). */
  manager?: boolean;
  /** ARMORY-PC-1: this Armory also holds `armory.pc` here (an OS with bos.armory 1.1): it serves Your PC. */
  armoryPc?: boolean;
  /** APP-COMPAT-1: the installed version judged against this OS (`legacy`: it declares nothing). */
  compat?: Compat | null;
  /** APP-COMPAT-1: a newer version is offered that this OS cannot run ("Needs bos.net 2.0.0"); `available` is then null. */
  needs?: string | null;
  /** APP-COMPAT-1: where the installed version came from. */
  origin?: Origin | null;
  /** OS-CLI-ONLY-1: the installed version ships tools only (no window, no process): nothing to open. An older OS sends none. */
  toolOnly?: boolean;
  /** UPDATE-CHANNELS-2: the offered build this device refused (its signature, hash or key); shown instead of an Update. */
  refused?: { version: string; reason: string } | null;
}
/** ARMORY-TOOLONLY-1: a tool on the BattalionOS Path (`tools.list`, bos.tools): `cli` a command, `mcp` an MCP server. */
export interface InstalledTool { name: string; kind: "cli" | "mcp"; app?: string }
/** APP-COMPAT-1: an app (or an offered version) judged against this OS. */
export interface Compat { status: "ok" | "legacy" | "needs"; needs?: string[] }
export interface Origin { kind: "catalog" | "local" | "pc" | "file"; source: string; version: string; integrity?: string | null; fingerprint?: string | null }
/** APP-COMPAT-1: a newer build a linked local repo offers for an installed app. */
export interface LocalBuild { source: string; fromLocalRepo: boolean; channel: string; version?: string | null; newer: boolean; sameKey: boolean; fingerprint?: string | null; unavailable?: string | null; compat?: Compat | null; trusted: boolean }
/** APP-COMPAT-1: the one-time question before the first build from a local repo signed by another key. */
export interface TrustAsk { source: string; fingerprint: string; keeps: string[]; message: string }
export interface OriginInfo { origin?: Origin | null; release?: { source: string; version?: string | null; fingerprint?: string | null } | null }
export type FolderResult =
  | { ok: true; id: string; version: string; from?: string | null; signing: Signing }
  | { cancelled: true }
  | { confirm: "unsigned" | "replacesCatalog"; message: string; path: string };
export interface FolderRequest { path?: string; file?: boolean; allowUnsigned?: boolean; replaceCatalog?: boolean }
export interface NotReady { notReady: true; version: string; reason: string; etaMs?: number | null }
export interface CatalogEntry {
  id: string;
  source: string;
  compatible: boolean;
  name?: string | null;
  publisher?: string | null;
  summary?: string | null;
  icon?: string | null;
  version?: string | null;
  unavailable?: string | null;
  fromLocalRepo?: boolean;
  label?: string | null;
  /** PCREPO-4: offered by a paired PC ("Your PC"). */
  fromPc?: boolean;
  /** DEV-INSTALL-1: a test app from one of that PC's local repos: the fingerprint of its own publisher key. */
  testKey?: string | null;
  // ARMORY-UI-1: what the store page shows when the OS passes it on. All optional: an OS that sends only the fields above still
  // draws every page (rows fall back to the source, the detail page leaves out what it does not know).
  /** The store row it sits in ("Productivity", "Developer", ...). */
  category?: string | null;
  /** A longer text than `summary` for the detail page. */
  description?: string | null;
  /** Screenshot urls (https or data urls). */
  screenshots?: string[] | null;
  /** The permissions the catalog lists (`files.read`, ...). */
  permissions?: string[] | null;
  license?: string | null;
  homepage?: string | null;
  /** The channel names the catalog lists. */
  channels?: string[] | null;
  /** The offered package's size in bytes. */
  size?: number | null;
  /** The offered version's release notes. */
  notes?: string | null;
  /** BOS-CATALOG-TOOLS-1: the offered version ships tools only; null when the feed does not say (an older OS sends none). */
  toolOnly?: boolean | null;
  /** BOS-CATALOG-TOOLS-1: the tools the offered version puts on the BattalionOS Path; null like `toolOnly`. */
  cli?: Pick<InstalledTool, "name" | "kind">[] | null;
  /** APP-COMPAT-1: the offered version judged against this OS (null when its feed cannot be read; an older OS sends none). */
  compat?: Compat | null;
  // ARMORY-SEARCH-1: read when the OS passes them on; the OS catalog schema (CatalogApp) has no such fields yet, so today none come.
  /** Words the app is found by ("website", "cms"). */
  keywords?: string[] | null;
  /** Tags the catalog lists; searched like keywords. */
  tags?: string[] | null;
  /** A link to the app's documentation (https). */
  docs?: string | null;
}
export interface LocalRepo { name: string; path: string; registered: boolean; linked?: boolean }
export interface Catalog {
  apps: CatalogEntry[];
  rejected: unknown[];
  sourceErrors: string[];
  fromCache: boolean;
  /** APP-COMPAT-1 (an older OS sends none): each installed app's newer local builds, its origin and release, the OS's APIs. */
  localBuilds?: Record<string, LocalBuild[]>;
  origins?: Record<string, OriginInfo>;
  os?: { version: string; apis: { api: string; version: string; oldest: string }[] };
  /** PCREPO-4: each paired PC as the catalog read just saw it (the live status). */
  pc?: PcListing[];
}
/** ARMORY-PC-1: one paired PC as the OS last saw it (`os_armory_pc_sources`, and the catalog's `pc`). */
export interface PcListing {
  id: string;
  name: string;
  /** The catalog source of its apps (`pc:<id>`). */
  source: string;
  online: boolean;
  /** The PC said this phone is no longer paired. */
  unpaired: boolean;
  lastSeenMs?: number | null;
  error?: string | null;
  /** The list shown is the last saved one. */
  stale?: boolean;
}
export interface PcSourcesInfo {
  sources: PcListing[];
  autoUpdate: boolean;
  /** How often the OS asks each PC while it is open (pcRepo.pollMinutes). */
  pollMinutes: number;
  /** "Developer installs" on this device (an older OS leaves it out: off). */
  developerInstalls?: boolean;
}
/** ARMORY-PC-1: notices from the PC while BattalionOS is closed (an Android OS; PUSH-1). */
export interface NoticesState {
  /** "Check every minute" is on. */
  fast: boolean;
  /** The phone lets BattalionOS show notices. */
  permitted: boolean;
  minutes: number;
  fastSeconds: number;
}
/** ARMORY-PC-1: what the OS hands this Armory (a deep link, a scan from the camera, a package file, a tapped PC notice, "Connect
 *  to PC"), taken with `os_armory_route_take`. */
export type ArmoryRoute =
  | { kind: "pc" }
  | { kind: "pair"; text: string }
  | { kind: "pcApp"; app: string }
  | { kind: "package"; path: string; name: string }
  | { kind: "packageError"; error: string };
export type ArmoryOp = "install" | "update" | "rollback" | "remove";
/** `os_armory_progress`: bytes, total and percent only while the stage is `download`. */
export interface ArmoryProgress { id: string; op: ArmoryOp; stage: string; bytes?: number | null; total?: number | null; percent?: number | null; reason?: string | null; etaMs?: number | null }
