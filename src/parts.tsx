// SPDX-License-Identifier: Apache-2.0
// The pieces every Armory view shares: the state chip, the progress line, a failed action's error with Retry, the folder install
// flow and the channel picker (moved here unchanged from Armory.tsx by ARMORY-UI-1 so Browse, the detail page and Installed use
// the same ones), and ARMORY-UI-1's store pieces: the app tile (a big icon), the source badge and a card's one button.
import { FolderOpen, GitBranch, Globe, HardDrive, Laptop } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button, Chip, ProgressLine, RefusalBanner, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../vendor/kit";
import { AppIcon } from "./AppIcon";
import type { ArmoryOp, FolderRequest, FolderResult } from "./types";
import { OS_ROW } from "./osUpdate";
import { appView, availableOf, folderProgressId, iconOf, isToolOnly, labelOf, pendingOf, progressOf, waitText, type Model } from "./store";
import { cardAction, type SourceInfo } from "./catalogView";

export interface ArmoryActions {
  install(id: string): void;
  update(id: string): void;
  /** UPDATE-LIVE-1 "Update now": the app checkpoints at once and is updated. */
  updateNow(id: string): void;
  /** UPDATE-LIVE-1 "Later": the update applies by itself at the app's next start or idle moment. */
  later(id: string): void;
  rollback(id: string): void;
  /** ARMORY-CHANNEL-SWITCH: move the app to another channel (installs nothing). */
  setChannel(id: string, channel: string): void;
  remove(id: string): void;
  /** Clears a failed action's error. */
  dismiss(id: string): void;
  /** APP-COMPAT-1 "Update x (local build: <repo>)"; `fingerprint` = the person trusted that repo's key (the one-time confirm). */
  updateLocal?(id: string, source: string, fingerprint?: string): void;
  /** APP-COMPAT-1: the trust question was declined. */
  cancelTrust?(id: string): void;
  /** APP-COMPAT-1 "Back to release". */
  backToRelease?(id: string): void;
  open(id: string): void;
  reload(): void;
  /** FIX-TOOL-UPDATE-1: read the catalog and the feeds again unless a read is already running (the Installed tab opened). */
  look?(): void;
}

export const VERB: Record<ArmoryOp, string> = { install: "Install", update: "Update", rollback: "Roll back", remove: "Remove" };

export function StateChip({ m, id }: { m: Model; id: string }) {
  const v = appView(m, id);
  const op = m.ops[id];
  if (op?.kind === "working") return <Chip tone="blue">{progressOf(m, id)?.text ?? `${VERB[op.op]}…`}</Chip>;
  if (v.kind === "installed" && pendingOf(m, id)) return <Chip tone="amber">Updates to {pendingOf(m, id)} when idle</Chip>;
  if (v.kind === "installed") return <Chip tone={availableOf(m, id) ? "amber" : "green"}>{availableOf(m, id) ? `Update ${availableOf(m, id)}` : v.running ? "Running" : "Installed"}</Chip>;
  if (v.kind === "installing") return <Chip tone="blue">{v.stage}…</Chip>;
  if (v.kind === "failed") return <Chip tone="red">Failed</Chip>;
  if (v.kind === "incompatible") return <Chip tone="neutral">{v.needs ?? "Not compatible"}</Chip>;
  if (v.kind === "unavailable") return <Chip tone="neutral">Not available</Chip>;
  return null;
}

/** The real progress of whatever is running for this app: a filling bar while bytes are known, a moving one for the other steps. */
export function Progress({ m, id, fallback }: { m: Model; id: string; fallback: string }) {
  const p = progressOf(m, id);
  return (
    <div className="flex flex-col gap-1" aria-live="polite">
      <ProgressLine value={p?.percent ?? null} />
      <span className="text-xs text-muted-foreground">{p?.text ?? `${fallback}…`}</span>
    </div>
  );
}

/** A failed update, rollback or remove: the Armory's text, Retry (same action again) and Dismiss. */
export function OpError({ m, id, a }: { m: Model; id: string; a: ArmoryActions }) {
  const op = m.ops[id];
  if (op?.kind === "not-ready") {
    // UPDATE-LIVE-1: not a failure. The new version is downloaded; the app is still working and keeps working.
    return (
      <div className="flex flex-col gap-1" role="status">
        <span className="text-sm">{waitText(labelOf(m, id), op.reason, op.etaMs)} Version {op.version} is downloaded and ready.</span>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => a.updateNow(id)}>
            Update now
          </Button>
          <Button size="sm" variant="outline" onClick={() => a.later(id)}>
            Later
          </Button>
        </div>
      </div>
    );
  }
  if (op?.kind !== "failed") return null;
  const retry = { install: a.install, update: a.update, rollback: a.rollback, remove: a.remove }[op.op];
  return (
    <div className="flex flex-col gap-1">
      <RefusalBanner text={`${VERB[op.op]} failed: ${op.error}`} onDismiss={() => a.dismiss(id)} />
      <Button size="sm" variant="outline" className="self-start" onClick={() => retry(id)}>
        Retry
      </Button>
    </div>
  );
}

/** ARMORY-LOCAL-2: what "Install from folder…" can do (the host's os_install_from_folder). */
export interface FolderActions {
  install(req: FolderRequest): Promise<FolderResult>;
  /** An app was installed or replaced: the lists are read again. */
  changed(): void;
  /** REF-UI-5: the host answered for this app: its op state (and the progress it reported) ends, like any app op. */
  settled?(id: string): void;
  /** ARMORY-PC-1 (a phone): open the phone's own file picker for a .bosapp; the file arrives as `incoming`. Present: "Install from
   *  file" replaces the desktop's folder buttons. */
  pick?(): void;
  /** ARMORY-PC-1: the latest package the OS handed over (opened with BattalionOS, shared, or picked); `n` grows each time. */
  incoming?: { path: string; name: string; n: number } | { error: string; n: number } | null;
}

/** ARMORY-LOCAL-2: run one folder install, asking for each confirm the host needs, then report. */
export function useFolderInstall(f: FolderActions | undefined, m: Model) {
  const [ask, setAsk] = useState<{ req: FolderRequest; message: string; kind: "unsigned" | "replacesCatalog" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // REF-UI-5: reports already in the model when this run started (a failed earlier run's) are not this run's.
  const before = useRef<string[]>([]);
  const run = (req: FolderRequest) => {
    if (!f) return;
    before.current = Object.keys(m.progress);
    setBusy(true);
    setError(null);
    setDone(null);
    f.install(req).then(
      (r) => {
        setBusy(false);
        if ("confirm" in r) setAsk({ req: { ...req, path: r.path }, message: r.message, kind: r.confirm });
        else if ("ok" in r) {
          setAsk(null);
          f.settled?.(r.id);
          setDone(r.from ? `${r.id} ${r.version} installed from the folder (was ${r.from}).` : `${r.id} ${r.version} installed from the folder.`);
          f.changed();
        }
      },
      (e) => {
        setBusy(false);
        setError(String(e));
      },
    );
  };
  // The person answered: the ask goes at once (a further ask from the host shows again); the progress takes its place.
  const agree = () => {
    if (!ask) return;
    setAsk(null);
    run(ask.kind === "unsigned" ? { ...ask.req, allowUnsigned: true } : { ...ask.req, replaceCatalog: true });
  };
  const view = (
    <>
      {busy && <Progress m={m} id={folderProgressId(m, [OS_ROW, ...before.current]) ?? ""} fallback="Installing" />}
      {error && <RefusalBanner text={`Not installed: ${error}`} onDismiss={() => setError(null)} />}
      {done && (
        <div role="status" className="rounded-lg border bg-card p-2 text-xs text-muted-foreground">
          {done}
        </div>
      )}
      {ask && (
        <div role="alertdialog" aria-label={ask.kind === "unsigned" ? "Unsigned local app" : "Replace the catalog app"} className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm">
          <span className="font-medium">{ask.kind === "unsigned" ? "Unsigned local app" : "Replace the catalog app?"}</span>
          <span>{ask.message}</span>
          <span className="truncate font-mono text-xs text-muted-foreground">{ask.req.path}</span>
          <div className="flex gap-2">
            <Button size="sm" variant={ask.kind === "unsigned" ? "destructive" : "default"} onClick={agree}>
              {ask.kind === "unsigned" ? "Install anyway" : "Replace it"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsk(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </>
  );
  return { run, view, busy };
}

/** ARMORY-CHANNEL-SWITCH: the channel an installed app follows. Switching installs nothing; the note says when the channel has
 *  no build yet or is behind the installed version (then no update is offered). */
export function ChannelPicker({ id, channels, channel, note, disabled, onPick }: { id: string; channels: string[]; channel: string; note: string | null; disabled?: boolean; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Channel</span>
      <Select value={channel} disabled={disabled} onValueChange={(c) => c !== channel && onPick(c)}>
        <SelectTrigger size="sm" aria-label={`Channel of ${id}`} className="w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {channels.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}

// ---- ARMORY-UI-1: the store pieces ----

const TILE: Record<"sm" | "md" | "lg" | "xl", { box: string; icon: string }> = {
  sm: { box: "size-10 rounded-xl", icon: "size-6" },
  md: { box: "size-16 rounded-2xl", icon: "size-10" },
  lg: { box: "size-20 rounded-[1.4rem]", icon: "size-12" },
  xl: { box: "size-24 rounded-[1.6rem]", icon: "size-14" },
};

/** An app's icon as the store's big icon: its own picture fills the rounded tile; without one, the generic glyph on a plain tile. */
export function AppTile({ m, id, size = "md" }: { m: Model; id: string; size?: keyof typeof TILE }) {
  const t = TILE[size];
  const icon = iconOf(m, id);
  // ARMORY-PC-1: every icon sits in the same tile (size, border, padding), so a picture with its own margin or background lines up
  // with its neighbours and with the glyph of an app that has none.
  return (
    <span data-tile={size} className={`grid shrink-0 place-items-center overflow-hidden border bg-raised text-muted-foreground shadow-sm ${t.box}`}>
      {icon ? <img src={icon} alt="" draggable={false} className={`object-contain ${t.icon}`} /> : <AppIcon icon={null} className={t.icon} />}
    </span>
  );
}

const SOURCE_ICON = { github: GitBranch, local: HardDrive, pc: Laptop, web: Globe, file: FolderOpen } as const;

/** Where an app comes from: GitHub, the local repo's name, a paired PC, or the catalog's host. `short` on a card. */
export function SourceBadge({ s, className, short, data }: { s: SourceInfo; className?: string; short?: boolean; data?: Record<string, string> }) {
  const Icon = SOURCE_ICON[s.kind];
  return (
    <span {...data} className={`inline-flex max-w-full min-w-0 items-center gap-1 text-[11px] text-muted-foreground ${className ?? ""}`} title={`${s.label} (${s.key})`}>
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{short ? s.short : s.label}</span>
    </span>
  );
}

/** ARMORY-TOOLONLY-1: the small "Tool" badge of an app that ships tools only. */
export function ToolBadge({ m, id }: { m: Model; id: string }) {
  if (!isToolOnly(m, id)) return null;
  return (
    <span className="ml-1.5 inline-block shrink-0 rounded-full border px-1.5 align-middle text-[10px] font-medium text-muted-foreground" data-tool-badge={id}>
      Tool
    </span>
  );
}

/** A card's one button: Get, Open, Update, a running action's stage, Retry, or why it cannot be installed. */
/** `details`: ARMORY-BROWSE-1, a newer local build is installed from the app's page ("Update x (local build: <repo>)", with its one-time
 *  trust confirm), so the card's Update opens that page. */
export function CardButton({ m, id, a, size = "sm", className, details }: { m: Model; id: string; a: ArmoryActions; size?: "sm" | "default" | "lg"; className?: string; details?: (id: string) => void }) {
  const act = cardAction(m, id);
  const name = labelOf(m, id);
  const pill = `rounded-full px-4 ${className ?? ""}`;
  switch (act.kind) {
    case "get":
      return (
        <Button data-card-button size={size} className={pill} onClick={() => a.install(id)} aria-label={`Get ${name}`}>
          Get
        </Button>
      );
    case "open":
      return (
        <Button data-card-button size={size} variant="secondary" className={pill} onClick={() => a.open(id)} aria-label={`Open ${name}`}>
          Open
        </Button>
      );
    case "update":
      return (
        <Button data-card-button size={size} className={pill} onClick={() => (act.source ? (details ? details(id) : a.updateLocal?.(id, act.source)) : a.update(id))} aria-label={`Update ${name} to ${act.version}`} data-local-source={act.source}>
          Update
        </Button>
      );
    case "retry":
      return (
        <Button data-card-button size={size} variant="outline" className={pill} onClick={() => a.install(id)} aria-label={`Retry installing ${name}`}>
          Retry
        </Button>
      );
    case "working":
      return (
        <span data-card-button className="inline-flex h-7 items-center rounded-full border border-info/50 bg-info/10 px-3 text-xs text-info" aria-live="polite">
          {progressOf(m, id)?.percent != null ? `${progressOf(m, id)!.percent}%` : `${act.text}…`}
        </span>
      );
    case "none":
      return <span data-card-button className="text-xs text-muted-foreground">{act.text}</span>;
  }
}

/** ARMORY-PC-1: a list row that stays inside a phone screen: the icon, the title and its line (truncated), and the actions, which
 *  wrap under the title when they do not fit beside it (the kit's ListRow keeps them on one line, which pushed narrow screens
 *  sideways). The icon sits in a fixed tile so every row's icons line up. */
export function WrapRow({ title, subtitle, icon, trailing, data }: { title: string; subtitle?: string; icon?: ReactNode; trailing?: ReactNode; data?: Record<string, string> }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-card p-3" {...data}>
      {icon && <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-raised text-muted-foreground">{icon}</span>}
      <div className="min-w-32 flex-1">
        <div className="truncate font-medium">{title}</div>
        {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      {trailing && <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-1">{trailing}</div>}
    </div>
  );
}
