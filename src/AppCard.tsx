// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: the store's app cards. Each shows the big icon, the name, the publisher, one line about the app, where it comes
// from and its one button (Get, or Open / Update when installed). Tapping the card (not the button) opens the app's page.
import { labelOf, type Model } from "./store";
import { entryOf, sourceOf } from "./catalogView";
import { AppTile, CardButton, SourceBadge, ToolBadge, type ArmoryActions } from "./parts";

export interface CardProps { m: Model; id: string; a: ArmoryActions; details: (id: string) => void }

/** ARMORY-CARD-1: the name (with the Tool badge) and the publisher, one block shared by the desktop tile and the phone row so both
 *  cards space and align these lines the same way. */
function CardTitle({ m, id }: { m: Model; id: string }) {
  return (
    <>
      <span className="flex max-w-full min-w-0 items-center">
        <span data-card-name className="truncate text-sm font-medium">{labelOf(m, id)}</span>
        <ToolBadge m={m} id={id} />
      </span>
      <span data-card-publisher className="truncate text-xs text-muted-foreground">{entryOf(m, id)?.publisher || "Unknown publisher"}</span>
    </>
  );
}

/** The card of a row: a tall tile, the size of a store shelf card. `compact` is the phone's narrower tile. */
export function ShelfCard({ m, id, a, details, compact }: CardProps & { compact?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  return (
    <article data-card={id} data-card-kind="tile" className={`group flex shrink-0 snap-start flex-col gap-2 rounded-2xl border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-raised ${compact ? "w-32" : "w-44"}`}>
      {/* ARMORY-PC-1: on a phone tile the icon, name, publisher, source and button share one centre line. */}
      <button type="button" className={`flex min-w-0 flex-col gap-2 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${compact ? "items-center text-center" : "text-left"}`} onClick={() => details(id)} aria-label={`Open ${name} page`}>
        <AppTile m={m} id={id} size={compact ? "md" : "lg"} />
        <span className={`flex w-full min-w-0 flex-col ${compact ? "items-center" : ""}`}>
          <CardTitle m={m} id={id} />
          {e && compact && <SourceBadge s={sourceOf(e)} data={{ "data-card-source": "" }} short className="mt-0.5" />}
        </span>
        {!compact && <span data-card-summary className="line-clamp-2 min-h-8 text-xs text-muted-foreground">{e?.summary || " "}</span>}
      </button>
      {compact ? (
        <CardButton m={m} id={id} a={a} details={details} className="mt-auto w-full" />
      ) : (
        <div className="mt-auto flex min-w-0 items-center justify-between gap-2">
          {e ? <SourceBadge s={sourceOf(e)} data={{ "data-card-source": "" }} short className="min-w-0" /> : <span />}
          <CardButton m={m} id={id} a={a} details={details} />
        </div>
      )}
    </article>
  );
}

/** The featured app at the top of Browse: a wide banner with the big icon, the line about it and a large button. */
export function HeroCard({ m, id, a, details, phone }: CardProps & { phone?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  return (
    <section
      aria-label={`Featured: ${name}`}
      data-hero={id}
      className={`relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/25 via-card to-card ${phone ? "gap-3 p-4" : "min-h-56 gap-6 p-6"}`}
    >
      {/* A soft glow behind the icon, the store banner's light. */}
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-primary/20 blur-3xl" />
      <div className="relative flex flex-col gap-3">
        <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">Featured</span>
        <div className="flex items-center gap-4">
          <AppTile m={m} id={id} size={phone ? "lg" : "xl"} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex min-w-0 items-center">
              <h2 className={`truncate font-semibold ${phone ? "text-xl" : "text-3xl"}`}>{name}</h2>
              <ToolBadge m={m} id={id} />
            </span>
            <span className="truncate text-sm text-muted-foreground">{e?.publisher || "Unknown publisher"}</span>
          </div>
        </div>
        {e?.summary && <p className={`line-clamp-2 max-w-prose ${phone ? "text-sm" : "text-base"}`}>{e.summary}</p>}
      </div>
      <div className="relative flex flex-wrap items-center gap-2">
        <CardButton m={m} id={id} a={a} details={details} size={phone ? "default" : "lg"} className={phone ? "flex-1" : "min-w-28"} />
        <button type="button" className="rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => details(id)} aria-label={`Open ${name} page`}>
          Details
        </button>
        {e && <SourceBadge s={sourceOf(e)} className="ml-auto" />}
      </div>
    </section>
  );
}

/** A search result or a featured pick: icon, name, publisher and line in a wide row, the button at the end. */
export function WideCard({ m, id, a, details }: CardProps) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  return (
    <article data-card={id} data-card-kind="row" className="flex min-w-0 items-center gap-3 rounded-2xl border bg-card p-3 transition-colors hover:border-primary/40 hover:bg-raised">
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => details(id)} aria-label={`Open ${name} page`}>
        <AppTile m={m} id={id} size="md" />
        <span className="flex min-w-0 flex-col">
          <CardTitle m={m} id={id} />
          {e?.summary && <span data-card-summary className="truncate text-xs text-muted-foreground">{e.summary}</span>}
          {e && <SourceBadge s={sourceOf(e)} data={{ "data-card-source": "" }} className="mt-0.5" />}
        </span>
      </button>
      <CardButton m={m} id={id} a={a} details={details} />
    </article>
  );
}
