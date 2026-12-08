// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-PC-1: the Your PC tab in the Armory app, parity with the OS's built-in panel. The tab shows only where the OS serves it
// (this Armory marked `armoryPc`); pairing goes through the OS's check and the person's Pair (paste, Scan QR, a deep link handed
// over as a route); the PC's apps install after a confirm (a test app of the PC's local repo names its key once) and update; the
// OS's routes open the tab, an app's entry or a package install; the page never scrolls sideways on a phone.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import type { Transport } from "@battalionos/app-api";
import { App } from "../src/App";
import { armoryOver } from "../src/api";
import { DESK_PC, DEV_REPO_APPS, localArmory } from "../src/local";
import { looksLikePair, NOT_A_PAIR_CODE, noticesText, offerOf, pcInstallText, pcStatusText, routeEffect } from "../src/pcLink";
import type { Catalog } from "../src/types";

afterEach(cleanup);

const CATALOG: Catalog = { apps: [{ id: "notes", source: "https://x/catalog.json", compatible: true, name: "Notes", publisher: "Example", version: "1.0.0" }], rejected: [], sourceErrors: [], fromCache: false };
const armory = (pc = true) => localArmory({ catalog: CATALOG, stepMs: 0, pc: pc ? DESK_PC : undefined });
const tab = (name: RegExp) => screen.findByRole("tab", { name });
const pickTab = async (name: RegExp) => {
  const t = await tab(name);
  // Radix tabs activate on mouse down.
  fireEvent.mouseDown(t, { button: 0 });
  fireEvent.click(t);
};

async function pairByRoute(api: ReturnType<typeof armory>) {
  act(() => api.route({ kind: "pair", text: DESK_PC.code }));
  const confirm = await screen.findByRole("alertdialog", { name: "Pair with Desk PC" });
  fireEvent.click(within(confirm).getByRole("button", { name: "Pair" }));
  await screen.findByText("Desk Notes");
}

describe("the pure pieces", () => {
  it("checks a pairing text with the OS before any confirm; a non-code is refused without asking", async () => {
    const asked: string[] = [];
    const check = async (p: string) => (asked.push(p), { name: "Desk PC" });
    expect(looksLikePair(" battalion://pair?v=2&x ")).toBe(true);
    expect(await offerOf("https://evil.example", check)).toEqual({ kind: "refused", error: NOT_A_PAIR_CODE });
    expect(await offerOf(`battalion://pair?${"x".repeat(5000)}`, check)).toEqual({ kind: "refused", error: NOT_A_PAIR_CODE });
    expect(await offerOf("", check)).toEqual({ kind: "none" });
    expect(asked).toEqual([]);
    expect(await offerOf("battalion://pair?v=2&a", check)).toEqual({ kind: "confirm", text: "battalion://pair?v=2&a", name: "Desk PC" });
    expect(await offerOf("battalion://pair?v=2&a", async () => { throw new Error("expired"); })).toEqual({ kind: "refused", error: "This pairing code was refused: expired" });
  });
  it("words the status, the install confirm (a test app names its key) and the notices line", () => {
    expect(pcStatusText({ id: "d", name: "D", source: "pc:d", online: false, unpaired: true })).toMatch(/no longer paired/);
    expect(pcStatusText({ id: "d", name: "D", source: "pc:d", online: false, unpaired: false })).toBe("Not checked yet");
    expect(pcStatusText({ id: "d", name: "D", source: "pc:d", online: false, unpaired: false, stale: true })).toBe("Your PC is offline");
    expect(pcInstallText("Blog", "0.4.1", "Desk PC", "RWQ1")).toMatch(/fingerprint RWQ1/);
    expect(pcInstallText("Notes", "1.0.0", "Desk PC")).toBe("Install Notes 1.0.0 from Desk PC? It is signed by Desk PC's key and checked before it runs.");
    expect(noticesText({ fast: true, permitted: false, minutes: 15, fastSeconds: 60 })).toMatch(/every 60 seconds.*Notifications are off/);
  });
  it("turns the OS's routes into a tab, a page, a pairing text or a package; the last one wins", () => {
    expect(routeEffect([{ kind: "pc" }])).toEqual({ tab: "pc", page: null });
    expect(routeEffect([{ kind: "pair", text: "t" }])).toEqual({ tab: "pc", page: null, pair: "t" });
    expect(routeEffect([{ kind: "pcApp", app: "files" }])).toEqual({ tab: "pc", page: "files" });
    expect(routeEffect([{ kind: "pc" }, { kind: "package", path: "/p.bosapp", name: "p.bosapp" }])).toEqual({ tab: "installed", page: null, pkg: { path: "/p.bosapp", name: "p.bosapp" } });
    expect(routeEffect([{ kind: "packageError", error: "bad" }]).pkg).toEqual({ error: "bad" });
  });
});

describe("the OS calls", () => {
  it("names each Your PC call as docs/commands.md does", async () => {
    const sent: [string, Record<string, unknown>][] = [];
    const listeners = new Set<(m: Record<string, unknown>) => void>();
    const t: Transport = { send: async (cmd, args) => (sent.push([cmd, args]), cmd === "os_armory_developer_installs" ? { on: true } : null), listen: (fn) => (listeners.add(fn), () => void listeners.delete(fn)) };
    const pc = armoryOver(t, { folder: async () => null, file: async () => null }).pc!;
    await pc.sources();
    await pc.check("battalion://pair?v=2&a");
    await pc.pair("battalion://pair?v=2&a", "Pixel");
    await pc.unpair("desk");
    await pc.autoUpdate();
    expect(await pc.developerInstalls(true)).toBe(true);
    await pc.developerInstalls();
    expect(await pc.takeRoutes()).toEqual([]);
    await pc.device();
    await pc.scan();
    await pc.notices();
    await pc.noticesFast(true);
    await pc.noticesPermission();
    await pc.pickPackage();
    expect(sent).toEqual([
      ["os_armory_pc_sources", {}],
      ["os_armory_pc_pair_check", { payload: "battalion://pair?v=2&a" }],
      ["os_armory_pc_pair", { payload: "battalion://pair?v=2&a", deviceName: "Pixel" }],
      ["os_armory_pc_unpair", { id: "desk" }],
      ["os_armory_pc_auto_update", {}],
      ["os_armory_developer_installs", { on: true }],
      ["os_armory_developer_installs", {}],
      ["os_armory_route_take", {}],
      ["os_armory_pc_device", {}],
      ["os_armory_pc_scan", {}],
      ["os_armory_pc_notices", {}],
      ["os_armory_pc_notices_fast", { on: true }],
      ["os_armory_pc_notices_permission", {}],
      ["os_armory_package_pick", {}],
    ]);
    let routed = 0;
    const seen: unknown[] = [];
    pc.onRoute(() => routed++);
    pc.onNotices((s) => seen.push(s));
    listeners.forEach((l) => l({ bos: 1, event: "os_armory_route", n: 1 }));
    listeners.forEach((l) => l({ bos: 1, event: "os_armory_pc_notices", state: { fast: true } }));
    expect(routed).toBe(1);
    expect(seen).toEqual([{ fast: true }]);
  });
});

describe("the Your PC tab", () => {
  it("shows only where the OS serves it", async () => {
    render(<App api={armory(false)} />);
    await tab(/Browse/);
    expect(screen.queryByRole("tab", { name: /Your PC/ })).toBeNull();
    cleanup();
    render(<App api={armory()} />);
    expect(await tab(/Your PC/)).toBeTruthy();
  });

  it("Connect to PC (a route) opens the tab: the empty state, Scan QR on a phone", async () => {
    const api = armory();
    render(<App api={api} />);
    await tab(/Your PC/);
    act(() => api.route({ kind: "pc" }));
    expect(await screen.findByText("No PC paired yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Scan QR/ })).toBeTruthy();
    expect((await tab(/Your PC/)).getAttribute("data-state")).toBe("active");
  });

  it("a deep link asks 'Pair with Desk PC?' (checked by the OS) and pairs only on Pair; the PC and its apps show", async () => {
    const api = armory();
    render(<App api={api} />);
    await tab(/Your PC/);
    act(() => api.route({ kind: "pair", text: DESK_PC.code }));
    const confirm = await screen.findByRole("alertdialog", { name: "Pair with Desk PC" });
    expect(api.calls).toContain("pc check");
    expect(api.calls.some((c) => c.startsWith("pc pair"))).toBe(false);
    fireEvent.change(within(confirm).getByLabelText("Name for this phone"), { target: { value: "Pixel 9" } });
    fireEvent.click(within(confirm).getByRole("button", { name: "Pair" }));
    expect(await screen.findByText("Desk Notes")).toBeTruthy();
    expect(api.calls).toContain("pc pair Pixel 9");
    const row = screen.getByRole("region", { name: "Desk PC" });
    expect(within(row).getAllByText("Online").length).toBeGreaterThan(0);
  });

  it("a refused link says why and pairs nothing", async () => {
    const api = armory();
    render(<App api={api} />);
    await tab(/Your PC/);
    act(() => api.route({ kind: "pair", text: "battalion://pair?v=2&n=Other&c=0" }));
    expect(await screen.findByText(/This pairing code was refused: the pairing code is not valid/)).toBeTruthy();
    act(() => api.route({ kind: "pair", text: "https://not-a-code.example" }));
    expect(await screen.findByText(NOT_A_PAIR_CODE)).toBeTruthy();
    expect(api.calls.some((c) => c.startsWith("pc pair"))).toBe(false);
  });

  it("pairs by pasting the code, and by Scan QR", async () => {
    const api = armory();
    render(<App api={api} />);
    act(() => api.route({ kind: "pc" }));
    const form = await screen.findByRole("form", { name: "Add your PC" });
    const add = within(form).getByRole("button", { name: "Add your PC" }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText("Pairing code from your PC"), { target: { value: DESK_PC.code } });
    fireEvent.submit(form);
    expect(await screen.findByText("Desk Notes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Unpair Desk PC" }));
    fireEvent.click(within(await screen.findByRole("alertdialog", { name: "Unpair Desk PC" })).getByRole("button", { name: "Unpair" }));
    expect(await screen.findByText("No PC paired yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Scan QR/ }));
    expect(await screen.findByRole("alertdialog", { name: "Pair with Desk PC" })).toBeTruthy();
    expect(api.calls).toContain("pc scan");
  });

  it("installs an app from the PC after its confirm, and the PC notices switch follows the OS", async () => {
    const api = armory();
    render(<App api={api} />);
    await pairByRoute(api);
    fireEvent.click(screen.getByRole("button", { name: "Install Desk Notes" }));
    const ask = await screen.findByRole("alertdialog", { name: "Install Desk Notes" });
    expect(ask.textContent).toMatch(/signed by Desk PC's key/);
    fireEvent.click(within(ask).getByRole("button", { name: "Install" }));
    await waitFor(() => expect(api.calls).toContain("install desk-notes"));
    const fast = await screen.findByRole("switch", { name: "Check every minute" });
    fireEvent.click(fast);
    await waitFor(() => expect(fast.getAttribute("data-state")).toBe("checked"));
  });

  it("local repo apps: with Developer installs on, the PC's Dev repo lists; install names the key once; a newer build updates", async () => {
    const api = armory();
    render(<App api={api} />);
    await pairByRoute(api);
    expect(screen.queryByText("Blog")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Developer installs" }));
    fireEvent.click(within(await screen.findByRole("alertdialog", { name: "Turn on Developer installs" })).getByRole("button", { name: "Turn on" }));
    for (const e of DEV_REPO_APPS) expect(await screen.findByRole("button", { name: `Open ${e.name} page` })).toBeTruthy();
    expect(screen.getAllByText("Test app").length).toBe(DEV_REPO_APPS.length);
    fireEvent.click(screen.getByRole("button", { name: "Install Blog" }));
    const ask = await screen.findByRole("alertdialog", { name: "Install Blog" });
    expect(ask.textContent).toContain(`fingerprint ${DEV_REPO_APPS[0]!.testKey}`);
    fireEvent.click(within(ask).getByRole("button", { name: "Install" }));
    await waitFor(async () => expect((await api.listApps()).some((a) => a.id === "battalion-blog")).toBe(true));
    act(() => api.publishOnPc("battalion-blog", "0.4.2"));
    fireEvent.click(await screen.findByRole("button", { name: "Update Blog" }));
    await waitFor(() => expect(api.calls).toContain("update battalion-blog"));
  });

  it("Browse lists the PC's apps; Get asks first (a test app names its key)", async () => {
    const api = armory();
    render(<App api={api} />);
    await pairByRoute(api);
    fireEvent.click(screen.getByRole("switch", { name: "Developer installs" }));
    fireEvent.click(within(await screen.findByRole("alertdialog", { name: "Turn on Developer installs" })).getByRole("button", { name: "Turn on" }));
    await screen.findByRole("button", { name: "Install Writer" });
    await pickTab(/Browse/);
    const [get] = await screen.findAllByRole("button", { name: "Get Writer" });
    fireEvent.click(get!);
    const ask = await screen.findByRole("alertdialog", { name: "Install Writer" });
    expect(ask.textContent).toMatch(/test app Writer 0\.1\.1 from Desk PC's local repo/);
    expect(api.calls).not.toContain("install writer");
    fireEvent.click(within(ask).getByRole("button", { name: "Install" }));
    await waitFor(() => expect(api.calls).toContain("install writer"));
  });

  it("a tapped PC notice opens that app's page; a package file installs from Installed (the phone's picker too)", async () => {
    const api = armory();
    render(<App api={api} />);
    await pairByRoute(api);
    act(() => api.route({ kind: "pcApp", app: "desk-notes" }));
    expect(await screen.findByRole("button", { name: /Back/ })).toBeTruthy();
    act(() => api.route({ kind: "package", path: "C:/Downloads/hello.bosapp", name: "hello.bosapp" }));
    await waitFor(() => expect(api.calls).toContain("folder C:/Downloads/hello.bosapp"));
    expect(await screen.findByRole("alertdialog", { name: "Unsigned local app" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Install from file/ }));
    await waitFor(() => expect(api.calls).toContain("folder content://downloads/hello.bosapp"));
  });
});

describe("width-safe on a phone (360 px)", () => {
  const src = (f: string) => readFileSync(`src/${f}`, "utf8");
  it("only the page scrolls down; the tab row scrolls by itself; rows and forms wrap", () => {
    const armorySrc = src("Armory.tsx");
    expect(armorySrc).toContain("overflow-x-hidden overflow-y-auto");
    expect(armorySrc).toMatch(/w-full max-w-full justify-start overflow-x-auto/);
    expect(armorySrc).toMatch(/const TAB = "flex-none rounded-full px-3 data-active:border-transparent dark:data-active:border-transparent focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-0/);
    expect(armorySrc).not.toMatch(/<ListRow/);
    expect(src("parts.tsx")).toMatch(/export function WrapRow[\s\S]*flex min-w-0 flex-wrap/);
    expect(src("YourPc.tsx")).not.toMatch(/className="flex gap-2"/);
    // No fixed width wider than a 360 px screen anywhere in the views.
    for (const f of ["Armory.tsx", "YourPc.tsx", "Browse.phone.tsx", "AppCard.tsx", "AppDetail.phone.tsx", "parts.tsx", "browseParts.tsx"]) {
      for (const w of src(f).matchAll(/\b(?:min-)?w-\[(\d+)px\]/g)) expect(Number(w[1]), `${f}: ${w[0]}`).toBeLessThanOrEqual(320);
      for (const w of src(f).matchAll(/\bmin-w-(\d+)\b/g)) expect(Number(w[1]) * 4, `${f}: ${w[0]}`).toBeLessThanOrEqual(320);
    }
  });
  // ARMORY-CARD-2: every tile (not only the phone's) centres its icon, name and publisher, so the check reads the shared centred block.
  it("a card tile puts the icon, name and publisher on one centre line, in one icon tile", () => {
    expect(src("AppCard.tsx")).toMatch(/place-items-center[\s\S]*<CardTitle m=\{m\} id=\{id\} center \/>/);
    expect(src("parts.tsx")).toMatch(/data-tile=\{size\}/);
  });
});
