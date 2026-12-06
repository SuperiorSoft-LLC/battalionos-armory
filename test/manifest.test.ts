// SPDX-License-Identifier: Apache-2.0
// The Armory's manifest: the OS's privileged permission for the engine, the pickers, nothing else; its own standard window.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const app = JSON.parse(readFileSync("app.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));

describe("app.json", () => {
  it("asks for armory.manage (the OS engine) and files.user (the pickers) only", () => {
    expect(app.id).toBe("armory");
    expect([...app.permissions].sort()).toEqual(["armory.manage", "files.user"]);
  });
  it("is a page-only app in a windowed standard window, with its icon", () => {
    expect(app.process).toBeUndefined();
    expect(app.ui.entry).toBe("ui/index.html");
    expect(app.ui.window).toMatchObject({ mode: "windowed" });
    expect(app.ui.window.minWidth).toBeLessThanOrEqual(app.ui.window.width);
    expect(app.icon).toBe("icon.svg");
  });
  it("declares the OS APIs it was built against (APP-COMPAT-1)", () => {
    expect(app.requires.map((r: { api: string }) => r.api).sort()).toEqual(["bos.armory", "bos.files", "bos.page"]);
  });
  it("asks for armory.pc only as an optional permission, so it still installs on an OS from before Your PC (ARMORY-PC-1)", () => {
    expect(app.optionalPermissions).toEqual(["armory.pc"]);
    expect(app.permissions).not.toContain("armory.pc");
    expect(app.requires.find((r: { api: string }) => r.api === "bos.armory").version).toBe("1.0.0");
  });
  it("keeps package.json at the app's version", () => {
    expect(pkg.version).toBe(app.version);
  });
});
