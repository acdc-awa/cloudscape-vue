# `@acdc-awa/cloudscape-vue`

Vue 3 port of AWS Cloudscape Design System components (`Cs*`), featuring:

- Core UI components with vendored Cloudscape visual-refresh tokens and light/dark/compact themes.
- Official `visual-refresh-toolbar` `CsAppLayout` (universal toolbar, multi-drawer right panel, `#tools`, resizable drawer slider, mobile responsive sheets, plus `DrawerHost` compatibility for `<CsDrawer mode="docked">`).
- Official `@cloudscape-design/board-components` port under `@acdc-awa/cloudscape-vue/board` (`CsBoard`, `CsBoardItem`, `CsItemsPalette`, and pure TypeScript `LayoutEngine` with cache backtracking and keyboard/pointer DnD).
- SVG chart components under `@acdc-awa/cloudscape-vue/chart` (`CsLineChart`, `CsBarChart`).

## Usage

```ts
import '@acdc-awa/cloudscape-vue/styles.css'
import { CsAppLayout, CsButton, CsHeader } from '@acdc-awa/cloudscape-vue'
import { CsBoard, CsBoardItem, CsItemsPalette } from '@acdc-awa/cloudscape-vue/board'
import { CsLineChart, CsBarChart } from '@acdc-awa/cloudscape-vue/chart'
```

## Scripts

- `npm run dev` — Launch interactive Playground (`vite.playground.config.ts`)
- `npm run typecheck` — Run `vue-tsc --noEmit`
- `npm test` — Run Vitest unit & component tests
- `npm run build` — Typecheck & build ESM library + `.d.ts` + `dist/styles.css`
- `npm run build:playground` — Build Playground
