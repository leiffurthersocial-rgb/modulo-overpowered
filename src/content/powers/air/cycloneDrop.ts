import type { PowerInput } from '../../../powers/schema';

/** Leap, hang, then drop in a spinning cyclone: everything around the landing is flung outward. */
export default {
  id: 'cyclone_drop',
  name: 'Cyclone Drop',
  description: 'Leap, then drop like a stone. The landing blasts everything outward, and a cyclone rises around you that whirls up whatever is left.',
  category: 'air',
  order: 4,
  input: 'tap',
  energyCost: 24,
  cooldown: 4,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.3], strength: 17, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'slamming', duration: 4 },
      ],
      feedback: { anim: 'leap', shake: 0.12, vfx: { id: 'wind_gust', at: 'self', scale: 0.8 }, sfx: 'leap' },
    },
    {
      on: 'apex',
      once: true,
      effects: [{ type: 'impulse', direction: 'down', strength: 45, mode: 'set' }],
      feedback: { fovKick: 10, sfx: 'dive' },
    },
    {
      on: 'land',
      once: true,
      effects: [{ type: 'area_effect', origin: 'self', radius: 11, force: 24, upward: 8, damage: 26, spin: 10, applies: { status: 'staggered', duration: 1.4 } }, { type: 'zone', origin: 'self', radius: 5.5, duration: 2, tickInterval: 0.1, force: 0, swirl: 9, swirlHeight: 2.4, damage: 1, applies: { status: 'weightless', magnitude: 1, duration: 0.4 }, style: 'tornado' }],
      feedback: { anim: 'land_heavy', shake: 0.7, hitStop: 0.08, vfx: { id: 'wind_gust', at: 'self', scale: 3.5 }, sfx: 'slam', rumble: { strong: 0.9, weak: 0.7, duration: 0.3 } },
    },
  ],
  endOn: ['land'],
  maxDuration: 5,
  presentation: { icon: 'slam', anim: 'none', stats: { damage: '26 + 10/s', radius: '11 m' } },
} satisfies PowerInput;
