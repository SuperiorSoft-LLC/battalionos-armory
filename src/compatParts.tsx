// SPDX-License-Identifier: Apache-2.0
// APP-COMPAT-1: the pieces Installed and the app page share: "Update x (local build: <repo>)", its one-time trust confirm,
// "Back to release", and "Needs …" in place of an Update. The rules are in compat.ts; these only draw them.
import { Button, Chip, ConfirmBlock } from "../vendor/kit";
import { installedNeedsOf, localBuildNeeds, localBuildOf, localUpdateLabel, releaseOf, repoName } from "./compat";
import type { ArmoryActions } from "./parts";
import { appView, labelOf, type Model } from "./store";

const busyOf = (m: Model, id: string) => m.ops[id]?.kind === "working" || appView(m, id).kind === "installing" || Boolean(m.trustAsks?.[id]);

/** One tap: the newest compatible build a linked local repo offers, in place, data kept. */
export function LocalUpdateButton({ m, id, a, size = "xs" }: { m: Model; id: string; a: ArmoryActions; size?: "xs" | "sm" | "lg" }) {
  const b = localBuildOf(m, id);
  if (!b || !a.updateLocal || busyOf(m, id) || appView(m, id).kind !== "installed") return null;
  const label = localUpdateLabel(b);
  return (
    <Button size={size} className={size === "lg" ? "rounded-full px-6" : undefined} onClick={() => a.updateLocal!(id, b.source)} aria-label={`${label} for ${labelOf(m, id)}`} data-local-update={b.source}>
      {label}
    </Button>
  );
}

/** The first build from a repo signed by another key: its key fingerprint, asked once; then that repo's builds update by themselves. */
export function TrustConfirm({ m, id, a }: { m: Model; id: string; a: ArmoryActions }) {
  const ask = m.trustAsks?.[id];
  if (!ask || !a.updateLocal) return null;
  const repo = repoName(ask.source);
  const name = labelOf(m, id);
  const keeps = ask.keeps.length ? ` ${name} keeps its ${ask.keeps.join(", ")} permission.` : "";
  return (
    <ConfirmBlock
      label={`Trust ${repo}`}
      text={`Trust ${repo} as a developer source on this device? Its builds are signed by key ${ask.fingerprint}. This is asked once: later builds from ${repo} update like any update. Data is kept.${keeps}`}
      confirm="Trust and update"
      onConfirm={() => {
        a.cancelTrust?.(id);
        a.updateLocal!(id, ask.source, ask.fingerprint);
      }}
      onCancel={() => a.cancelTrust?.(id)}
    />
  );
}

/** "Needs bos.net 2.0.0" where an Update would be: a newer version exists that this OS cannot run. */
export function NeedsChip({ m, id }: { m: Model; id: string }) {
  const text = installedNeedsOf(m, id) ?? localBuildNeeds(m, id)?.text ?? null;
  if (!text) return null;
  return (
    <span data-needs={id}>
      <Chip tone="neutral">{text}</Chip>
    </span>
  );
}

/** "Back to release (GitHub · repo x.y.z)" while the app runs a local build. */
export function BackToReleaseButton({ m, id, a }: { m: Model; id: string; a: ArmoryActions }) {
  const r = releaseOf(m, id);
  if (!r || !a.backToRelease || busyOf(m, id) || appView(m, id).kind !== "installed") return null;
  return (
    <Button size="sm" variant="outline" onClick={() => a.backToRelease!(id)} data-back-to-release={r.source}>
      {r.label}
    </Button>
  );
}
