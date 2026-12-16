import type { z } from 'zod';
import type { PowerDefSchema } from '../../powers/schema';

/** Leap, hang at the apex, then slam down: radial shockwave launches everything nearby. */
export const groundSlam: z.input<typeof PowerDefSchema> = {
  id: 'ground_slam',
  name: 'Ground Slam',
  description: 'Leap and slam down, sending a shockwave that launches everything nearby.',
  kind: 'active',
  color: '#ffcf33',
  icon: 'slam',
  energyCost: 25,
  cooldown: 2.2,
  activation: { mode: 'press' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.3], strength: 15, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'slamming', duration: 4 },
      ],
      feedback: { shake: 0.15, vfx: { id: 'dust', at: 'self' }, sfx: 'leap' },
    },
    {
      on: 'apex',
      once: true,
      effects: [{ type: 'impulse', direction: 'down', strength: 48, mode: 'set' }],
      feedback: { fovKick: 10, sfx: 'dive' },
    },
    {
      on: 'land',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'self', radius: 13, force: 18, upward: 9, damage: 40, spin: 6 },
        { type: 'status_effect', target: 'area', status: 'stun', duration: 1.5 },
      ],
      feedback: { shake: 0.85, hitStop: 0.09, fovKick: -6, vfx: { id: 'shockwave', at: 'self', color: '#ffd84a', scale: 13 }, sfx: 'slam' },
    },
  ],
  endOn: ['land'],
  maxDuration: 5,
};
