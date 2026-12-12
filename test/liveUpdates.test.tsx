// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// FIX-TOOL-UPDATE-1 (QA-E2E-1: "Armory showed the 0.1.1 update only after the page was reloaded"): a version published while the
// Armory window stays open shows as an update when the window gets focus or the Installed tab opens, with no reload. One read
// at a time.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../src/App";
import { localArmory } from "../src/local";
import type { Catalog, InstalledApp } from "../src/types";

afterEach(cleanup);

const CATALOG: Catalog = { apps: [{ id: "kit", name: "Kit", source: "http://127.0.0.1/catalog.json", compatible: true, version: "0.1.0" }], rejected: [], sourceErrors: [], fromCache: false };
const KIT: InstalledApp = { id: "kit", version: "0.1.0", state: "installed", channel: "stable", name: "Kit", toolOnly: true };

/** The OS: a feed that offers `published` once the catalog (and so the feeds) is read again; `catalogs` counts the reads. */
function os() {
  const api = localArmory({ catalog: CATALOG, installed: [KIT] });
  const s = { published: null as string | null, offered: null as string | null, catalogs: 0, hold: null as null | (() => void) };
  api.catalog = async () => {
    s.catalogs++;
    if (s.hold) await new Promise<void>((r) => (s.hold = r));
    s.offered = s.published;
    return CATALOG;
  };
  api.listApps = async () => [{ ...KIT, available: s.offered ?? undefined }];
  return { api, s };
}

const updates = () => screen.getByRole("tab", { name: /Installed/ }).textContent;

describe("the update list follows a new version without a reload", () => {
  it("re-reads when the window gets focus", async () => {
    const { api, s } = os();
    render(<App api={api} />);
    await waitFor(() => expect(s.catalogs).toBe(1));
    expect(updates()).toMatch(/\)$/); // no update badge yet
    s.published = "0.1.1";
    await act(async () => void window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(updates()).toMatch(/\)1$/));
    expect(s.catalogs).toBe(2);
  });

  it("re-reads when the Installed tab opens", async () => {
    const { api, s } = os();
    render(<App api={api} />);
    await waitFor(() => expect(s.catalogs).toBe(1));
    s.published = "0.1.1";
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Installed/ }), { button: 0 });
    await waitFor(() => expect(screen.getByRole("button", { name: /Update Kit/ })).toBeTruthy());
    expect(s.catalogs).toBe(2);
  });

  it("makes one read of a burst of looks", async () => {
    const { api, s } = os();
    render(<App api={api} />);
    await waitFor(() => expect(s.catalogs).toBe(1));
    s.hold = () => {};
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("focus"));
      fireEvent.mouseDown(screen.getByRole("tab", { name: /Installed/ }), { button: 0 });
    });
    expect(s.catalogs).toBe(2);
    const release = s.hold!;
    s.hold = null;
    await act(async () => release());
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(s.catalogs).toBe(3);
  });
});
