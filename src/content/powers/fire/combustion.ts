import type { PowerInput } from '../../../powers/schema';

/** Tap: every burning target nearby erupts. The fire payoff: set things alight first, then cash in. */
export default {
  id: 'combustion',
  name: 'Combustion',
  description: 'Snap your fingers: everything burning within 18 m erupts in its own explosion. Anything close that isn’t burning yet catches fire, ready for the next snap.',
  category: 'fire',
  order: 3,
  input: 'tap',
  energyCost: 18,
  cooldown: 4,
  castTime: 0.15,
  recovery: 0.25,
  stages: [
    { on: 'windup', feedback: { sfx: 'fire_windup', vfx: { id: 'embers', at: 'hand', scale: 0.8 } } },
    {
      on: 'activate',
      effects: [
        {
          type: 'area_effect',
          origin: 'self',
          radius: 18,
          force: 0,
          falloff: 'none',
          spin: 0,
          requiresStatus: 'burning',
          consumesStatus: true,
          damage: 10,
          explodeEach: { radius: 4.5, force: 16, upward: 7, damage: 38, applies: { status: 'burning', magnitude: 0.6, duration: 3 } },
        },
        // Cold snap: with nothing alight it still primes whatever is close, so it is never a dud.
        { type: 'area_effect', origin: 'self', radius: 6, force: 4, upward: 1, falloff: 'none', damage: 6, applies: { status: 'burning', magnitude: 0.8, duration: 4 } },
      ],
      feedback: { anim: 'cast', shake: 0.2, vfx: { id: 'fire_muzzle', at: 'hand', scale: 0.9 }, sfx: 'fire_cast', rumble: { strong: 0.3, weak: 0.2, duration: 0.12 } },
    },
    { on: 'hit', feedback: { shake: 0.45, hitStop: 0.05, sfx: 'explosion', rumble: { strong: 0.8, weak: 0.5, duration: 0.25 } } },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'combustion', anim: 'cast', stats: { damage: '38 per burning target', range: '18 m' } },
} satisfies PowerInput;
