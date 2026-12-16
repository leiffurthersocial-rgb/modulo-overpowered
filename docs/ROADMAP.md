# Roadmap

Milestone 1 (greybox foundation) and Milestone 2 (elemental powers, visual pass, console-style UI) are in `docs/TASKS.md`. Everything below is planned, **not built**.

## Next (after Milestone 2)
* **More categories**: Earth, Water, Shadow, Time (Gravity shipped in Milestone 2 as the fifth category). Each is one category file plus 5 power files (3 actives, a movement power, a basic attack); new statuses/interactions only where the element needs them (e.g. Water makes targets `wet` at scale, Earth adds `rooted`).
* **Ultimates**: a 4th, high-cost power per category on its own button, charged by dealing damage rather than energy.
* **Cross-category combos**: interaction rows that need two elements in sequence (Frost Nova → Kinetic shatter already works; add e.g. Lightning on burning → overload).
* **Elemental resistances/weaknesses** on enemies and props (data on the archetype, multiplier in combat).
* **Destructible facades** (see Destruction below).
* **Flight returns** as a Kinetic or Air movement power on the existing `movement_mode` primitive, with rooftops reachable again.

## Phase 1: Feel pass
* Hit-stop tuning per power and per mass class; camera tuning (flight framing, landing dip, dash lead).
* Landing impacts: fall-height-based camera dip, dust, decals, heavy-landing state.
* Audio: positional audio (panning by world position), more sample variety from Freesound CC0 (fire crackle, ice cracking).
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
* Shield (`status_effect` invulnerable + reflect)
* Time stop (`time_scale` 0 with player exempt)
* Size change (new `scale` primitive)

## Phase 5: Modes
* Challenge arenas (timed destruction, dummy gauntlets).
* AI enemies on a navmesh (recast-navigation-js).
* A light story/mission layer.
* Maybe online leaderboards.
