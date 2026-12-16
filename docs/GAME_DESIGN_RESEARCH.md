# Game design research for Modulo Overpowered

Scope: what makes a superpower action sandbox satisfying, and what to build next (enemy mode, more powers, better movement, touch). Web search only, no full talk transcripts. Where a number comes from a source it is attributed; numbers marked "(proposal)" are our own starting values to tune, not research findings. Several sources are secondary summaries of GDC talks, so treat details as directional.

## Top 12 recommendations (ordered by impact)

1. **Make hits feel heavy before adding content.** Every power impact gets hit-stop, a camera kick that scales with power, a flash, debris and a layered sound. Hit-stop starts at 3 to 5 frames on light hits, 6 to 8 on heavy (proposal, bracketed by sources below). Route it through `FixedStepClock`, as the architecture already requires.
2. **Add a wall-run and a grapple/zip as the first new movement powers.** Traversal is the biggest gap the owner named. Spider-Man, Sunset Overdrive and Titanfall all treat movement as a core reward, not a utility.
3. **Reward chaining.** Make the fastest route across the block a combo of movement options (sprint, wall-run, jump-off, grapple, glide), as Sunset Overdrive did. Give a small speed or style bonus for each chained move.
4. **Add input forgiveness everywhere:** coyote time (Celeste uses about 5 frames), jump buffering, ability input buffering, and a short wall-run re-attach grace. This also fixes the "stuck while walking" complaint if it is edge snagging; also check capsule step-up and slide-along-wall handling.
5. **Build the enemy mode around power showcases, not stat sponges.** Archetypes: fodder, shielded, elemental-resistant, flying, heavy. Each should have one obvious "right" power and still be beatable by anything.
6. **Make enemies feel like physics victims.** Control and inFAMOUS-style fantasy depends on enemies reacting physically: launch, ragdoll-lite, shatter when frozen, chain-shock when wet. Reuse the existing status interactions as the enemy-weakness system.
7. **Use charge and release for the signature attacks.** Tap for fast, hold for a bigger payoff (fire charge, owner request). Show charge with audio pitch rise, a growing VFX and haptics ramp. Cheap to make and gives skill expression on touch.
8. **Idle and ambient power VFX.** Subtle per-element aura on the character (sparks, embers, frost mist) that intensifies with use. It carries the fantasy between attacks. Keep it low contrast so it never hides gameplay.
9. **Keep touch simple: auto-aim and sticky targeting, few buttons, contextual actions.** Mobile action games almost universally rely on aim assist. Cap visible buttons at 4 to 6 and use hold/swipe variants rather than more buttons.
10. **Plan the power roster as slots with sub-powers.** Keep 3 active powers visible per category and let each slot hold swappable variants (for example the "projectile" slot: fireball, charged bolt, homing embers). Variety without more buttons.
11. **Telegraph enemy attacks with both animation and an effect** (wind-up pose plus ground marker or glow). Do not rely on a floating icon alone. Readability makes difficulty feel fair.
12. **Add a debug and tuning panel for feel values** (hit-stop frames, shake amount, coyote frames, wall-run gravity, aim-assist cone) exposed live. Feel tuning is iterative; the cost of changing a number must be seconds.

## 1. Game feel and juice

Findings:
- Game feel is the sum of responsiveness, impact feedback and polish. Steve Swink's book is the standard reference; the "Juice it or lose it" talk (Jonasson and Purho) and "Game Feel: Why Your Death Animation Sucks" (GDC Europe 2015) are the commonly cited talks. [Wikipedia: Game feel](https://en.wikipedia.org/wiki/Game_feel)
- Hit-stop: one developer guide says 60 to 120 ms is enough and longer feels laggy; another describes 3 to 5 frames on a sword strike. At 60 Hz that is roughly 3 to 7 frames. [Godot hit-stop and shake guide](https://dev.to/saltmire/godot-4-screen-shake-and-hit-stop-in-one-script-11eh), [itch.io juicy effects](https://itch.io/blog/1059831/making-a-game-feel-juicy-with-simple-effects)
- A University of Washington study of impact feel found hit-stop, sound coherence and camera control strongly influence perceived impact, and credits a God of War combat designer for emphasizing hit-stop. [Lin et al. paper (PDF)](https://faculty.washington.edu/zkwen/articles/lin22features.pdf)
- Screen shake: offset the camera randomly and decay it; scale by intensity squared so light and heavy hits separate clearly. [Godot guide](https://dev.to/saltmire/godot-4-screen-shake-and-hit-stop-in-one-script-11eh)
- Too much juice hurts: effects that obscure the action or fire constantly drain impact. [Game Developer: 6 mistakes that drain juice](https://gamedeveloper.com/design/6-mistakes-that-ll-drain-the-juice-out-of-your-game)
- Forgiveness mechanics: Celeste uses roughly 5 frames of coyote time, and a jump buffer so a jump pressed just before landing fires on the landing frame. Warning: clear the buffer after use so it cannot trigger unintended actions. [Celeste and forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/), [Input buffering and canceling](https://medium.com/@yosispring/input-buffering-action-canceling-and-also-forbidden-knowledge-47a3f8a95151)

Applied to us:
- Scale feedback by power tier. Light combo hit: 3 frames hit-stop, small shake. Combo finisher and charged blasts: 6 to 8 frames, bigger shake, short FOV punch (proposal).
- Anticipation, impact, recovery: keep wind-up short on light moves, and allow cancelling recovery into movement (dodge, jump) so the player never feels locked. The big finisher can keep full recovery as its cost.
- Audio: layer 3 parts per impact (transient, body, tail) plus an element-specific layer; vary pitch slightly per hit. Haptics (where supported on the platform) should match shake: short tick for light, longer for heavy. Note iPad Safari has no vibration API, so haptics are desktop/gamepad or Android only; do not depend on it.
- Hit-stop on the target only (freeze its animation) plus a shorter global freeze often reads cleaner than freezing everything; worth testing.

## 2. Superpower games

Findings:
- **Spider-Man (Insomniac, 2018):** the team worked about three years on web-swinging, started from real physics and bent it toward fun, and aimed for the player to feel like Spider-Man on the very first swing. Doug Sheahan's GDC 2019 talk "Concrete Jungle Gym" and GDC 2024 talk on Spider-Man 2 traversal cover the details. [GDC Vault 2019](https://gdcvault.com/play/1026422/Concrete-Jungle-Gym-Building-Traversal), [GDC Vault 2024](https://gdcvault.com/play/1034327/Higher-Faster-Farther-Evolving-Traversal), [PopSci on swing physics](https://www.popsci.com/marvels-spider-man-ps4-playstation-swinging-physics/), [GamesRadar](https://www.gamesradar.com/it-took-three-whole-years-for-insomniac-to-get-marvels-spider-mans-web-swinging-just-right)
- **Sunset Overdrive:** the city was designed so the fastest way anywhere is to combo movement options (rails, bounces, wall-runs), with style rewards and a toolkit not fully unlocked at the start. Influences: Jet Set Radio and Tony Hawk. [Game Revolution interview](https://www.gamerevolution.com/?p=9181), [GamerMatters](https://gamermatters.com/what-made-sunset-overdrive-great-fun-traversal-mechanics-tony-hawk-would-be-proud-of), [Game Developer on Liz England's GDC talk](https://gamedeveloper.com/design/video-designing-cities-for-high-speed-traversal-in-i-sunset-overdrive-i-)
- **inFAMOUS Second Son:** designed in reaction to inFAMOUS 2 feeling too complicated; each element plays differently (smoke is speed and quick in/out, neon is different); design edicts such as "superheroes don't fire guns or take cover"; a realistic city makes the powers feel real. [PlayStation Blog](https://blog.playstation.com/2013/08/01/infamous-second-son-smoke-and-mirrors/), [Push Square](https://www.pushsquare.com/news/2014/03/feature_how_you_helped_shape_ps4_sequel_infamous_second_son), [Sound design](https://gamedeveloper.com/audio/the-sound-design-of-infamous-second-son-concrete-powers)
- **Control:** telekinesis lets you grab nearly any object (auto-targets nearest on hold), things must feel heavy, and levitate changes how you relate to the space. Critique: later upgrades mostly add damage, not new strategies. [PC Gamer](https://pcgamer.com/control-makes-me-feel-powerful-like-no-other-game), [Game Informer review](https://www.gameinformer.com/review/control/control-review-a-heady-power-trip), [Kotaku](https://kotaku.com/controls-clever-combat-tweaks-make-every-fight-feel-fre-1837652900)

Takeaways: powers feel strong when (a) the world reacts physically, (b) movement is itself a power, (c) controls stay simple and auto-assisted, and (d) each element has a distinct play style, not just a reskin. Upgrades should unlock new behavior, not bigger numbers.

Not found in searches: concrete detail on Crackdown and Saints Row IV. Their commonly cited lesson (orb-collecting makes jumping and climbing a progression loop) is from general knowledge, not a source here.

## 3. Movement design

Findings:
- Titanfall: wall-running needed a reason to exist versus ground running, so it gives a speed boost and jumping off adds more. Players often felt they would fall, which level design (early forced wall-runs) taught away. Wall attraction is done by pulling toward the wall, not by weaker gravity. [Game Developer: Titanfall controls](https://www.gamedeveloper.com/design/designer-interview-getting-i-titanfall-i-s-controls-just-right)
- Project Haste uses a dedicated, separately tuned gravity for wall-running that takes current speed into account. [Game Developer: Haste](https://gamedeveloper.com/programming/how-wall-running-and-high-speed-movement-works-in-project-haste)
- Common implementation: forward-biased side traces to detect walls, an entry speed threshold, exit on timer, wall end, or jump input. [Unreal Mover wall-run docs](https://dev.epicgames.com/documentation/unreal-engine/mover-04-wall-running-movement-mode?lang=en-US), [80.lv parkour breakdown](https://80.lv/articles/visual-breakdown-technical-design-of-first-person-parkour-system)
- No source gave authoritative numbers for angle, duration or gravity. Treat the following as a first-pass spec to tune (proposal):
  - Entry: airborne or sprinting, speed above a threshold, wall within about 0.6 m on the side or front, wall surface angle within 15 degrees of vertical, movement direction within about 70 degrees of the wall plane.
  - While running: gravity at 10 to 25 percent of normal, slowly ramping back up over 1.5 to 2.5 s; speed boosted slightly and preserved; camera tilts about 8 to 12 degrees away from the wall.
  - Exit: jump gives an outward and upward impulse plus the retained speed and resets air-jump; a short cooldown on the same wall (about 0.3 s) prevents infinite loops while allowing wall-to-wall chains.
  - Forgiveness: ~0.1 s re-attach grace, and the wall pull is assisted so near-misses still stick.
- Momentum and air control: keep speed through transitions, allow generous air steering (around 50 to 70 percent of ground acceleration, proposal), and let jump cancel most recoveries.
- Readability on touch: wall-run should be automatic (no hold button), triggered by jumping toward a wall; show a faint streak on runnable surfaces or a subtle wall glow when approached at speed; keep the jump-off as the same single jump button.

## 4. Combat sandbox and enemies

Findings:
- Classic role set: shield enemies test the precision of basic attacks, heavies require heavy attacks to break; modifiers such as elemental resistances or environmental interaction multiply variety without new AI. [Wayline: enemy archetypes](https://www.wayline.io/blog/designing-engaging-enemy-archetypes), [Game Developer: melee enemy design](https://gamedeveloper.com/design/enemy-design-and-enemy-ai-for-melee-combat-systems)
- Enemies should push the player to use the toolkit; stat increases are a weak substitute for design. [Wayline](https://www.wayline.io/blog/designing-engaging-enemy-archetypes)
- Readability is what makes a fight feel fair; combine animation with an effect for telegraphs. A flashing icon alone is blunt but visible. [Game Developer: readability in ARPGs](https://www.gamedeveloper.com/game-platforms/designing-for-difficulty-readability-in-arpgs), [Enemy attacks and telegraphing](https://gamedeveloper.com/design/enemy-attacks-and-telegraphing), [Death of a Wish](https://www.gamedeveloper.com/design/enemy-design-in-death-of-a-wish)

Proposed roster (proposal), mapped to our existing statuses:
- **Grunt (fodder):** dies to anything, used to feel powerful. Spawn in groups so area powers and chain-lightning shine.
- **Shielded:** frontal shield. Counters: kinetic/gravity pull or knockback to break, lightning conducts through wet, frozen then shattered ignores the shield.
- **Fire-proof / frost-proof (elemental-resistant):** one element weak, opposite element strong. Soaked enemies take lightning bonus; frozen ones take kinetic shatter bonus.
- **Flyer:** drone that hovers out of melee. Needs projectile, lightning arc, or gravity pull; rewards aim assist.
- **Heavy:** high health, slow telegraphed slam, staggers rather than flinches. Needs a combo of statuses (freeze, then shatter) or sustained pressure; the "boss-lite" moment.
- Wave/arena: short waves of 20 to 40 s with a mix, 3 to 5 enemies on screen at once at the start, rest in a queue. Always leave room to move so movement powers matter. Let physics props be ammunition.

## 5. Progression and variety

Findings:
- inFAMOUS Second Son simplified powers after inFAMOUS 2 felt overcomplicated. [Push Square](https://www.pushsquare.com/news/2014/03/feature_how_you_helped_shape_ps4_sequel_infamous_second_son)
- Control upgrades mostly adding damage was criticized; prefer unlocking behaviors. [Game Informer](https://www.gameinformer.com/review/control/control-review-a-heady-power-trip)
- Sunset Overdrive staged its traversal unlocks rather than giving everything at once. [GamerMatters](https://gamermatters.com/what-made-sunset-overdrive-great-fun-traversal-mechanics-tony-hawk-would-be-proud-of)

Applied (proposal):
- Per category: 3 active slots, 1 movement slot, 1 basic combo. Each slot has 2 to 4 variants over time, chosen in a loadout screen, so the HUD stays constant.
- Synergy through status effects, not special-case pairings. A new power should either apply or consume one status (that is the existing data-driven model).
- Cross-category combos matter more than per-category depth: a fire/frost mixed loadout mode would multiply content cheaply.
- Variants change behavior (charged, homing, spread, delayed detonation), not just damage numbers.

## 6. Touch controls

Findings:
- Action games need the most control design care on touch; auto-targeting or significant aim assist is standard in mobile action games. [Fortnite mobile design guide (Epic)](https://dev.epicgames.com/documentation/fortnite/designing-for-mobile-in-fortnite)
- Aim assist and sticky targeting reduce target-tracking load; let the player break the lock at any time. [Game Developer: fair auto-aim](https://gamedeveloper.com/design/how-to-create-a-fair-auto-aiming-system-in-a-robot-shooter-), [Game Developer: FPS on mobile](https://www.gamedeveloper.com/game-platforms/ux-deep-dive-painful-reality-of-building-fps-experiences-on-mobile-part-1)
- Left stick for move, right for camera/aim is the proven layout; keep key info out from under thumbs. [Apple HIG: game controls](https://developer.apple.com/design/human-interface-guidelines/game-controls.md), [Designing touch combat without overloading the player](https://gamedev.net/blogs/entry/607-designing-touch-combat-without-overloading-the-pla/), [Human Fall Flat touch controls](https://gamedeveloper.com/design/designing-touch-controls-for-human-fall-flat)

Applied (proposal): floating left stick; right-side button cluster in an arc under the thumb; cone-based aim assist that biases to the nearest enemy or prop in view; hold to charge, release to fire (no extra button); contextual jump (wall-run, grapple, glide all on the same button); a visible target reticle on the assisted target; large touch targets (already 44 px). Make aim-assist strength a debug and settings slider.

## Suggested next steps

1. Juice pass (hit-stop, shake, impact audio, per-element idle VFX) behind live-tunable values.
2. Forgiveness pass (coyote, buffering, stuck-walking fix).
3. Wall-run, then grapple/zip, with a chaining bonus.
4. Charge mechanic on one power per element.
5. Enemy mode with the five archetypes, reusing status interactions.
6. Sub-power variant slots in loadout data.
