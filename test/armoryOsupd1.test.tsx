// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// ARMORY-OSUPD-1 (QA-OS-LOCAL-CHANNEL-2 failed only in the bundled Armory app): D, the re-vendored app-api waits on a folder or
// file pick; C, a refused OS update says "The BattalionOS X update was refused: <reason>", has no Try again and never offers that
// build again, while a plain failure keeps Try again; and the OS state's `error` is shown under the BattalionOS row.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WAITS_FOR_PERSON, frameTransport } from "@battalionos/app-api";
import { App } from "../src/App";
import { localArmory } from "../src/local";
import { osRowActions, refusedNotice, refusedText, runOsUpdate, withoutRefused, type OsPhase, type OsUpdateInfo } from "../src/osUpdate";

afterEach(cleanup);

const OS: OsUpdateInfo = { current: "0.91.0", available: { version: "0.91.2", notes: "" }, installing: false, busy: [], running: [], channel: "local", channels: ["stable", "local"] };
const REASON = "package signature check failed: signed by key B9948CF44579A269, not by the BattalionOS release key this OS trusts";

async function openInstalled() {
  await act(async () => void screen.getByRole("tab", { name: /Installed/ }).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
}

const buttons = () => screen.queryAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent);

async function installOs() {
  await act(async () => screen.getByRole("button", { name: "Update to 0.91.2" }).click());
  await act(async () => screen.getByRole("button", { name: "Update and restart" }).click());
}

describe("ARMORY-OSUPD-1 D: the vendored app-api", () => {
  it("lists the OS pickers as waiting for the person, so a pick is never timed out", async () => {
    expect(WAITS_FOR_PERSON.has("os_pick_folder")).toBe(true);
    expect(WAITS_FOR_PERSON.has("os_pick_file")).toBe(true);
    let onMessage: ((e: { source?: unknown; data: unknown }) => void) | null = null;
    const sent: { id: string }[] = [];
    const parent = { postMessage: (m: unknown) => void sent.push(m as { id: string }) };
    const self = { addEventListener: (_: "message", fn: (e: { source?: unknown; data: unknown }) => void) => void (onMessage = fn), removeEventListener: () => undefined };
    const t = frameTransport(parent, self, { timeoutMs: 5 });
    const pick = t.send("os_pick_file", { title: "Choose a package" });
    let settled = false;
    void pick.then(() => (settled = true), () => (settled = true));
    await new Promise((r) => setTimeout(r, 30));
    expect(settled).toBe(false);
    onMessage!({ source: parent, data: { bos: 1, id: sent[0]!.id, ok: true, result: "D:\\x.bosapp" } });
    await expect(pick).resolves.toBe("D:\\x.bosapp");
  });
});

describe("ARMORY-OSUPD-1 C: a refused OS update", () => {
  it("runOsUpdate turns [update_refused] into a refusal of that version, and [update_failed] into a failure", async () => {
    const phases: OsPhase[] = [];
    await runOsUpdate({ osUpdateInstall: async () => Promise.reject(new Error(`${REASON} [update_refused]`)) }, (p) => phases.push(p), (e) => (e as Error).message, "0.91.2");
    expect(phases.at(-1)).toEqual({ kind: "refused", version: "0.91.2", reason: REASON });
    await runOsUpdate({ osUpdateInstall: async () => Promise.reject(new Error("download failed [update_failed]")) }, (p) => phases.push(p), (e) => (e as Error).message, "0.91.2");
    expect(phases.at(-1)).toEqual({ kind: "failed", error: "download failed [update_failed]" });
  });

  it("a refused build is never offered again; an older valid build still is", () => {
    const refused = new Set(["0.91.2"]);
    expect(withoutRefused(OS, refused)!.available).toBeNull();
    expect(withoutRefused({ ...OS, available: { version: "0.91.1", notes: "" } }, refused)!.available?.version).toBe("0.91.1");
    expect(withoutRefused({ ...OS, refused: { version: "0.91.2", reason: REASON } }, new Set())!.available).toBeNull();
    expect(osRowActions(withoutRefused(OS, refused), { kind: "refused", version: "0.91.2", reason: REASON })).toEqual([]);
    expect(refusedText("0.91.2", REASON)).toBe(`The BattalionOS 0.91.2 update was refused: ${REASON}`);
    expect(refusedNotice({ ...OS, refused: { version: "0.91.2", reason: REASON } })?.text).toBe(refusedText("0.91.2", REASON));
  });

  it("in the row: the refusal in words, no Try again, and the offer gone", async () => {
    const api = localArmory({ os: OS });
    api.osUpdateCheck = async () => OS;
    api.osUpdateInstall = async () => Promise.reject(new Error(`${REASON} [update_refused]`));
    render(<App api={api} />);
    await openInstalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Update to 0.91.2" })).toBeTruthy());
    await installOs();
    await waitFor(() => expect(document.body.textContent).toContain(`The BattalionOS 0.91.2 update was refused: ${REASON}`));
    expect(buttons()).not.toContain("Try again");
    expect(buttons()).not.toContain("Update to 0.91.2");
  });

  it("a plain failure keeps Try again", async () => {
    const api = localArmory({ os: OS });
    api.osUpdateCheck = async () => OS;
    api.osUpdateInstall = async () => Promise.reject(new Error("download failed [update_failed]"));
    render(<App api={api} />);
    await openInstalled();
    await waitFor(() => expect(screen.getByRole("button", { name: "Update to 0.91.2" })).toBeTruthy());
    await installOs();
    await waitFor(() => expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy());
    expect(document.body.textContent).toContain("Update failed: download failed");
  });

  it("a refusal the OS reports in its state (e.g. from the shell) shows once, and Dismiss keeps it gone", async () => {
    const api = localArmory({ os: { ...OS, available: null, refused: { version: "0.91.2", reason: REASON } } });
    api.osUpdateCheck = api.osUpdateState;
    render(<App api={api} />);
    await openInstalled();
    await waitFor(() => expect(document.body.textContent).toContain(refusedText("0.91.2", REASON)));
    await act(async () => screen.getByRole("button", { name: /Dismiss/ }).click());
    expect(document.body.textContent).not.toContain(refusedText("0.91.2", REASON));
  });
});

describe("ARMORY-OSUPD-1 fallback", () => {
  it("shows the OS state's error under the BattalionOS row", async () => {
    const api = localArmory({ os: { ...OS, available: null, error: "local OS feed: os/latest.json is not valid JSON" } });
    render(<App api={api} />);
    await openInstalled();
    await waitFor(() => expect(document.querySelector("[data-installed='battalionos'] [data-os-check-error]")?.textContent).toMatch(/not valid JSON/));
  });
});
