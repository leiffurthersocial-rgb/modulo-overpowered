# Roadmap

Milestone 1 (greybox foundation) and Milestone 2 (elemental powers, visual pass, console-style UI) are in `docs/TASKS.md`. Everything below is planned, **not built**.

## Next (after Milestone 2)
* **More categories**: Earth, Water, Shadow, Time (Gravity shipped in Milestone 2 as the fifth category). Each is one category file plus 5 power files (3 actives, a movement power, a basic attack); new statuses/interactions only where the element needs them (e.g. Water makes targets `wet` at scale, Earth adds `rooted`).
* **Ultimates**: a 4th, high-cost power per category on its own button, charged by dealing damage rather than energy.
* **Cross-category combos**: interaction rows that need two elements in sequence (Frost Nova → Kinetic shatter already works; add e.g. Lightning on burning → overload).
* **Elemental resistances/weaknesses** on enemies and props (data on the archetype, multiplier in combat).
* **Destructible facades** (see Destruction below).
* **Flight returns** as a Kinetic or Air movement power on the existing `movement_mode` primitive, with rooftops reachable again.

## Milestone 3 plan: deeper kits, movement and a fight mode
Ordered by what playtesting asked for. Design notes and sources: `docs/GAME_DESIGN_RESEARCH.md`.

### 3.1 Movement first
Wall-run, wall-jump and wall-climb shipped as base parkour for every category. Next:
* **Grapple / zip** (new `tether` primitive: ray to a static surface, spring pull, release keeps momentum). Kinetic or Gravity movement power.
* **Slide into jump** momentum carry: sprint + crouch slides, jumping out of a slide keeps the speed.
* **Ledge grab + mantle** on rooftops and the bridge rail.
* **Chaining rewards**: each move in a chain (wall-run → jump → dash) carries a little more speed, capped; it decays on the ground. The fastest way across the block should be a combo.
* Per-category movement identity stays (Flare Jump, Ice Slide, Static Dash, Kinetic Vault, Zero-G Leap); each gets an air variant.

### 3.2 More sub-powers per category
The HUD stays 4 actives from the equipped category; variety comes from **swappable variants per slot** chosen on the Powers screen (no extra buttons):
* Each category grows from 3 to 6-8 actives, grouped by role: *projectile*, *area*, *control*, *finisher*. A slot accepts any power of its role.
* Variants must change behaviour, not just numbers (Fireball → Cluster Fireball that splits; Arc Bolt → Lightning Spear that pins).
* First batch (data only where possible):
  * Fire: Meteor (charge, falling impact), Fire Mine (zone that triggers on contact), Blaze Trail (burning ground behind you while moving).
  * Lightning: Ball Lightning (slow orb that zaps everything it passes), Overload (detonate every shocked target), Tesla Totem (`summon_prop` that chains periodically).
  * Frost: Glacier Spike (line of spikes along the ground), Blizzard (moving zone that chills), Ice Armor (self status that reflects).
  * Kinetic: Shockwave Clap (cone stagger), Telekinesis (grab at range, float hold), Meteor Kick (dive kick).
  * Gravity: Black Hole (bigger singularity, longer charge), Repulse (radial push + float), Mass Shift (swap places with a target).
* A **5th unlockable "ultimate"** per category, charged by dealing damage.

### 3.3 Enemy fight mode ("Arena")
A mode on the same map: waves of enemies around the plaza, score and a simple end screen.
* **Enemy archetypes** built from the dummy rig and the same status system, so every power already works on them:
  * *Brawler* (fodder, rushes and punches, staggers easily),
  * *Shielded* (frontal shield: flank it, or shatter it with Frost then Kinetic),
  * *Elemental* (resists its own element, weak to its opposite: Fire↔Frost, Lightning↔Kinetic),
  * *Flyer* (hovers and shoots; Gravity or Lightning chain bring it down),
  * *Heavy* (slow, big telegraphed slam, only staggers when frozen or weightless).
* Navigation: steering + avoidance on the open plaza first; a navmesh (recast-navigation-js) when the arena uses the streets.
* Readability: every enemy attack gets a wind-up pose plus a ground or glow telegraph; a hit reaction and hit-stop on every hit.
* Player side: health, hurt reaction, respawn; difficulty by wave size and the archetype mix.
* Data-driven like powers: `src/content/enemies/*.ts` (stats, resistances, attacks as primitives) plus `src/content/waves/*.ts`.

### 3.4 Feel and polish carried over
* Hit-stop 3-5 frames for light hits, 6-8 for heavy; shake by intensity squared; a live feel-tuning panel in the debug section.
* Aim assist on touch: sticky crosshair and a small magnetism cone, adjustable in settings.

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
* Shield (`status_effect` invulnerable + reflect)
* Time stop (`time_scale` 0 with player exempt)
* Size change (new `scale` primitive)

## Phase 5: Modes
* Challenge arenas (timed destruction, dummy gauntlets).
* AI enemies on a navmesh (recast-navigation-js).
* A light story/mission layer.
* Maybe online leaderboards.

## Next for powers (planned with the owner)
* More sub-powers per category (6–8 each) so there is more to test; the Powers screen already picks 4 of N.
* An "ultimate" per category and cross-category combo moves (e.g. Frost Nova → Sonic Dash shatter bonus).
* More movement: grapple/zip to a surface, ledge-run on rooftops, glide (Fire updraft, Frost ice-surf rail).
* Telekinesis: shield made of debris, multi-object volley, lift a car and ride it.
* Enemies that resist or are weak to elements; the arena returns once the powers are at the bar.
