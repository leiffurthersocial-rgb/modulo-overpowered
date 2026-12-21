# Notes: player wishes and ideas to keep

A running list of things the player (project owner) asked for that are not built yet, or are
built only in part, plus design ideas worth keeping. Newest first. `docs/TASKS.md` stays
the checklist; this file holds the "why" and the ideas.

## Requests (from play-testing)

- **Real water physics for Water.**
  - Right now Water is status-driven: `wet`, Flood zones and splash VFX.
  - Later it should get real fluid behaviour:
    - SPH or position-based fluid particles on WebGPU compute, with a CPU heightfield fallback on WebGL2/iPad low tier.
    - Waves that push props.
    - Water that pools in low ground and flows off ledges.
  - Candidates to study or port, license permitting:
    - three.js `webgpu_compute_particles_fluid`-style SPH examples.
    - Matthias Müller's PBF (position-based fluids) papers.
    - Heightfield water ("Fast Water Simulation for Games Using Height Fields", Müller 2008).
  - Keep it data-driven: a `fluid` primitive (spawn volume, velocity, lifetime) that powers reference.
- **Every category's basic attack should be different, not the same punch combo.**
  - Done:
    - Air: **Cleave** (invisible wind blades in a 13 m line; the third tap is Dismantle, a cage of crossing cuts, inspired by Sukuna's Cleave/Dismantle).
    - Lightning: **Static Snap** (ranged finger-snap bolts; the third chains).
    - Shadow: **Phantom Strikes** (blink through targets).
  - Still the shared melee template (`meleeCombo`): Fire, Frost, Kinetic, Earth, Water, Telekinesis. Ideas:
    - Fire: flame-wreathed kicks that leave burning footprints, or a short fire-whip lash.
    - Frost: an ice blade that grows longer with each combo hit (reach 3 → 4.5 → 6 m), and the finisher leaves the blade stuck in the ground as a spike.
    - Water: water whips: long, curving lashes with real reach (later driven by the fluid sim).
    - Earth: rock gauntlets: slower, heavier punches; the finisher pops a small pillar under the target.
    - Telekinesis: throw nearby debris, or pick small props up automatically and fling them.
    - Kinetic: keep the punches (it is the "physical" class), with more weight: longer hit-stop on the finisher and a sonic-boom ring.
- **Too many powers felt like copies with different visuals** (wind especially). Each category needs a fantasy only it delivers (docs/POWER_DESIGN.md). Done in the last pass:
  - Fissure (terrain that stays)
  - Flood (soak an area)
  - Pressure Drop (implode, then explode)
  - Night Snare (pin in place)
  - Shadow Form (phase through walls)
  - held glide for Air

  Remaining Air ideas:
  - "Slipstream": a wind lane that carries you and props.
  - Deflect projectiles with a gust.
- **Must look good on iPad.**
  - Every new VFX has to read at iPad resolution on the medium tier.
  - Thin hairline effects (Cleave) keep a wider soft afterglow so they don't vanish when downscaled.
  - Check new HUD and Powers-screen strings at 1024×768 (iPad WebKit Playwright project).
- **Flight is back, but easy to exit** and not a swimming pose (done in an earlier pass).
- **Wall-runs and double jumps** (done). Overdrive doubles wall-run speed.
- No onboarding. The debug overlay lives only in Settings → Debug.

- **Trees and cars looked cheap.** They are now clean greybox shapes: steel cargo blocks
  (4 parts instead of 6, so fewer draw calls) and concrete planters with clipped box hedges.
  Real models are deferred, and performance comes first. If we add them later, the plan is a
  Poly Haven pipeline:
  - `covered_car`, `planter_box_0x`, `street_lamp_01`, `metal_trash_can`, `utility_box_02`.
  - gltf-transform simplify plus 512 px WebP textures, rendered through `InstancePool`.
  - Avoid Poly Haven trees: 2–17 M triangles each.
- **Ultimates** (done): one per category on a damage-filled meter, with a world colour grade.
  - Ideas to push further: a camera cut / orbit during the cast, a unique sound sting per element, and a "domain" sky dome swap.

## Design ideas backlog

- Decoy power for Shadow ("Umbral Clone"): leave a shade, re-tap to swap places. Needs a `decoy` primitive plus a re-cast trigger.
- Flood should make the caster faster while standing in it. Needs a zone `selfStatus` option.
- Combo meter or style rank (DMC-style) for chaining different elements. It would make "pull off cool combos" visible.

## Next up (owner priorities, 2026-12-20)

**Status 2026-12-21:** 1–3 are built (see docs/TASKS.md for leftovers). Still open: real-device frame times, ledge hang, wall-run transfers, water physics.

1. **Performance pass**: measure first, then cut.
   - Collect a per-tier perf table (draw calls, triangles, frame ms), plus real iPad and desktop numbers.
   - Use the `perf-reviewer` agent on the Playwright `fps.json`.
   - Suspects:
     - CSM: 3 cascades re-render every shadow caster.
     - The fog node on every material.
     - Unmerged prop parts: one pool per part per archetype. Bench, planter and barrier add about 15 pools.
     - Particle overdraw on big ultimates.
     - GTAO on high.
   - Ideas:
     - Merge prop parts into one geometry with vertex colours or a material atlas, so each archetype is 1 draw call.
     - Shadow-cast only from large props.
     - Cap the cascade map size on high (1024 per cascade).
     - Scale render resolution dynamically on iPad.
     - Freeze matrices of sleeping bodies (already skipped).
     - Profile the WebGPU vs WebGL2 paths separately.
2. **Map rework**: the 300 × 300 m test block is a greybox gym, not a place.
   - Design it around movement and powers:
     - Vertical lanes: rooftops at staggered heights that chain together, and gaps a double jump or dash clears.
     - Wall-run corridors: long flat facades and alleys.
     - Grind or ledge lines.
     - Open arenas for big AoE, plus a destructible zone.
   - Use readable landmarks and districts (plaza, industrial yard, construction site, rooftop park).
   - Fewer, better props instead of scattered boxes.
   - Texture pass alongside: Poly Haven facade and paving sets via `polyHavenId` (verify ids). The paving is the main cause of the peach cast.
   - Keep everything level data (`src/content/levels/`), and keep the draw-call budget in mind (merge static geometry per material).
3. **Parkour and movement focus**: movement should be fun with no powers equipped.
   - Momentum: speed carries through slides, wall-jumps and landings (bunny-hop-style chaining). Add a slide-to-jump boost.
   - Ledge grab and climb-up, vault over waist-high objects, wall-run to wall-run transfers, corner and edge correction.
   - Air control tuning, coyote time and jump buffering everywhere (check wall-jump too).
   - Camera: lean into wall-runs, FOV and speed lines by speed, landing dip.
   - Animations from UAL: vault, climb, ledge hang, roll on hard landings.
   - Movement powers should extend the parkour, not replace it (e.g. Skybolt off a wall-run).
   - Add a movement test course to the new map with timed lines as the tuning benchmark, plus Rapier-backed tests in `player.test.ts` for each new move.

Still open from this round:
- Re-run the visual reviewer on the new lighting.
- Two-box cars or market stalls instead of cargo blocks.
- Real facade textures.
