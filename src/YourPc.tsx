// SPDX-License-Identifier: Apache-2.0
// ARMORY-PC-1: the Your PC tab, ported from the OS shell's built-in panel (PCREPO-4/5/6, DEV-INSTALL-1, PUSH-1). "Add your PC" (Scan
// QR, or paste the text under the PC's QR code), the host-checked "Pair with <PC>?" confirm for a deep link or a scan, each paired
// PC with its status and Unpair, the apps it offers (its My apps, and with Developer installs on the test apps of its local repos)
// with Install / Update / Details, the PC notices switch and Developer installs. A new app always asks first. The OS does the
// pairing and every install check (os_armory_pc_*); this page never trusts a pairing text itself. Width-safe on a 360 px phone.
import { Boxes, CloudOff, Monitor, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Chip, ConfirmBlock, EmptyState, Input, ProgressLine, RefusalBanner, Switch } from "../vendor/kit";
import { AppIcon } from "./AppIcon";
import type { PcApi } from "./api";
import { appView, availableOf, iconOf, labelOf, type Model } from "./store";
import type { NoticesState, PcSourcesInfo } from "./types";
import { OpError, Progress, StateChip, WrapRow, type ArmoryActions } from "./parts";
import {
  DEFAULT_DEVICE_NAME,
  DEV_INSTALLS_HINT,
  DEV_INSTALLS_LABEL,
  liveStatus,
  looksLikePair,
  noticesText,
  offerOf,
  pairConfirmText,
  pcAppIds,
  pcInstallText,
  pcOffline,
  pcStatusText,
  PC_HOW,
  PC_HOW_SCAN,
  PC_INTRO,
  PC_OFFLINE,
} from "./pcLink";

const errOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface YourPcProps {
  m: Model;
  a: ArmoryActions;
  pc: PcApi;
  /** Open an app's page. */
  details: (id: string) => void;
  /** A pairing text the OS handed over (a deep link, the camera); `n` grows with each, so the same link twice asks twice. */
  offer?: { text: string; n: number } | null;
  /** The device can scan a QR code (an Android OS). */
  canScan: boolean;
  /** The PC notices state (an Android OS), or null. */
  notices: NoticesState | null;
  /** A PC was paired or unpaired: the catalog is read again. */
  changed: () => void;
}

export function YourPc({ m, a, pc, details, offer, canScan, notices, changed }: YourPcProps) {
  const [info, setInfo] = useState<PcSourcesInfo | null>(null);
  const [text, setText] = useState("");
  const [device, setDevice] = useState(DEFAULT_DEVICE_NAME);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const [unpair, setUnpair] = useState<string | null>(null);
  // A deep link or a scan, checked by the OS; nothing pairs until the person taps Pair here.
  const [confirm, setConfirm] = useState<{ text: string; name: string } | null>(null);
  const [devAsk, setDevAsk] = useState(false);
  const load = () => pc.sources().then(setInfo, (e) => setError(errOf(e)));
  const take = (t: string | null) =>
    offerOf(t, (p) => pc.check(p)).then((o) => {
      if (o.kind === "confirm") {
        setError(null);
        setConfirm({ text: o.text, name: o.name });
      } else if (o.kind === "refused") {
        setConfirm(null);
        setError(o.error);
      }
    });
  useEffect(() => {
    if (offer) void take(offer.text);
  }, [offer?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // The status is read again each time the catalog is (the catalog read is what asks the PC).
  useEffect(() => void load(), [m.catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  // The OS polls each PC while it is open (PCREPO-6); opening the tab runs the auto update once (it does nothing while off).
  const paired = info?.sources.length ?? 0;
  useEffect(() => {
    if (paired) void pc.autoUpdate().catch(() => {});
  }, [paired]); // eslint-disable-line react-hooks/exhaustive-deps
  const scan = () => void pc.scan().then(take, (e) => setError(errOf(e)));
  const pair = (payload: string) => {
    setBusy(true);
    pc.pair(payload, device.trim() || DEFAULT_DEVICE_NAME).then(
      () => {
        setBusy(false);
        setError(null);
        setText("");
        setConfirm(null);
        changed();
        if (notices && !notices.permitted) void pc.noticesPermission().catch(() => {});
        return load();
      },
      (e) => {
        setBusy(false);
        setError(errOf(e));
      },
    );
  };
  const setDev = (on: boolean) =>
    void pc.developerInstalls(on).then(
      () => {
        setDevAsk(false);
        setError(null);
        changed();
        return load();
      },
      (e) => setError(errOf(e)),
    );
  const sources = (info?.sources ?? []).map((p) => liveStatus(m.catalog, p));

  return (
    <div className="flex min-w-0 flex-col gap-2" data-your-pc>
      <p className="text-xs text-muted-foreground">{PC_INTRO}</p>
      {error && <RefusalBanner text={error} onDismiss={() => setError(null)} />}
      {confirm && (
        <ConfirmBlock
          label={`Pair with ${confirm.name}`}
          text={
            <span className="flex flex-col gap-2">
              {pairConfirmText(confirm.name)}
              <Input aria-label="Name for this phone" placeholder="This phone's name" value={device} onChange={(e) => setDevice(e.target.value)} />
              {busy && <ProgressLine value={null} />}
            </span>
          }
          confirm={busy ? "Pairing…" : "Pair"}
          onConfirm={() => {
            if (!busy) pair(confirm.text);
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
      <form
        className="flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-3"
        aria-label="Add your PC"
        onSubmit={(e) => {
          e.preventDefault();
          if (looksLikePair(text) && !busy) pair(text.trim());
        }}
      >
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">Add your PC</span>
          {canScan && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={scan}>
              <QrCode /> Scan QR
            </Button>
          )}
        </span>
        <span className="text-xs text-muted-foreground">{canScan ? PC_HOW_SCAN : PC_HOW}</span>
        <Input aria-label="Pairing code from your PC" placeholder="battalion://pair?v=2&…" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Input className="min-w-0 flex-1 basis-40" aria-label="This phone's name" placeholder="This phone's name" value={device} onChange={(e) => setDevice(e.target.value)} />
          <Button type="submit" size="sm" disabled={!looksLikePair(text) || busy}>
            {busy ? "Pairing…" : "Add your PC"}
          </Button>
        </div>
        {busy && <ProgressLine value={null} />}
      </form>
      {notices && sources.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border bg-card p-3" aria-label="Notifications from your PC" role="group">
          <span className="flex items-center justify-between gap-2">
            <label htmlFor="pc-fast" className="text-sm font-medium">Check every minute</label>
            <Switch id="pc-fast" checked={notices.fast} onCheckedChange={(on) => void pc.noticesFast(on).catch((e) => setError(errOf(e)))} aria-label="Check every minute" />
          </span>
          <span className="text-xs text-muted-foreground" role="status">{noticesText(notices)}</span>
          {!notices.permitted && (
            <div>
              <Button size="sm" variant="outline" onClick={() => void pc.noticesPermission().catch((e) => setError(errOf(e)))}>
                Allow notifications
              </Button>
            </div>
          )}
        </div>
      )}
      {info && sources.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border bg-card p-3" aria-label={DEV_INSTALLS_LABEL} role="group">
          <span className="flex items-center justify-between gap-2">
            <label htmlFor="pc-dev-installs" className="text-sm font-medium">{DEV_INSTALLS_LABEL}</label>
            <Switch id="pc-dev-installs" checked={!!info.developerInstalls} onCheckedChange={(on) => (on ? setDevAsk(true) : setDev(false))} aria-label={DEV_INSTALLS_LABEL} />
          </span>
          <span className="text-xs text-muted-foreground">{DEV_INSTALLS_HINT}</span>
          {devAsk && <ConfirmBlock label={`Turn on ${DEV_INSTALLS_LABEL}`} text={DEV_INSTALLS_HINT} confirm="Turn on" onConfirm={() => setDev(true)} onCancel={() => setDevAsk(false)} />}
        </div>
      )}
      {!info && !error && <div aria-busy="true" aria-label="Loading your PC" className="h-16 animate-pulse rounded-lg border bg-card" />}
      {info && sources.length === 0 && <EmptyState icon={<Monitor />} title="No PC paired yet" hint="Pair your PC above and its apps show here." />}
      {sources.map((p) => {
        const ids = pcAppIds(m.catalog, p.source);
        const offline = pcOffline(p);
        return (
          <section key={p.id} className="flex min-w-0 flex-col gap-2" data-pc-source={p.id} aria-label={p.name}>
            <WrapRow
              title={p.name}
              subtitle={pcStatusText(p)}
              icon={<Monitor className="size-5" />}
              trailing={
                <>
                  <Chip tone={p.unpaired ? "red" : p.online ? "green" : "amber"}>{p.unpaired ? "Unpaired" : p.online ? "Online" : "Offline"}</Chip>
                  <Button size="xs" variant="ghost" onClick={() => setUnpair(p.id)} aria-label={`Unpair ${p.name}`}>
                    Unpair
                  </Button>
                </>
              }
            />
            {offline && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-warn/10 px-3 py-2 text-xs text-warn">
                <span className="flex min-w-0 items-center gap-2">
                  <CloudOff className="size-4 shrink-0" /> {PC_OFFLINE}. Installed apps keep working{ids.length ? "; this is the last list it sent" : ""}.
                </span>
                <Button size="xs" variant="outline" onClick={changed}>
                  Retry
                </Button>
              </div>
            )}
            {p.unpaired && p.error && <RefusalBanner text={p.error} onDismiss={() => {}} />}
            {unpair === p.id && (
              <ConfirmBlock
                label={`Unpair ${p.name}`}
                text={`Unpair ${p.name}? Apps installed from it stay on this phone but get no more updates until you pair again.`}
                confirm="Unpair"
                destructive
                onConfirm={() => {
                  setUnpair(null);
                  pc.unpair(p.id).then(
                    () => {
                      changed();
                      return load();
                    },
                    (e) => setError(errOf(e)),
                  );
                }}
                onCancel={() => setUnpair(null)}
              />
            )}
            {!p.unpaired && ids.length === 0 && !offline && <EmptyState icon={<Boxes />} title={`Nothing in ${p.name}'s My apps yet`} hint="Apps you or an agent publish on the PC show here." />}
            {ids.map((id) => {
              const entry = m.catalog?.apps.find((c) => c.id === id);
              const installed = appView(m, id).kind === "installed";
              const working = m.ops[id]?.kind === "working" || appView(m, id).kind === "installing";
              const newer = availableOf(m, id);
              const name = labelOf(m, id);
              return (
                <div key={id} className="flex min-w-0 flex-col gap-1 pl-2" data-pc-app={id}>
                  <WrapRow
                    title={name}
                    subtitle={`${entry?.publisher ? `by ${entry.publisher} · ` : ""}${entry?.version ?? id}`}
                    icon={<AppIcon icon={iconOf(m, id)} className="size-5" />}
                    trailing={
                      <>
                        {entry?.testKey && <Chip tone="amber">Test app</Chip>}
                        <StateChip m={m} id={id} />
                        {!installed && !working && entry?.compatible !== false && !entry?.unavailable && (
                          <Button size="xs" disabled={offline} onClick={() => setAsk(id)} aria-label={`Install ${name}`}>
                            Install
                          </Button>
                        )}
                        {installed && !working && newer && (
                          <Button size="xs" disabled={offline} onClick={() => a.update(id)} aria-label={`Update ${name}`}>
                            Update
                          </Button>
                        )}
                        <Button size="xs" variant="outline" onClick={() => details(id)} aria-label={`Open ${name} page`}>
                          Details
                        </Button>
                      </>
                    }
                  />
                  {ask === id && (
                    <ConfirmBlock
                      label={`Install ${name}`}
                      text={pcInstallText(name, entry?.version, p.name, entry?.testKey)}
                      confirm="Install"
                      onConfirm={() => {
                        setAsk(null);
                        a.install(id);
                      }}
                      onCancel={() => setAsk(null)}
                    />
                  )}
                  {working && <Progress m={m} id={id} fallback="Working" />}
                  <OpError m={m} id={id} a={a} />
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
