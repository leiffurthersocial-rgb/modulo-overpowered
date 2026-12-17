# Adding a power

A power is **one data file**. The engine has no per-power code: a power is a list of
*stages*, each listening to a *trigger* and running *effects* (primitives) plus *feedback*.
Everything is validated by Zod when the game starts and in `npm test`.

```
src/content/categories/<category>.ts      identity, palette, icon, passive
src/content/powers/<category>/<power>.ts  one file per power (auto-loaded by a glob)
src/content/statuses.ts                   burning, shocked, chilled → frozen, staggered, wet
src/content/interactions.ts               elemental rules (thaw, conduct, shatter, extinguish, detonate)
src/powers/schema.ts                      every field, trigger and primitive, with comments
```

## Worked example: Magma Burst (Fire)

Goal: aim at the ground, release to erupt it. Knocks things up, sets them on fire and
leaves burning ground behind.

Create `src/content/powers/fire/magmaBurst.ts`:

```ts
import type { PowerInput } from '../../../powers/schema';

export default {
  id: 'magma_burst',
  name: 'Magma Burst',
  description: 'Mark a spot; the ground splits into a geyser of magma.',
  category: 'fire',
  role: 'active', // active | movement | basic
  order: 4, // after the category's existing actives
  input: 'aim_release', // tap | hold_charge | hold_channel | aim_release
  energyCost: 26,
  cooldown: 5,
  recovery: 0.25,
  aim: { range: 25, radius: 3, shape: 'circle' }, // ground preview while held
  stages: [
    { on: 'aim_start', feedback: { vfx: { id: 'fire_muzzle', at: 'hand', scale: 0.5 }, sfx: 'fire_windup' } },
    {
      on: 'activate',
      delay: 0.25, // anticipation: the ground rumbles first
      effects: [
        { type: 'area_effect', origin: 'target', radius: 3, force: 9, upward: 12, damage: 30,
          applies: { status: 'burning', magnitude: 1, duration: 4 } },
        { type: 'zone', origin: 'target', style: 'fire_ground', radius: 3, duration: 4,
          applies: { status: 'burning', magnitude: 0.4, duration: 2 } },
      ],
      feedback: { shake: 0.4, hitStop: 0.05, vfx: { id: 'fire_burst', at: 'target', scale: 1.4 },
        decal: { id: 'scorch', at: 'target', radius: 3 },
        light: { at: 'target', intensity: 50, radius: 10, duration: 0.4 },
        sfx: 'fire_impact', rumble: { strong: 0.6, weak: 0.4, duration: 0.2 } },
    },
  ],
  presentation: { icon: 'inferno_ring', anim: 'cast', stats: { damage: '30 + burn' } },
} satisfies PowerInput;
```

That's it. Run `npm test` (the schema test loads every power, checks icons, statuses and
roles), then open the **Power Lab** (`?lab`, or Sandbox → Power Lab) and equip it from the
Powers screen. `src/powers/schema.ts` is the source of truth for every field; your editor
autocompletes it through `satisfies PowerInput`.

Because Fire already has 3 actives, the schema test will fail on the role count: a 4th
active means either replacing one or giving it `role: 'movement'`/`'basic'`. That's on
purpose, so a category's button layout never silently changes.

## Rules

* **Roles.** Each category has at least 4 `active` powers (the player picks which 4 fill
  slots 1–4 on the Powers screen), 1 `movement` power (its own button) and 1 `basic` attack
  (free, no cooldown). The schema test enforces this.
* **Flight is out for Milestone 2**: no power may use `movement_mode` (tested).
* **Combos.** `combo: { steps, window }` advances a step on each press inside the window;
  stages with `step: n` only run on that step. See `src/content/powers/melee.ts`.
* **Hit confirm.** An `on: 'hit'` stage runs once per activation when an `area_effect` hits
  something, with `impact` set to the first target. Use it for hit-stop, sparks and rumble.
* **Delays.** `delay` on a stage runs it later (Thunder Strike's bolt, melee hits that land
  after the lunge).
* **Lunge assist.** `impulse.assist: { range, coneDeg, stop }` steers a sustained impulse toward the
  nearest target in front (melee).
* **Statuses** are applied with `applies: { status, magnitude, duration }` on any hitting
  primitive. Add a new status in `src/content/statuses.ts` (DoT, slow, stun, spread, decay,
  `becomes` for chilled → frozen).
* **Interactions** go in `src/content/interactions.ts`, one readable row each, plus a test in
  `src/combat/interactions.test.ts`.
* **VFX / SFX** are ids: VFX presets in `src/vfx/presetIds.ts` + `src/vfx/vfx.ts`, sounds in
  `src/content/audio.ts` (samples come from `assets-src/kenney` via `npm run assets:build`).
* **Icons** are inline SVG paths in `src/ui/icons.ts`. Make the shape distinct from the
  other elements' icons: colorblind mode relies on shape, not hue.

## When you need a new primitive

Only when no combination of `impulse`, `projectile`, `area_effect`, `beam`, `chain`, `zone`,
`summon_prop`, `grab_throw`, `status_effect`, `time_scale` and `movement_mode` can express it.
Add the schema in `src/powers/schema.ts`, an executor in `src/powers/primitives.ts` (no
`power.id` checks, no per-frame allocations), and a unit test.
