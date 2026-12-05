# Vendored copy (a subset)

The BattalionOS UI kit (`crates/battalion-desktop/ui/kit`, Apache-2.0) at commit `8463e0b` (BOS-ARMORY-APP-1): only the
files the Armory draws with, copied unchanged, so it looks exactly like the OS screens:

- `components/`: button, input, select, separator, tabs; switch (ARMORY-PC-1, from BattalionOS `a0e06ce`)
- `blocks/`: chip, confirm-block, empty-state, list-row, progress-line, refusal-banner
- `lib/`: utils, portal; `types.ts`; `styles.css`, `theme.css`, `extensions.css`

`index.ts` (written here, not copied) exports them. Do not edit the copied files: update them by copying newer ones.
