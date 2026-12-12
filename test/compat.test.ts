// SPDX-License-Identifier: Apache-2.0
// APP-COMPAT-1: what Installed, Browse and the app page show about compatibility and local builds (the owner's case: a release
// install of Armory 1.0.0, Blog 0.3.3 and Calendar 0.2.1, a Dev local repo with newer builds), and the two new frame calls.
import { describe, expect, it } from "vitest";
import type { Transport } from "@battalionos/app-api";
import { armoryOver } from "../src/api";
import { cardAction } from "../src/catalogView";
import { installedNeedsOf, isLegacy, localBuildNeeds, localBuildOf, localUpdateLabel, needsText, originText, plainUpdateShown, releaseOf } from "../src/compat";
import { appView, initial, reduce, runAppOp, type Model } from "../src/store";
import type { Catalog, CatalogEntry, InstalledApp, LocalBuild } from "../src/types";

const GH = "https://raw.githubusercontent.com/SuperiorSoft-LLC/battalionOS-apps/main/catalog.json";
const FP = "6F8ADF0B3874237E";
const lb = (version: string, more: Partial<LocalBuild> = {}): LocalBuild => ({ source: "local:Dev", fromLocalRepo: true, channel: "stable", version, newer: true, sameKey: false, fingerprint: FP, compat: { status: "ok" }, trusted: false, ...more });
const inst = (id: string, version: string, more: Partial<InstalledApp> = {}): InstalledApp => ({ id, version, state: "stopped", channel: "stable", ...more });
const entry = (id: string, more: Partial<CatalogEntry> = {}): CatalogEntry => ({ id, source: GH, compatible: true, name: id, ...more });
function model(catalog: Partial<Catalog>, installed: InstalledApp[]): Model {
  const c: Catalog = { apps: [], rejected: [], sourceErrors: [], fromCache: false, ...catalog };
  return reduce(reduce(initial, { type: "catalog-loaded", catalog: c }), { type: "installed-loaded", apps: installed });
}

const owners = () =>
  model(
    {
      apps: [entry("armory"), entry("blog"), entry("calendar")],
      localBuilds: { armory: [lb("1.1.0")], blog: [lb("0.4.1")], calendar: [lb("0.3.0"), lb("0.4.0", { compat: { status: "needs", needs: ["BattalionOS ≥ 0.3.0"] } })] },
    },
    [inst("armory", "1.0.0", { manager: true, compat: { status: "ok" }, origin: { kind: "catalog", source: GH, version: "1.0.0" } }), inst("blog", "0.3.3", { compat: { status: "legacy" } }), inst("calendar", "0.2.1")],
  );

describe("local builds", () => {
  it("offers the newest compatible build of each linked repo as one tap", () => {
    const m = owners();
    expect(localUpdateLabel(localBuildOf(m, "armory")!)).toBe("Update 1.1.0 (local build: Dev)");
    expect(localBuildOf(m, "calendar")!.version).toBe("0.3.0");
    expect(localBuildNeeds(m, "calendar")).toBeNull();
  });
  it("shows Needs … in place of a build this OS cannot run", () => {
    const m = model({ apps: [entry("calendar")], localBuilds: { calendar: [lb("0.4.0", { compat: { status: "needs", needs: ["BattalionOS ≥ 0.3.0"] } })] } }, [inst("calendar", "0.2.1")]);
    expect(localBuildOf(m, "calendar")).toBeNull();
    expect(localBuildNeeds(m, "calendar")!.text).toBe("Needs BattalionOS ≥ 0.3.0");
  });
  it("hides the plain Update when it is the same build the local-build button offers", () => {
    const m = owners();
    expect(plainUpdateShown(m, "armory", "1.1.0")).toBe(false);
    expect(plainUpdateShown(m, "armory", "1.0.1")).toBe(true);
    expect(plainUpdateShown(m, "armory", null)).toBe(false);
  });
  it("keeps the one-time trust question until the person answers it", async () => {
    let m = owners();
    const dispatch = (a: Parameters<typeof reduce>[1]) => void (m = reduce(m, a));
    const ask = { source: "local:Dev", fingerprint: FP, keeps: ["armory.manage"], message: "trust Dev" };
    await runAppOp({ run: async (i) => void dispatch({ type: "trust-asked", id: i, ask }), listApps: async () => m.installed }, dispatch, "armory", "update", String);
    expect(m.trustAsks.armory).toEqual(ask);
    expect(m.ops.armory).toBeUndefined();
    dispatch({ type: "trust-cleared", id: "armory" });
    expect(m.trustAsks.armory).toBeUndefined();
  });
});

describe("origin and release", () => {
  it("says where the installed version came from and offers Back to release", () => {
    const m = model(
      { apps: [entry("armory")], origins: { armory: { origin: { kind: "local", source: "local:Dev", version: "1.1.0" }, release: { source: GH, version: "1.0.0", fingerprint: "AA" } } } },
      [inst("armory", "1.1.0", { origin: { kind: "local", source: "local:Dev", version: "1.1.0" } })],
    );
    expect(originText(m, "armory")).toBe("Local build: Dev");
    expect(releaseOf(m, "armory")).toEqual({ label: "Back to release (GitHub · battalionOS-apps 1.0.0)", source: GH });
    expect(releaseOf(owners(), "armory")).toBeNull();
    expect(originText(owners(), "armory")).toBe("GitHub · battalionOS-apps");
  });
});

describe("compatibility", () => {
  it("an incompatible offer is never installable and says what it needs", () => {
    const m = model({ apps: [entry("radio", { compat: { status: "needs", needs: ["bos.net 2.0.0"] } })] }, []);
    expect(appView(m, "radio")).toEqual({ kind: "incompatible", needs: "Needs bos.net 2.0.0" });
    expect(cardAction(m, "radio")).toEqual({ kind: "none", text: "Needs bos.net 2.0.0" });
  });
  it("legacy is compatible and only marked", () => {
    const m = model({ apps: [entry("blog", { compat: { status: "legacy" } })] }, []);
    expect(cardAction(m, "blog")).toEqual({ kind: "get" });
    expect(isLegacy({ status: "legacy" })).toBe(true);
    expect(needsText({ status: "legacy" })).toBeNull();
  });
  it("an installed app's newer incompatible version is a Needs, not an Update", () => {
    const m = model({ apps: [entry("blog")] }, [inst("blog", "0.3.3", { needs: "Needs bos.net 9.0.0", available: null })]);
    expect(installedNeedsOf(m, "blog")).toBe("Needs bos.net 9.0.0");
    expect(cardAction(m, "blog")).toEqual({ kind: "open" });
  });
  it("an OS from before APP-COMPAT-1 sends none of it: nothing shows", () => {
    const m = model({ apps: [entry("blog")] }, [inst("blog", "0.3.3")]);
    expect([localBuildOf(m, "blog"), releaseOf(m, "blog"), originText(m, "blog"), installedNeedsOf(m, "blog")]).toEqual([null, null, null, null]);
  });
});

describe("the two new frame calls", () => {
  function fake(answers: Record<string, unknown>) {
    const sent: [string, Record<string, unknown>][] = [];
    const t: Transport = { send: async (cmd, args) => (sent.push([cmd, args]), answers[cmd] ?? null), listen: () => () => undefined };
    return { t, sent };
  }
  it("os_armory_update_local answers the trust question, then updates; os_armory_back_to_release", async () => {
    const f = fake({ os_armory_update_local: { id: "armory", confirm: "trustsSource", source: "local:Dev", fingerprint: FP, keeps: ["armory.manage"], message: "m" } });
    const a = armoryOver(f.t, { folder: async () => null, file: async () => null });
    expect(await a.updateLocal!("armory", "local:Dev")).toEqual({ source: "local:Dev", fingerprint: FP, keeps: ["armory.manage"], message: "m" });
    const g = fake({ os_armory_update_local: { id: "armory", from: "1.0.0", to: "1.1.0" } });
    const b = armoryOver(g.t, { folder: async () => null, file: async () => null });
    expect(await b.updateLocal!("armory", "local:Dev", FP)).toBeUndefined();
    await b.backToRelease!("armory");
    expect(g.sent).toEqual([
      ["os_armory_update_local", { app: "armory", source: "local:Dev", fingerprint: FP }],
      ["os_armory_back_to_release", { app: "armory" }],
    ]);
  });
});
