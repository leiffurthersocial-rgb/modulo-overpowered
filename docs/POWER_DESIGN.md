# Power design: what makes a power feel great

Background research with sources (game feel, hit-stop, traversal, telekinesis, chemistry systems, VFX readability, touch): `docs/RESEARCH.md`.

Research notes and the quality bar every power, movement move and combo is reviewed against.
Reviewers (`.claude/agents/gameplay-reviewer.md`, `visual-reviewer.md`) score against the bar at the end.

## What the research says

- **Feel comes from feedback.** A power fantasy is responsive control plus forceful feedback: screen shake,
  things flying back, hit-stop. Without the feedback the same numbers feel weak.
  ([bugnet: how to design a power fantasy](https://bugnet.io/blog/how-to-design-a-power-fantasy))
- **Power needs something to push against.** The best power fantasies still give the player resistance worth
  using the power on. In a sandbox that resistance is the world: heavy cars, stacks, crowds, explosive barrels.
- **Every power must add something new.** The inFAMOUS team's rule for handing out powers: each one has to be
  useful and make the game feel fresh again. No two powers in a category may do the same job.
  ([Game Developer: the meticulous pacing of inFAMOUS](https://gamedeveloper.com/game-platforms/interview-the-meticulous-pacing-of-i-infamous-i-))
- **Risk makes the payoff bigger.** Explosions that can hurt you (Combustion, Thunder Strike) are more exciting
  than safe ones. ([Kotaku: five things that make a good power weapon](https://kotaku.com/five-things-that-make-for-a-good-power-weapon-5989966))
- **Knowing the right answer, then executing it well, is satisfying.** This is why elemental interactions work:
  wet + lightning, frozen + kinetic. The player sees the setup and cashes it in.
  ([GamesRadar: how to build a better boss fight](https://gamesradar.com/boss-dissecting-mmo-boss-encounters))
- **Movement is half the superhero fantasy.** Spider-Man's team made traversal feel right from the first swing,
  made transitions predictable, and made hitting a wall start a wall-run instead of a crash, so momentum is never
  lost by accident. Spider-Man 2 tuned gravity to ~10× Earth for speed. Simplify inputs: web-wings went from a
  chord to one tap.
  ([Game Developer: Marvel's Spider-Man design analysis](https://gamedeveloper.com/design/marvel-s-spider-man-design-analysis),
  [GDC: Higher, Faster, Farther](https://gdcvault.com/play/1034327/Higher-Faster-Farther-Evolving-Traversal),
  [PC Gamer: why movement matters in superhero games](https://www.pcgamer.com/why-movement-is-so-important-in-superhero-games))

## Coolest powers, by fantasy

The powers players remember are the ones that change how the world behaves, not the ones with the biggest number:
telekinesis that throws cars (Control's Launch), lightning that chains through a crowd, freezing something and
shattering it, flying at jet speed and slamming into the ground, setting a whole street on fire.
That is what the five categories are built around:

| Category | Fantasy | Signature | Movement / Dash |
| --- | --- | --- | --- |
| Fire | Everything burns, explosions chain | Fireball (charge), Combustion detonates burning targets | Flare Jump / Blaze Dash |
| Lightning | Instant, precise, chains through crowds | Arc Bolt chains, Thunder Strike, Volt Lance | Skybolt / Static Dash |
| Frost | Control, then shatter | Frost Nova freezes, kinetic hits shatter | Avalanche / Ice Slide |
| Kinetic | Raw strength and speed | Grab & Throw, Ground Slam | Flight / Sonic Dash |
| Telekinesis | The world is your ammo | Launch (34 m pull, fire like a shell), Crowd Sling | Levitate / Psi Dash |

Everyone also has: a 3-hit basic combo, a double jump with a flip, wall-run, wall-jump, climb and mantle.

## Rules for a new power

1. **One job, done loudly.** Write the job in one line ("pulls a crowd together"). If another power in the
   category already does it, change the job.
2. **Anticipation, impact, recovery.** Windup or charge visual, an impact with shake + hit-stop + VFX + SFX
   scaled to the damage, and a short recovery so heavy powers feel heavy.
3. **Readable by shape.** Fire billows, lightning is jagged and instant, frost is crystalline, kinetic ripples,
   telekinesis floats and pulses. Never rely on colour alone.
4. **Makes the world react.** Physics impulses on props and dummies, decals, statuses. A power that only
   subtracts health is not finished.
5. **Has a combo partner.** Name at least one other power (any category) it sets up or cashes in, through a
   status or the interaction table. Put it in the description or the scenario hints.
6. **Never cast on yourself with an effect that hides the hero.** Self-centred VFX stay at the feet or behind.
7. **Movement keeps momentum.** Dashes and leaps exit with carry-over speed; nothing stops you dead.

## Quality bar (scored 1–10 by reviewers)

| Score | Meaning |
| --- | --- |
| 9–10 | Would be a highlight in a shipped AAA superhero game. People clip it. |
| 8 | Shippable in a commercial game. Nothing feels cheap. **This is the bar.** |
| 6–7 | Works and reads, but something is generic, weak or awkward. |
| ≤ 5 | Broken, unreadable, or not fun. |

Every category, the movement set and the sandbox as a whole are scored. Anything under 8 must come with the
concrete changes that would make it an 8.
