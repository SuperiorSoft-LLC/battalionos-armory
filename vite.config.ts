// SPDX-License-Identifier: Apache-2.0
// `pnpm dev`: the page on http://127.0.0.1:5174 in a plain browser, on the in-memory Armory (src/local.ts): no OS, nothing installed.
// `pnpm build`: the app folder `dist-app/` = app.json + icon.svg + ui/ (the page), the layout a .bosapp holds.
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "bos-app-json",
      closeBundle() {
        mkdirSync("dist-app", { recursive: true });
        copyFileSync("app.json", "dist-app/app.json");
        if (existsSync("icon.svg")) copyFileSync("icon.svg", "dist-app/icon.svg");
      },
    },
  ],
  server: { host: "127.0.0.1", port: 5174, strictPort: true },
  build: { outDir: "dist-app/ui", emptyOutDir: true },
});
