# Milestone 2: Elemental powers, visual pass, console-grade UI

Status legend: `[x]` done · `[ ]` open · `[~]` partial (blocker noted)

## Part 0: Constraints
- [x] Flight removed from loadout, menus, bindings, HUD, touch and hints (`movement_mode` primitive + player flight code kept; a test enforces that no power uses it)
- [x] Level: nothing important reachable only by flying
- [x] Reviewer subagents in `.claude/agents/` (code, visual, ux, perf; model: sonnet)

## Part 1: Power system
- [x] Data model: Category → Powers (input type, cost, cooldown, cast time, recovery, primitives, status, presentation), Zod-validated
- [x] New primitives: `beam`, `chain`, `zone`, `summon_prop`; cone `area_effect`; multi-shot `projectile`; stage `delay`
- [x] Input types: tap, hold-to-charge, hold-to-channel, aim-and-release (+ ground preview)
- [x] Status system (data): burning, shocked, chilled → frozen, staggered, wet, weightless
- [x] Interaction table `src/content/interactions.ts` (thaw+steam, wet conducts, shatter, extinguish, freefall)
- [x] Prop material tags: flammable, metal, wet, breakable (+ explosive)
- [x] Powers: 5 categories × (3 actives + movement power + basic-attack combo) = 25 power files
- [x] Loadout: equipped category fills slots 1–4 (picks chosen on the Powers screen; the cross-category slot 4 was dropped at the owner's request); quick-swap (Q / wheel / swipe / bumpers) with 0.3 s transition
- [x] Sandbox toggles: infinite energy, no cooldowns, slow-mo
- [x] Power Lab (`?lab`): dummies, metal/wet/flammable props, damage + status readout
- [x] `docs/ADDING_A_POWER.md` with a worked example
- [x] Unit tests: cost/cooldown/status math, every interaction rule, schema test over all power files
- [x] Fifth category **Gravity** (beyond the brief): Singularity, Uplift, Crush, Zero-G Leap, Graviton Strikes; `weightless` status (generic `gravityScale`); Freefall interaction; negative `force` pulls
- [x] Playtest feedback (owner): Fireball chargeable (tap = quick shot, hold = bigger blast via `damageChargeScale` + feedback `chargeGrow`); passives kept as mechanics but no longer written in the UI
- [x] Base parkour for every category: wall-run, wall-jump (keeps momentum, coyote grace, same-wall regrab lock) and wall-climb with mantle
- [ ] Review round: code-reviewer

## Part 2: Visual pass
- [~] PBR materials: Poly Haven / ambientCG 1K-2K sets per tier (asphalt + markings, paving, concrete, facades, metal, glass). KTX2 blocked: no `toktx` in the image (ADR-007), so textures ship as compressed WebP/JPG
- [~] Detail breakup: road paint, curbs and decals present; puddles and grime decals still open
- [x] Golden-hour HDRI + matched sun, soft shadows per tier, env reflections
- [x] Post: AgX tone mapping, bloom, GTAO (depth-reconstructed normals), SMAA/FXAA, grade + vignette, radial blur on dash/impact; per tier
- [x] Set dressing: benches, streetlights, bins, barriers, vehicles (instanced)
- [x] Element VFX language: teardrop flames + embers, jagged bolts with afterglow, crystalline frost decal, dust and force rings, gravity well; camera-near particle fade
- [x] Per-element charge-up FX (lightning keeps the orb; fire flames/embers + foot ring; frost shards + mist; gravity spiral + dark core; kinetic pressure) and a subtle idle aura per equipped category
- [x] Full-body action layer: powers trigger character clips via `feedback.anim` (jab → cross → hook, leap, slide, lunge, stomp, throw, hurt/knockback); casts play upper-body only while running; animation slows with slow-mo and nearly freezes in hit-stop
- [x] Carry pose: two-bone arm IK grips the carried prop overhead; Flame Stream channels with a two-handed forward pose
- [x] Game feel: anticipation/impact/recovery, hit-stop, shake setting, impact flashes
- [x] Audio: CC0 SFX per element (cast/travel/impact), mixed with a limiter
- [ ] Review round: visual-reviewer

## Part 3: UI/UX
- [x] HUD: health + energy, numbered power cluster (1-4, MOVE, ATK) with radial cooldowns, insufficient-energy state, category accent, dynamic crosshair. Per owner feedback: no energy costs, no cast-name popup, no passive text, no status icons over targets
- [x] Powers screen: full-screen, category tabs, power cards with looping icon, stats, equip to slot 1–4, loadout strip, element interactions (was a sandbox tab until 343e784)
- [x] Gamepad menu navigation (D-pad/stick focus, A select, B back)
- [x] Quick-swap radial wheel (hold Tab / long-press category badge / hold View) with slow-mo while open
- [x] Touch: arc cluster, drag-to-aim, safe areas, ≥ 44 pt; layout editor (pause menu → Edit touch layout: drag, resize, reset)
- [x] ~~Onboarding hints~~ dropped at the owner's request (not needed)
- [x] Settings: quality, shake, motion blur, HUD scale, colorblind palette, invert Y, sensitivity, touch layout reset, Debug section (overlay + FPS counter; settings v4)
- [x] Typography + motion (150–250 ms, reduced-motion)
- [ ] Review round: ux-reviewer (deprioritised: the owner asked to limit subagent use to the code and visual reviewers)

## Fixed from playtesting
- [x] Walking snags: velocity was zeroed whenever Rapier's controller returned a degenerate zero step on flat ground. Now only wall normals clip velocity, and such steps are retried horizontally (scripted probe: dips on 60/104 paths → 19/104, all of them real obstacles)
- [x] Grabbed props floated overhead while the hands held nothing (arm IK)
- [x] Flame Stream had no visible pose; Inferno Ring's charge was a plain orange ball

## Delivery
- [ ] Final review: all four reviewers on the whole milestone diff
- [x] Unit + Playwright (desktop Chromium, iPad WebKit) green; perf table per tier (in the PR)
- [ ] Docs: CLAUDE.md, ADDING_A_POWER.md, ROADMAP.md, CREDITS.md, DECISIONS.md
- [x] PR with preview URL, before/after screenshots, perf table, reviewer findings (fixed / deferred)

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
- [x] Debug overlay and FPS counter, toggled in Pause → Debug (the ` key and 3-finger tap were removed at the owner's request)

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

## Arena mode v1 (from playtesting)
- [x] Enemy content as data (`src/content/enemies.ts`): Brawler, Cinder (fire-resistant), Glacier (frost-resistant), Heavy; per-element resist; 6 waves that loop harder
- [x] `EnemySystem` (chase → telegraphed wind-up ring → lunge strike → recover; stunned/held/airborne enemies lose control) and `Arena` pacing (countdown, waves, intermission, score, game over on knockout)
- [x] Arena HUD (wave / enemies / score, countdown, end card with Retry), Start/Leave Arena in Sandbox → World, best score saved
- [x] Unit tests for arena pacing and enemy content
- [ ] Enemy variety beyond melee: ranged Arcer done (telegraphed dodgeable bolt, line of sight); Flyer and Shielded still open (ROADMAP 3.3)

## Visual review (2 rounds, sonnet visual-reviewer)
Round 1 verdict "not yet polished" (VFX the weak point). Fixed: black crack starburst (now thin zigzag fissures; gravity uses a dent decal),
Frost Nova and Thunder Strike double-scaled radii (49 m / 20 m rings), faceted crystal eruptions for Frost Nova and Ice Wall,
flame noise erosion and stable burning-ground patches, premultiplied glow blending (fire stays saturated on bright paving),
lightning ribbons with white core, halo and forks, dash/impact white-outs, soft and camera-faded shock rings, darker paving,
thinner warmer fog, more grade contrast, Ice Wall half-buried (summons now stand on the ground), enemy health bars, end-card scrim.
Round 2: Frost Nova, Ground Slam, Static Dash and arena HUD rated good. Still open (deferred, reasons):
- [x] Flame Stream reads as a hand glow in captures (billows at 3-6 m added in the VFX pass): needs elongated tongues along the aim (the container's 6x slow game time also undersells channels; verify on device first)
- [ ] Idle auras still subtle at 1280 px: wants an element-coloured rim light on the hero (needs a node-material hook on the glTF character)
- [x] Gravity identity: void orbs (black core + magenta fresnel rim). Still open: Force Push refraction ripple (needs a distortion pass)
- [ ] Facade repetition (macro noise, floor bands, ~8 % lit windows) and plank tiling on the big crates
- [x] Ice material: translucent with a fresnel rim (true refraction deferred: needs a transmission pass)
Disagreement noted: the reviewer reads lingering decals/burning ground as a leak; their lifetimes are game-time (6-10 s, burning ground 4 s) and the container runs game time ~6x slower than wall time.

## More powers (from playtesting: "not that much to test")
- [x] 4th power per category: Meteor, Storm Cell, Cryo Beam, Barrage, Graviton Grenade (data + projectile `launch: 'sky'`)
- [x] Players choose which category powers fill slots 1–4 (saved per category, positional)
- [x] Slot 4 comes from the equipped category too (owner: "make the powers from each category all in their thing")
- [x] 5th power per category, picked for combo and movement play: Combustion (detonate burning targets), Tesla Coil (planted arc turret), Glacial Spire (ice column; aim close to ride it up), Force Pull (feeds Grab), Gravity Lash (weightless tether). New generic fields: area_effect `requiresStatus`/`consumesStatus`/`explodeEach`/`pushFrom`, zone `arcHeight`, aim `snapToSelf`
- [x] Code-review round 2 (sonnet code-reviewer): 0 high, 3 medium fixed (unknown saved category, missing primitive tests, explodeEach burst capped at 12), 6 low fixed (positional picks, settings v5, schema guard for target origins, summon ceiling check, gamepad A/B on menu open, empty category)
- [x] Gameplay review round 1 (sonnet designer, overall 6.5/10): freeze pacing, Topple + Melt interactions, Freefall buff, slam/pull/tesla/storm/meteor/ring/singularity/lash tuning, channel recovery, arena wave 2 + shorter break. Frost Nova keeps its instant freeze (it is in the brief) but costs more. Deferred: fast arena archetype (ranged Arcer added since: kites at 9-18 m, marks your spot, dodgeable bolt; waves 3-6), Volt Lance vs Static Dash overlap (owner likes the lance), air re-jump for Flare Jump
- [x] Visual review round on all 25 actives (sonnet visual-reviewer, desktop + iPad WebKit): overall 5/10 (Fire 5, Lightning 3, Frost 5, Kinetic 4, Gravity 3, materials 5, lighting 6). Grab hold pose judged fine
- [x] VFX pass from that review:
  - [x] Lightning: beam shader no longer squares the halo away (falloff in colour only under additive blending); 0.4 m+ blue sheath + hot strand, thunder ground flash, tesla/shock arcs use the same sheath colour
  - [x] Explosions: white-hot core, sqrt-scaled flame count (meteor haze gone), dark rising soot, 40 embers
  - [x] Flame Stream billows rolling up at 3-6 m; Inferno Ring front is a ~1.5 m flame wall with soot
  - [x] Frost Nova mist thin and under 0.5 m; spikes translucent cyan with a fresnel rim
  - [x] Ice material fresnel rim (new generic material `rim`); barrels flat enamel + normal detail (new `detailOnly`); gravity black core with orbiting magenta streaks; brighter force-wave front and rings
  - [x] Low: cooler hemisphere fill under the HDRI, touch buttons more opaque
  - [ ] Deferred: one consistent cast hand (the UAL cast clip fires from either hand; needs per-clip hand bones), facade variety (paving macro tint done)
  - [x] Visual review round 2 (sonnet visual-reviewer, freeze-frame captures): overall 6/10 (Fire 6.5, Lightning 6, Frost 6, Kinetic 5.5, Gravity 4, materials 6.5, lighting 7). Fixed after it: gravity void orbs (black sphere + magenta fresnel rim, drawn after the particles; singularity holds one), saturated magenta, kinetic impact violet ripple + shock disc + more dust, translucent ice (new material `opacity`) with jagged top shards and pooled base mist
  - [ ] Still open from round 2: fireball impact reads as a round blob (break into eroded puffs), lit/dark window variation, low-poly trees, Storm Cell/Tesla need a visible bolt in every frame
  - [x] Storm Cell: new `storm` zone style (dark cell overhead, ground-crawling arcs); Tesla Coil crackles from its top while planted
  - [x] Code review of this pass (sonnet code-reviewer): 0 high, 0 medium. Lows fixed: Arcer bolts need line of sight, void orbs evict the oldest one-shot (never a held singularity) and keep their pulse, ground raycast hoisted, enemy tests for line of sight / stun cancel / dead band / strike point. Disagreement: translucent ice keeps depth writes (with depthWrite off, particles behind the wall draw over it); captures show no popping between the shards
  - Capture note: the software renderer needs ~1 s per screenshot while the sim keeps running, so short effects were dead by the time they were captured. `shot.cjs` now freezes the sim (hit-stop) during each screenshot
- [x] Code-review round 1 fixes: enemy step allocations, mantle retrigger, arena spawn ground check, pause while editing touch layout


## Milestone 3: movement, Telekinesis, combo playground (owner feedback 2026-12-17)
- [x] Research: what makes powers and superhero movement feel great → `docs/POWER_DESIGN.md` (rules + quality bar)
- [x] Double jump (no flip or landing roll, owner request; refills on ground and walls); wall-run/jump/climb/mantle kept
- [x] Second movement slot (Dash: V / LB / touch) and a movement + dash pair per category
- [x] Kinetic Flight: toggle, touch down to land, Ctrl/Z descend, Sprint boost; pose follows the flight path (no swim clips)
- [x] Telekinesis replaces Gravity: Launch, Maelstrom, Crush, Vortex, Rift Grenade, Psi Lash, Levitate, Psi Dash, Psi Strikes
- [x] New movement powers: Blaze Dash, Skybolt, Avalanche, Sonic Dash
- [x] Arena hidden; Sandbox → Spawn → Combo playground (Crowd, Car park, Powder keg, Storm drain, Crate tower, Firing line)
- [x] Reviewer agents: gameplay-reviewer added; visual-reviewer scores spectacle; both score against the 8/10 bar
- [x] Review round 1 (visual + gameplay), fixes: combo payoffs + counter, parkour park, tuning, flight pose/wake/boost ring, camera pull-in, element movement trails, TK shimmer
- [x] High-ROI feel pass (from docs/RESEARCH.md): hit-stop victim shake, apex hang + heavier fall, flight takeoff/landing fixes, Launch tears a slab out of the ground when nothing is in range, floating damage numbers
- [ ] Review round 2 (visual + gameplay)
- [ ] Next ROI: Blink-style aimed teleport (Lightning), telekinetic grapple, debris shield, corner correction, texture pass

## Milestone 3b: identity, ultimates, world feel (owner feedback 2026-12-20)
- [x] Distinct basic attacks per category (Cleave, Static Snap, Phantom Strikes, Blaze Fists, Ice Blade, Water Whips, Rock Gauntlets)
- [x] Default slots 1–4 show each category's showcase powers; Spawn tab leads with the combo playground; pause tabs merged
- [x] Ultimates: one per category (X / D-pad down / ULT button), charged by damage, with a world colour grade
- [x] Cars → cargo blocks, trees → hedge planters (cheap greybox shapes)
- [x] Per-element hit reactions: element flash colour + tremble style on dummies, element impact particles
- [x] Destructible plaza furniture: benches, bins, bollards, jersey barriers, planters (breakable props, reset with the level)
- [x] Lighting pass: TSL height fog + distance haze with sun in-scattering; 3-cascade CSM shadows on high/ultra
- [x] Asset tools: materials can come from Poly Haven textures (`polyHavenId`) as well as ambientCG
- [x] Review round (visual + code): lighting rebalanced (cool fog, stronger key, darker fill, calmer grade), saturated element flashes + hit pop + element light, rounded shrubs, CSM swaps the light on tier change, fixed props solid to static rays, tests added
- [ ] Next: texture pass (facades `concrete_wall_008`/`brick_wall_006` style sets via `polyHavenId`, verify ids; paving rescale), re-capture lighting on high and run the visual reviewer again

## Power rework (owner feedback 2026-12-22)
- [x] Removed the 18 powers that weren't equipped by default (ADR-025)
- [x] Real waves (Tidal Wave, Tsunami, Avalanche), a tornado that catches and throws, bubbles, a stone cage, shadow claws, a flying scythe
- [x] Every dash and movement power does something of its own (fire line, ice road, sonic boom, geyser, wind column, rolling boulder)
- [x] Telekinesis basic attack works from 16 m (lift, yank, slam); Water Jet and Flame Stream hold you up in the air
- [ ] Owner: play-test balance and feel of the new versions on the iPad

## Next milestone (see docs/NOTES.md → Next up)
- [x] Performance pass (real iPad/desktop numbers still open): per-tier perf table, perf-reviewer, merge prop parts, cascade/shadow-caster budget, dynamic resolution on iPad
- [x] Map rework: districts built for movement (rooftop chains, wall-run corridors, arenas, destructible zone), texture pass via Poly Haven
- [x] Parkour and movement: slide, momentum, landing roll and dip, four timed routes
- [x] Same wall again: every wall kick re-arms the climb, the mantle and the double jump; facades can be caught in a fast fall
- [x] FPS goal (30/60/120/no limit) that adjusts resolution and level; performance test rebuilt and run on the iPad WebKit profile
- [x] Pixel cost pass from the iPad report (ADR-024): no double anti-aliasing, leak fixes, half-resolution particles, cheaper walls
- [ ] Rerun `?perftest` on the iPad and compare with the first report (High: yard 25.7 ms, combat 40.3 ms, Ultra lost the device)
- [ ] Movement leftovers: ledge hang, wall-run to wall-run transfers
- [ ] Reviewer round on the new map and movement (visual, gameplay, code)
