// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: the store's app cards. Each shows the big icon, the name, the publisher, one line about the app, where it comes
// from and its one button (Get, or Open / Update when installed). Tapping the card (not the button) opens the app's page.
// ARMORY-CARD-2: laid out like the Microsoft Store. A tile's top is an art area edge to edge: the app's first screenshot fills it,
// otherwise its icon sits centred on a tinted ground, with the name and publisher centred under it and the footer (source and
// button) pinned to the bottom. A row centres its icon, text and button on one line and every row has the same height. The
// featured banner centres the icon and the text block, and its buttons start at the text's left edge.
// ARMORY-CARD-3 (QA-ARMORY-CARD-2): one tile height everywhere, the bare icon on a stronger ground (no box in a box), the featured
// art in its own area beside (or above) the text, and Top picks rows that sit in one panel.
// ARMORY-CARD-4 (QA-ARMORY-CARD-3): every part of a tile has a fixed height (the art area, the name, publisher and summary lines,
// the footer and its button slot) and the summary line is always there, empty or not, so in a shelf the icons, names,
// publishers, summaries and footers sit on one line whatever each app has (a summary or none, Not compatible, Tool).
import { iconOf, labelOf, type Model } from "./store";
import { AppIcon } from "./AppIcon";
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
      <span className={`flex h-5 max-w-full min-w-0 shrink-0 items-center ${center ? "justify-center" : ""}`}>
        <span data-card-name className="truncate text-sm leading-5 font-medium">{labelOf(m, id)}</span>
        <ToolBadge m={m} id={id} />
      </span>
      <span data-card-publisher className="h-4 max-w-full shrink-0 truncate text-xs leading-4 text-muted-foreground">{entryOf(m, id)?.publisher || "Unknown publisher"}</span>
    </>
  );
}

/** ARMORY-CARD-3: a tile's width. Browse sets `--tile-w` so a whole number of tiles fills a strip (Browse.tsx); elsewhere a tile is
 *  11rem wide. */
export const TILE_W = "w-[var(--tile-w,11rem)]";

/** ARMORY-CARD-3: an app's icon drawn bare on a tile's art ground (no box inside the art area): its own picture, or the glyph. */
function ArtIcon({ m, id }: { m: Model; id: string }) {
  const icon = iconOf(m, id);
  return (
    <span data-tile="art" className="grid size-20 place-items-center text-foreground/70 drop-shadow-md">
      <AppIcon icon={icon} className="size-20" />
    </span>
  );
}

/** ARMORY-CARD-4: a tile's art area height. Fixed, the same on every tile: it never grows or shrinks with the text under it. With the
 *  text block (pt-3, name h-5, publisher h-4, mt-1, summary h-4: 68px) and the footer (h-13) it fills the h-68 tile exactly. */
const ART_H = "h-[9.375rem]";

/** The card of a strip: a store shelf card. ARMORY-CARD-3: every tile has one height (h-68) in every section. ARMORY-CARD-4: every
 *  part of it has a fixed height too, and the one line about the app is always reserved (empty when the app has none), so the
 *  icons, names and footers of a shelf line up. `compact` is a narrower tile. */
export function ShelfCard({ m, id, a, details, compact }: CardProps & { compact?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  const art = artOf(m, id);
  return (
    <article
      data-card={id}
      data-card-kind="tile"
      className={`group flex shrink-0 snap-start flex-col overflow-hidden rounded-2xl border bg-card transition-colors hover:border-primary/40 hover:bg-raised ${compact ? "h-56 w-32" : `h-68 ${TILE_W}`}`}
    >
      <button type="button" className="flex min-w-0 shrink-0 flex-col items-stretch text-center outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50" onClick={() => details(id)} aria-label={`Open ${name} page`}>
        {/* The art area spans the card edge to edge: the screenshot covers it, or the bare icon sits centred on a tinted ground. */}
        <span data-card-art={art ? "image" : "icon"} className={`relative grid w-full shrink-0 place-items-center overflow-hidden bg-gradient-to-br from-primary/40 via-primary/20 to-primary/5 ${compact ? "h-24" : ART_H}`}>
          {art ? <img src={art} alt="" draggable={false} className="absolute inset-0 size-full object-cover" /> : <ArtIcon m={m} id={id} />}
        </span>
        <span className="flex w-full min-w-0 flex-col items-center px-3 pt-3">
          <CardTitle m={m} id={id} center />
          {!compact && (
            <span data-card-summary aria-hidden={e?.summary ? undefined : true} className="mt-1 h-4 max-w-full shrink-0 truncate text-xs leading-4 text-muted-foreground">
              {e?.summary ?? ""}
            </span>
          )}
        </span>
      </button>
      {/* The footer sits on the card's bottom edge with one height; the button sits in a slot of one height, so a "Not compatible"
          note lines up with a Get button. The source label takes the room the button leaves (truncated only past it). */}
      <div data-card-footer className={`mt-auto flex min-w-0 shrink-0 items-center gap-2 ${compact ? "flex-col p-3" : "h-13 justify-between px-3"}`}>
        {e ? <SourceBadge s={sourceOf(e)} data={{ "data-card-source": "" }} short className="min-w-0" /> : <span />}
        <span data-card-slot className={`flex h-7 items-center ${compact ? "w-full" : "shrink-0"}`}>
          <CardButton m={m} id={id} a={a} details={details} className={compact ? "w-full" : "shrink-0"} />
        </span>
      </div>
    </article>
  );
}

/** The featured app at the top of Browse: a wide banner with the big icon, the line about it and a large button. ARMORY-CARD-3: the
 *  app's first screenshot, when it has one, has its own area (the right part of the banner, a band across the top on a phone),
 *  edge to edge; it never sits under the text, which stays on the banner's own ground in light and dark. */
export function HeroCard({ m, id, a, details, phone }: CardProps & { phone?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  const art = artOf(m, id);
  const artArea = art && (
    // ARMORY-CARD-5: a wider slice of the screenshot (45% of the banner, was 40%).
    <div data-hero-art-area className={`relative shrink-0 overflow-hidden ${phone ? "h-32 w-full" : "w-[45%]"}`}>
      <img data-hero-art src={art} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-cover" />
    </div>
  );
  // ARMORY-CARD-5 (owner: "either full screen or centered for images"): with no art on the desktop banner, the icon, text and
  // buttons are one group centred in the banner, not pinned left with an empty right side. With art, the group stays left of it.
  const centred = !art && !phone;
  return (
    <section
      aria-label={`Featured: ${name}`}
      data-hero={id}
      className={`relative flex overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/25 via-card to-card ${phone ? "flex-col" : "min-h-56"}`}
    >
      {phone && artArea}
      {/* A soft glow behind the icon, the store banner's light (only when no art takes the banner's side). */}
      {!art && <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-64 rounded-full bg-primary/20 blur-3xl" />}
      <div data-hero-body className={`relative flex min-w-0 flex-1 items-center ${centred ? "justify-center" : ""} ${phone ? "gap-4 p-4" : "p-6"}`}>
        <div data-hero-content className={`flex min-w-0 items-center ${centred ? "max-w-full" : "flex-1"} ${phone ? "gap-4" : "gap-6"}`}>
          <AppTile m={m} id={id} size={phone ? "lg" : "xl"} />
          {/* One column: the label, name, publisher, source, line and buttons all start at the same left edge. */}
          <div data-hero-text className={`flex min-w-0 flex-col gap-1 ${centred ? "" : "flex-1"}`}>
            <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">Featured</span>
            <span className="flex min-w-0 items-center">
              <h2 className={`truncate font-semibold ${phone ? "text-xl" : "text-3xl"}`}>{name}</h2>
              <ToolBadge m={m} id={id} />
            </span>
            <span className="truncate text-sm text-muted-foreground">{e?.publisher || "Unknown publisher"}</span>
            {/* ARMORY-CARD-5: the source on its own line under the publisher, on the text's left edge (it no longer wraps or floats
                at the end of the button row). */}
            {e && !phone && <SourceBadge s={sourceOf(e)} data={{ "data-hero-source": "" }} className="self-start" />}
            {e?.summary && <p className={`mt-1 line-clamp-2 max-w-prose ${phone ? "text-sm" : "text-base"}`}>{e.summary}</p>}
            <div data-hero-actions className={`flex flex-wrap items-center gap-2 ${phone ? "mt-2" : "mt-4"}`}>
              <CardButton m={m} id={id} a={a} details={details} size={phone ? "default" : "lg"} className={phone ? "flex-1" : "min-w-28"} />
              <button type="button" className="rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => details(id)} aria-label={`Open ${name} page`}>
                Details
              </button>
            </div>
          </div>
        </div>
      </div>
      {!phone && artArea}
    </section>
  );
}

/** A search result or a top pick: icon, name, publisher and line in a wide row, the button at the end. Every row has one height
 *  (ARMORY-CARD-2): the text is up to four single lines beside the icon, all three centred on the row's middle. */
export function WideCard({ m, id, a, details, inPanel }: CardProps & { /** ARMORY-CARD-3: a row of a panel (Top picks): no border of its own, the panel divides the rows. */ inPanel?: boolean }) {
  const e = entryOf(m, id);
  const name = labelOf(m, id);
  return (
    <article data-card={id} data-card-kind="row" className={`flex h-24 min-w-0 items-center gap-3 px-3 transition-colors hover:bg-raised ${inPanel ? "" : "rounded-2xl border bg-card hover:border-primary/40"}`}>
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
