// SPDX-License-Identifier: Apache-2.0
// ARMORY-SEARCH-1: the Armory's search, pure so it is tested without a window. An app is found by its name, id, publisher, summary,
// description, category, catalog keywords and tags, and the commands it puts on the BattalionOS Path, with forgiving matching: case
// and accents do not matter, a plural finds the singular ("websites" finds "website"), a joined name is split ("StarbaseCMS" is found
// by "cms") and a small typo still finds the word ("webiste"). Results come best match first. When nothing matches, the search
// offers a nearby word the catalog does use, and a few of the catalog's own words to try. Nothing here names an app or a source.
import type { CatalogEntry } from "./types";

/** What a field is worth when a query word is found in it: the name counts most, the long description least. */
export const FIELD_WEIGHT = { name: 8, keyword: 6, publisher: 4, command: 4, summary: 3, category: 3, description: 2, source: 1 } as const;
export type SearchField = keyof typeof FIELD_WEIGHT;
/** The shortest query word a typo is forgiven in (shorter words must match exactly or as a prefix). */
export const TYPO_MIN = 5;
/** From this length on, two typos are forgiven instead of one. */
export const TYPO_TWO = 8;
/** How many words a "no results" page offers to try. */
export const SUGGEST_MAX = 6;

/** The words of a text: lower case, no accents, split at anything that is not a letter or a digit and at a camelCase or ALLCAPS
 *  join ("StarbaseCMS" gives "starbase", "cms" and the joined "starbasecms"). */
export function words(text: string | null | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const raw of text.normalize("NFKD").replace(/[̀-ͯ]/g, "").split(/[^\p{L}\p{N}]+/u)) {
    if (!raw) continue;
    const parts = raw.split(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})|(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})/u);
    for (const p of parts) out.push(p.toLowerCase());
    if (parts.length > 1) out.push(raw.toLowerCase());
  }
  return out;
}

/** A word without its plural ending: "websites" -> "website", "libraries" -> "library", "boxes" -> "box"; "class" stays. */
export function stem(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(xes|ches|shes|sses|zes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

/** Edit distance (insert, delete, change, swap two neighbours), stopping early once it passes `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const w = b.length + 1;
  // Three rows of the table, flat: the one two back (for a swap), the last one, and the one being filled.
  let back = new Array<number>(w).fill(0);
  let last = Array.from({ length: w }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = new Array<number>(w).fill(0);
    row[0] = i;
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a.charCodeAt(i - 1) === b.charCodeAt(j - 1);
      let d = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) d = Math.min(d, back[j - 2]! + 1);
      row[j] = d;
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    back = last;
    last = row;
  }
  return last[b.length]!;
}

const typos = (w: string): number => (w.length >= TYPO_TWO ? 2 : w.length >= TYPO_MIN ? 1 : 0);

/** How well one query word matches one word of an app: 3 the same word (or plural), 2 the start of it, 1 a small typo, 0 not at all. */
export function wordMatch(query: string, word: string): number {
  const q = stem(query);
  const w = stem(word);
  if (q === w || query === word) return 3;
  if (word.startsWith(query) || w.startsWith(q)) return 2;
  const max = typos(q);
  if (max && distance(q, w, max) <= max) return 1;
  // A typo in the part typed so far: "starbsae" still finds "starbase".
  if (max && w.length > q.length && distance(q, w.slice(0, q.length), max) <= max) return 1;
  return 0;
}

/** The text of an entry the search looks at, field by field. `name` is the label the Armory shows, `source` the source badge. */
export interface SearchText { name: string; source?: string | null }
export function fieldsOf(e: CatalogEntry, t: SearchText): Record<SearchField, string[]> {
  return {
    name: [...words(t.name), ...words(e.name), ...words(e.id)],
    keyword: [...(e.keywords ?? []), ...(e.tags ?? [])].flatMap((k) => words(k)),
    publisher: words(e.publisher),
    command: (e.cli ?? []).flatMap((c) => words(c.name)),
    summary: words(e.summary),
    category: words(e.category),
    description: words(e.description),
    source: words(t.source),
  };
}

/** How well `query` matches the entry: 0 when one of its words is found nowhere, else higher for a better match. */
export function score(e: CatalogEntry, t: SearchText, query: string): number {
  const qs = words(query);
  if (!qs.length) return 1;
  const fields = fieldsOf(e, t);
  let total = 0;
  for (const q of qs) {
    let best = 0;
    for (const f of Object.keys(fields) as SearchField[]) for (const w of fields[f]) best = Math.max(best, wordMatch(q, w) * FIELD_WEIGHT[f]);
    if (!best) return 0;
    total += best;
  }
  return total;
}

/** What a search that found nothing offers: a nearby word the catalog uses ("Did you mean"), and some of its words to try. */
export interface Suggestions { didYouMean: string | null; tryWords: string[] }

/** `entries`: what the search ran over (after the source filter). The words to try are the catalog's categories and keywords, the
 *  ones most apps share first; "did you mean" is the closest of every word the catalog uses, within a few typos. */
export function suggestionsFor(entries: CatalogEntry[], query: string): Suggestions {
  const qs = words(query);
  const vocab = new Map<string, number>();
  const tryCount = new Map<string, { label: string; n: number }>();
  for (const e of entries) {
    for (const w of new Set([...words(e.name), ...words(e.summary), ...words(e.description), ...words(e.category), ...[...(e.keywords ?? []), ...(e.tags ?? [])].flatMap((k) => words(k))]))
      if (w.length >= 3 && !/^\d+$/.test(w)) vocab.set(w, (vocab.get(w) ?? 0) + 1);
    for (const label of [e.category, ...(e.keywords ?? []), ...(e.tags ?? [])]) {
      const k = label?.trim();
      if (!k) continue;
      const key = k.toLowerCase();
      tryCount.set(key, { label: tryCount.get(key)?.label ?? k, n: (tryCount.get(key)?.n ?? 0) + 1 });
    }
  }
  let didYouMean: string | null = null;
  if (qs.length) {
    const fixed = qs.map((q) => {
      let best: { w: string; d: number; n: number } | null = null;
      for (const [w, n] of vocab) {
        const max = Math.max(1, typos(q)) + (q.length >= 5 ? 1 : 0);
        const d = distance(stem(q), stem(w), max);
        if (d <= max && (!best || d < best.d || (d === best.d && n > best.n))) best = { w, d, n };
      }
      return best?.w ?? null;
    });
    const joined = fixed.every(Boolean) ? fixed.join(" ") : null;
    if (joined && joined !== qs.join(" ")) didYouMean = joined;
  }
  const tryWords = [...tryCount.values()]
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .slice(0, SUGGEST_MAX)
    .map((x) => x.label);
  return { didYouMean, tryWords };
}
