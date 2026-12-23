# VERDANT-IX — project memory

Portrait (9:16) isometric castle-tower game. Vite + TypeScript + Three.js. Targets Windows PC and Android.
Pattern reference: https://github.com/Team-GuLab/quiz-game-demo (CLAUDE.md, src/components/)

## Commands
- `npm run dev` — dev server (LAN-visible, test on Android via the printed Network URL)
- `npm run build` — typecheck + production build
- `npm run test:unit` — Node tests (walk graph, full chapter playthrough, energy, save validation, RAECHAL memory)
- `npm run verify` / `build:windows` / `build:android` — packaging (see BUILDING.md)
- `npm run test:e2e` — Playwright (desktop portrait + Pixel 7 projects)

## Workflow commands
`/project` goals and scope · `/context` what exists · `/constraints` hard rules below · `/tasklist` current work ·
`/code` implement · `/test` run tests · `/review` self-review · `/checklist` release checks · `/memory` save durable facts.

## Constraints
1. 9:16 portrait stage always; letterbox on any other window shape. Never stretch.
2. Two renderers: `THREE.WebGPURenderer` (+ `three/tsl` node materials) and `THREE.WebGLRenderer`. Renderer is chosen in `src/render/createRenderer.ts`; materials differ only in `src/render/materials.ts`. Never import WebGPU modules statically outside that file path (dynamic import keeps WebGL path light).
3. Simulation is decoupled from rendering (fixed 30 Hz in `src/core/loop.ts`). UI state updates are throttled (`GAME_CONFIG.ui.throttleMs`).
4. Saves are versioned envelopes with checksum + backup. Add a migration to `MIGRATIONS` in `src/save/saveManager.ts` whenever `GAME_CONFIG.save.version` is bumped.
5. All tunables live in `src/game/config.ts`; player defaults in `data/player.json`; lore in `data/lore.json`.
6. Touch targets >= 48px. No hover-only interactions.

## Layout
- `src/main.ts` boot + wiring · `src/core/` loop, store, input · `src/game/` config, types, sim
- `src/render/` renderer factory, materials, world scene · `src/settings/` settings, bindings
- `src/save/` save manager · `src/ui/` menu + CSS · `src/platform/` exit handler · `tests/e2e/`

## Inventory, warmth, exit path (save v3)
- `src/inventory/items.ts` item DB (6 categories, slots, RAECHAL notes, recipes) · `logic.ts` equip/use/combine/warmth/loop-carry (pure) · `src/ui/bag.ts` Bag UI (tap, drag-combine, keyboard).
- State `ex` has `equip`, `warmth`, `flags` (vines_cut, bridge_lowered, gate_open, forest_reached). Floor 5 = Forest Threshold (placeholder plate).
- RAECHAL memory has `notes` (analysed items) and `carried` (one loop-safe gear item handed back after New Game; keys/repair parts are refused).
- C#: `csharp/Verdant.Persistence` mirrors the save format. TypeScript is the source of truth: `npm run gen:contract` regenerates `Catalog.g.cs` + `tests/fixtures/*.json`; CI fails on drift and runs `dotnet test`.
- Hotspot ids are globally unique; no hotspot may cover an exit marker (unit-tested).
- **No Node on the user's machine**: all verify/test/build runs in GitHub Actions; download artifacts (see BUILDING.md). Capacitor stays pinned to v7.

## Exploration layer (save v2)
- `src/explore/` graph (walk nodes), floors (data: 5 plates, hotspots, exits, items), engine (rules, energy), story (opening + RAECHAL lines + tutorial), raechal (persistent memory carrier, own localStorage key, survives New Game).
- `src/render/plateView.ts` ortho plate view + Kaelen sprite · `src/ui/explorehud.ts` HUD/dialogue/panels · `src/ui/guide.ts` controls guide text from live bindings · `src/core/input.ts` unified pointer + keyboard.
- Bumping `save.version` needs a `MIGRATIONS` entry in TS and in `csharp/.../SaveCodec.cs` (v1->v2, v2->v3 exist).

## References
All cited repos, commands and plugin names: `docs/REFERENCES.md`.

## Tooling notes
Skills/plugins available in the Claude environment (SpriteCook, Pixelwright, Glitchless, Mojulo, Flockbay, Gamealia, Mythstead,
Game Trend Skills, frontend-design, playground, playwright, Superpowers, Setup Audit, Product Tracking, Security Guidance,
huggingface-skills, Desktop Commander, Unity, etc.) are used for art/animation/analytics/publishing around this repo;
the codebase itself has no dependency on them. Connectors: Expo (Android packaging/testing), Mem / Mem0 / MemoryPlugin (memory).
