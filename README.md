# Armory for BattalionOS

The Armory finds, installs, updates and removes BattalionOS apps, and updates BattalionOS itself. It is an ordinary app in
its own repository, **preinstalled with the OS**: the OS installer carries its package, the OS puts it back when it is
missing or broken, and it updates itself from its own catalog entry like any app, with no OS restart.

The OS keeps the engine (catalog, packages, signatures, install, update, remove, channels, local repos, the OS's own
update, the personal-app approvals). This app is its screen: every action is an `os_armory_*` call of the frame API
(BattalionOS `docs/commands.md`, "The Armory app's calls"), which the OS serves only to an app that holds the
**`armory.manage`** permission and is signed with the **BattalionOS publisher key**. Any other app asking for that
permission is refused at install.

## What it does

- **Browse**: the catalog (offline: the last saved list), an app page with Install, Update, Roll back, Remove, Open.
- **Installed**: Install from folder… / Package file… (the OS pickers), the BattalionOS row (Update to X, the stable /
  prerelease channel), every installed app with Update, Details, Remove, and live progress.
- **My apps**: the personal apps an agent made for you (the approval prompt itself is the OS's, never an app's).
- **Local repos**: add, rename, remove, or list a folder kept elsewhere.
- **Your PC** (ARMORY-PC-1, on an OS with bos.armory 1.1 that grants `armory.pc`): pair this phone with a PC (Scan QR, paste
  the code, or a `battalion://pair` link the OS hands over; the OS checks it and nothing pairs until you tap Pair), its apps and,
  with Developer installs on, its local repos' test apps (each test app names its key once before the first install), Update,
  Unpair, and the PC notices switch. "Connect to PC" in the OS's Start and home screen opens this tab; a tapped PC notice opens the
  app's page; a .bosapp opened with BattalionOS installs from Installed. On an older OS the tab is absent and the OS's built-in
  panel serves Your PC.

Permissions (`app.json`): `armory.manage`, `files.user` (the pickers). Nothing else.

## Build

Node 22 and pnpm 11.

```
pnpm install
pnpm dev          # http://127.0.0.1:5174 in a plain browser, on an Armory in memory (src/local.ts): nothing installed
                 # (ARMORY-PC-1) with a PC to pair with, "Desk PC" (Scan QR reads its code; ?pc=0 leaves it out)
pnpm typecheck
pnpm test         # vitest: the calls, the model, the manifest, the packer
pnpm build        # dist-app/ = app.json + icon.svg + ui/
pnpm package      # out/: .bosapp per platform + .minisig, feed.json, catalog-entry.json, public.key
```

Or with no Node: BattalionOS's `bos-pack dist-app --out out --key <key file>`.

## Signing: the OS key, not an app key

Because it holds `armory.manage`, the Armory must be signed with the key BattalionOS's own updates are signed with (the
updater key, `plugins.updater.pubkey` in the OS's `tauri.conf.json`). A package signed with any other key installs as
nothing: the OS refuses it. Its catalog entry's `publicKey` must be that key too (the key is pinned at the first install;
another one is refused as a changed key).

For a local test, a test build of the OS (`scripts/bos-dev.ps1 -TestUpdateEnv BATTALION_OS_UPDATE_PUBKEY=<base64 .pub>`)
trusts a throwaway key: `bos-pack --new-key <file>` makes one, `bos-pack dist-app --key <file>` signs with it, and
`bos-dev.ps1 -Bundled <out>` lays the package beside the dev OS as its bundled copy.

## How it is used from `@battalionos/app-api`

The package is vendored (`vendor/app-api/`, source commit in its VENDORED.md), as is the part of the BattalionOS UI kit
the screens use (`vendor/kit/`), so the Armory looks exactly like the OS. Update them by copying newer files.

## Releases

CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) only typechecks, tests and builds. Releasing needs the OS
updater key in the release job, the package in the OS installer (`bundled/`) and the Armory's catalog entry and feed:
not wired yet.

License: the app is Apache-2.0 (`LICENSE`; LICENSE-FIX-1, owner decision 2026-12-06: apps are Apache-2.0, only the BattalionOS core is MPL-2.0). The vendored `vendor/app-api/` files are MPL-2.0 (copied unchanged from BattalionOS; MPL-2.0 applies per file, so the app stays Apache-2.0). `vendor/kit/` keeps its Apache-2.0 headers.
