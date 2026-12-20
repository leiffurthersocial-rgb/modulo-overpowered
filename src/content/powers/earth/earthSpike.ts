import type { PowerInput } from '../../../powers/schema';

/** Aim and release: a pillar spears up out of the street and throws everyone standing there. */
export default {
  id: 'earth_spike',
  name: 'Earth Spike',
  description: 'Spear a stone pillar up out of the ground where you aim. Anyone standing there is thrown high into the air.',
  category: 'earth',
  order: 5,
  input: 'aim_release',
  energyCost: 20,
  cooldown: 3,
  recovery: 0.2,
  aim: { range: 28, radius: 2.5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'target', radius: 2.8, force: 4, upward: 17, damage: 24, spin: 8, falloff: 'none', applies: { status: 'staggered', duration: 1.4 } },
        { type: 'summon_prop', archetype: 'stone_pillar', origin: 'target', lifetime: 8, orient: 'random' },
      ],
      feedback: { anim: 'stomp', shake: 0.45, hitStop: 0.07, vfx: { id: 'earth_burst', at: 'target', scale: 1.6 }, sfx: 'slam', rumble: { strong: 0.7, weak: 0.4, duration: 0.2 } },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'glacial_spire', anim: 'cast', stats: { damage: '24', launch: '17 m/s up' } },
} satisfies PowerInput;
