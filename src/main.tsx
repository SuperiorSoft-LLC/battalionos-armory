// SPDX-License-Identifier: Apache-2.0
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../vendor/kit/styles.css";
import { App } from "./App";
import { osArmory } from "./api";
import { DEMO_CATALOG, localArmory } from "./local";

// Under BattalionOS: the OS's Armory engine. In a plain browser (`pnpm dev`): the in-memory one, with the demo catalog.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App api={osArmory() ?? localArmory({ catalog: DEMO_CATALOG, installed: [{ id: "armory", version: "1.0.0", state: "installed", channel: "stable", name: "Armory", manager: true, channels: ["stable"] }, { id: "demo-term", version: "0.9.0", state: "installed", channel: "stable", name: "Shell Box", available: "1.0.0", channels: ["stable"] }] })} />
  </StrictMode>,
);
