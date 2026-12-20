import type { PowerInput } from '../../../powers/schema';

/** A rising uppercut: whatever is in front of you goes straight up, and so do you, a little. */
export default {
  id: 'skyward_uppercut',
  name: 'Skyward Uppercut',
  description: 'Uppercut everything in front of you into the sky. Follow up while they hang in the air.',
  category: 'kinetic',
  order: 3,
  input: 'tap',
  energyCost: 18,
  cooldown: 2.5,
  castTime: 0.1,
  recovery: 0.2,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 70, radius: 4.5, force: 2, upward: 14, damage: 24, spin: 4, falloff: 'none', applies: { status: 'weightless', magnitude: 1, duration: 1.6 } },
        { type: 'impulse', direction: [0, 1, 0], strength: 9, mode: 'add' },
      ],
      feedback: {
        anim: 'hook',
        shake: 0.4,
        hitStop: 0.08,
        fovKick: -4,
        vfx: { id: 'impact_ripple', at: 'hand', scale: 1.2 },
        sfx: 'punch_heavy',
        rumble: { strong: 0.7, weak: 0.4, duration: 0.15 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'force_push', anim: 'push', stats: { damage: '24', launch: '17 m/s up' } },
} satisfies PowerInput;
