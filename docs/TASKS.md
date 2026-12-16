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

- [x] Fifth category **Gravity** (beyond the brief): Singularity (black hole that pulls, then implodes), Uplift (charged weightless field), Crush (aimed gravity slam), Zero-G Leap (low-gravity leap, not flight), Graviton Strikes combo; passive Event Horizon; `weightless` status (new generic `gravityScale` status field); Freefall interaction (kinetic hit on weightless: +50%); negative `force` = pull for `area_effect` and `zone`

## Part 2: Visual pass
- [ ] KTX2 pipeline (toktx), 2K/1K PBR sets per tier: asphalt + markings, paving, concrete, brick/facades, metal, glass, grass/dirt
- [ ] Triplanar / proper UVs, detail breakup (decals: cracks, puddles, grime)
- [ ] Golden-hour HDRI + matched sun, cascaded soft shadows per tier, env reflections
- [ ] Post: tone mapping (chosen), bloom, GTAO, AA, grading, vignette, dash/impact motion blur — per tier
- [ ] Set dressing: Poly Haven street props (instanced)
- [ ] Element VFX language (fire / lightning / frost / kinetic), GPU-animated particles, decals, budgeted point lights
  - Next (found in high-tier contact sheets, `docs/media/m2` before shots): burning ground fills the screen with big soft blobs when the camera is inside it (add a camera-near fade to `src/vfx/particles.ts`, smaller and sparser `fire_ground` flames); fire reads beige because hot additive colors desaturate under AgX (lower FIRE_A/EMBER_A, teardrop flame mask with a hot core); the frost decal is a full-screen white starburst (thin, shorter, paler crystal lines); lightning bolts vanish before they read (longer afterglow).
- [x] Full-body action layer: powers trigger character clips via `feedback.anim` (jab → cross → hook, leap, slide, lunge, stomp, throw, hurt/knockback); casts play upper-body only while running; animation slows with slow-mo and nearly freezes in hit-stop
- [ ] Game feel: anticipation/impact/recovery, hit-stop, shake setting, impact flashes
- [ ] Audio: CC0 SFX per element (cast/travel/impact), mixed with a limiter
- [ ] Review rounds: visual-reviewer, perf-reviewer

## Part 3: UI/UX
- [ ] HUD: health + energy, power cluster with radial cooldowns, costs, insufficient-energy state, category accent, target status icons, dynamic crosshair
- [ ] Powers screen: category tabs, cards with animated icons, stats, equip flow, interactions; touch/mouse/gamepad
- [ ] Quick-swap radial wheel (hold Tab / long-press / hold Back) with slow-mo
- [ ] Touch: arc cluster, drag-to-aim with preview, layout editor, safe areas, ≥ 44 pt
- [x] ~~Onboarding hints~~ dropped at the owner's request (not needed)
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

### M2 status (checkpoint, commit 8c575c5)
Done (typecheck, lint, 35 unit tests and build pass; all 12 powers cast in all 4 categories with no console errors, 58 draw calls at medium):
- [x] Category/power data model, 12 power files, statuses, interaction table
- [x] Primitives beam, chain, zone, summon_prop; CombatSystem + ZoneSystem wired into the fixed step
- [x] Loadout: primary category (slots 1–3) + secondary slot 4, quick-swap Q / mouse wheel / bumpers, 0.3 s swap lock
- [x] Flight removed from bindings, HUD, touch, menus and start-screen hints (`movement_mode` primitive kept, test enforces no power uses it)
- [x] GPU particles, beams, decals, budgeted point lights; per-element VFX presets
- [x] Kenney CC0 sound bank (`src/content/audio.ts`, MP3 via `assets:build`), limiter + voice caps
- [x] Settings v3 (camera shake, motion blur, HUD scale, colorblind, touch layout, onboarded)
- [x] HUD rewrite: health/energy, power cluster with cooldown sweep / cost / no-energy state, status markers, interaction callouts, flash

Next (in order):
- [ ] Unit tests: status math, each interaction rule, combat with a stub world, runtime input types
- [ ] Power Lab (`?lab`) level + damage/status readout panel
- [ ] Level: remove flight-only rooftop details in `testBlock.ts`
- [ ] e2e smoke: 12 powers, screenshots per element mid-cast and on impact
- [ ] `docs/ADDING_A_POWER.md`, ADR-014 (GPU particles), audio + font ADRs, CREDITS (Kenney packs, Barlow Condensed, Inter)
- [ ] Part 2 visual pass (PBR/KTX2, HDRI + sun, post pipeline, set dressing)
- [ ] Part 3: Powers screen, radial wheel, touch arc cluster + layout editor, full settings menu (onboarding dropped), HUD CSS for the new markup
- [ ] Reviews: code-reviewer + visual-reviewer only (user asked to limit subagent usage)
