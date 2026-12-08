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
import type { ReactNode } from "react";
import { browseView } from "./catalogView";
import { HeroCard, ShelfCard, WideCard } from "./AppCard";
import { browseState, SearchBar, SectionHeading, SectionHint, SourceFilter, type BrowseProps } from "./browseParts";

/** One horizontal row of cards with its title and how many apps it holds. */
export function ShelfRow({ title, ids, children }: { title: string; ids: string[]; children: (id: string) => ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3">
      <h3 className="flex items-baseline gap-2 text-base font-semibold">
        {title}
        <span className="text-xs font-normal text-muted-foreground">{ids.length}</span>
      </h3>
      <div data-strip className="flex snap-x gap-3 overflow-x-auto pb-2">{ids.map(children)}</div>
    </section>
  );
}

export function Browse(p: BrowseProps) {
  const { m, a, filter, setFilter, details, repos } = p;
  const v = browseView(m, filter, repos);
  const state = browseState({ m, a, filter, setFilter, empty: v.results ? v.results.length === 0 : v.total === 0, sections: v.sections.length });
  const picks = v.featured.filter((id) => id !== v.hero).slice(0, 3);
  return (
    <div data-browse className="mx-auto flex w-full max-w-6xl flex-col gap-5">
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
                    {picks.map((id) => (
                      <WideCard key={id} m={m} id={id} a={a} details={details} />
                    ))}
                  </section>
                )}
              </div>
            )}
            {v.sections.map((s) => (
              <section key={s.key} aria-label={s.title} data-section={s.key} data-source-kind={s.kind} className="flex min-w-0 flex-col gap-3">
                <SectionHeading s={s} />
                {s.ids.length ? (
                  <div data-strip className="flex snap-x gap-3 overflow-x-auto pb-2">
                    {s.ids.map((id) => (
                      <ShelfCard key={id} m={m} id={id} a={a} details={details} />
                    ))}
                  </div>
                ) : (
                  <SectionHint s={s} />
                )}
              </section>
            ))}
          </>
        ))}
    </div>
  );
}
