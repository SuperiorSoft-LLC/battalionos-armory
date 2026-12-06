// SPDX-License-Identifier: Apache-2.0
// The Armory's model: an install through the one runner shows progress and ends installed; a failure keeps its text; the
// lists, channels and the BattalionOS row say what the shell's Armory said.
import { describe, expect, it } from "vitest";
import { localArmory } from "../src/local";
import { confirmText, osRowActions } from "../src/osUpdate";
import { personalIds } from "../src/personal";
import { appView, browseIds, channelNoteOf, channelText, desktopIds, initial, offline, progressOf, reduce, runAppOp, type Action, type Model } from "../src/store";
import type { InstalledApp } from "../src/types";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
function model() {
  let m: Model = initial;
  const dispatch = (a: Action) => void (m = reduce(m, a));
  return { get: () => m, dispatch };
}

describe("the Armory's model", () => {
  it("installs through the one runner and lists the app as installed", async () => {
    const api = localArmory({ stepMs: 0 });
    const s = model();
    api.onProgress((p) => s.dispatch({ type: "progress", p }));
    s.dispatch({ type: "catalog-loaded", catalog: await api.catalog() });
    s.dispatch({ type: "installed-loaded", apps: await api.listApps() });
    expect(browseIds(s.get())).toEqual(["files", "notes"]);
    expect(await runAppOp({ run: (i) => api.install(i), listApps: () => api.listApps() }, s.dispatch, "files", "install", errText)).toBe(true);
    expect(appView(s.get(), "files")).toEqual({ kind: "installed", running: false, version: "0.2.0" });
    expect(desktopIds(s.get())).toEqual(["armory", "files"]);
  });
  it("keeps a failure's text for Retry", async () => {
    const api = localArmory({ stepMs: 0 });
    const s = model();
    expect(await runAppOp({ run: (i) => api.install(i), listApps: () => api.listApps() }, s.dispatch, "nope", "install", errText)).toBe(false);
    expect(appView(s.get(), "nope")).toEqual({ kind: "failed", error: "app 'nope' is not in any catalog" });
  });
  it("words progress, the offline list and a channel with no build", () => {
    const m = reduce(initial, { type: "progress", p: { id: "files", op: "install", stage: "download", bytes: 1048576, total: 2097152, percent: 50 } });
    expect(progressOf(m, "files")).toEqual({ text: "Downloading: 1.0 of 2.0 MB (50%)", percent: 50 });
    const cached = reduce(initial, { type: "catalog-loaded", catalog: { apps: [], rejected: [], sourceErrors: ["no network"], fromCache: true } });
    expect(offline(cached)).toEqual({ offline: true, reason: "no network" });
    const a: InstalledApp = { id: "files", version: "0.2.0", state: "installed", channel: "nightly", channels: ["stable", "nightly"], channelVersion: null };
    expect(channelText(channelNoteOf(reduce(initial, { type: "installed-loaded", apps: [a] }), "files"))).toBe("No builds on this channel yet");
    expect(personalIds([a, { ...a, id: "mine", personal: { agent: "an agent", repo: "My apps" } }])).toEqual(["mine"]);
  });
  it("shows the BattalionOS row's one action and its confirm", () => {
    const info = { current: "0.8.18", available: { version: "0.8.19", notes: "" }, installing: false, busy: [], running: ["files"] };
    expect(osRowActions(info, { kind: "idle" })).toEqual(["Update to 0.8.19"]);
    expect(osRowActions(info, { kind: "failed", error: "x" })).toEqual(["Try again"]);
    expect(confirmText(info)).toContain("every running app stops first");
  });
});
