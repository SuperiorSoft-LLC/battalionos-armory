// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: what the desktop and the phone Browse share: the search bar, the source filter, and the loading, error and empty
// states (drawn as deliberately as the rows: skeleton cards while the catalog loads, Retry when it failed, a way out of an empty
// search).
import { Boxes, CloudOff, SearchX, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button, EmptyState } from "../vendor/kit";
import { searchSuggestions, sourceOptions, type BrowseFilter, type BrowseSection } from "./catalogView";
import type { LocalRepo } from "./types";
import type { Model } from "./store";
import type { ArmoryActions } from "./parts";

export interface BrowseProps {
  m: Model;
  a: ArmoryActions;
  /** The search and the source filter: owned by the Armory so they survive a visit to an app page. */
  filter: BrowseFilter;
  setFilter: (f: BrowseFilter) => void;
  details: (id: string) => void;
  /** ARMORY-BROWSE-1: the linked local repos, so each has its section (with a hint when it offers nothing yet). */
  repos?: LocalRepo[] | null;
}

/** ARMORY-BROWSE-1: a source's section heading: the source's icon, its name and how many apps it offers. */
export function SectionHeading({ s }: { s: BrowseSection }) {
  return (
    <h3 className="flex min-w-0 items-baseline gap-2 text-base font-semibold">
      <span className="truncate">{s.title}</span>
      <span className="shrink-0 text-xs font-normal text-muted-foreground">{s.ids.length}</span>
    </h3>
  );
}

/** ARMORY-BROWSE-1: what an empty source's section says instead of nothing. */
export function SectionHint({ s }: { s: BrowseSection }) {
  return (
    <p className="rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground" data-section-hint={s.key}>
      {s.hint}
    </p>
  );
}

export function SearchBar({ filter, setFilter, large }: Pick<BrowseProps, "filter" | "setFilter"> & { large?: boolean }) {
  return (
    <div role="search" className={`flex items-center gap-2 rounded-full border bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 ${large ? "h-12" : "h-11"}`}>
      <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <input
        type="search"
        aria-label="Search apps"
        placeholder="Search apps"
        className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        value={filter.query}
        onChange={(e) => setFilter({ ...filter, query: e.target.value })}
      />
      {filter.query && (
        <button type="button" className="grid size-7 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setFilter({ ...filter, query: "" })} aria-label="Clear search">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** The source filter: All, then every source the catalog lists (GitHub, each local repo, a paired PC), as chips that scroll. */
export function SourceFilter({ m, filter, setFilter }: Pick<BrowseProps, "m" | "filter" | "setFilter">) {
  const options = sourceOptions(m);
  if (options.length < 2 && !filter.source) return null;
  const chip = (on: boolean) => `inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors ${on ? "border-primary/60 bg-primary/15 text-foreground" : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground"}`;
  return (
    <div role="radiogroup" aria-label="Source" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      <button type="button" role="radio" aria-checked={!filter.source} className={chip(!filter.source)} onClick={() => setFilter({ ...filter, source: null })}>
        All sources
      </button>
      {options.map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={filter.source === o.key} className={chip(filter.source === o.key)} onClick={() => setFilter({ ...filter, source: o.key })} title={o.key}>
          {o.label}
          <span className="text-muted-foreground">{o.count}</span>
        </button>
      ))}
    </div>
  );
}

/** Skeleton cards while the catalog is read for the first time. */
export function BrowseSkeleton({ phone }: { phone?: boolean }) {
  return (
    <div aria-busy="true" aria-label="Loading apps" className="flex flex-col gap-6">
      <div className={`animate-pulse rounded-3xl border bg-card ${phone ? "h-40" : "h-48"}`} />
      {[0, 1].map((r) => (
        <div key={r} className="flex flex-col gap-3">
          <div className="h-4 w-32 animate-pulse rounded bg-muted" />
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2, 3, 4].map((c) => (
              <div key={c} className={`shrink-0 animate-pulse rounded-2xl border bg-card ${phone ? "h-40 w-32" : "h-68 w-56"}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The state Browse is in when it has no rows to draw, or null when it has (a plain function, so the caller can test for null). */
export function browseState({ m, a, filter, setFilter, empty, phone, sections = 0 }: Pick<BrowseProps, "m" | "a" | "filter" | "setFilter"> & { empty: boolean; phone?: boolean; /** ARMORY-BROWSE-1: source sections to draw (an empty one shows its hint). */ sections?: number }): ReactNode {
  if (!m.catalog && m.catalogLoading) return <BrowseSkeleton phone={phone} />;
  if (!m.catalog && m.catalogError)
    return <EmptyState icon={<CloudOff />} title="The app list could not be loaded" hint={m.catalogError} action={<Button size="sm" onClick={a.reload}>Retry</Button>} />;
  if (!m.catalog) return <BrowseSkeleton phone={phone} />;
  if (m.catalog.apps.length === 0 && (sections === 0 || filter.query)) return <EmptyState icon={<Boxes />} title="No apps in the catalog yet" hint="Add a local repo, or publish an app to one: it shows here at once." />;
  if (empty && (sections === 0 || filter.query))
    return (
      <EmptyState
        icon={<SearchX />}
        title={filter.query ? `No apps match “${filter.query.trim()}”` : "No apps from this source"}
        hint={filter.source ? "Try All sources." : "Check the spelling, or search by what the app does or who publishes it."}
        action={
          <div className="flex flex-col items-center gap-3">
            {filter.query.trim() && <SearchSuggestions m={m} filter={filter} setFilter={setFilter} />}
            <Button size="sm" variant="outline" onClick={() => setFilter({ query: "", source: null })}>
              Clear search and filter
            </Button>
          </div>
        }
      />
    );
  return null;
}

/** ARMORY-SEARCH-1: what an empty search offers: "Did you mean" a nearby word the catalog uses, the catalog's own words to try, and
 *  All sources when a source filter is on. Each is one tap that runs that search. */
export function SearchSuggestions({ m, filter, setFilter }: Pick<BrowseProps, "m" | "filter" | "setFilter">) {
  const { didYouMean, tryWords } = searchSuggestions(m, filter);
  const chip = "inline-flex h-8 items-center rounded-full border bg-card px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground";
  if (!didYouMean && !tryWords.length && !filter.source) return null;
  return (
    <div className="flex max-w-md flex-col items-center gap-2 text-sm" data-search-suggestions>
      {didYouMean && (
        <p>
          Did you mean{" "}
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => setFilter({ ...filter, query: didYouMean })} data-did-you-mean={didYouMean}>
            {didYouMean}
          </button>
          ?
        </p>
      )}
      {filter.source && (
        <button type="button" className={chip} onClick={() => setFilter({ ...filter, source: null })} data-search-all-sources>
          Search all sources
        </button>
      )}
      {tryWords.length > 0 && (
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Try</span>
          <ul aria-label="Searches to try" className="flex flex-wrap justify-center gap-2">
            {tryWords.map((w) => (
              <li key={w}>
                <button type="button" className={chip} onClick={() => setFilter({ ...filter, query: w })} data-try-search={w}>
                  {w}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
