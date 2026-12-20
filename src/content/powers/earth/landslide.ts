import type { PowerInput } from '../../../powers/schema';

/** Shove a wall of rock and dirt forward that bulldozes a whole crowd. */
export default {
  id: 'landslide',
  name: 'Landslide',
  description: 'Heave a wave of rock and dirt forward that bulldozes everything in front of you.',
  category: 'earth',
  order: 4,
  input: 'tap',
  energyCost: 22,
  cooldown: 3.5,
  castTime: 0.15,
  recovery: 0.25,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 45, radius: 12, force: 17, upward: 5, damage: 22, spin: 6, falloff: 'none', applies: { status: 'staggered', duration: 1.4 } }],
      feedback: { anim: 'shove', shake: 0.5, hitStop: 0.07, vfx: { id: 'earth_burst', at: 'hand', scale: 2 }, decal: { id: 'crack', at: 'self', radius: 2.5, life: 6 }, sfx: 'slam' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'force_push', anim: 'push', stats: { damage: '22', range: '12 m' } },
} satisfies PowerInput;
