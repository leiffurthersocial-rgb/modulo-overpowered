import type { PowerInput } from '../../../powers/schema';

/** Aim and release: a stone wall bursts up, shoving back anything where it rises. Real cover. */
export default {
  id: 'rampart',
  name: 'Rampart',
  description: 'Raise a 7 m stone wall where you aim. It blocks shots, shoves away anything where it rises, and can be climbed.',
  category: 'earth',
  order: 4,
  input: 'aim_release',
  energyCost: 18,
  cooldown: 5,
  recovery: 0.2,
  aim: { range: 24, radius: 3.5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'target', radius: 4, force: 14, upward: 7, damage: 10, falloff: 'none', applies: { status: 'staggered', duration: 1 } },
        { type: 'summon_prop', archetype: 'stone_wall', origin: 'target', lifetime: 15, orient: 'face_player' },
      ],
      feedback: { anim: 'stomp', shake: 0.4, hitStop: 0.05, vfx: { id: 'earth_burst', at: 'target', scale: 2 }, decal: { id: 'crack', at: 'target', radius: 3.5, life: 8 }, sfx: 'slam' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'ice_wall', anim: 'cast', stats: { size: '7 × 3 m', lasts: '15 s' } },
} satisfies PowerInput;
