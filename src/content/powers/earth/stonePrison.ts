import type { PowerInput } from '../../../powers/schema';

/** Aim and release: stone wells up around everything in the circle and locks it in place. */
export default {
  id: 'stone_prison',
  name: 'Stone Prison',
  description: 'Stone fingers close over everything in the circle and hold it for 3.5 s. A hard hit cracks prisoners out for big damage.',
  category: 'earth',
  order: 2,
  input: 'aim_release',
  energyCost: 22,
  cooldown: 6,
  recovery: 0.25,
  aim: { range: 28, radius: 4, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'target', radius: 4, force: 0, upward: 0, damage: 10, falloff: 'none', applies: { status: 'rooted', magnitude: 1, duration: 3.5 } }],
      feedback: { anim: 'stomp', shake: 0.35, hitStop: 0.05, vfx: { id: 'rock_cage', at: 'target', scale: 4 }, decal: { id: 'crack', at: 'target', radius: 4, life: 6 }, sfx: 'stone_cage' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'stone_prison', anim: 'cast', stats: { damage: '10 + rooted', radius: '4 m' } },
} satisfies PowerInput;
