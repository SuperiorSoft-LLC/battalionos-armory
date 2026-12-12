// SPDX-License-Identifier: Apache-2.0
// The Armory: Browse (a store: search, source filter, a featured banner and rows of app cards, ARMORY-UI-1), Installed (a compact
// manage list), My apps and Local repos, an app page with Install, Update, Roll back and Remove (real progress, the error text and
// Retry), the BattalionOS row with its channel, and an offline notice. Ported from the OS shell's Armory panel (BOS-10 ..
// BOS-ARMORY-APP-1); it fills the Armory's own standard app window. An install that succeeds puts the icon on the desktop by
// itself; the page then offers Open. Browse and the app page have phone siblings (*.phone.tsx), picked by layout.ts alone.
import { Boxes, CloudOff, FileUp } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Chip, ConfirmBlock, EmptyState, Input, RefusalBanner, Tabs, TabsContent, TabsList, TabsTrigger } from "../vendor/kit";
import { AppIcon } from "./AppIcon";
import type { LocalRepo, NoticesState } from "./types";
import type { PcApi } from "./api";
import { YourPc } from "./YourPc";
import { pcInstallText, type RouteEffect } from "./pcLink";
import { personalIds, SHARE_TEXT, SHARE_URL } from "./personal";
import { confirmText, isRefusal, lastCheckedText, osRowActions, withoutCode, OS_ROW, type OsPhase, type OsUpdateInfo } from "./osUpdate";
import { appView, availableOf, desktopIds, iconOf, isToolOnly, labelOf, offline, pendingOf, progressOf, type Model } from "./store";
import type { BrowseFilter } from "./catalogView";
import { Browse } from "./Browse";
import { BrowsePhone } from "./Browse.phone";
import { AppDetail } from "./AppDetail";
import { AppDetailPhone } from "./AppDetail.phone";
import { useLayout } from "./layout";
import { ChannelPicker, OpError, Progress, StateChip, useFolderInstall, VERB, WrapRow, type ArmoryActions, type FolderActions } from "./parts";
import { plainUpdateShown } from "./compat";
import { LocalUpdateButton, NeedsChip, TrustConfirm } from "./compatParts";

// Moved to parts.tsx by ARMORY-UI-1; still exported from here for whoever imported them from the Armory.
export { ChannelPicker, type ArmoryActions, type FolderActions };

/** ARMORY-LOCAL-2: the "Install from folder…" bar (a folder, or a .bosapp package file). */
function InstallFromFolder({ f, m }: { f: FolderActions; m: Model }) {
  const { run, view, busy } = useFolderInstall(f, m);
  // ARMORY-PC-1: a package the OS handed over (opened with BattalionOS, shared, or picked on the phone) installs at once, through
  // the same checks and confirms as a picked one.
  const [handed, setHanded] = useState<string | null>(null);
  useEffect(() => {
    const p = f.incoming;
    if (!p) return;
    if ("error" in p) setHanded(p.error);
    else {
      setHanded(null);
      run({ path: p.path });
    }
  }, [f.incoming?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (f.pick)
    return (
      <div className="flex flex-col gap-2" data-install-from-file>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => f.pick!()}>
            <FileUp /> Install from file…
          </Button>
          <span className="min-w-0 text-xs text-muted-foreground">An app package (.bosapp) on this phone.</span>
        </div>
        {handed && <RefusalBanner text={`Not installed: ${handed}`} onDismiss={() => setHanded(null)} />}
        {view}
      </div>
    );
  return (
    <div className="flex flex-col gap-2" data-install-from-folder>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run({})}>
          Install from folder…
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => run({ file: true })}>
          Package file…
        </Button>
        <span className="text-xs text-muted-foreground">An app you built: its folder, its dist folder, or the .bosapp.</span>
      </div>
      {handed && <RefusalBanner text={`Not installed: ${handed}`} onDismiss={() => setHanded(null)} />}
      {view}
    </div>
  );
}

/** What the BattalionOS row needs: what the OS knows, how the last action went, and the two things it can do. */
export interface OsRowProps {
  info: OsUpdateInfo | null;
  phase: OsPhase;
  /** ARMORY-OSUPD-1: "The BattalionOS X update was refused: <reason>" while it stands (no Try again), else null. */
  refused?: string | null;
  install(): void;
  dismiss(): void;
  /** BOS-NIGHTLY-CHANNEL-1: pick the OS's update channel (the app pages' channel picker). */
  setChannel?(channel: string): void;
  /** UPDATE-CHANNELS-2: "Check now": read the OS's feeds again (desktop and phone alike). */
  check?(): void;
}

/** BOS-30: BattalionOS itself in Installed. Not an app: its version, "Update to X" (confirmed in words), progress, a plain error with
 *  Dismiss while the one button reads "Try again". No Open, no Remove. ARMORY-OSROW-1: the button alone says an update is there (no
 *  second "Update X" chip). */
function OsRow({ m, os }: { m: Model; os: OsRowProps }) {
  const [confirm, setConfirm] = useState(false);
  if (!os.info) return null;
  const info = os.info;
  const working = os.phase.kind === "working" || info.installing;
  const actions = osRowActions(info, os.phase);
  return (
    <div className="flex flex-col gap-1" data-installed={OS_ROW}>
      <WrapRow
        title="BattalionOS"
        subtitle={`version ${info.current}`}
        icon={<Boxes className="size-5" />}
        trailing={
          <span className="flex flex-wrap items-center gap-1">
            {working && <Chip tone="blue">{progressOf(m, OS_ROW)?.text ?? "Updating…"}</Chip>}
            {info.checking && !working && <Chip tone="blue">Checking…</Chip>}
            {!info.available && !working && !info.checking && <Chip tone="green">Up to date</Chip>}
            {os.check && !working && (
              <Button size="xs" variant="ghost" disabled={info.checking} onClick={() => os.check!()} aria-label="Check for BattalionOS updates now">
                Check now
              </Button>
            )}
            {actions.map((label) => (
              <Button key={label} size="xs" onClick={() => setConfirm(true)} aria-label={label}>
                {label}
              </Button>
            ))}
          </span>
        }
      />
      {confirm && !working && (
        <div role="alertdialog" aria-label="Update BattalionOS" className="flex flex-col gap-2 rounded-lg border bg-card p-3">
          <p className="text-sm">{confirmText(info)}</p>
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                setConfirm(false);
                os.install();
              }}
            >
              Update and restart
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {os.setChannel && (info.channels ?? []).length > 1 && <ChannelPicker id={OS_ROW} channels={info.channels!} channel={info.channel ?? "stable"} note={null} disabled={working} onPick={(c) => os.setChannel!(c)} />}
      {working && <Progress m={m} id={OS_ROW} fallback="Updating" />}
      {os.refused && !working && <RefusalBanner text={os.refused} onDismiss={os.dismiss} />}
      {os.phase.kind === "failed" && (
        <RefusalBanner text={`${isRefusal(os.phase.error) ? "Update refused" : "Update failed"}: ${withoutCode(os.phase.error)}`} onDismiss={os.dismiss} />
      )}
      {info.error && !working && (
        <p className="px-1 text-xs text-muted-foreground" data-os-check-error>
          {info.error}
        </p>
      )}
      {lastCheckedText(info) && !working && (
        <p className="px-1 text-xs text-muted-foreground" data-os-last-checked>
          {lastCheckedText(info)}
        </p>
      )}
    </div>
  );
}

/** ARMORY-UI-1: one row of Installed, the compact manage list (visibly not Browse): a small icon, the name (opens its page), the
 *  version, the update badge, then Update, Open and Remove. Remove asks first, in place. */
function InstalledRow({ m, id, a, details }: { m: Model; id: string; a: ArmoryActions; details: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const op = m.ops[id];
  const v = appView(m, id);
  const busy = op?.kind === "working" || v.kind === "installing";
  const newer = availableOf(m, id);
  const inst = m.installed.find((x) => x.id === id);
  const name = labelOf(m, id);
  return (
    <li className="flex flex-col gap-2 px-3 py-2" data-installed={id}>
      {/* Narrow (a phone): the badges and buttons wrap under the name instead of squeezing it. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border bg-raised text-muted-foreground">
          <AppIcon icon={iconOf(m, id)} className="size-5" />
        </span>
        <button type="button" className="flex min-w-32 flex-1 items-baseline gap-2 text-left hover:underline" onClick={() => details(id)} aria-label={`Open ${name} page`}>
          <span className="truncate text-sm font-medium">{name}</span>
          <span className="shrink-0 font-mono text-xs text-muted-foreground">{inst?.version}</span>
        </button>
        <span className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">
          {inst?.personal && <Chip tone="neutral">Personal</Chip>}
          {inst?.local && <Chip tone="neutral">Local</Chip>}
          {/* A plain "Installed" chip says no more than Open does; running, the update badge, progress and failure still show. */}
          {!(v.kind === "installed" && !isToolOnly(m, id) && !v.running && !newer && !pendingOf(m, id) && !op) && <StateChip m={m} id={id} />}
          {!busy && <NeedsChip m={m} id={id} />}
          {!busy && plainUpdateShown(m, id, newer) && (
            <Button size="xs" onClick={() => a.update(id)} aria-label={`Update ${name}`}>
              Update
            </Button>
          )}
          <LocalUpdateButton m={m} id={id} a={a} />
          {v.kind === "installed" && !busy && !isToolOnly(m, id) && (
            <Button size="xs" variant="outline" onClick={() => a.open(id)} aria-label={`Open ${name}`}>
              Open
            </Button>
          )}
          {!busy && (
            <Button size="xs" variant="ghost" onClick={() => setConfirm(true)} aria-label={`Remove ${name}`}>
              Remove
            </Button>
          )}
        </span>
      </div>
      {busy && <Progress m={m} id={id} fallback={op?.kind === "working" ? VERB[op.op] : "Working"} />}
      <OpError m={m} id={id} a={a} />
      {inst?.refused && !busy && (
        <p className="px-1 text-xs text-muted-foreground" data-app-refused={id}>
          {`${name} ${inst.refused.version} was refused and is not offered again: ${inst.refused.reason}`}
        </p>
      )}
      <TrustConfirm m={m} id={id} a={a} />
      {confirm && !busy && (
        <ConfirmBlock
          label={`Remove ${name}`}
          text={`Remove ${name}? Its data stays, so installing it again finds it.`}
          confirm="Remove"
          destructive
          onConfirm={() => {
            setConfirm(false);
            a.remove(id);
          }}
          onCancel={() => setConfirm(false)}
        />
      )}
    </li>
  );
}

/** ARMORY-PC-1: what the Your PC tab needs: the OS's calls, what this device has, and the notices state. Absent: no tab (an OS
 *  before bos.armory 1.1, or one that does not grant this app `armory.pc`; the OS's built-in panel serves Your PC there). */
export interface PcProps {
  api: PcApi;
  canScan: boolean;
  notices: NoticesState | null;
  changed(): void;
}

/** ARMORY-PC-1: the tab row's triggers: a clean pill when selected (no border), never squeezed (the row scrolls on a phone). A tap
 *  counts as :focus-visible on a phone, and the kit's focus ring (border, outline, ring) was clipped by the scrolling row into two
 *  orange bars at the pill's sides: the keyboard focus is shown as an underline instead. */
const TAB = "flex-none rounded-full px-3 data-active:border-transparent dark:data-active:border-transparent focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-0 focus-visible:underline focus-visible:underline-offset-4";

export function Armory({ m, a, osRow, repos, folder, pc, route }: { m: Model; a: ArmoryActions; osRow?: OsRowProps; repos?: LocalRepoActions; folder?: FolderActions; pc?: PcProps; /** ARMORY-PC-1: what the OS handed over last (`n` grows each time). */ route?: (RouteEffect & { n: number }) | null }) {
  const [page, setPage] = useState<string | null>(null);
  const [tab, setTab] = useState("browse");
  const [offer, setOffer] = useState<{ text: string; n: number } | null>(null);
  // ARMORY-PC-1: a route from the OS (Connect to PC, a deep link, a scan, a PC notice, a package file) picks the tab and the page.
  useEffect(() => {
    if (!route) return;
    if (route.tab && (route.tab !== "pc" || pc)) setTab(route.tab);
    if (route.page !== undefined) setPage(route.page);
    if (route.pair !== undefined) setOffer((o) => ({ text: route.pair!, n: (o?.n ?? 0) + 1 }));
  }, [route?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // ARMORY-UI-1: the search and the source filter belong here (one owner), so a visit to an app page keeps them.
  const [filter, setFilter] = useState<BrowseFilter>({ query: "", source: null });
  // ARMORY-BROWSE-1: Browse gives each linked local repo its section (an empty one shows a hint), read again with the catalog.
  const [repoList, setRepoList] = useState<LocalRepo[] | null>(null);
  useEffect(() => {
    repos?.list().then(setRepoList, () => setRepoList(null));
  }, [m.catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const phone = useLayout() === "phone";
  const off = offline(m);
  const installed = desktopIds(m);
  // ARMORY-OSROW-1: the count is the rows the tab shows, so the BattalionOS row counts when it is there.
  const installedCount = installed.length + (osRow?.info ? 1 : 0);
  // APP-COMPAT-1: a compatible local build counts as an update too.
  const updates = installed.filter((id) => availableOf(m, id) || (m.catalog?.localBuilds?.[id] ?? []).some((b) => b.newer && b.compat?.status !== "needs")).length;
  // ARMORY-PC-1: an app from a paired PC always asks before its first install (Browse, its page, Installed), with the PC's name and,
  // for a test app of the PC's local repo, its own key's fingerprint (trusted for that app once the person says yes).
  const [pcAsk, setPcAsk] = useState<string | null>(null);
  const pcEntry = (id: string) => m.catalog?.apps.find((c) => c.id === id && (c.fromPc || c.source.startsWith("pc:")));
  const aa: ArmoryActions = { ...a, install: (id) => (pcEntry(id) && appView(m, id).kind !== "installed" ? setPcAsk(id) : a.install(id)) };
  const askEntry = pcAsk ? pcEntry(pcAsk) : undefined;
  const askPc = askEntry ? (m.catalog?.pc?.find((p) => p.source === askEntry.source)?.name ?? "your PC") : "";
  const BrowseView = phone ? BrowsePhone : Browse;
  const Detail = phone ? AppDetailPhone : AppDetail;

  return (
    <main aria-label="Armory" className="flex h-full min-h-0 flex-col overflow-hidden bg-background text-foreground">
      {off.offline && (
        <div role="status" className="flex items-center justify-between gap-2 border-b bg-warn/10 px-4 py-2 text-xs text-warn">
          <span className="flex items-center gap-2">
            <CloudOff className="size-4" /> Offline{m.catalog ? ": showing the last saved list" : ""}. {off.reason}
          </span>
          <Button size="xs" variant="outline" onClick={a.reload}>
            Retry
          </Button>
        </div>
      )}
      {/* ARMORY-PC-1: only the page scrolls down; nothing may push it sideways on a phone (the tab row scrolls by itself). */}
      {/* ARMORY-CARD-2: the tabs and every page share one centred column (the Browse column's width); the column clips sideways
          (overflow-x-clip, which no focus or snap can scroll), so the tab row can never be shifted out of view on the left. */}
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {pcAsk && askEntry && (
          <div className={`sticky top-0 z-20 bg-background/95 backdrop-blur ${phone ? "p-3" : "px-4 pt-4"}`} data-pc-install-ask={pcAsk}>
            <ConfirmBlock
              label={`Install ${labelOf(m, pcAsk)}`}
              text={pcInstallText(labelOf(m, pcAsk), askEntry.version, askPc, askEntry.testKey)}
              confirm="Install"
              onConfirm={() => {
                setPcAsk(null);
                a.install(pcAsk);
              }}
              onCancel={() => setPcAsk(null)}
            />
          </div>
        )}
        {page ? (
          <Detail m={m} id={page} a={aa} back={() => setPage(null)} folder={folder} />
        ) : (
          <Tabs value={tab} onValueChange={(v) => (setTab(v), v === "installed" && a.look?.())} className={`mx-auto w-full min-w-0 overflow-x-clip ${phone ? "p-3" : "max-w-6xl px-6 pt-6 pb-4"}`}>
            <TabsList className={`rounded-full ${phone ? "w-full max-w-full justify-start overflow-x-auto [scrollbar-width:none]" : ""}`} data-tabs-row>
              <TabsTrigger className={TAB} value="browse">Browse</TabsTrigger>
              <TabsTrigger className={TAB} value="installed">
                Installed ({installedCount}){updates > 0 && <span className="ml-1 rounded-full bg-warn/20 px-1.5 text-[10px] text-warn">{updates}</span>}
              </TabsTrigger>
              <TabsTrigger className={TAB} value="mine">My apps ({personalIds(m.installed).length})</TabsTrigger>
              {repos && <TabsTrigger className={TAB} value="local">Local repos</TabsTrigger>}
              {pc && <TabsTrigger className={TAB} value="pc">Your PC</TabsTrigger>}
            </TabsList>
            <TabsContent value="browse" className="mt-4 min-w-0">
              <BrowseView m={m} a={aa} filter={filter} setFilter={setFilter} details={setPage} repos={repoList} />
            </TabsContent>
            <TabsContent value="installed" className="mx-auto mt-3 flex w-full max-w-3xl flex-col gap-3">
              {folder && <InstallFromFolder m={m} f={folder} />}
              {osRow && <OsRow m={m} os={osRow} />}
              {!m.loaded && !m.listError && <div aria-busy="true" aria-label="Loading installed apps" className="h-24 animate-pulse rounded-xl border bg-card" />}
              {m.listError && <EmptyState icon={<CloudOff />} title="The installed apps could not be read" hint={m.listError} action={<Button size="sm" onClick={a.reload}>Retry</Button>} />}
              {m.loaded && installedCount === 0 && (
                <EmptyState icon={<Boxes />} title="Nothing installed yet" hint="Install an app from Browse and it appears on the desktop." action={<Button size="sm" onClick={() => setTab("browse")}>Browse apps</Button>} />
              )}
              {installed.length > 0 && (
                <ul aria-label="Installed apps" className="divide-y rounded-xl border bg-card">
                  {installed.map((id) => (
                    <InstalledRow key={id} m={m} id={id} a={aa} details={setPage} />
                  ))}
                </ul>
              )}
            </TabsContent>
            <TabsContent value="mine" className="mt-3 flex min-w-0 flex-col gap-2">
              <MyApps m={m} a={a} details={setPage} />
            </TabsContent>
            {repos && (
              <TabsContent value="local" className="mt-3 flex min-w-0 flex-col gap-2">
                <LocalRepos r={repos} />
              </TabsContent>
            )}
            {pc && (
              <TabsContent value="pc" className="mx-auto mt-3 flex w-full min-w-0 max-w-3xl flex-col gap-2">
                <YourPc m={m} a={a} pc={pc.api} details={setPage} offer={offer} canScan={pc.canScan} notices={pc.notices} changed={pc.changed} />
              </TabsContent>
            )}
          </Tabs>
        )}
      </div>
    </main>
  );
}

/** LOCAL-REPO-1: what the Local repos tab can do (the host's os_local_repo_* commands). */
export interface LocalRepoActions {
  list(): Promise<LocalRepo[]>;
  add(name: string): Promise<void>;
  rename(name: string, newName: string): Promise<void>;
  remove(name: string): Promise<void>;
  /** ARMORY-LOCAL-2: list a folder kept elsewhere (a checkout with catalog.json); no path = the folder picker. */
  link?(name: string, path?: string): Promise<void>;
  /** A repo changed: the catalog is read again. */
  changed(): void;
}

/** LOCAL-REPO-1: the private local repos agents publish to (an app publish command with `--repo <name>`): add, rename, remove. */
export function LocalRepos({ r }: { r: LocalRepoActions }) {
  const [repos, setRepos] = useState<LocalRepo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ name: string; to: string } | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const load = () => r.list().then(setRepos, (e) => setError(String(e)));
  useEffect(() => void load(), []);
  const run = (p: Promise<void>) =>
    p.then(
      () => {
        setError(null);
        r.changed();
        return load();
      },
      (e) => setError(String(e)),
    );
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-muted-foreground">
        Apps an agent builds and publishes on this machine (its app publish command, with <span className="font-mono">--repo &lt;name&gt;</span>). They are signed with this device&apos;s own key and install without the internet.
      </p>
      {error && <RefusalBanner text={error} onDismiss={() => setError(null)} />}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void run(r.add(name.trim())).then(() => setName(""));
        }}
      >
        <Input className="min-w-0 flex-1 basis-48" aria-label="New local repo name" placeholder="New repo name, e.g. Experiments" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="sm" disabled={!name.trim()}>
          Add repo
        </Button>
        {r.link && (
          <Button type="button" size="sm" variant="outline" disabled={!name.trim()} onClick={() => void run(r.link!(name.trim())).then(() => setName(""))} title="Name it, then pick a folder holding catalog.json (a local checkout of an apps repo)">
            Add folder…
          </Button>
        )}
      </form>
      {repos && repos.length === 0 && <EmptyState icon={<Boxes />} title="No local repos yet" hint="The first publish makes My apps." />}
      {repos?.map((repo) => (
        <div key={repo.path} className="flex flex-col gap-1" data-local-repo={repo.name}>
          {editing?.name === repo.name ? (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (editing.to.trim()) void run(r.rename(repo.name, editing.to.trim())).then(() => setEditing(null));
              }}
            >
              <Input className="min-w-0 flex-1 basis-40" aria-label={`New name for ${repo.name}`} value={editing.to} onChange={(e) => setEditing({ name: repo.name, to: e.target.value })} autoFocus />
              <Button type="submit" size="sm">
                Save
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </form>
          ) : (
            <WrapRow
              title={repo.name}
              subtitle={repo.path}
              icon={<Boxes className="size-5" />}
              trailing={
                repo.registered ? (
                  <Chip tone="neutral">Set in os.json</Chip>
                ) : (
                  <span className="flex flex-wrap items-center gap-1">
                    {repo.linked && <Chip tone="neutral">Folder</Chip>}
                    <Button size="xs" variant="outline" onClick={() => setEditing({ name: repo.name, to: repo.name })} aria-label={`Rename ${repo.name}`}>
                      Rename
                    </Button>
                    <Button size="xs" variant="ghost" onClick={() => setConfirm(repo.name)} aria-label={`Remove ${repo.name}`}>
                      Remove
                    </Button>
                  </span>
                )
              }
            />
          )}
          {confirm === repo.name && (
            <ConfirmBlock
              label={`Remove ${repo.name}`}
              text={repo.linked ? `Stop listing ${repo.name}? The folder and its files stay; apps installed from it stay installed.` : `Remove ${repo.name} and its packages? Apps installed from it stay installed.`}
              confirm="Remove"
              destructive
              onConfirm={() => {
                setConfirm(null);
                void run(r.remove(repo.name));
              }}
              onCancel={() => setConfirm(null)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

/** PERSONAL-APPS-1: the apps an agent made for this person, installed after the person approved. Private to this device; "Share to
 *  Armory…" only says how sharing works (nothing is published from here). */
export function MyApps({ m, a, details }: { m: Model; a: ArmoryActions; details: (id: string) => void }) {
  const [share, setShare] = useState<string | null>(null);
  const ids = personalIds(m.installed);
  return (
    <div className="flex flex-col gap-2" data-my-apps>
      <p className="text-xs text-muted-foreground">Apps an agent made for you, installed after you said yes. They stay on this device and are never published.</p>
      {ids.length === 0 && <EmptyState icon={<Boxes />} title="No personal apps yet" hint="Ask an agent to make you an app: it shows here once you approve it." />}
      {ids.map((id) => {
        const inst = m.installed.find((x) => x.id === id)!;
        return (
          <div key={id} className="flex flex-col gap-1" data-my-app={id}>
            <WrapRow
              title={labelOf(m, id)}
              subtitle={`made by ${inst.personal?.agent ?? "an agent"} · ${inst.version}`}
              icon={<AppIcon icon={iconOf(m, id)} className="size-5" />}
              trailing={
                <span className="flex flex-wrap items-center gap-1">
                  <StateChip m={m} id={id} />
                  {!isToolOnly(m, id) && (
                    <Button size="xs" onClick={() => a.open(id)} aria-label={`Open ${labelOf(m, id)}`}>
                      Open
                    </Button>
                  )}
                  <Button size="xs" variant="outline" onClick={() => details(id)} aria-label={`Open ${labelOf(m, id)} page`}>
                    Details
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setShare(share === id ? null : id)} aria-label={`Share ${labelOf(m, id)} to the Armory`}>
                    Share to Armory…
                  </Button>
                </span>
              }
            />
            {share === id && (
              <div role="status" className="flex flex-col gap-1 rounded-lg border bg-card p-3 text-xs">
                <span>{SHARE_TEXT}</span>
                <span className="select-all break-all font-mono">{SHARE_URL}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
