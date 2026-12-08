// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-1: the page the card layout check measures: Browse on the in-memory Armory with the owner's "Dev" local repo (the
// same apps, names and publishers as ~/BattalionOS Files/Dev/local-repo, several installed so their button reads Open, one
// tool-only) beside the demo catalog's GitHub source, so a strip holds more cards than fit and scrolls.
import { createRoot } from "react-dom/client";
import "../../vendor/kit/styles.css";
import { App } from "../../src/App";
import { DEMO_CATALOG, localArmory } from "../../src/local";
import type { CatalogEntry, InstalledApp } from "../../src/types";
import armoryIcon from "../../icon.svg?url";

// ARMORY-CARD-3: on the owner's PC Armory and Services draw their own icons (the installed app's manifest icon; the Dev catalog
// entries carry none). The fixture gives them the same: Armory its real red cubes, Services a server glyph.
const SERVER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="2" stroke-linecap="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/></svg>')}`;

const dev = (id: string, name: string, version: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, name, version, source: "local:Dev", fromLocalRepo: true, compatible: true, publisher: "SuperiorSoft LLC", ...more });
const DEV: CatalogEntry[] = [
  dev("battalion-blog", "Blog (CRUD)", "0.4.2"),
  // ARMORY-CARD-4: mixed lines in one shelf: Calendar has a summary, its neighbours none, Starbase CLI is a Tool.
  dev("battalion-calendar", "Calendar", "0.3.1", { summary: "Your days, weeks and events" }),
  dev("writer", "Writer", "0.1.2"),
  dev("files", "Files", "0.2.1"),
  dev("armory", "Armory", "1.3.2"),
  dev("services", "Services", "0.4.4"),
  dev("starbase-cli", "Starbase CLI", "0.1.0", { toolOnly: true }),
];
const inst = (id: string, name: string, version: string, icon: string | null = null): InstalledApp => ({ id, name, version, icon, state: "installed", channel: "local", channels: ["local"] }) as InstalledApp;
const installed: InstalledApp[] = [
  { ...inst("armory", "Armory", "1.3.2", armoryIcon), manager: true } as InstalledApp,
  inst("battalion-calendar", "Calendar", "0.3.1"),
  inst("files", "Files", "0.2.1"),
  inst("writer", "Writer", "0.1.2"),
  inst("services", "Services", "0.4.4", SERVER),
];
// ARMORY-CARD-4: the GitHub shelf mixes too: Checklist has no summary, Gallery is Not compatible (demo data), the rest have one.
const demo = DEMO_CATALOG.apps.filter((e) => !DEV.some((d) => d.id === e.id)).map((e) => (e.id === "demo-tasks" ? { ...e, summary: undefined } : e));
// ARMORY-CARD-5: `?hero=noart` drops every screenshot, so the featured banner has no art (the owner's Dev data).
const noArt = new URLSearchParams(location.search).get("hero") === "noart";
const apps = [...DEV, ...demo].map((e) => (noArt ? { ...e, screenshots: undefined } : e));
const catalog = { ...DEMO_CATALOG, apps };
createRoot(document.getElementById("root")!).render(<App api={localArmory({ catalog, installed, stepMs: 0 })} />);
