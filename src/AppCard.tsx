// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: the store's app cards. Each shows the big icon, the name, the publisher, one line about the app, where it comes
// from and its one button (Get, or Open / Update when installed). Tapping the card (not the button) opens the app's page.
// ARMORY-CARD-2: laid out like the Microsoft Store. A tile's top is an art area edge to edge: the app's first screenshot fills it,
// otherwise its icon sits centred on a tinted ground, with the name and publisher centred under it and the footer (source and
// button) pinned to the bottom. A row centres its icon, text and button on one line and every row has the same height. The
// featured banner centres the icon and the text block, and its buttons start at the text's left edge.
import { labelOf, type Model } from "./store";
import { entryOf, sourceOf } from "./catalogView";
import { AppTile, CardButton, SourceBadge, ToolBadge, type ArmoryActions } from "./parts";

export interface CardProps { m: Model; id: string; a: ArmoryActions; details: (id: string) => void }

/** ARMORY-CARD-2: the picture that fills a card edge to edge: the app's first screenshot, or none. */
export const artOf = (m: Model, id: string): string | null => (entryOf(m, id)?.screenshots ?? []).find(Boolean) ?? null;

/** ARMORY-CARD-1: the name (with the Tool badge) and the publisher, one block shared by the cards so they space these lines the same
 *  way. `center` (ARMORY-CARD-2) centres both lines under a tile's art. */
function CardTitle({ m, id, center }: { m: Model; id: string; center?: boolean }) {
  return (
    <>
      <span className={`flex max-w-full min-w-0 items-center ${center ? "justify-center" : ""}`}>
        <span data-card-name className="truncate text-sm font-medium">{labelOf(m, id)}</span>
        <ToolBadge m={m} id={id} />
      </span>
      <span data-card-publisher className="max-w-full truncate text-xs text-muted-foreground">{entryOf(m, id)?.publisher || "Unknown publisher"}</span>
    </>
  );
}

/** The card of a strip: a tall tile, the size of a store shelf card. `compact` is a narrower tile. */
export function ShelfCard({ m, id, a, details, compact }: CardProps & { compact?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  const art = artOf(m, id);
  return (
    <article
      data-card={id}
      data-card-kind="tile"
      className={`group flex shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-card transition-colors hover:border-primary/40 hover:bg-raised ${compact ? "w-32" : "w-44"}`}
    >
      <button type="button" className="flex min-w-0 flex-col items-stretch text-center outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50" onClick={() => details(id)} aria-label={`Open ${name} page`}>
        {/* The art area spans the card edge to edge: the screenshot covers it, or the icon sits centred on a tinted ground. */}
        <span data-card-art={art ? "image" : "icon"} className={`relative grid w-full place-items-center overflow-hidden bg-gradient-to-br from-primary/15 via-raised to-raised ${compact ? "h-24" : "h-32"}`}>
          {art ? <img src={art} alt="" draggable={false} className="absolute inset-0 size-full object-cover" /> : <AppTile m={m} id={id} size={compact ? "md" : "lg"} />}
        </span>
        <span className="flex w-full min-w-0 flex-col items-center px-3 pt-3">
          <CardTitle m={m} id={id} center />
          {!compact && e?.summary && <span data-card-summary className="mt-1 line-clamp-2 text-xs text-muted-foreground">{e.summary}</span>}
        </span>
      </button>
      {/* The footer sits on the card's bottom edge however long the text above it is (mt-auto), so no card shows a dead gap. */}
      <div data-card-footer className={`mt-auto flex min-w-0 items-center gap-2 p-3 ${compact ? "flex-col" : "justify-between"}`}>
        {e ? <SourceBadge s={sourceOf(e)} data={{ "data-card-source": "" }} short className="min-w-0" /> : <span />}
        <CardButton m={m} id={id} a={a} details={details} className={compact ? "w-full" : "shrink-0"} />
      </div>
    </article>
  );
}

/** The featured app at the top of Browse: a wide banner with the big icon, the line about it and a large button. The app's first
 *  screenshot, when it has one, fills the banner behind a shade that keeps the text readable. */
export function HeroCard({ m, id, a, details, phone }: CardProps & { phone?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  const art = artOf(m, id);
  return (
    <section
      aria-label={`Featured: ${name}`}
      data-hero={id}
      className={`relative flex items-center overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/25 via-card to-card ${phone ? "gap-4 p-4" : "min-h-56 gap-6 p-6"}`}
    >
      {art ? (
        <>
          <img data-hero-art src={art} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-r from-card via-card/85 to-card/30" />
        </>
      ) : (
        /* A soft glow behind the icon, the store banner's light. */
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-primary/20 blur-3xl" />
      )}
      <div className="relative">
        <AppTile m={m} id={id} size={phone ? "lg" : "xl"} />
      </div>
      {/* One column: the label, name, publisher, line and buttons all start at the same left edge. */}
      <div data-hero-text className="relative flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">Featured</span>
        <span className="flex min-w-0 items-center">
          <h2 className={`truncate font-semibold ${phone ? "text-xl" : "text-3xl"}`}>{name}</h2>
          <ToolBadge m={m} id={id} />
        </span>
        <span className="truncate text-sm text-muted-foreground">{e?.publisher || "Unknown publisher"}</span>
        {e?.summary && <p className={`mt-1 line-clamp-2 max-w-prose ${phone ? "text-sm" : "text-base"}`}>{e.summary}</p>}
        <div data-hero-actions className={`flex flex-wrap items-center gap-2 ${phone ? "mt-2" : "mt-4"}`}>
          <CardButton m={m} id={id} a={a} details={details} size={phone ? "default" : "lg"} className={phone ? "flex-1" : "min-w-28"} />
          <button type="button" className="rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => details(id)} aria-label={`Open ${name} page`}>
            Details
          </button>
          {e && !phone && <SourceBadge s={sourceOf(e)} className="ml-auto" />}
        </div>
      </div>
    </section>
  );
}

/** A search result or a top pick: icon, name, publisher and line in a wide row, the button at the end. Every row has one height
 *  (ARMORY-CARD-2): the text is up to four single lines beside the icon, all three centred on the row's middle. */
export function WideCard({ m, id, a, details }: CardProps) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  return (
    <article data-card={id} data-card-kind="row" className="flex h-24 min-w-0 items-center gap-3 rounded-2xl border bg-card px-3 transition-colors hover:border-primary/40 hover:bg-raised">
      <button type="button" className="flex h-full min-w-0 flex-1 items-center gap-3 rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => details(id)} aria-label={`Open ${name} page`}>
        <AppTile m={m} id={id} size="md" />
        <span className="flex min-w-0 flex-1 flex-col justify-center">
          <CardTitle m={m} id={id} />
          {e?.summary && <span data-card-summary className="truncate text-xs text-muted-foreground">{e.summary}</span>}
          {e && <SourceBadge s={sourceOf(e)} data={{ "data-card-source": "" }} className="mt-0.5" />}
        </span>
      </button>
      <div className="flex shrink-0 items-center">
        <CardButton m={m} id={id} a={a} details={details} />
      </div>
    </article>
  );
}
