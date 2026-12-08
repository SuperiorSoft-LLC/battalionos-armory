// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-SEARCH-1: Browse finds an app by what it does (description, keywords, tags, the commands it ships) with forgiving matching,
// offers words to try when nothing matches, and a tools-only app's page says what it is, how to start it and where its docs are.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppDetail } from "../src/AppDetail";
import { AppDetailPhone } from "../src/AppDetail.phone";
import { Browse } from "../src/Browse";
import { BrowsePhone } from "../src/Browse.phone";
import { browseView, searchSuggestions, type BrowseFilter } from "../src/catalogView";
import type { ArmoryActions } from "../src/parts";
import { distance, stem, suggestionsFor, wordMatch, words } from "../src/search";
import { initial, reduce, type Model } from "../src/store";
import type { Catalog, CatalogEntry, InstalledApp, InstalledTool } from "../src/types";

afterEach(cleanup);

const SRC = "https://apps.example.org/catalog.json";
const e = (id: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, source: SRC, compatible: true, version: "1.0.0", ...more });
const SERVICES = e("services", { name: "Services", publisher: "SuperiorSoft", summary: "Run servers on this PC", description: "Install and run websites, databases and a headless CMS on this PC.", category: "Developer" });
const CLI = e("starbase-cli", { name: "Starbase CLI", publisher: "SuperiorSoft", summary: "Edit a Starbase backend", toolOnly: true, cli: [{ name: "starbase", kind: "cli" }], keywords: ["backend", "api"], tags: ["Developer"] });
const NOTES = e("notes", { name: "Notes", publisher: "Acme", summary: "Write things down", category: "Productivity" });
const JOINED = e("cms", { name: "StarbaseCMS", publisher: "SuperiorSoft" });
const APPS = [NOTES, SERVICES, CLI, JOINED];
const model = (apps: CatalogEntry[] = APPS, installed: InstalledApp[] = [], tools: InstalledTool[] = []): Model => {
  const catalog: Catalog = { apps, rejected: [], sourceErrors: [], fromCache: false };
  return reduce(reduce(reduce(initial, { type: "catalog-loaded", catalog }), { type: "installed-loaded", apps: installed }), { type: "tools-loaded", tools });
};
const find = (query: string, m = model()) => browseView(m, { query, source: null }).results;
const actions = (): ArmoryActions => ({ install: vi.fn(), update: vi.fn(), updateNow: vi.fn(), later: vi.fn(), rollback: vi.fn(), setChannel: vi.fn(), remove: vi.fn(), dismiss: vi.fn(), open: vi.fn(), reload: vi.fn() });

describe("the words of a text", () => {
  it("are lower case without accents, split at punctuation and at a camelCase or ALLCAPS join", () => {
    expect(words("StarbaseCMS")).toEqual(["starbase", "cms", "starbasecms"]);
    expect(words("Café-Bar, v2")).toEqual(["cafe", "bar", "v", "2", "v2"]);
    expect(words(null)).toEqual([]);
  });
  it("lose a plural ending", () => {
    expect([stem("websites"), stem("libraries"), stem("boxes"), stem("class"), stem("cms")]).toEqual(["website", "library", "box", "class", "cms"]);
  });
  it("count an edit distance with a swap as one", () => {
    expect(distance("webiste", "website", 2)).toBe(1);
    expect(distance("kitten", "sitting", 3)).toBe(3);
    expect(distance("abc", "abcdefgh", 2)).toBe(3);
  });
  it("forgive a typo only in a word long enough to carry one", () => {
    expect(wordMatch("webiste", "website")).toBe(1);
    expect(wordMatch("site", "size")).toBe(0);
    expect(wordMatch("star", "starbase")).toBe(2);
    expect(wordMatch("Websites".toLowerCase(), "website")).toBe(3);
  });
});

describe("the search", () => {
  it("finds an app by its description (the QA case: 'website' and 'cms' found nothing)", () => {
    expect(find("website")).toEqual(["services"]);
    expect(find("cms")).toEqual(["cms", "services"]);
  });
  it("finds an app by its catalog keywords and tags, and by the commands it ships", () => {
    expect(find("backend")).toEqual(["starbase-cli"]);
    expect(find("starbase")).toEqual(["starbase-cli", "cms"]);
    expect(find("api")).toEqual(["starbase-cli"]);
  });
  it("forgives case, plurals and a small typo", () => {
    expect(find("WEBSITES")).toEqual(["services"]);
    expect(find("webiste")).toEqual(["services"]);
    expect(find("databse")).toEqual(["services"]);
  });
  it("needs every word, and puts a name match before a description match", () => {
    expect(find("headless cms")).toEqual(["services"]);
    expect(find("notes website")).toEqual([]);
    expect(find("superiorsoft")).toEqual(["services", "starbase-cli", "cms"]);
  });
  it("still finds by name, publisher and category", () => {
    expect(find("note")).toEqual(["notes"]);
    expect(find("acme")).toEqual(["notes"]);
    expect(find("productivity")).toEqual(["notes"]);
  });
});

describe("the suggestions of an empty search", () => {
  it("offer a nearby word the catalog uses, and its categories and keywords, most shared first", () => {
    const s = suggestionsFor(APPS, "websitez builder");
    expect(s.tryWords).toEqual(["Developer", "Productivity", "backend", "api"]);
    expect(suggestionsFor(APPS, "databsaes").didYouMean).toBe("databases");
    expect(suggestionsFor(APPS, "zzzzzz").didYouMean).toBeNull();
  });
  it("only look at the apps of the picked source", () => {
    const other = e("other", { source: "local:Dev", fromLocalRepo: true, category: "Games" });
    expect(searchSuggestions(model([...APPS, other]), { query: "x", source: "local:Dev" }).tryWords).toEqual(["Games"]);
  });
});

for (const [width, Page, Store] of [["phone", AppDetailPhone, BrowsePhone], ["desktop", AppDetail, Browse]] as const) {
  describe(`ARMORY-SEARCH-1 at ${width} width`, () => {
    const store = (filter: BrowseFilter, setFilter = vi.fn(), m = model()) => ({ setFilter, ...render(<Store m={m} a={actions()} filter={filter} setFilter={setFilter} details={vi.fn()} />) });
    const page = (id: string, m = model()) => render(<Page m={m} id={id} a={actions()} back={vi.fn()} />);

    it("shows the app a description search finds", () => {
      store({ query: "website", source: null });
      expect(screen.getByRole("region", { name: "Search results" }).textContent).toContain("Services");
    });
    it("offers 'did you mean' and words to try when nothing matches; each runs that search", () => {
      const { container, setFilter } = store({ query: "datbsaes", source: null }, vi.fn(), model([NOTES, e("db", { name: "Store", description: "Keeps databases", category: "Developer" })]));
      fireEvent.click(container.querySelector<HTMLElement>("[data-did-you-mean]")!);
      expect(setFilter).toHaveBeenLastCalledWith({ query: "databases", source: null });
      expect([...container.querySelectorAll<HTMLElement>("[data-try-search]")].map((b) => b.dataset.trySearch)).toEqual(["Productivity", "Developer"]);
      fireEvent.click(screen.getByRole("button", { name: "Developer" }));
      expect(setFilter).toHaveBeenLastCalledWith({ query: "Developer", source: null });
    });
    it("offers all sources when a source filter hides the match", () => {
      const { setFilter } = store({ query: "nothing-here", source: SRC });
      fireEvent.click(screen.getByRole("button", { name: "Search all sources" }));
      expect(setFilter).toHaveBeenLastCalledWith({ query: "nothing-here", source: null });
    });

    it("labels a tools-only app's page 'Command-line tool' and says how to start it when the publisher wrote nothing", () => {
      const bare = e("starbase-cli", { name: "Starbase CLI", toolOnly: true, cli: [{ name: "starbase", kind: "cli" }] });
      const { container } = page("starbase-cli", model([bare]));
      expect(container.querySelector("[data-tool-kind=starbase-cli]")?.textContent).toContain("Command-line tool");
      expect(screen.getByRole("region", { name: "About this tool" }).textContent).toContain("Start it by typing “starbase” in a terminal.");
      expect(screen.queryByText("The publisher wrote no description.")).toBeNull();
    });
    it("shows the package's description, notes, commands and docs link", () => {
      const full = { ...CLI, description: "The Starbase terminal editor.", notes: "Adds roles.", docs: "https://docs.example.org/starbase" };
      const { container } = page("starbase-cli", model([full]));
      expect(screen.getByText("The Starbase terminal editor.")).toBeTruthy();
      expect(screen.getByText("Adds roles.")).toBeTruthy();
      expect([...container.querySelectorAll("[data-tool]")].map((t) => t.textContent)).toEqual(["starbaseCommand"]);
      expect(container.querySelector<HTMLAnchorElement>("[data-docs-link]")?.href).toBe("https://docs.example.org/starbase");
    });
    it("once installed, tells the person which command to type (there is no Open)", () => {
      const m = model([CLI], [{ id: "starbase-cli", version: "1.0.0", state: "installed", channel: "stable", toolOnly: true }], [{ name: "starbase", kind: "cli", app: "starbase-cli" }]);
      const { container } = page("starbase-cli", m);
      expect(container.querySelector("[data-try-command]")?.textContent).toContain("starbase");
      expect(screen.queryByRole("button", { name: "Open" })).toBeNull();
    });
    it("calls an MCP-only package an MCP server, and leaves an app with a window as it was", () => {
      const mcp = e("mcp", { name: "Helper", toolOnly: true, cli: [{ name: "helper", kind: "mcp" }] });
      const { container } = page("mcp", model([mcp, NOTES]));
      expect(container.querySelector("[data-tool-kind=mcp]")?.textContent).toContain("MCP server");
      cleanup();
      const notes = page("notes", model([mcp, NOTES]));
      expect(notes.container.querySelector("[data-tool-kind], [data-tool-badge]")).toBeNull();
      expect(screen.getByRole("region", { name: "About this app" })).toBeTruthy();
    });
  });
}
