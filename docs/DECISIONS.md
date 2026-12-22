# Architecture decision log

Short ADRs. Newest at the bottom. Change a default only by adding an entry here.

### ADR-001: Product choices (2026-12-16, asked the owner)
* **Camera:** third-person over-the-shoulder (right shoulder, collision-aware boom). Aim comes from a camera-center raycast, so blasts and grabs go where the crosshair points.
* **Art target:** stylized-realistic. PBR + HDRI, slightly exaggerated shapes and colors. Fits iPad budgets better than full photoreal.
* **Deploy:** Vercel via **GitHub integration** (the owner imports the repo once; every PR gets a preview URL). No Vercel token lives in the cloud session.

### ADR-002: WebGPU first, WebGL2 fallback, and GPU-less CI
`three/webgpu` `WebGPURenderer` picks WebGPU when available and falls back to WebGL2 automatically. All custom shading is TSL, so it compiles to both. `?webgl` forces the fallback.
The cloud container and CI runners have **no GPU**. SwiftShader WebGPU fails there (buffer allocation errors), so the Playwright smoke tests run the **WebGL2 software path**. They prove boot, gameplay, draw-call and triangle budgets, and that no errors are logged. Their FPS (~10, clamped by the 100 ms max frame) is **not** a performance measurement. Real 60 fps budgets must be checked on hardware (iPad + desktop) with the debug overlay.

### ADR-003: No framework in the loop; lit-html for UI
The game loop, systems and rendering are plain TS. HUD and menus use lit-html (≈ 7 KB) because templates re-render only on state version changes. Per-frame values (energy, cooldowns) are written imperatively to cached elements.

### ADR-004: `@dimforge/rapier3d-compat`
The compat build inlines its WASM as base64: no separate `.wasm` fetch, no bundler plugin, and nothing needs `SharedArrayBuffer`. Cost: ≈ 1.7 MB gzipped JS. If download size becomes the bottleneck, switch to `@dimforge/rapier3d` + `vite-plugin-wasm` (streaming compile, smaller).

### ADR-005: No COOP/COEP headers
Nothing uses `SharedArrayBuffer` or threads (Rapier compat is single-threaded). Cross-origin isolation would block third-party embeds for no gain. Add it only together with a feature that needs it (e.g. multithreaded physics), and record that here.

### ADR-006: Powers are data
A power is a Zod-validated definition (`src/content/powers/*.ts`) made of **stages** (`on` a trigger: activate, charge_start, release, apex, land, contact, impact, grab, throw, end). Each stage lists effects drawn from seven primitives: `impulse`, `projectile`, `area_effect`, `movement_mode`, `grab_throw`, `time_scale`, `status_effect`, plus feedback (shake, hit-stop, FOV kick, VFX, SFX). The runtime (`src/powers/runtime.ts`) has no per-power branches. A new power should need only a new data file, plus at most one new primitive.

### ADR-007: WebP + packed ORM instead of KTX2 (for now)
`toktx`/KTX-Software isn't available in the environment, and 1K WebP decodes natively everywhere including iPad Safari. The total texture payload is ≈ 2.6 MB. AO/roughness/metalness are packed into one ORM texture (glTF convention), so moving to KTX2/Basis later only changes the build tool, not the runtime. Planned for the art pass (ROADMAP phase 2).

### ADR-008: Optimized assets committed directly, raw assets git-ignored
`public/assets` is ≈ 5.5 MB, and the largest file is 1.5 MB. That's small enough for plain git, and it avoids Vercel's opt-in LFS support. `assets-src/` is git-ignored: Poly Haven/ambientCG files can be fetched again by ID, and Quaternius packs are re-downloaded by hand (docs/ASSETS.md). Revisit Git LFS when `public/assets` grows past ~50 MB.

### ADR-009: Character pipeline
The Quaternius UAL1 mannequin is the base mesh. The build merges the clips we use from UAL1 + UAL2 (same skeleton, matched by bone name). It strips scale tracks and the translation tracks of every bone except root and pelvis, and Meshopt-compresses the result: 23 clips, 1.5 MB. Clip↔state mapping is data (`src/content/characters.ts`). The hero keeps the mannequin's own yellow/purple colors as its placeholder look; training dummies are cool grey so the two never read alike. The procedural rig is the fallback (and `?procedural`).
Animation: a locomotion crossfade state machine plus an upper-body masked overlay (charge/hold/throw/cast) from `spine_02` up.

### ADR-010: Simulation timing
Fixed 60 Hz steps (max 5 per frame, frame dt clamped to 100 ms), with render interpolation. A time-scale stack (minimum of active requests, eased in/out) drives slow-mo. Hit-stop freezes the simulation for ≤ 200 ms. Everything gameplay-related runs inside the fixed step; rendering only interpolates.

### ADR-011: Toolchain pins
Node 22 (`.nvmrc`). TypeScript 6.0, because typescript-eslint 8 doesn't support TS 7 yet. `@playwright/test` is pinned to the version whose Chromium is preinstalled in the cloud image (1.63).

### ADR-012: Placeholder audio
SFX are synthesized with WebAudio (noise bursts and oscillator sweeps keyed by SFX id). This costs no download and no license work. In the feel pass, the same ids get mapped to CC0 samples (Kenney/Freesound CC0) without changing power data.

### ADR-013: Elemental power model (Milestone 2)
Category → powers. A category carries identity (palette, icon, SFX bank, VFX theme) and a passive (data modifiers read by the engine). Each category has at least 4 `active` powers (the player picks 4 for slots 1–4 on the Powers screen), one `movement` power and one `basic` attack (free combo), enforced by the schema test. Every slot comes from the equipped category (the original cross-category slot 4 was dropped at the owner's request: one element at a time reads clearer). Statuses (`src/content/statuses.ts`) and elemental interactions (`src/content/interactions.ts`) are data tables with pure resolvers (`src/status/statusMath.ts`, `src/combat/interactions.ts`), so every rule is unit-tested without the engine. New primitives: `beam`, `chain`, `zone`, `summon_prop`, plus `hit` triggers, combo steps, stage delays and lunge assist.

### ADR-014: Sampled audio
Kenney CC0 packs (Impact, Sci-Fi, Interface) are converted at build time to mono 80 kbps MP3, 3 variants per sound family (~730 KB total), and loaded after the first input. Every sound id maps to sample families plus an optional synth layer (`src/content/audio.ts`). The mix is buses → master → limiter with per-id voice caps and minimum gaps, so overlapping casts don't clip. Missing samples fall back to the WebAudio synth from ADR-012.

### ADR-015: Typography
Barlow Condensed (600/800) as the display face for headings, power names and numbers; Inter (variable) for body text. Both OFL, self-hosted in `public/fonts` (~140 KB), with system fallbacks.

### ADR-016: Art direction is "premium greybox" (owner, 2026-12-16)
The owner asked to keep the yellow mannequin and a greybox look, but "insanely quality". So the visual pass does not chase photoreal textures. It makes the prototype language beautiful: a restrained palette of clean, subtly textured materials (concrete, painted metal, asphalt, paving) with real roughness/metalness, beveled-looking edges via AO and lighting, late-afternoon golden HDRI + matched sun, soft shadows, GTAO, bloom tuned for emissive powers, AgX tone mapping and a gentle grade. Readability of powers over the scene beats detail. This supersedes the "stylized-realistic" target in ADR-001 for Milestone 2.

### ADR-017: Lighting, tone mapping and post (Milestone 2)
* **Sky**: Poly Haven `kloppenheim_06_puresky` (1K), loaded as float, luminance-clamped (removes the sun hotspot from diffuse IBL) and rotated so its glow sits behind the key light. The key light comes from the east at ≈31°, over the low blocks, so the plaza is sunlit with long warm shadows (a NE sun put the plaza in a tower's shadow).
* **Tone mapping: AgX.** ACES skews saturated emissive colors (fire orange, lightning blue) toward yellow/white; AgX keeps hue and rolls highlights off gracefully. Its muted look is compensated in the grade (+16% saturation, +12% contrast, split-tone).
* **Post (src/render/post.ts)**: medium = bloom + FXAA + grade/vignette (+ radial motion blur if enabled); high = + GTAO at half res + SMAA; ultra = full-res GTAO. Low renders directly. GTAO uses the single-pass MRT variant (multiplies lit color) rather than a depth pre-pass: half the scene cost, close enough for greybox.
* **Bloom threshold 1.8** so only emissive VFX, lamp heads and the sun glint bloom, not sunlit concrete.
* **Contact shadows everywhere**: a generated "skirt" mesh (one draw call) darkens the ground around everything standing on it, and wall shaders darken toward the ground. That's the AO on medium/low, where GTAO is off.
* **Fog**: exponential, matched to the HDRI horizon color (density 0.0016) for aerial perspective on the towers.

### ADR-018: Two movement buttons, flight returns, Telekinesis replaces Gravity (owner, 2026-12-17)
Every category gets a `movement` power and a `dash` (slot 7, V / LB / touch DASH), plus a universal double jump.
Flight comes back as Kinetic's movement power: a `movement_mode` toggle (same button lands you; settling onto the
ground also lands) with a pose driven by the flight path instead of swim clips. Gravity becomes Telekinesis
(the owner wanted a "really cool" telekinesis): category id `telekinesis`, element still `gravity` internally so
statuses, VFX and SFX banks are shared. Arena mode stays in the code but is hidden; the sandbox gets data-driven
combo scenarios instead. Saved loadouts with `primary: 'gravity'` fall back to the first category.

### ADR-019: Scanned city, models with fallbacks, and movement routes (2026-12-21)
* **Surfaces** are Poly Haven scans run through one TSL `scan` node (gain, grime, large-scale drift, puddles). Windows use interior mapping, so rooms have depth without geometry.
* **Models**: `tools/build-assets.ts` simplifies Poly Haven models to a few hundred or thousand triangles and 512 px textures (~1 MB for all). A prop or decor kind names a `model`; if it is missing or slow, the prop's box `parts` render instead. Colliders never depend on the model.
* **Level kit** (`src/content/levels/kit.ts`): helpers emit plain level blocks; trim is visual only. Reach rules: gaps ≤ 9 m for a sprint jump, ≤ 14 m with the double jump; rises ≤ 4 m.
* **Routes** are level data. `timeTrial.test.ts` drives a simple bot with no powers over the real colliders and fails if a route can't be completed or its gold time is off, so level edits can't silently break one.
* **Momentum**: speed above the run cap bleeds off instead of being clamped. Slide is not on Ctrl because Ctrl+W closes the browser tab.

### ADR-020: Audio: banks per element, loops, streamed music (2026-12-21)
Powers keep naming generic sounds (`slam`, `implosion`); a category's `sfxBank` swaps in its own version (`water:slam`), so nine categories sound different without touching 90 power files. Continuous sounds are periodic loops (tail crossfaded into the head at build time, played inside a padded window) because MP3 encoder padding would click. Music streams through one media element: decoding it would cost about 30 MB per track on an iPad. OpenGameArt joins the allowed sources, CC0 items only, each logged in `assets/CREDITS.md`; its files are levelled to one peak at build time (they range over 40 dB).

### ADR-021: The performance test measures GPU time and refuses frozen pictures (2026-12-21)
The first iPad report showed 60 fps and identical counters in every row: an exception stopped each frame before the counters were updated, and the test timed an idle display. Now a row only counts frames that ran to the end, the first exception is part of the report, and on WebGPU the queue drain time gives GPU cost below the 60 fps cap.

### ADR-022: The performance test draws in bursts instead of timing the queue (2026-12-21)
Replaces the GPU timing of ADR-021. One `onSubmittedWorkDone` round trip includes the browser's own delay, and Safari's clock only counts whole milliseconds. Now the game is held still and the same frame is drawn K and then 2K times, each until the GPU is idle; the difference divided by K is the cost of a frame. Display cap, fixed delays and clock steps cancel out, and WebGL works too (a pixel read-back waits for the GPU). GPU timestamp queries were rejected: passes overlap on Apple's tile-based GPUs, so their sum is too high. The baseline is measured four times between the feature steps, which removes heat drift. Every step waits for shaders, repeats after a trip to the background, and is saved, so a browser crash costs one step. Quality levels run last because the heaviest ones are the likeliest to crash.

### ADR-023: One FPS goal that both limits and adjusts (2026-12-21)
Settings → Display has a goal of 30, 60, 120 or no limit. The frame limiter holds it as a ceiling; `QualityGovernor` (replaces DynamicResolution) climbs a ladder of resolution steps and, when quality is Auto, quality levels until frames meet it. It goes no higher than High on its own, never aims above the display's refresh rate, and puts the graphics back when lowering them gains nothing (Low Power Mode, busy processor). A quality level the player picked is never changed, only its resolution. The performance test switches both off.

### ADR-024: Pixel cost pass from the first full iPad report (2026-12-22)
The iPad (High, 2388×1404) was limited by the graphics chip alone: 26 ms in the freight yard, 40-109 ms in fights, and the browser dropped the device at Ultra. Changes:
* No MSAA while post effects are on: it doubled the FXAA/SMAA work and needed four HDR samples per pixel. Low (no post) keeps 4×.
* `PostFX.dispose` frees every node it owns, and `makeSun` frees each cascade's shadow map. Neither happened before, so every quality change leaked; two rounds through all levels held 1.2 GB even at 480×300.
* Soft particles (`VfxSystem.soft`) draw at half resolution against the scene depth, compute only their own shape, and vanish when they would cover the whole view.
* Surface noise comes from one shared tiling texture (`noiseTexture.ts`) instead of up to six 3D Perlin calls per pixel. Room interiors are traced only on glass.
* High: pixel ratio 1.75 and FXAA. Ultra: 2048 shadow maps and half-resolution AO. Bloom runs at a third of the resolution.
* The particle pass sets its own transparent clear. Passes inherit the clear colour of whatever renders around them, and under SMAA that hid the whole scene.

### ADR-025: Eight powers per element, no spares (2026-12-22)
The owner asked to remove every power that isn't equipped by default and to improve the ones that stay. 18 spares are gone; each element has exactly 4 slotted powers, a basic attack, a dash, a movement power and an ultimate (72 in all, enforced by the schema test). The Powers screen reorders slots. Saved picks of removed powers are ignored on load, so no settings migration.
* New engine pieces, all data-driven: travelling and wide zones, orbits (`swirl`), piercing, homing, single-body hits, recoil impulses, and shapes for boulders, meteors, bubbles, darkness, blades and gusts.
* Waves, funnels, geysers and bubbles are instanced meshes placed every frame (`src/vfx/shapes.ts`): one draw call per kind, none when unused.
* An orbit sets a velocity instead of adding impulses. Repeated tangential impulses flung targets out of a tornado within a second.
* New status `bubbled` with the interaction Pop.
