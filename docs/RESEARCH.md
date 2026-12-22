# Research notes

Findings from web research (December 2026) that shape Modulo Overpowered's powers, movement, feel and tech.
Each section gives the finding, its source, and what we do with it. When a source is secondhand (a summary,
fan translation or fan wiki) it says so. Treat those numbers as starting points to verify by playing.
The design rules and the reviewers' quality bar that come out of this live in `docs/POWER_DESIGN.md`.

---

## 1. Game feel: the foundation

**Definition.** Steve Swink's *Game Feel* defines it as "real-time control of virtual objects in a simulated
space, with interactions emphasised by polish". Polish is "the interactive impression of physicality created by
the harmony of animation, sounds, and effects with input-driven motion".
([Game feel, Wikipedia](https://www.wikipedia.org/wiki/Game_feel),
[Game Feel ch. 1 PDF](https://puccjogos.github.io/balanceamento-2017-1s/materiais/GameFeel_Chap1.pdf),
[arXiv: game feel as a research subject](https://arxiv.org/pdf/2011.09201))
- **For us:** a power is not done when its numbers work. It is done when animation, VFX, SFX, camera and physics
  all fire together on the same frame as the input.

**Juice.** In "Juice It or Lose It" (GDC Europe 2012), Martin Jonasson and Petri Purho turn a plain block-breaker
into a satisfying one live, layer by layer: particles, screen shake, sound, tweened animation. Purho: if a game
is juicy, "it's way more fun to interact with it and it feels more professional".
([GDC Vault](https://gdcvault.com/play/1016789/Juice-It-or-Lose),
[Game Developer](https://gamedeveloper.com/design/video-is-your-game-juicy-enough-))
A later counter-talk, "Don't Juice It or Lose It", warns that juice can cost immersion.
([GDC Vault](https://gdcvault.com/play/1020861/Don-t-Juice-It-or))
- **For us:** juice scales with consequence. Small hits stay small; the camera setting can scale shake down.

**Screen shake.** Jan Willem Nijman's "The Art of Screenshake" (Vlambeer, 2013) takes a dull shooter and adds
about 30 small tweaks, one at a time. He describes pausing the game for roughly 20 ms when an enemy is hit, and
says why that works is his own theory. (Secondhand: the 20 ms figure comes from a summary; the talk is at
youtube.com/watch?v=AJdEqssNZ-U.) ([Game Developer](https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games),
[wikidocs summary, Korean](https://wikidocs.net/461505))
- **For us:** trauma-based shake (quadratic falloff) is already in `src/game/camera.ts`. Hit-stop goes through
  `FixedStepClock`.

## 2. Hit-stop (hitlag)

Masahiro Sakurai (Smash Bros.) treats hit-stop as a short freeze that sells the power of an impact.
- Characters shake during the freeze: side to side on the ground, up and down in the air.
- The shake starts large and shrinks.
- Freeze length is capped.
([Source Gaming, fan translation of his Famitsu column](https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/),
[GoNintendo on his "8 hit stop techniques" video](https://www.gonintendo.com/contents/13581-sakurai-s-latest-game-dev-video-features-8-hit-stop-techniques))

In Smash the cap is 20 frames (Melee) to 30 frames (Brawl on). A 15% hit gives about 8–15 frames depending on
the game. ([SmashWiki: Hitlag](https://www.ssbwiki.com/Hitlag))

Other guides put typical action-game hit-stop at 2–5 frames. They warn that freezing only the target makes it
look like a hiccup: freeze both sides. (Secondhand guide.)
([freegamesprites](https://freegamesprites.com/es/news/game-feel-2d-combat-juice-tricks))

- **For us:**
  - Hit-stop scales with the hit: 0.03 s for light hits, 0.06–0.09 s for slams and shatters, and the combo
    payoffs scale it by `impact` (`src/content/interactions.ts`).
  - It freezes the whole sim, so it never looks like a hiccup.
  - Animation runs at 10% during it, so the pose holds.
  - **Open:** add a decaying positional shake on the victim during hit-stop (Sakurai's technique).

## 3. Forgiveness: make the player feel skilled

Celeste's movement hides several allowances
([Maddy Thorson: Celeste & Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/),
[GameSpot](https://www.gamespot.com/articles/celeste-dev-explains-how-they-made-their-game-feel/1100-6474775/)):
- **Coyote time:** you can still jump for about 5 frames after walking off a ledge
  ([Game Rant](https://gamerant.com/celeste-coyote-time-mechanic-platforming-impact-hidden-mechanics/)).
- **Jump buffering:** a jump pressed just before landing fires on landing.
- **Half gravity at the jump apex** while jump is held, to give time to aim the landing.
- **Corner correction:** bumping your head on a corner nudges you around it.
- **Wall-jump refund:** jumping away from a climb refunds stamina.

Thorson says none of these were invented for Celeste, and that they make a hard game feel kind
([Gigazine](https://gigazine.net/gsc_news/en/20200317-celeste-action-feel-things)).

- **For us:**
  - Already in: coyote time (0.12 s), jump buffer (0.12 s), wall coyote (0.15 s), mantle onto ledges up to 2 m,
    climb refreshes on landing, and the air jump refills on walls.
  - **Open:** half gravity near the apex while jump is held; corner correction on ledges just above head height.

## 4. Movement is half the superhero fantasy

**Spider-Man (Insomniac):**
- The traversal had to feel right from the very first swing.
- Transitions between swinging and wall-running are predictable.
- Hitting a wall starts a wall-run instead of a crash, so momentum is never lost by accident.
- Spider-Man 2 (2004) used gravity about 10× Earth to make it feel fast.
- Spider-Man 2 (2023) changed web-wings from a button chord to one tap.
([Game Developer design analysis](https://gamedeveloper.com/design/marvel-s-spider-man-design-analysis),
[GDC 2024: Higher, Faster, Farther](https://gdcvault.com/play/1034327/Higher-Faster-Farther-Evolving-Traversal),
[PC Gamer](https://www.pcgamer.com/why-movement-is-so-important-in-superhero-games))

**Titanfall 2 (Respawn):**
- Players stick to a wall by pulling toward it instead of letting gravity win.
- The camera tilts away from the wall so you know you're on it.
- Wall-running had to be faster than running, or nobody would use it: running along a wall and jumping off it
  both boost speed.
- Early levels force wall-running to teach it.
- After the tech test they raised air and wall-run speed because players were losing momentum.
([Game Developer interview](https://www.gamedeveloper.com/design/designer-interview-getting-i-titanfall-i-s-controls-just-right),
[GamesRadar: the making of Titanfall 2](https://www.gamesradar.com/the-making-of-titanfall-2-how-building-blocks-buddy-robots-and-half-life-led-to-one-of-the-freshest-fps-in-years/),
[GamingBolt: maps built for chaining wall-runs](https://gamingbolt.com/titanfall-2-will-have-maps-that-will-heavily-focus-on-chaining-wall-runs))

**inFAMOUS Second Son (Sucker Punch):**
- Each power set has its own movement personality. Smoke is "about speed and getting in and out quickly"; Neon
  Dash is a sprint that leaves afterimages.
- Traversal skills double as attacks.
- The power system was deliberately simpler than inFAMOUS 2, which the team felt had become too complex.
([PlayStation Blog: Smoke vs. Neon](https://blog.playstation.com/?p=120956),
[GDC 2014: The Visual Effects of inFAMOUS: Second Son](https://gdcvault.com/play/1020158/The-Visual-Effects-of-inFAMOUS),
[Game Watch, Japanese](https://game.watch.impress.co.jp/docs/news/640855.html),
[Shacknews](https://shacknews.com/article/83503/how-infamous-second-sons-hero-got-his-power-absorbing-powers))

**Dishonored's Blink (Arkane):**
- A short-range, line-of-sight teleport: you aim a marker and appear there.
- Players love it because it is precise and gives them control over space.
- Visuals and sound sell the vanish-and-reappear.
- Its lead designer said invisible edge cases made Blink "flaky", and fixing them was the first job on Dishonored 2.
([GamesRadar](https://www.gamesradar.com/dishonoreds-defining-power-was-last-minute-call),
[GameSkinny](https://www.gameskinny.com/opinion/blink-fast-how-dishonoreds-movement-creates-fluidity/),
[PC Gamer: Dishonored 2 powers](https://pcgamer.com/dishonored-2-powers-revealed-arkane-promises-more-focus-on-non-lethal-options))

**Saints Row IV (Volition):** super sprint and super jump let you hop buildings and outrun cars. The design
director's answer to "why can you do all this?" was mostly "because it was fun", and he called handling the
player's superpowers the hardest part of the project.
([PlayStation LifeStyle](https://www.playstationlifestyle.net/?p=262421),
[Wikipedia](https://en.wikipedia.org/wiki/Saints_Row_IV))

**Prototype (Radical):** the GDC 2008 talk framed open worlds as "systems interacting" and built an adaptive
parkour system as a core feature.
([Game Developer](https://www.gamedeveloper.com/game-platforms/gdc-radical-talks-more-is-better-for-i-prototype-i-))

- **For us:**
  - Every category gets a movement move and a dash with its own personality, and dashes double as attacks.
  - Dashes exit with momentum (`DASH_EXIT_CARRY` 0.5).
  - A wall-run catches at speed with a camera tilt and must be faster than running (`runSpeed` 11.5 vs walk 7).
  - Flight is one button to start and the same button to stop.
  - The Parkour Park in the level teaches wall-run, mantle and gaps.
  - **Open:** a Blink-style aimed teleport (Lightning) and a grapple/zip (a Telekinesis pull-to-surface).
  - **Open:** heavier gravity during falls for snappier jumps.

## 5. Telekinesis done right: Control

Remedy's creative director Mikael Kasurinen:
- Telekinesis is the foundation of Jesse's whole kit: moving things from afar, shielding with them, levitating.
- The key to the fantasy is that you can pick up anything in the environment, from chairs and fire extinguishers
  to tables. Asked whether some objects can't be lifted: "No, you can pick up anything."
- He considered earlier telekinesis games (Psi-Ops, Star Wars) a missed opportunity.
- Control was rebuilt for responsiveness: "immediate, clean and clear".
([GamingBolt](https://gamingbolt.com/control-will-avoid-fetch-quests-deliver-telekinetic-power-fantasy),
[PlayStation LifeStyle](https://www.playstationlifestyle.net/2018/10/08/control-telekinetic-powers-fetch-quests),
[Shacknews pre-E3 2019 interview](https://www.shacknews.com/article/112066/control-pre-e3-2019-interview-telekinesis-mods-and-more),
[WCCFtech](https://wccftech.com/remedy-control-wont-have-fetch-quests/))

Launch is the first power you get in Control and the one the whole kit grows from.
([Push Square](https://www.pushsquare.com/news/2019/03/master_various_supernatural_abilities_in_remedys_control_on_ps4))

- **For us:**
  - Telekinesis Launch is the signature move and the first slot. It pulls from 34 m, floats the object at the
    shoulder and fires it at the crosshair. It lifts anything up to 3 t (cars included).
  - **Open:** when nothing is in range, rip a chunk of debris out of the ground (Control does this) so Launch
    never whiffs.
  - **Open:** a debris shield (Control's Shield).

## 6. Systemic interactions: why combos feel great

**Breath of the Wild's "chemistry engine"** (GDC 2017, Takuhiro Dohta) is a rule-based state calculator that sits
beside the physics engine. Fire, water, ice and electricity are elements; trees, rocks and the player are
materials. One outlet's summary of its rules: elements change materials, elements change each other, materials
don't change each other.
- Solutions that follow real-world logic can be found by instinct.
- The rules multiply into play nobody scripted (Thumbsticks calls it "multiplicative gameplay").
([GamesBeat](https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-makes-chemistry-just-as-important-as-physics/),
[Thumbsticks](https://www.thumbsticks.com/gdc-17-breath-of-the-wild-science-lies),
[Engadget](https://www.engadget.com/2017/03/12/breath-of-the-wild-gdc-talk/))

**Genshin Impact's elemental reactions:**
- Each target carries an elemental "aura" that decays over time, and reactions consume it.
- Stringing reactions together is the skill layer and "what makes the game fun".
(Secondhand: fan theory/wiki and guides.)
([KQM Elemental Gauge Theory](https://library.keqingmains.com/evidence/combat-mechanics/elemental-effects/elemental-gauge-theory),
[Destructoid](https://www.destructoid.com/genshin-impact-elemental-reactions-basics-explained/))

- **For us:**
  - Statuses are our auras, and `src/content/interactions.ts` is our chemistry table: 12 readable rules, each with
    a name.
  - Every rule fires a named callout with a combo count, plus hit-stop and shake scaled by `impact`.
  - Props carry material tags (wet, metal, flammable, explosive), so the world takes part, not just dummies.
  - The Sandbox's combo playground scenarios put each marquee combo one button away.

## 7. VFX readability

Riot's League of Legends VFX style guide:
- Gameplay clarity comes first and clutter is minimised.
- Visual impact should match gameplay impact: small hits look small, big hits look big.
- The eye goes to the focal point. For a missile, that is the tip.
- When readability and theme conflict, readability wins.
- (Secondhand) avoid pure black and pure white so effects don't merge with the scene or UI; use non-linear,
  front-loaded timing.
([Riot: League's VFX style guide](https://nexus.leagueoflegends.com/en-us/2017/10/dev-leagues-vfx-style-guide/),
[style guide PDF](https://nexus.leagueoflegends.com/wp-content/uploads/2017/10/VFX_Styleguide_final_public_hidpjqwx7lqyx0pjj3ss.pdf),
[Clarity in League](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/),
[Behind the scenes of VFX updates](https://www.leagueoflegends.com/en-gb/news/dev/dev-behind-the-scenes-of-vfx-updates/),
[VFX Apprentice summary](https://www.vfxapprentice.com/blog/10-league-of-legends-vfx-design-tips))

Sucker Punch built a dedicated VFX toolset and pipeline for Second Son's smoke and neon so each power had its
own look.
([GDC Vault](https://gdcvault.com/play/1020158/The-Visual-Effects-of-inFAMOUS),
[Game Developer](https://gamedeveloper.com/business/video-behind-the-visual-effects-of-i-infamous-second-son-i-))

- **For us:**
  - Each element has a shape language, so you can tell them apart without colour: fire billows, lightning is
    jagged and instant, frost is crystalline, kinetic ripples, telekinesis floats with pink rims. The colourblind
    mode relies on this.
  - VFX scale and light intensity follow damage.
  - Self-cast effects stay at the feet so they never hide the hero (rule in `POWER_DESIGN.md`).

## 8. Platform: iPad and touch

**WebGPU on iPad.** Safari 26 (iPadOS 26, iOS 26, macOS Tahoe) turns WebGPU on by default; older OS versions
don't expose `navigator.gpu`. Babylon.js reports roughly 10× faster scenes with GPU render bundles; that is not
three.js data, so we measure our own.
([web.dev](https://web.dev/blog/webgpu-supported-major-browsers),
[gpuweb implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status),
[WebKit bug 299237](https://bugs.webkit.org/show_bug.cgi?id=299237))
- **For us:** keep the WebGL2 fallback (ADR) and real-device perf passes; never assume WebGPU on iPad.

**Touch targets.** Apple's guidance is at least 44 × 44 pt (1 pt = 2 px on Retina). Material uses 48 dp; WCAG 2.2
sets 24 CSS px (AA) and 44 px (enhanced). Spacing should be measured centre to centre, and bigger targets cut
mis-taps.
([Apple design tips](https://developer.apple.com/design/tips),
[Adrian Roselli on target size](https://adrianroselli.com/2019/06/target-size-and-2-5-5.html),
[Smashing Magazine](https://www.smashingmagazine.com/2012/02/finger-friendly-design-ideal-mobile-touchscreen-target-sizes/))
- **For us:**
  - Every touch control is ≥ 64 px at scale 1 (attack 100 px).
  - The most-used button is the biggest.
  - The layout editor clamps scale to keep targets ≥ 44 pt.

---

## What to do next (from this research)

1. **Hit-stop:** victim shake during hit-stop (Sakurai) and a hit-stop cap.
2. **Movement:**
   - Celeste-style apex hang while jump is held, and corner correction on ledges.
   - A Blink-style aimed teleport for Lightning.
   - A telekinetic grapple to surfaces.
3. **Telekinesis:** debris pull when nothing is in range, and a debris shield.
4. **Combos:** more chemistry between the world and elements (fire spreads across flammable props, puddles
   conduct lightning), and a per-session combo log in the Power Lab.
5. **Touch:** measure mis-taps on a real iPad, and consider a floating joystick that spawns where the thumb lands.
