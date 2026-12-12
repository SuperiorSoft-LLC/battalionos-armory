// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: an app's page, drawn as a store page (desktop width): the header with the big icon, name, publisher and the install
// button; a strip of facts (version, size, source, license); About, screenshots when the catalog has them and What's new in the
// main column; permissions in plain words, source and trust, and Manage (channel, roll back, reinstall, remove) beside it. Every
// action and state of the earlier app page (ARMORY-APP-1 .. UPDATE-LIVE-1) is kept. The phone sibling is AppDetail.phone.tsx; both
// draw the sections below.
import { ArrowLeft, BookOpen, ExternalLink, ShieldCheck, SquareTerminal } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, ConfirmBlock, RefusalBanner } from "../vendor/kit";
import { entryOf, offersOf, permissionText, sizeText, sourceOf, trustText, type SourceInfo } from "./catalogView";
import { appView, availableOf, channelNoteOf, channelsOf, channelText, isToolOnly, labelOf, onDevice, previousOf, toolsOf, type AppView, type Model } from "./store";
import type { CatalogEntry } from "./types";
import { AppTile, ChannelPicker, OpError, Progress, SourceBadge, StateChip, ToolBadge, useFolderInstall, VERB, type ArmoryActions, type FolderActions } from "./parts";
import { isLegacy, NO_COMPAT_INFO, originText, plainUpdateShown } from "./compat";
import { BackToReleaseButton, LocalUpdateButton, NeedsChip, TrustConfirm } from "./compatParts";

export interface DetailProps { m: Model; id: string; a: ArmoryActions; back: () => void; folder?: FolderActions }

/** Everything the page knows about one app, read once from the model (the views only read it). */
export function useDetail({ m, id, a, folder }: DetailProps) {
  const inst = m.installed.find((x) => x.id === id);
  const entry = entryOf(m, id);
  const v = appView(m, id);
  const op = m.ops[id];
  const note = channelText(channelNoteOf(m, id));
  const busy = op?.kind === "working" || v.kind === "installing";
  const reinstall = useFolderInstall(folder, m);
  const [confirm, setConfirm] = useState(false);
  const source: SourceInfo | null = entry ? sourceOf(entry) : inst?.local ? { key: inst.local.path, kind: "file", label: "A folder on this machine", short: "This machine" } : null;
  return {
    m, id, a, folder, inst, entry, v, op, note, busy, reinstall, confirm, setConfirm, source,
    name: labelOf(m, id),
    newer: availableOf(m, id),
    prev: previousOf(m, id),
    channels: channelsOf(m, id),
    channel: inst?.channel || "stable",
  };
}
export type Detail = ReturnType<typeof useDetail>;

/** The main button(s): Install, Retry, or Open and Update; why an app cannot be installed. */
export function PrimaryActions({ d, wide }: { d: Detail; wide?: boolean }) {
  const { v, op, busy, a, id, newer, note } = d;
  const big = `rounded-full px-6 ${wide ? "flex-1" : "min-w-32"}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {v.kind === "available" && (
        <Button size="lg" className={big} onClick={() => a.install(id)}>
          Install
        </Button>
      )}
      {v.kind === "failed" && !op && (
        <Button size="lg" className={big} onClick={() => a.install(id)}>
          Retry
        </Button>
      )}
      {v.kind === "installed" && !busy && !isToolOnly(d.m, id) && (
        <Button size="lg" variant={newer && !note ? "secondary" : "default"} className={big} onClick={() => a.open(id)}>
          Open
        </Button>
      )}
      {v.kind === "installed" && !busy && newer && !note && plainUpdateShown(d.m, id, newer) && (
        <Button size="lg" className={big} onClick={() => a.update(id)}>
          Update to {newer}
        </Button>
      )}
      <LocalUpdateButton m={d.m} id={id} a={a} size="lg" />
      {v.kind === "installed" && !busy && <NeedsChip m={d.m} id={id} />}
      {v.kind === "unavailable" && <span className="text-sm text-muted-foreground">{v.reason}</span>}
      {v.kind === "incompatible" && <span className="text-sm text-muted-foreground">{v.needs ?? "This app needs a different BattalionOS version."}</span>}
    </div>
  );
}

/** Progress, a failed install or action, the folder reinstall's asks, the remove confirm. */
export function DetailStatus({ d }: { d: Detail }) {
  const { m, id, a, v, op, busy, reinstall, confirm, setConfirm, name } = d;
  return (
    <>
      {busy && <Progress m={m} id={id} fallback={op?.kind === "working" ? VERB[op.op] : v.kind === "installing" ? v.stage : "Working"} />}
      {v.kind === "failed" && !op && <RefusalBanner text={`Install failed: ${v.error}`} onDismiss={() => a.dismiss(id)} />}
      <OpError m={m} id={id} a={a} />
      <TrustConfirm m={m} id={id} a={a} />
      {reinstall.view}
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
    </>
  );
}

const versionOf = (v: AppView, entry?: CatalogEntry) => (v.kind === "installed" ? v.version : entry?.version ?? null);

/** The facts strip: version, size, source, license, channels (only those known). */
export function Facts({ d }: { d: Detail }) {
  const { v, entry, source, inst } = d;
  const facts: { label: string; value: ReactNode }[] = [];
  const ver = versionOf(v, entry);
  if (ver) facts.push({ label: v.kind === "installed" ? "Installed" : "Version", value: ver });
  if (v.kind === "installed" && entry?.version && entry.version !== ver) facts.push({ label: "Latest", value: entry.version });
  const size = sizeText(entry?.size);
  if (size) facts.push({ label: "Size", value: size });
  if (source) facts.push({ label: "Source", value: <SourceBadge s={source} className="!text-sm !text-foreground" /> });
  if (entry?.license) facts.push({ label: "License", value: entry.license });
  if (source?.kind === "local") facts.push({ label: "Channels", value: "None (what is in the repo)" });
  else if (inst?.channel) facts.push({ label: "Channel", value: inst.channel });
  if (!facts.length) return null;
  return (
    <dl className="-mx-1 flex divide-x overflow-x-auto rounded-2xl border bg-card px-1 py-3 [scrollbar-width:none]">
      {facts.map((f) => (
        <div key={f.label} className="flex min-w-28 shrink-0 flex-col items-center gap-0.5 px-4 text-center">
          <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">{f.label}</dt>
          <dd className="max-w-40 truncate text-sm font-medium">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A titled section of the page. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="text-base font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** ARMORY-SEARCH-1: a tools-only app in plain words: "Command-line tool" when it ships a command (or does not say what it ships),
 *  "MCP server" when it ships only those; null for an app with a window. */
export function toolKindText(m: Model, id: string): string | null {
  if (!isToolOnly(m, id)) return null;
  const tools = toolsOf(m, id);
  return tools.length > 0 && tools.every((t) => t.kind === "mcp") ? "MCP server" : "Command-line tool";
}

/** ARMORY-SEARCH-1: a tools-only app with no description still says what it is and how to start it. */
function toolOnlyText(m: Model, id: string): string {
  const cmds = toolsOf(m, id).filter((t) => t.kind === "cli").map((t) => t.name);
  if (toolKindText(m, id) === "MCP server") return "An MCP server: it has no window. Agents and apps that speak MCP use it once it is installed.";
  return cmds.length
    ? `A command-line tool: it has no window. Start it by typing ${cmds.map((c) => `“${c}”`).join(" or ")} in a terminal.`
    : "A command-line tool: it has no window. Its commands run in a terminal.";
}

export function About({ d }: { d: Detail }) {
  const { entry, m, id } = d;
  const toolOnly = isToolOnly(m, id);
  const text = entry?.description || entry?.summary;
  return (
    <Section title={toolOnly ? "About this tool" : "About this app"}>
      <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{text || (toolOnly ? toolOnlyText(m, id) : "The publisher wrote no description.")}</p>
      {(entry?.homepage || entry?.docs) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {entry?.docs && (
            <a href={entry.docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline" data-docs-link>
              <BookOpen className="size-3.5" aria-hidden /> Documentation
            </a>
          )}
          {entry?.homepage && (
            <a href={entry.homepage} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Website <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
      )}
    </Section>
  );
}

/** Screenshots, only when the catalog lists them. */
export function Screenshots({ d, phone }: { d: Detail; phone?: boolean }) {
  const shots = (d.entry?.screenshots ?? []).filter(Boolean);
  if (!shots.length) return null;
  return (
    <Section title="Screenshots">
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
        {shots.map((src, i) => (
          <img key={src} src={src} alt={`${d.name} screenshot ${i + 1}`} loading="lazy" draggable={false} className={`shrink-0 snap-start rounded-xl border bg-card object-cover ${phone ? "h-64" : "h-56"}`} />
        ))}
      </div>
    </Section>
  );
}

export function WhatsNew({ d }: { d: Detail }) {
  const { entry, v } = d;
  const ver = entry?.version ?? versionOf(v, entry);
  if (!ver && !entry?.notes) return null;
  return (
    <Section title="What's new">
      {ver && <span className="text-xs text-muted-foreground">Version {ver}</span>}
      <p className="text-sm whitespace-pre-line text-muted-foreground">{entry?.notes || "No release notes for this version."}</p>
    </Section>
  );
}

/** ARMORY-TOOLONLY-1: what a tools-only app installs: each command or MCP server on the BattalionOS Path. */
export function Tools({ d }: { d: Detail }) {
  if (!isToolOnly(d.m, d.id)) return null;
  const tools = toolsOf(d.m, d.id);
  return (
    <Section title="Tools">
      {tools.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {tools.map((t) => (
            <li key={`${t.kind}:${t.name}`} className="flex min-w-0 items-center justify-between gap-2 text-sm" data-tool={t.name}>
              <span className="truncate font-mono">{t.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{t.kind === "mcp" ? "MCP server" : "Command"}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">{onDevice(d.m, d.id) ? "Available on the BattalionOS Path." : tools.length > 0 ? "Installing adds these to the BattalionOS Path." : "Installing adds its tools to the BattalionOS Path."}</p>
      {/* ARMORY-SEARCH-1: how to start it, since there is no Open button. */}
      {onDevice(d.m, d.id) && tools.some((t) => t.kind === "cli") && (
        <p className="text-sm text-muted-foreground" data-try-command>
          Try it: open a terminal and type <code className="rounded bg-muted px-1 font-mono text-foreground">{tools.find((t) => t.kind === "cli")!.name}</code>.
        </p>
      )}
    </Section>
  );
}

/** The permissions the catalog lists, in plain words. */
export function Permissions({ d }: { d: Detail }) {
  const perms = d.entry?.permissions;
  return (
    <Section title="Permissions">
      {perms == null ? (
        <p className="text-sm text-muted-foreground">The catalog did not list them. The app asks for nothing it did not declare in its manifest.</p>
      ) : perms.length === 0 ? (
        <p className="text-sm text-muted-foreground">This app needs no special permissions.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {perms.map((p) => (
            <li key={p} className="flex items-start gap-2 text-sm">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span>
                {permissionText(p)}
                {permissionText(p) !== p && <span className="ml-1 font-mono text-[11px] text-muted-foreground">{p}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** ARMORY-BROWSE-1: the other sources that offer this app (Browse shows it once, as its newest version), each with its version. */
export function AlsoOffered({ d }: { d: Detail }) {
  const others = offersOf(d.m, d.id).filter((o) => o.source.key !== d.source?.key);
  if (!others.length) return null;
  return (
    <div className="flex flex-col gap-1" data-also-offered={d.id}>
      <span className="text-xs font-medium text-muted-foreground">Also offered by</span>
      <ul className="flex flex-col gap-1">
        {others.map((o) => (
          <li key={o.source.key} className="flex min-w-0 items-center justify-between gap-2" data-offer={o.source.key}>
            <SourceBadge s={o.source} className="!text-xs" />
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {o.version ?? "version unknown"}
              {o.localBuild ? " · local build" : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Where the app comes from and why it can be trusted. */
export function Trust({ d }: { d: Detail }) {
  const { source, inst, id } = d;
  const local = inst?.local;
  return (
    <Section title="Source and trust">
      {source && <SourceBadge s={source} className="!text-sm" />}
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
        {trustText(source ?? { key: "", kind: "web", label: "", short: "" }, local?.signing)}
      </p>
      {local && <span className="truncate font-mono text-xs text-muted-foreground" title={local.path}>From {local.path}</span>}
      <AlsoOffered d={d} />
      {/* APP-COMPAT-1: where the installed version came from, and an app that declares no compatibility (legacy). */}
      {originText(d.m, id) && <span className="text-xs text-muted-foreground" data-origin={id}>Installed from {originText(d.m, id)}</span>}
      {isLegacy(inst?.compat ?? d.entry?.compat) && <span className="text-xs text-muted-foreground/70" data-no-compat-info={id}>{NO_COMPAT_INFO}</span>}
      <span className="font-mono text-xs text-muted-foreground">{id}</span>
    </Section>
  );
}

/** Channel, roll back, reinstall from folder, remove: only for an installed (or failed) app. */
export function Manage({ d }: { d: Detail }) {
  const { v, busy, channels, channel, note, a, id, prev, inst, folder, reinstall, setConfirm } = d;
  if (v.kind !== "installed" && v.kind !== "failed") return null;
  return (
    <Section title="Manage">
      {v.kind === "installed" && channels.length > 0 && <ChannelPicker id={id} channels={channels} channel={channel} note={note} disabled={busy} onPick={(c) => a.setChannel(id, c)} />}
      <div className="flex flex-wrap gap-2">
        <BackToReleaseButton m={d.m} id={id} a={a} />
        {v.kind === "installed" && !busy && prev && (
          <Button size="sm" variant="outline" onClick={() => a.rollback(id)}>
            Roll back to {prev}
          </Button>
        )}
        {v.kind === "installed" && !busy && inst?.local && folder && (
          <Button size="sm" variant="outline" disabled={reinstall.busy} onClick={() => reinstall.run({ path: inst.local!.path })}>
            Reinstall from folder
          </Button>
        )}
        {!busy && (
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setConfirm(true)}>
            Remove
          </Button>
        )}
      </div>
    </Section>
  );
}

/** The header: the big icon, name, publisher, where it comes from and its state. */
export function DetailHeader({ d, phone }: { d: Detail; phone?: boolean }) {
  const { m, id, entry, name } = d;
  return (
    <div className="flex min-w-0 items-center gap-4">
      <AppTile m={m} id={id} size={phone ? "lg" : "xl"} />
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className={`truncate font-semibold ${phone ? "text-xl" : "text-3xl"}`}>{name}</h2>
        <span className="truncate text-sm text-primary">{entry?.publisher || "Unknown publisher"}</span>
        <span className="flex flex-wrap items-center gap-2">
          <StateChip m={m} id={id} />
          {/* ARMORY-SEARCH-1: the page says in words what a tools-only app is (cards keep the short Tool badge). */}
          {toolKindText(m, id) ? (
            <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground" data-tool-kind={id}>
              <SquareTerminal className="size-3.5" aria-hidden /> {toolKindText(m, id)}
            </span>
          ) : (
            <ToolBadge m={m} id={id} />
          )}
        </span>
      </div>
    </div>
  );
}

export function BackButton({ back }: { back: () => void }) {
  return (
    <Button variant="ghost" size="sm" className="self-start" onClick={back}>
      <ArrowLeft /> Back
    </Button>
  );
}

export function AppDetail(p: DetailProps) {
  const d = useDetail(p);
  return (
    <div data-app-page={p.id} className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4">
      <BackButton back={p.back} />
      <div className="flex flex-col gap-4">
        <DetailHeader d={d} />
        <PrimaryActions d={d} />
      </div>
      <DetailStatus d={d} />
      <Facts d={d} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Screenshots d={d} />
          <About d={d} />
          <Tools d={d} />
          <WhatsNew d={d} />
        </div>
        <aside className="flex flex-col gap-6 rounded-2xl border bg-card p-4 lg:self-start">
          <Permissions d={d} />
          <Trust d={d} />
          <Manage d={d} />
        </aside>
      </div>
    </div>
  );
}
