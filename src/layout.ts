// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: which view the Armory draws (Browse.tsx or Browse.phone.tsx, AppDetail.tsx or AppDetail.phone.tsx), decided in this
// one place. The OS tells an app's page nothing about the device (BattalionOS GAPS.md #12), so the rule is the OS shell's own
// fallback, as the Calendar's layout.ts (CAL-PHONE-1): an Android or iPhone user agent is a phone; a desktop window narrower than
// PHONE_MAX_WIDTH gets the phone view too. No other file checks the device.
import { useEffect, useState } from "react";

export type Layout = "desktop" | "phone";

/** Below this many CSS pixels wide a desktop window gets the phone view (the card rows and the detail side panel need more). */
export const PHONE_MAX_WIDTH = 600;

export function layoutFor(userAgent: string, width: number): Layout {
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return "phone";
  return width > 0 && width < PHONE_MAX_WIDTH ? "phone" : "desktop";
}

/** The layout now, and again whenever the window is resized. */
export function useLayout(): Layout {
  const read = () => (typeof window === "undefined" ? "desktop" : layoutFor(navigator.userAgent, window.innerWidth));
  const [layout, setLayout] = useState<Layout>(read);
  useEffect(() => {
    const on = () => setLayout(read());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return layout;
}
