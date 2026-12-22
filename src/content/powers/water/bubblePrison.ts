import type { PowerInput } from '../../../powers/schema';

/** Throw a bubble: it swallows whatever it touches. Bubbled targets float until someone pops them. */
export default {
  id: 'bubble_prison',
  name: 'Bubble Prison',
  description: 'Throw a bubble that swallows everything it touches. Trapped targets float off helplessly for 4 s; a physical hit pops the bubble for heavy damage.',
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
      effects: [{ type: 'projectile', speed: 24, radius: 0.75, lifetime: 2.5, homing: 60, shape: 'bubble' }],
      feedback: { anim: 'throw', shake: 0.08, vfx: { id: 'water_splash', at: 'hand', scale: 0.3 }, sfx: 'bubble_cast' },
    },
    {
      on: 'impact',
      effects: [
        { type: 'area_effect', origin: 'impact', radius: 3.4, force: 0, upward: 0, damage: 0, falloff: 'none', applies: { status: 'wet', magnitude: 1, duration: 8 } },
        { type: 'area_effect', origin: 'impact', radius: 3.4, force: 0, upward: 5, spin: 1, damage: 8, falloff: 'none', applies: { status: 'bubbled', magnitude: 1, duration: 4 } },
      ],
      feedback: { shake: 0.2, hitStop: 0.04, vfx: { id: 'water_splash', at: 'impact', scale: 1.4 }, sfx: 'bubble_pop' },
    },
  ],
  maxDuration: 2.7,
  presentation: { icon: 'weightless', anim: 'cast', stats: { damage: '8 + trapped 4 s', radius: '3.4 m' } },
} satisfies PowerInput;
