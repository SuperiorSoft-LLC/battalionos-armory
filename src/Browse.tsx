// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: Browse, drawn as a store (desktop width). A big search bar, the source filter, a featured banner with the top picks
// beside it, then the apps. A search shows the matching apps as wide cards instead. Its phone sibling is Browse.phone.tsx; the
// state is the same (catalogView.ts).
// ARMORY-BROWSE-1: the apps are one section per source (each paired PC, each local repo, then the remote catalogs), each a row of
// cards; an app several sources list shows once; an empty source shows a short hint.
// ARMORY-CARD-1: a strip spans exactly its section (no negative margin) and keeps its cards inside its own padding; the scroll
// padding equals that padding, so snapping never scrolls the first card's border under the edge.
// ARMORY-CARD-2: a strip has no side padding: its first card starts on the same left edge as the section title, the search bar and
// the banner (a card's border is inside its box and its focus ring is inset, so nothing is clipped at the edge).
// ARMORY-CARD-3 (QA-ARMORY-CARD-2): no card is ever sliced at a strip's edge. The page is a size container and sets the tile width
// (--tile-w) so a whole number of tiles fills its width (at least 200px each); a strip snaps to card edges, ‹ › in its
// heading scroll it by the cards that fit, and its edge fades while there is more to scroll that way. A source with only a few apps
// (SMALL_SHELF or fewer) is no lonely strip: it keeps its place and folds into a grid of rows that fills the width. Top picks is one panel of rows.
// ARMORY-CARD-4 (QA-ARMORY-CARD-3): strips snap to whole cards, so no edge fades (a fade dimmed a card that was fully in view);
// the ‹ › arrows say there is more. Home and End jump to a focused strip's start and end. A small source's rows are half width
// from 624px up (one app is one half-width row, like each of two), not a full-width bar.
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { browseView, type BrowseSection } from "./catalogView";
import { HeroCard, ShelfCard, WideCard } from "./AppCard";
import { browseState, SearchBar, SectionHeading, SectionHint, SourceFilter, type BrowseProps } from "./browseParts";

/** A source with this many apps or fewer has no strip of its own: its apps are rows that fill the width. */
export const SMALL_SHELF = 2;

/** How many tiles fit the page's width (a tile is at least 200px wide, room for the source label beside the button), as container
 *  query steps; with --tile-w these make a whole number of tiles fill a strip at any width. */
const TILE_GRID =
  "[--n:2] @min-[624px]:[--n:3] @min-[836px]:[--n:4] @min-[1048px]:[--n:5] @min-[1260px]:[--n:6] [--tile-w:calc((100cqw_-_(var(--n)_-_1)_*_0.75rem)_/_var(--n))]";

/** Where a strip is scrolled: whether there is more to see to its left and to its right. */
function useStripEdges() {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const read = useCallback(() => {
    const s = ref.current;
    if (!s) return;
    const max = s.scrollWidth - s.clientWidth;
    setEdge((o) => {
      const n = { left: s.scrollLeft > 1, right: s.scrollLeft < max - 1 };
      return n.left === o.left && n.right === o.right ? o : n;
    });
  }, []);
  useEffect(() => {
    read();
    const s = ref.current;
    if (!s || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(s);
    for (const c of s.children) ro.observe(c);
    return () => ro.disconnect();
  }, [read]);
  /** Scroll one page: as many whole cards as the strip shows. */
  const page = (dir: 1 | -1) => {
    const s = ref.current;
    if (!s) return;
    const card = s.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(s).columnGap) || 0;
    const step = card ? card.offsetWidth + gap : s.clientWidth;
    const n = Math.max(1, Math.floor((s.clientWidth + gap) / step));
    s.scrollBy({ left: dir * n * step, behavior: "smooth" });
  };
  return { ref, edge, read, page };
}

const ARROW = "grid size-8 place-items-center rounded-full border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40";

/** One source's horizontal row of tiles: its heading with ‹ › (shown while the strip has more than fits), then the strip. */
export function Shelf({ s, children }: { s: BrowseSection; children: ReactNode }) {
  const { ref, edge, read, page } = useStripEdges();
  const more = edge.left || edge.right;
  // Home and End, on the focused strip, jump to its first and last cards.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const s = ref.current;
    if (!s || e.target !== s || (e.key !== "Home" && e.key !== "End")) return;
    e.preventDefault();
    s.scrollTo({ left: e.key === "Home" ? 0 : s.scrollWidth - s.clientWidth, behavior: "smooth" });
  };
  return (
    <section aria-label={s.title} data-section={s.key} data-source-kind={s.kind} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <SectionHeading s={s} />
        {more && (
          <div data-strip-arrows className="flex shrink-0 gap-1.5">
            <button type="button" className={ARROW} disabled={!edge.left} onClick={() => page(-1)} aria-label={`Scroll ${s.title} back`}>
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" className={ARROW} disabled={!edge.right} onClick={() => page(1)} aria-label={`Scroll ${s.title} forward`}>
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>
      {/* The strip scrolls by mouse wheel (shift or a sideways wheel), touch, ‹ › or, when focused, the arrow keys, Home and End. */}
      <div
        ref={ref}
        data-strip
        data-strip-more={edge.right ? (edge.left ? "both" : "right") : edge.left ? "left" : "none"}
        tabIndex={more ? 0 : -1}
        aria-label={more ? `${s.title} apps` : undefined}
        role={more ? "group" : undefined}
        onScroll={read}
        onKeyDown={onKeyDown}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto rounded-2xl pb-2 outline-none [scrollbar-width:thin] focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {children}
      </div>
    </section>
  );
}

/** ARMORY-CARD-3: a source with only a few apps, folded into a grid of rows instead of a lonely tile at the left of an empty strip.
 *  ARMORY-CARD-4: two columns from 624px up, so one app is a half-width row (the width of each of two), not a full-width bar. */
function SmallShelf({ s, row }: { s: BrowseSection; row: (id: string) => ReactNode }) {
  return (
    <section aria-label={s.title} data-section={s.key} data-source-kind={s.kind} className="flex min-w-0 flex-col gap-3">
      <SectionHeading s={s} />
      <div data-shelf-grid className="grid grid-cols-1 gap-3 @min-[624px]:grid-cols-2">
        {s.ids.map(row)}
      </div>
    </section>
  );
}

/** A source with this many apps or fewer is folded into rows (SmallShelf). */
export const isSmallShelf = (s: BrowseSection) => s.ids.length > 0 && s.ids.length <= SMALL_SHELF;

export function Browse(p: BrowseProps) {
  const { m, a, filter, setFilter, details, repos } = p;
  const v = browseView(m, filter, repos);
  const state = browseState({ m, a, filter, setFilter, empty: v.results ? v.results.length === 0 : v.total === 0, sections: v.sections.length });
  const picks = v.featured.filter((id) => id !== v.hero).slice(0, 3);
  const tile = (id: string) => <ShelfCard key={id} m={m} id={id} a={a} details={details} />;
  const row = (id: string) => <WideCard key={id} m={m} id={id} a={a} details={details} />;
  return (
    <div className="@container mx-auto w-full max-w-6xl">
      <div data-browse className={`flex w-full flex-col gap-5 ${TILE_GRID}`}>
        <div className="flex flex-col gap-3">
          <SearchBar filter={filter} setFilter={setFilter} large />
          <SourceFilter m={m} filter={filter} setFilter={setFilter} />
        </div>
        {state ??
          (v.results ? (
            <section aria-label="Search results" className="flex flex-col gap-3">
              <h3 className="text-sm text-muted-foreground">
                {v.results.length} {v.results.length === 1 ? "app" : "apps"} found
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-3">
                {v.results.map((id) => (
                  <WideCard key={id} m={m} id={id} a={a} details={details} />
                ))}
              </div>
            </section>
          ) : (
            <>
              {v.hero && (
                <div className={`grid gap-4 ${picks.length ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
                  <HeroCard m={m} id={v.hero} a={a} details={details} />
                  {picks.length > 0 && (
                    <section aria-label="Top picks" className="flex min-w-0 flex-col gap-2">
                      <h3 className="text-base font-semibold">Top picks</h3>
                      {/* One panel, the rows divided by lines (the store's "Trending" list), not a card per pick. */}
                      <div data-picks className="flex min-w-0 flex-col divide-y overflow-hidden rounded-2xl border bg-card">
                        {picks.map((id) => (
                          <WideCard key={id} m={m} id={id} a={a} details={details} inPanel />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
              {v.sections.map((r) =>
                isSmallShelf(r) ? (
                  <SmallShelf key={r.key} s={r} row={row} />
                ) : r.ids.length ? (
                  <Shelf key={r.key} s={r}>
                    {r.ids.map(tile)}
                  </Shelf>
                ) : (
                  <section key={r.key} aria-label={r.title} data-section={r.key} data-source-kind={r.kind} className="flex min-w-0 flex-col gap-3">
                    <SectionHeading s={r} />
                    <SectionHint s={r} />
                  </section>
                ),
              )}
            </>
          ))}
      </div>
    </div>
  );
}
