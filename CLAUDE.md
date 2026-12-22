# Modulo Overpowered: notes for future sessions

Browser 3D superpower sandbox. Targets: iPad Safari (touch) and desktop. three.js WebGPU (WebGL2 fallback) + Rapier + Vite/TS.
Read `docs/DECISIONS.md` before changing a default. The milestone checklist is `docs/TASKS.md`.

## Commands
| What | Command |
| --- | --- |
| Dev server | `npm run dev` |
| Production build / preview | `npm run build` / `npm run preview` (port 4173) |
| Typecheck (app + tools/e2e) | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests / single file | `npm test` / `npx vitest run src/core/clock.test.ts` |
| Everything CI runs | `npm run check` |
| Playwright smoke (both projects) | `npm run build && npm run e2e` |
| One Playwright project | `npx playwright test --project=ipad-webkit --trace off` |
| Fetch raw assets (Poly Haven, ambientCG) | `npm run assets:fetch` (writes git-ignored `assets-src/`) |
| Build optimized assets | `npm run assets:build` (writes `public/assets/` + `manifest.json`) |
| Deploy | push the branch: Vercel GitHub integration builds a preview per PR (no CLI token) |

Smoke-test output: `e2e/artifacts/<project>/` (screenshots + `fps.json`). Look at the screenshots after gameplay changes.
FPS in the container is software-rendered (~10 fps) and meaningless; use draw calls, triangles and errors. Real perf is measured on devices.
Quick visual checks: `window.__MO__` exposes `game`, `press(action, down)`, `move(x, y)`, `look(dx, dy)`, `stats()`.
URL params: `?perftest` (on-device performance report: runner `src/game/perfTest.ts`, maths `src/game/perfReport.ts`), `?webgl ?quality=low|medium|high|ultra ?debug ?touch ?procedural ?autostart`.
Container game time runs ~6x slower than wall time (software GL): in scripted captures skip waits by poking state
(e.g. `game.startArena(); game.arena.status.timer = 0.01`) and hold channels/charges several wall seconds.
Arena (hidden from menus for now): `game.startArena()/stopArena()`; enemies are dummy archetypes plus an `enemy` component (`src/content/enemies.ts`).
Combo playground: `game.spawnScenario(id)` with setups from `src/content/scenarios.ts` (Sandbox → Spawn).
Movement tuning (`GROUND_TUNING` incl. air jump, `WALL_TUNING`: wall-run/climb/mantle, flight landing) is covered by Rapier-backed tests in `player.test.ts`.
Level: blocks come from the kit in `src/content/levels/kit.ts`; time-trial `routes` are run by a bot in `timeTrial.test.ts`, so rerun it after moving roofs.
Power design rules + the reviewers' quality bar: `docs/POWER_DESIGN.md`. Reviewers: `.claude/agents/` (gameplay-reviewer judges fun/coolness). Sourced research notes: `docs/RESEARCH.md`. Player wishes and idea backlog: `docs/NOTES.md`.
VFX preset `scale` for area presets is the radius in metres: never multiply it into a radius twice.

## Architecture invariants
* **System order** (in `Game.frame`, inside the fixed 60 Hz step): input → powers runtime → player → projectiles → physics step → body sync → grab → dummies → enemies → arena → loadout tick. Then per frame: animation → camera → render interpolation → VFX → render → UI. Don't reorder casually.
* **Gameplay runs in the fixed step only.** Rendering reads interpolated transforms (`alpha`). Time scale and hit-stop go through `FixedStepClock`, never `dt *= x` in a system.
* **Powers are data.** `src/content/powers/*.ts` compose primitives from `src/powers/primitives.ts` via stages/triggers (`src/powers/schema.ts`). Never add a `if (power.id === ...)` branch; extend a primitive or add one.
* Content is data too: level `src/content/levels/testBlock.ts`, props `src/content/props.ts`, materials `src/content/materials.ts`, character clip mapping `src/content/characters.ts`. All are validated by Zod (`schema.test.ts`).
* **No per-frame allocations in hot loops**: use module-level scratch vectors (`_v`, `_q`…) and pools (particles, projectiles, instances). Never reuse a scratch var as both input and output of the same call.
* ECS-lite: components are plain data in `ComponentStore`s (`src/core/ecs.ts`); destroy is deferred to `flush()`.
* Collision groups live in `src/physics/physics.ts` (`GROUPS`). Aim rays use `queryAim`, which excludes the player.
* Repeated props render via `InstancePool`. Budget: < 300 draw calls at medium (currently ~65).
* Settings live in localStorage, versioned (`SETTINGS_VERSION`), and load/save must never throw. Bump the version and add a migration when the shape changes.
* UI rules: dark translucent panels, touch targets ≥ 44 px. No cream/off-white backgrounds, italic accent words, numbered "01/02" labels, monospace labels or pill buttons.

## Don't touch / gotchas
* `public/assets/` is generated: change `tools/` + `assets-src/`, then rerun `assets:build`. Never hand-edit `manifest.json`.
* `assets-src/` is git-ignored. Quaternius packs come from itch.io by hand (docs/ASSETS.md). Never execute anything from a downloaded archive.
* Only CC0 assets (Poly Haven, ambientCG, Quaternius, Kenney); log each one in `assets/CREDITS.md`.
* `vite.config.ts` `assetsDir: 'build'` must match the immutable-cache header in `vercel.json`. `/assets/*` is content with short caching.
* Keep `@dimforge/rapier3d-compat` (inline WASM, ADR-004) and no COOP/COEP (ADR-005) unless an ADR changes it.
* `@playwright/test` is pinned to match the preinstalled Chromium. Don't run `playwright install` for Chromium in the cloud image (WebKit is fine).
* TypeScript stays on 6.x until typescript-eslint supports 7.
* three r187: `PCFSoftShadowMap` is gone (use `PCFShadowMap`). `renderer.info` resets at frame start, so read it after `render()`. TSL node types are `Node<'vec3'>`.
* Node `fetch` through the cloud proxy needs `NODE_USE_ENV_PROXY=1` (already in `assets:fetch`).
