import type { PowerInput } from '../../../powers/schema';

/** Stomp a fissure straight ahead: a narrow 16 m line of ground bursts upward. */
export default {
  id: 'earthsplitter',
  name: 'Earthsplitter',
  description: 'Stomp and split the ground: a 16 m fissure bursts up ahead and launches everything on the line.',
  category: 'kinetic',
  order: 4,
  input: 'tap',
  energyCost: 24,
  cooldown: 4,
  castTime: 0.18,
  recovery: 0.25,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 14, radius: 16, force: 3, upward: 15, damage: 28, spin: 7, falloff: 'none', applies: { status: 'staggered', duration: 1.5 } }],
      feedback: {
        anim: 'stomp',
        shake: 0.6,
        hitStop: 0.08,
        vfx: { id: 'shockwave', at: 'self', scale: 3 },
        decal: { id: 'crack', at: 'self', radius: 3, life: 6 },
        sfx: 'slam',
        rumble: { strong: 0.9, weak: 0.6, duration: 0.3 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'slam', anim: 'push', stats: { damage: '28', range: '16 m line' } },
} satisfies PowerInput;
