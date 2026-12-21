import type { PowerInput } from '../../../powers/schema';

/** Throw a bubble: whatever it pops on floats helplessly, soaked, for a few seconds. */
export default {
  id: 'bubble_prison',
  name: 'Bubble Prison',
  description: 'Throw a bubble that traps everything it bursts on. Trapped targets float helplessly, soaked.',
  category: 'water',
  order: 2,
  input: 'tap',
  energyCost: 18,
  cooldown: 4,
  castTime: 0.1,
  recovery: 0.15,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 26, radius: 0.5, gravity: -1, lifetime: 2.5, shape: 'orb' }],
      feedback: { anim: 'throw', shake: 0.08, vfx: { id: 'water_splash', at: 'hand', scale: 0.4 }, sfx: 'frost_cast' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 3, force: 0, upward: 6, damage: 8, falloff: 'none', applies: { status: 'weightless', magnitude: 1, duration: 3 } }, { type: 'area_effect', origin: 'impact', radius: 3, force: 0, damage: 0, falloff: 'none', applies: { status: 'wet', magnitude: 1, duration: 6 } }],
      feedback: { shake: 0.2, hitStop: 0.04, vfx: { id: 'water_splash', at: 'impact', scale: 1.4 }, sfx: 'frost_impact' },
    },
  ],
  maxDuration: 2.7,
  presentation: { icon: 'weightless', anim: 'cast', stats: { damage: '8 + float + wet', radius: '3 m' } },
} satisfies PowerInput;
