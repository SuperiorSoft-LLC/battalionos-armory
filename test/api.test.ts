// SPDX-License-Identifier: Apache-2.0
// The Armory's calls under the OS: each is the documented os_armory_* frame call with the target app as `app` (never `id`); a
// folder install picks with the OS picker first; the OS's events reach the right listener.
import { describe, expect, it } from "vitest";
import type { Transport } from "@battalionos/app-api";
import { armoryOver } from "../src/api";

function fake(answers: Record<string, unknown> = {}) {
  const sent: [string, Record<string, unknown>][] = [];
  const listeners = new Set<(m: Record<string, unknown>) => void>();
  const t: Transport = {
    send: async (cmd, args) => (sent.push([cmd, args]), answers[cmd] ?? null),
    listen: (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
  };
  const picks: string[] = [];
  const pick = { folder: async (t: string) => (picks.push(`folder ${t}`), "C:/apps/files/dist-app"), file: async (t: string) => (picks.push(`file ${t}`), null) };
  return { t, sent, picks, pick, emit: (m: Record<string, unknown>) => listeners.forEach((l) => l(m)) };
}

describe("the Armory over the OS frame", () => {
  it("names each call as docs/commands.md does, the target as `app`", async () => {
    const f = fake({ os_armory_catalog: { apps: [], rejected: [], sourceErrors: [], fromCache: ["https://x"] }, os_armory_local_repos: { repos: [] } });
    const a = armoryOver(f.t, f.pick);
    await a.listApps();
    expect((await a.catalog()).fromCache).toBe(true);
    await a.install("files", "stable");
    await a.update("files");
    await a.update("files", true);
    await a.updateLater("files");
    await a.rollback("files");
    await a.remove("files");
    await a.setChannel("files", "prerelease");
    await a.localRepos();
    await a.addLocalRepo("Mine");
    await a.renameLocalRepo("Mine", "Ours");
    await a.removeLocalRepo("Ours");
    await a.osUpdateState();
    await a.osUpdateCheck();
    await a.osUpdateSetChannel("prerelease");
    await a.osUpdateInstall();
    await a.open("files");
    expect(f.sent).toEqual([
      ["os_armory_list", {}],
      ["os_armory_catalog", {}],
      ["os_armory_install", { app: "files", channel: "stable" }],
      ["os_armory_update", { app: "files", now: false }],
      ["os_armory_update", { app: "files", now: true }],
      ["os_armory_update_later", { app: "files" }],
      ["os_armory_rollback", { app: "files" }],
      ["os_armory_remove", { app: "files" }],
      ["os_armory_set_channel", { app: "files", channel: "prerelease" }],
      ["os_armory_local_repos", {}],
      ["os_armory_local_repo_add", { name: "Mine" }],
      ["os_armory_local_repo_rename", { name: "Mine", newName: "Ours" }],
      ["os_armory_local_repo_remove", { name: "Ours" }],
      ["os_armory_os_state", {}],
      ["os_armory_os_check", {}],
      ["os_armory_os_set_channel", { channel: "prerelease" }],
      ["os_armory_os_install", {}],
      ["os_armory_open", { app: "files" }],
    ]);
    expect(f.sent.some(([, args]) => "id" in args)).toBe(false);
  });
  it("picks a folder or a package file with the OS picker, then installs that path", async () => {
    const f = fake({ os_armory_install_from_folder: { ok: true, id: "files", version: "0.2.0", signing: "unsigned" } });
    const a = armoryOver(f.t, f.pick);
    expect(await a.installFromFolder({})).toMatchObject({ ok: true, id: "files" });
    expect(f.sent).toEqual([["os_armory_install_from_folder", { path: "C:/apps/files/dist-app" }]]);
    // A cancelled picker installs nothing.
    expect(await a.installFromFolder({ file: true })).toEqual({ cancelled: true });
    expect(f.sent.length).toBe(1);
    // A confirmed retry passes the path and the flag the person agreed to.
    await a.installFromFolder({ path: "C:/x.bosapp", allowUnsigned: true });
    expect(f.sent[1]).toEqual(["os_armory_install_from_folder", { path: "C:/x.bosapp", allowUnsigned: true }]);
    expect(f.picks).toEqual(["folder Install an app from a folder", "file Install an app package (.bosapp)"]);
  });
  it("hears progress, changes and the OS update, each by its own event", () => {
    const f = fake();
    const a = armoryOver(f.t, f.pick);
    const got: unknown[] = [];
    a.onProgress((p) => got.push(["progress", p]));
    a.onChanged(() => got.push(["changed"]));
    a.onOsUpdate((i) => got.push(["os", i.current]));
    a.onSourcesChanged!((c) => got.push(["sources", c.what, c.updates.length]));
    f.emit({ bos: 1, event: "os_armory_progress", id: "files", op: "install", stage: "download", percent: 10 });
    f.emit({ bos: 1, event: "os_armory_changed", id: "files", state: "installed" });
    f.emit({ bos: 1, event: "os_armory_os_update", current: "0.8.18", available: null });
    f.emit({ bos: 1, event: "os_armory_catalog_changed", reason: "local-repo-linked" });
    f.emit({ bos: 1, event: "os_sources_changed", what: ["local", "updates"], sources: ["local:Dropped"], updates: [{ id: "x", installed: "1.0.0", available: "1.0.1" }] });
    f.emit({ bos: 1, event: "os_fs_changed" });
    expect(got).toEqual([["progress", { id: "files", op: "install", stage: "download", percent: 10 }], ["changed"], ["os", "0.8.18"], ["sources", ["local", "updates"], 1]]); // the old link-only event is gone: only the generic one is heard
  });
  it("answers notReady when the running app did not get ready", async () => {
    const f = fake({ os_armory_update: { id: "x", notReady: true, version: "2.0.0", reason: "its work is done" } });
    expect(await armoryOver(f.t, f.pick).update("x")).toMatchObject({ notReady: true, version: "2.0.0" });
  });
});
