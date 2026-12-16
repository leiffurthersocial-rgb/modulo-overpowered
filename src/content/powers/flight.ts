import type { z } from 'zod';
import type { PowerDefSchema } from '../../powers/schema';

/** Movement mode: toggle flight. Shift/L3 boosts (drains energy); FOV + wind lines scale with speed. */
export const flight: z.input<typeof PowerDefSchema> = {
  id: 'flight',
  name: 'Flight',
  description: 'Toggle flight. Hold sprint to boost, jump/descend to change altitude.',
  kind: 'movement',
  color: '#34e0ff',
  icon: 'flight',
  energyCost: 0,
  cooldown: 0.3,
  activation: { mode: 'toggle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'movement_mode', mode: 'flight', speed: 16, boostSpeed: 46, verticalSpeed: 12, accel: 4.5, boostDrain: 10 },
        { type: 'impulse', direction: 'up', strength: 7, mode: 'add' },
      ],
      feedback: { shake: 0.15, fovKick: 6, vfx: { id: 'dust', at: 'self', scale: 1.2 }, sfx: 'whoosh' },
    },
    {
      on: 'end',
      effects: [{ type: 'movement_mode', mode: 'ground' }],
      feedback: { sfx: 'whoosh_down' },
    },
  ],
  maxDuration: 100000,
};
