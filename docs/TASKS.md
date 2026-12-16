# Milestone 2: Elemental powers, visual pass, console-grade UI

Status legend: `[x]` done · `[ ]` open · `[~]` partial (blocker noted)

## Part 0: Constraints
- [ ] Remove Flight from loadout, menus, bindings, HUD, touch, tutorial text (keep `movement_mode` primitive + player flight code)
- [ ] Level: nothing important reachable only by flying
- [ ] Reviewer subagents in `.claude/agents/` (code, visual, ux, perf; model: sonnet)

## Part 1: Power system
- [ ] Data model: Category → Powers (input type, cost, cooldown, cast time, recovery, primitives, status, presentation), Zod-validated
- [ ] New primitives: `beam`, `chain`, `zone`, `summon_prop`; cone `area_effect`; multi-shot `projectile`; stage `delay`
- [ ] Input types: tap, hold-to-charge, hold-to-channel, aim-and-release (+ ground preview)
- [ ] Status system (data): burning, shocked, chilled → frozen, staggered, wet
- [ ] Interaction table `src/content/interactions.ts` (thaw+steam, wet conducts, shatter, extinguish)
- [ ] Prop material tags: flammable, metal, wet, breakable (+ explosive)
- [ ] 12 powers: Fire ×3, Lightning ×3, Frost ×3, Kinetic ×3 + 4 passives
- [ ] Loadout: primary category (slots 1–3) + secondary power (slot 4); quick-swap (Q / wheel / swipe / bumpers) with 0.3 s transition
- [ ] Sandbox toggles: infinite energy, no cooldowns, slow-mo
- [ ] Power Lab (`?lab`): dummies, metal/wet/flammable props, damage + status readout
- [ ] `docs/ADDING_A_POWER.md` with a worked example
- [ ] Unit tests: cost/cooldown/status math, every interaction rule, schema test over all power files
- [ ] Review round(s): code-reviewer (+ ux/perf where relevant)

## Part 2: Visual pass
- [ ] KTX2 pipeline (toktx), 2K/1K PBR sets per tier: asphalt + markings, paving, concrete, brick/facades, metal, glass, grass/dirt
- [ ] Triplanar / proper UVs, detail breakup (decals: cracks, puddles, grime)
- [ ] Golden-hour HDRI + matched sun, cascaded soft shadows per tier, env reflections
- [ ] Post: tone mapping (chosen), bloom, GTAO, AA, grading, vignette, dash/impact motion blur — per tier
- [ ] Set dressing: Poly Haven street props (instanced)
- [ ] Element VFX language (fire / lightning / frost / kinetic), GPU-animated particles, decals, budgeted point lights
- [ ] Game feel: anticipation/impact/recovery, hit-stop, shake setting, impact flashes
- [ ] Audio: CC0 SFX per element (cast/travel/impact), mixed with a limiter
- [ ] Review rounds: visual-reviewer, perf-reviewer

## Part 3: UI/UX
- [ ] HUD: health + energy, power cluster with radial cooldowns, costs, insufficient-energy state, category accent, target status icons, dynamic crosshair
- [ ] Powers screen: category tabs, cards with animated icons, stats, equip flow, interactions; touch/mouse/gamepad
- [ ] Quick-swap radial wheel (hold Tab / long-press / hold Back) with slow-mo
- [ ] Touch: arc cluster, drag-to-aim with preview, layout editor, safe areas, ≥ 44 pt
- [ ] Onboarding hints (30 s, dismissible) + context hints
- [ ] Settings: quality, shake, motion blur, HUD scale, colorblind palette, invert Y, sensitivity, touch layout reset
- [ ] Typography + motion (150–250 ms, reduced-motion)
- [ ] Review rounds: ux-reviewer, code-reviewer

## Delivery
- [ ] Final review: all four reviewers on the whole milestone diff
- [ ] Unit + Playwright (desktop Chromium, iPad WebKit) green; perf table per tier
- [ ] Docs: CLAUDE.md, ADDING_A_POWER.md, ROADMAP.md, CREDITS.md, DECISIONS.md
- [ ] PR with preview URL, before/after screenshots, perf table, reviewer findings (fixed / deferred)

---

# Milestone 1: Greybox foundation (done)

Status legend: `[x]` done · `[ ]` open · `[~]` partial (blocker noted)

## Environment & tooling
- [x] Custom cloud env `modulo-overpowered` (asset hosts allowed, verified with curl)
- [x] Vite + TS strict + ESLint + Vitest + Playwright (Chromium + WebKit)
- [x] Asset fetch (Poly Haven API, ambientCG) + build (WebP, packed ORM, character GLB) scripts
- [x] Cloud env setup script saved

## Engine
- [x] ECS-lite world + fixed system order
- [x] Fixed 60 Hz clock, interpolation, time-scale stack, hit-stop
- [x] WebGPURenderer with WebGL2 fallback (`?webgl` forces fallback)
- [x] Rapier physics wrapper, static level colliders, dynamic props, CCD
- [x] Input abstraction: keyboard/mouse (pointer lock), touch, gamepad
- [x] Quality tiers: auto-detect + 3 s warmup benchmark + player override
- [x] Settings (versioned localStorage, never throws)
- [x] Debug overlay (` key / 3-finger tap)

## Content & gameplay
- [x] Level data file + builder (merged static meshes, instanced props)
- [x] PBR materials (ambientCG) + Poly Haven HDRI lighting, TSL grid prototype material
- [x] Player capsule controller (walk/run/jump, coyote/buffer, stairs, ramps)
- [x] Over-the-shoulder camera with collision, speed FOV, shake, FOV kicks
- [x] Quaternius UAL hero (23 clips) + animation state machine with crossfades and upper-body overlays; procedural rig fallback
- [x] Power system: Zod schema, 7 primitives, stages/triggers, loadout/energy/cooldowns
- [x] Flight · Super Strength · Energy Blast · Ground Slam · Speed Dash
- [x] VFX: particles, shockwave rings, wind lines, skinned afterimages, charge orb
- [x] Training dummies (knockback, stun, self-righting, auto-reset)
- [x] Placeholder procedural SFX (ADR-012)

## UI
- [x] HUD (energy, slots, cooldowns, charge ring, crosshair, toasts)
- [x] Sandbox menu: power assignment, spawn menu, toggles (infinite energy, slow-mo, gravity, reset)
- [x] Pause menu: quality, FOV, sensitivity, invert Y, touch layout size, credits
- [x] Touch controls (floating stick, swipe-look, thumb buttons, safe areas, Safari gesture blocking)

## Verification & delivery
- [x] Unit tests: 39 (clock, input, loadout, schemas/content, settings, quality, state machine)
- [x] Playwright smoke: desktop Chromium + iPad WebKit, screenshots + FPS log, 0 console errors
- [x] GitHub Actions CI (typecheck, lint, unit, build + smoke job)
- [x] Docs: CLAUDE.md, README, DECISIONS, ROADMAP, ASSETS, CREDITS
- [x] PR with perf numbers
- [x] Vercel deployment via GitHub integration: https://modulo-overpowered.vercel.app (switch the repo default branch to `main` so PRs get their own previews)
- [~] Real-device 60 fps verification (iPad medium, desktop high): **blocked by hardware**. The container has no GPU (ADR-002). Check with the debug overlay on device.

## Known follow-ups (feel pass)
- Flight camera framing at top speed still keeps the hero small.
- Slam dust puffs read a little "balloon"-like; swap for soft sprites in the art pass.
