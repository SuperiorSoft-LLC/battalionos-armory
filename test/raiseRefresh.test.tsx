// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// FIX-ARMORY-REFRESH-2 (QA-E2E-2 check 1: "the open Armory showed no update offer until Armory was reopened"). Under the OS the
// Armory page is a cross-origin frame in a window the shell draws: raising that window (its taskbar entry, its title bar, coming
// back from another app) moves no focus into the frame and changes no visibility, so the page's own `focus` / `visibilitychange`
// never fire. What the page does get is the OS's window event `{bos: 1, event: "os_win", change: "focus"}` (WM-2: the window went
// to the top). That event reads the catalog and the feeds again, the same one look as a focus.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Transport } from "@battalionos/app-api";
import { armoryOver } from "../src/api";
import { App } from "../src/App";

afterEach(cleanup);

const CATALOG = { apps: [{ id: "kit", name: "Kit", source: "http://127.0.0.1:18962/catalog.json", compatible: true, version: "0.1.0" }], rejected: [], sourceErrors: [], fromCache: [] };
const KIT = { id: "kit", version: "0.1.0", state: "installed", channel: "stable", name: "Kit" };

/** The OS frame transport: a source that gets `published` while the page is open; the OS works out `available` from the feed the
 *  last catalog read fetched (as `os_armory_catalog` does). `emit` is an event the OS posts to the page. */
function osFrame() {
  const s = { published: null as string | null, offered: null as string | null, catalogs: 0 };
  const listeners = new Set<(m: Record<string, unknown>) => void>();
  const t: Transport = {
    send: async (cmd) => {
      if (cmd === "os_armory_catalog") {
        s.catalogs++;
        s.offered = s.published;
        return CATALOG;
      }
      if (cmd === "os_armory_list") return [{ ...KIT, available: s.offered ?? undefined }];
      if (cmd === "os_cap_call") return { tools: [] };
      if (cmd === "os_armory_local_repos") return { repos: [] };
      if (cmd === "os_armory_pc_sources") return { pcs: [] };
      if (cmd === "os_armory_os_state" || cmd === "os_armory_os_check") throw "no OS update here";
      return null;
    },
    listen: (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
  };
  const pick = { folder: async () => null, file: async () => null };
  return { api: armoryOver(t, pick), s, emit: (m: Record<string, unknown>) => listeners.forEach((l) => l(m)) };
}

const updates = () => screen.getByRole("tab", { name: /Installed/ }).textContent;

describe("a raised Armory window shows a version published while it was open", () => {
  it("re-reads on the OS's window focus event, with no focus or visibility event in the frame", async () => {
    const { api, s, emit } = osFrame();
    render(<App api={api} />);
    await waitFor(() => expect(s.catalogs).toBe(1));
    await waitFor(() => expect(updates()).toMatch(/\(1\)$/)); // Installed (1), no update badge
    s.published = "0.1.1";
    await act(async () => emit({ bos: 1, event: "os_win", wid: "w-armory-1", change: "focus", z: 7, state: "normal" }));
    await waitFor(() => expect(updates()).toMatch(/\)1$/));
    expect(s.catalogs).toBe(2);
  });

  it("does not re-read on the other window changes (state, closed)", async () => {
    const { api, s, emit } = osFrame();
    render(<App api={api} />);
    await waitFor(() => expect(s.catalogs).toBe(1));
    s.published = "0.1.1";
    await act(async () => {
      emit({ bos: 1, event: "os_win", wid: "w-armory-1", change: "state", state: "maximized", bounds: { x: 0, y: 0, w: 1, h: 1 } });
      emit({ bos: 1, event: "os_win", wid: "w-armory-2", change: "closed" });
    });
    expect(s.catalogs).toBe(1);
    expect(updates()).toMatch(/\(1\)$/);
  });
});
