import type { z } from 'zod';
import type { PowerDefSchema } from '../../powers/schema';

/** Short burst in the move direction with afterimages; hitting something triggers slow-mo. */
export const speedDash: z.input<typeof PowerDefSchema> = {
  id: 'speed_dash',
  name: 'Super Speed Dash',
  description: 'Burst forward leaving afterimages. Hitting something slows time for a beat.',
  kind: 'active',
  color: '#c56bff',
  icon: 'dash',
  energyCost: 14,
  cooldown: 0.8,
  activation: { mode: 'press' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 44, mode: 'set', sustain: 0.22, gravity: false, contactRadius: 1.3 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.4 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.3 },
      ],
      feedback: { shake: 0.12, fovKick: 14, vfx: { id: 'dash_burst', at: 'self', color: '#c56bff' }, sfx: 'dash' },
    },
    {
      on: 'contact',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'contact', radius: 2.6, force: 22, upward: 5, damage: 30, spin: 8 },
        { type: 'time_scale', scale: 0.2, duration: 0.5 },
      ],
      feedback: { shake: 0.5, hitStop: 0.06, vfx: { id: 'burst', at: 'contact', color: '#d9a1ff', scale: 1.1 }, sfx: 'hit' },
    },
  ],
  maxDuration: 1,
};
