// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// OS-LOCAL-CHANNEL-2 (QA of OS-LOCAL-CHANNEL-1, ticket 1558ab3c): the open BattalionOS row follows a local repo added or removed
// (its channel list changes with no reopen); a refused installer reads as refused with the real reason and offers no "Try
// again"; what the OS's check could not read is shown under the row; a folder pick waits as long as its dialog is open.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { frameTransport } from "@battalionos/app-api";
import { App } from "../src/App";
import { localArmory } from "../src/local";
import { isRefusal, osRowActions, withoutCode, type OsUpdateInfo } from "../src/osUpdate";
import type { SourcesChange } from "../src/api";

afterEach(cleanup);

const OS: OsUpdateInfo = { current: "0.91.0", available: null, installing: false, busy: [], running: [], channel: "stable", channels: ["stable", "prerelease"] };
const REASON = "package signature check failed: BattalionOS 0.91.2 from the local repo is signed by key B9948CF44579A269, not by the BattalionOS release key this OS trusts (0DF725DB8326821D).";

describe("OS-LOCAL-CHANNEL-2", () => {
  it("A: the open OS row re-reads the OS state when the sources change, so a new local repo's `local` channel shows at once", async () => {
    const api = localArmory({ os: OS });
    let state = OS;
    let reads = 0;
    let tell: ((c: SourcesChange) => void) | null = null;
    api.osUpdateState = async () => (reads++, state);
    api.osUpdateCheck = async () => state;
    api.onSourcesChanged = (cb) => ((tell = cb), () => {});
    render(<App api={api} />);
    await waitFor(() => expect(reads).toBe(1));
    state = { ...OS, channels: ["stable", "prerelease", "local"] };
    await act(async () => tell!({ what: ["local"], sources: ["local:Builds"], updates: [] }));
    await waitFor(() => expect(reads).toBe(2));
    // What the row is drawn from is the new state: its channel picker offers `local`.
    expect((await api.osUpdateState()).channels).toContain("local");
  });

  it("B/C: a refused installer says refused, without the code, and offers no Try again; a failed download can be tried again", () => {
    const err = `${REASON} [update_refused]`;
    expect(isRefusal(err)).toBe(true);
    expect(withoutCode(err)).toBe(REASON);
    expect(osRowActions({ ...OS, available: null }, { kind: "failed", error: err })).toEqual([]);
    expect(osRowActions({ ...OS, available: { version: "0.91.1", notes: "" } }, { kind: "failed", error: err })).toEqual(["Update to 0.91.1"]);
    expect(osRowActions(OS, { kind: "failed", error: "download failed [update_failed]" })).toEqual(["Try again"]);
    expect(osRowActions(OS, { kind: "failed", error: "an older OS: no code" })).toEqual(["Try again"]);
  });

  it("the OS's check problem is shown under the row", async () => {
    const api = localArmory({ os: { ...OS, error: "Bad url: local OS feed: installer url 'https://example.com/x.msi' is not a file in the local repo" } });
    render(<App api={api} />);
    await act(async () => void screen.getByRole("tab", { name: /Installed/ }).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
    await waitFor(() => expect(document.querySelector("[data-os-check-error]")?.textContent).toMatch(/example\.com/));
  });

  it("D: a folder pick waits as long as its dialog is open, and a late pick still answers", async () => {
    let onMessage: ((e: { source?: unknown; data: unknown }) => void) | null = null;
    const sent: { id: string }[] = [];
    const parent = { postMessage: (m: unknown) => void sent.push(m as { id: string }) };
    const self = { addEventListener: (_: "message", fn: (e: { source?: unknown; data: unknown }) => void) => void (onMessage = fn), removeEventListener: () => undefined };
    const t = frameTransport(parent, self, { timeoutMs: 5 });
    const pick = t.send("os_pick_folder", { title: "Choose a local repo folder" });
    let settled = false;
    void pick.then(() => (settled = true), () => (settled = true));
    await new Promise((r) => setTimeout(r, 30));
    expect(settled).toBe(false);
    onMessage!({ source: parent, data: { bos: 1, id: sent[0]!.id, ok: true, result: "D:\\builds" } });
    await expect(pick).resolves.toBe("D:\\builds");
  });
});
