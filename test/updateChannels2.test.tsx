// @vitest-environment happy-dom
// SPDX-License-Identifier: Apache-2.0
// UPDATE-CHANNELS-2 (Infantry ticket 0a90a84e): the BattalionOS row has "Check now", says "Checking…" and when it last checked,
// offers the same channel set on every OS (nightly included), and an app build the device refused shows why instead of an Update.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../src/App";
import { localArmory } from "../src/local";
import { lastCheckedText, type OsUpdateInfo } from "../src/osUpdate";

afterEach(cleanup);

const OS: OsUpdateInfo = { current: "0.2.20", available: null, installing: false, busy: [], running: [], channel: "stable", channels: ["stable", "prerelease", "nightly"], lastChecked: null };

async function installedTab() {
  await act(async () => void screen.getByRole("tab", { name: /Installed/ }).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })));
}

describe("UPDATE-CHANNELS-2", () => {
  it("last checked reads in plain words", () => {
    const now = 10_000_000_000;
    expect(lastCheckedText(OS, now)).toBeNull();
    expect(lastCheckedText({ ...OS, lastChecked: now - 10_000 }, now)).toBe("Last checked just now");
    expect(lastCheckedText({ ...OS, lastChecked: now - 5 * 60_000 }, now)).toBe("Last checked 5 min ago");
    expect(lastCheckedText({ ...OS, lastChecked: now - 3 * 3_600_000 }, now)).toBe("Last checked 3 h ago");
  });

  it("Check now asks the OS to check again, and the row says Checking… meanwhile", async () => {
    const api = localArmory({ os: OS });
    let checks = 0;
    let finish: (v: OsUpdateInfo) => void = () => {};
    api.osUpdateCheck = () => (checks++, checks === 1 ? Promise.resolve(OS) : new Promise((r) => (finish = r)));
    render(<App api={api} />);
    await installedTab();
    const btn = await screen.findByRole("button", { name: "Check for BattalionOS updates now" });
    await waitFor(() => expect(checks).toBe(1));
    await act(async () => btn.click());
    expect(checks).toBe(2);
    await waitFor(() => expect(screen.getByText("Checking…")).toBeTruthy());
    await act(async () => finish({ ...OS, lastChecked: Date.now(), error: "Could not read the pre-release builds (offline); showing the stable channel's answer" }));
    await waitFor(() => expect(document.querySelector("[data-os-last-checked]")?.textContent).toBe("Last checked just now"));
    expect(document.querySelector("[data-os-check-error]")?.textContent).toMatch(/pre-release builds/);
  });

  it("an app build this device refused shows the reason, not an Update", async () => {
    const app = { id: "notes", version: "1.0.0", state: "installed" as const, channel: "stable", name: "Notes", channels: ["stable"], available: null, refused: { version: "9.9.9", reason: "package sha256 does not match the feed" } };
    const api = localArmory({ os: OS, installed: [app] });
    render(<App api={api} />);
    await installedTab();
    await waitFor(() => expect(document.querySelector(`[data-app-refused="${app.id}"]`)?.textContent).toMatch(/9\.9\.9 was refused and is not offered again: package sha256/));
  });
});
