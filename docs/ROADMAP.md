# Roadmap

Milestone 1 (greybox foundation) is in `docs/TASKS.md`. The phases below are planned, **not built**.

## Phase 1: Feel pass
* Hit-stop tuning per power and per mass class; camera tuning (flight framing, landing dip, dash lead).
* Landing impacts: fall-height-based camera dip, dust, decals, heavy-landing state.
* Audio: replace the procedural SFX with CC0 samples (Kenney audio packs, Freesound CC0) behind the existing SFX ids; positional audio and a mix bus.
* Real-device perf capture on iPad (A15+/M-series) and desktop WebGPU; tune the quality tiers from those numbers.

## Phase 2: Art pass toward AAA
* PBR set dressing with Poly Haven models; KTX2/Basis textures (ADR-007); Universal Base Characters hero with proper materials.
* Post-processing: TAA/SMAA, bloom (all tiers), SSAO/GTAO, color grading/LUT, motion blur on dash.
* Time-of-day HDRIs with sun direction matched to each HDRI.
* GPU particles with WebGPU compute (CPU pool stays as the WebGL2 fallback).

## Phase 3: Destruction
* Pre-fractured props and building facades (offline Voronoi fracture in `/tools`), swapped in on impact.
* Debris pooling with sleep/fade budgets per quality tier.

## Phase 4: More powers
Each should be pure data plus at most one new primitive:
* Telekinesis (`grab_throw` with range + float hold)
* Freeze/ice (`status_effect` freeze + new `surface` primitive for ice)
* Lightning chain (new `chain` primitive)
* Shield (`status_effect` invulnerable + reflect)
* Time stop (`time_scale` 0 with player exempt)
* Size change (new `scale` primitive)

## Phase 5: Modes
* Challenge arenas (timed destruction, dummy gauntlets).
* AI enemies on a navmesh (recast-navigation-js).
* A light story/mission layer.
* Maybe online leaderboards.
