// SPDX-License-Identifier: Apache-2.0
// ARMORY-CARD-1: the page the card layout check measures: Browse on the in-memory Armory with the owner's "Dev" local repo (the
// same apps, names and publishers as ~/BattalionOS Files/Dev/local-repo, several installed so their button reads Open, one
// tool-only) beside the demo catalog's GitHub source, so a strip holds more cards than fit and scrolls.
import { createRoot } from "react-dom/client";
import "../../vendor/kit/styles.css";
import { App } from "../../src/App";
import { DEMO_CATALOG, localArmory } from "../../src/local";
import type { CatalogEntry, InstalledApp } from "../../src/types";

const dev = (id: string, name: string, version: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, name, version, source: "local:Dev", fromLocalRepo: true, compatible: true, publisher: "SuperiorSoft LLC", ...more });
const DEV: CatalogEntry[] = [
  dev("battalion-blog", "Blog (CRUD)", "0.4.2"),
  dev("battalion-calendar", "Calendar", "0.3.1"),
  dev("writer", "Writer", "0.1.2"),
  dev("files", "Files", "0.2.1"),
  dev("armory", "Armory", "1.3.2"),
  dev("services", "Services", "0.4.4"),
  dev("starbase-cli", "Starbase CLI", "0.1.0", { toolOnly: true }),
];
const inst = (id: string, name: string, version: string): InstalledApp => ({ id, name, version, state: "installed", channel: "local", channels: ["local"] }) as InstalledApp;
const installed: InstalledApp[] = [
  { ...inst("armory", "Armory", "1.3.2"), manager: true } as InstalledApp,
  inst("battalion-calendar", "Calendar", "0.3.1"),
  inst("files", "Files", "0.2.1"),
  inst("writer", "Writer", "0.1.2"),
];
const catalog = { ...DEMO_CATALOG, apps: [...DEV, ...DEMO_CATALOG.apps.filter((e) => !DEV.some((d) => d.id === e.id))] };
createRoot(document.getElementById("root")!).render(<App api={localArmory({ catalog, installed, stepMs: 0 })} />);
