// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-TOOLONLY-1: a tools-only package has no Open anywhere; its page lists the tools it installs and says they are on the
// BattalionOS Path; its Browse card carries a "Tool" badge. Rendered at phone and desktop width.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { AppDetail } from "../src/AppDetail";
import { AppDetailPhone } from "../src/AppDetail.phone";
import { Browse } from "../src/Browse";
import { BrowsePhone } from "../src/Browse.phone";
import { armoryOver } from "../src/api";
import { localArmory } from "../src/local";
import type { ArmoryActions } from "../src/parts";
import { initial, reduce, type Model } from "../src/store";
import type { Catalog, InstalledApp, InstalledTool } from "../src/types";

afterEach(cleanup);

const entry = (id: string, name: string) => ({ id, name, source: "local:Dev", fromLocalRepo: true, compatible: true, version: "1.1.0" });
const CATALOG: Catalog = { apps: [entry("kit", "Kit"), entry("writer", "Writer")], rejected: [], sourceErrors: [], fromCache: false };
const inst = (id: string, more: Partial<InstalledApp> = {}): InstalledApp => ({ id, version: "1.0.0", state: "installed", channel: "stable", name: id === "kit" ? "Kit" : "Writer", ...more });
const TOOLS: InstalledTool[] = [{ name: "kit-run", kind: "cli", app: "kit" }, { name: "kit-server", kind: "mcp", app: "kit" }, { name: "other", kind: "cli", app: "writer" }];
const model = (kit: Partial<InstalledApp> = {}): Model =>
  reduce(reduce(reduce(initial, { type: "catalog-loaded", catalog: CATALOG }), { type: "installed-loaded", apps: [inst("kit", { toolOnly: true, ...kit }), inst("writer")] }), { type: "tools-loaded", tools: TOOLS });
const actions = (): ArmoryActions => ({ install: vi.fn(), update: vi.fn(), updateNow: vi.fn(), later: vi.fn(), rollback: vi.fn(), setChannel: vi.fn(), remove: vi.fn(), dismiss: vi.fn(), open: vi.fn(), reload: vi.fn() });
const button = (name: string | RegExp) => screen.queryByRole("button", { name });

for (const [width, Page, Store] of [["phone", AppDetailPhone, BrowsePhone], ["desktop", AppDetail, Browse]] as const) {
  describe(`a tools-only app at ${width} width`, () => {
    const page = (id: string, m = model()) => render(<Page m={m} id={id} a={actions()} back={vi.fn()} />);
    it("has Update and Remove on its page, no Open", () => {
      page("kit", model({ available: "1.1.0" }));
      expect(button("Open")).toBeNull();
      expect(button("Update to 1.1.0")).toBeTruthy();
      expect(button("Remove")).toBeTruthy();
    });
    it("lists its own tools with their kind and says they are on the Path", () => {
      const { container } = page("kit");
      expect([...container.querySelectorAll("[data-tool]")].map((t) => t.textContent)).toEqual(["kit-runCommand", "kit-serverMCP server"]);
      expect(screen.getByText("Available on the BattalionOS Path.")).toBeTruthy();
    });
    it("leaves an app with a window as it was", () => {
      const { container } = page("writer");
      expect(button("Open")).toBeTruthy();
      expect(container.querySelector("[data-tool], [data-tool-badge]")).toBeNull();
    });
    it("badges its Browse card, which offers no Open", () => {
      const { container } = render(<Store m={model()} a={actions()} filter={{ query: "", source: null }} setFilter={vi.fn()} details={vi.fn()} />);
      expect([...container.querySelectorAll<HTMLElement>("[data-tool-badge]")].map((b) => b.dataset.toolBadge)).toEqual(["kit"]);
      expect(button("Open Kit")).toBeNull();
      expect(button("Open Writer")).toBeTruthy();
    });
  });
}

// BOS-CATALOG-TOOLS-1: before an install the catalog entry says what a package ships.
const listed = (more: Partial<Catalog["apps"][number]>, installed: InstalledApp[] = []): Model =>
  reduce(reduce(initial, { type: "catalog-loaded", catalog: { ...CATALOG, apps: [{ ...entry("kit", "Kit"), ...more }] } }), { type: "installed-loaded", apps: installed });
const SAYS = { toolOnly: true, cli: [{ name: "kit-run", kind: "cli" as const }, { name: "kit-server", kind: "mcp" as const }] };

for (const [width, Page, Store] of [["phone", AppDetailPhone, BrowsePhone], ["desktop", AppDetail, Browse]] as const) {
  describe(`a tools-only app before install at ${width} width`, () => {
    const page = (m: Model) => render(<Page m={m} id="kit" a={actions()} back={vi.fn()} />);
    const store = (m: Model) => render(<Store m={m} a={actions()} filter={{ query: "", source: null }} setFilter={vi.fn()} details={vi.fn()} />);
    const tools = (c: HTMLElement) => [...c.querySelectorAll("[data-tool]")].map((t) => t.textContent);
    it("badges its Browse card, which still offers Get", () => {
      const { container } = store(listed(SAYS));
      expect(container.querySelector("[data-tool-badge=kit]")).toBeTruthy();
      expect(button("Get Kit")).toBeTruthy();
    });
    it("lists the tools the catalog names and says an install adds them", () => {
      const { container } = page(listed(SAYS));
      expect(tools(container)).toEqual(["kit-runCommand", "kit-serverMCP server"]);
      expect(screen.getByText("Installing adds these to the BattalionOS Path.")).toBeTruthy();
    });
    it("shows neither when the catalog does not say (null, or an older OS)", () => {
      for (const more of [{ toolOnly: null, cli: null }, {}]) {
        expect(store(listed(more)).container.querySelector("[data-tool-badge]")).toBeNull();
        cleanup();
        expect(page(listed(more)).container.querySelector("[data-tool]")).toBeNull();
        expect(screen.queryByText(/BattalionOS Path/)).toBeNull();
        cleanup();
      }
    });
    it("goes by the installed version once it is on the device", () => {
      const { container } = page(listed(SAYS, [inst("kit")]));
      expect(container.querySelector("[data-tool], [data-tool-badge]")).toBeNull();
      expect(button("Open")).toBeTruthy();
    });
    it("keeps the badge while the first install downloads", () => {
      expect(page(listed(SAYS, [inst("kit", { state: "downloading" })])).container.querySelectorAll("[data-tool]")).toHaveLength(2);
    });
  });
}

describe("the Armory", () => {
  it("has no Open for it in Installed, and reads its tools from the OS", async () => {
    const api = localArmory({ catalog: CATALOG, installed: [inst("kit", { toolOnly: true }), inst("writer")], tools: TOOLS });
    const { container } = render(<App api={api} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Installed/ }), { button: 0 });
    await waitFor(() => expect(button("Open Writer")).toBeTruthy());
    expect(button("Open Kit")).toBeNull();
    expect(button("Remove Kit")).toBeTruthy();
    fireEvent.click(button("Open Kit page")!);
    await waitFor(() => expect(container.querySelector("[data-tool=kit-server]")).toBeTruthy());
  });
  it("asks the OS with tools.list", async () => {
    const send = vi.fn(async () => ({ path: [], tools: TOOLS }));
    const api = armoryOver({ send, listen: () => () => {} } as never, { folder: async () => null, file: async () => null });
    expect(await api.tools!()).toEqual(TOOLS);
    expect(send).toHaveBeenCalledWith("os_cap_call", { cmd: "tools.list", args: {} });
  });
});
