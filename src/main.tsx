// SPDX-License-Identifier: MPL-2.0
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../vendor/kit/styles.css";
import { App } from "./App";
import { osArmory } from "./api";
import { localArmory } from "./local";

// Under BattalionOS: the OS's Armory engine. In a plain browser (`pnpm dev`): the in-memory one.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App api={osArmory() ?? localArmory()} />
  </StrictMode>,
);
