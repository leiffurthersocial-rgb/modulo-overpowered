# Milestone 1: Greybox foundation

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
