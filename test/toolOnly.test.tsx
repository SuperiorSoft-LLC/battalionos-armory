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
