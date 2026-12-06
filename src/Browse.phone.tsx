// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: Browse on a phone, the sibling of Browse.tsx. Same state (catalogView.ts), drawn for a finger: the search bar stays at
// the top while the page scrolls, the source filter is a row of chips to swipe, the featured app is one full-width card, and each
// category is a row of narrow tiles to swipe. A search lists the matches one under the other.
import { browseView } from "./catalogView";
import { HeroCard, ShelfCard, WideCard } from "./AppCard";
import { ShelfRow } from "./Browse";
import { browseState, SearchBar, SourceFilter, type BrowseProps } from "./browseParts";

export function BrowsePhone(p: BrowseProps) {
  const { m, a, filter, setFilter, details } = p;
  const v = browseView(m, filter);
  const state = browseState({ m, a, filter, setFilter, empty: v.results ? v.results.length === 0 : v.total === 0, phone: true });
  return (
    <div data-browse="phone" className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 -mx-3 flex flex-col gap-2 bg-background/95 px-3 pt-1 pb-2 backdrop-blur">
        <SearchBar filter={filter} setFilter={setFilter} />
        <SourceFilter m={m} filter={filter} setFilter={setFilter} />
      </div>
      {state ??
        (v.results ? (
          <section aria-label="Search results" className="flex flex-col gap-2">
            <h3 className="text-sm text-muted-foreground">
              {v.results.length} {v.results.length === 1 ? "app" : "apps"} found
            </h3>
            {v.results.map((id) => (
              <WideCard key={id} m={m} id={id} a={a} details={details} />
            ))}
          </section>
        ) : (
          <>
            {v.hero && <HeroCard m={m} id={v.hero} a={a} details={details} phone />}
            {v.shelves.map((s) => (
              <ShelfRow key={s.key} title={s.title} ids={s.ids}>
                {(id) => <ShelfCard key={id} m={m} id={id} a={a} details={details} compact />}
              </ShelfRow>
            ))}
          </>
        ))}
    </div>
  );
}
