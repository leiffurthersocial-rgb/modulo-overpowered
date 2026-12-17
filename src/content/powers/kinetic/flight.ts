import type { PowerInput } from '../../../powers/schema';

/**
 * Movement: true flight. Tap to take off, tap again (or touch the ground) to land.
 * Look where you want to go; Jump climbs, Ctrl/Z drops, Sprint boosts (drains energy).
 */
export default {
  id: 'flight',
  name: 'Flight',
  description: 'Take off and fly where you look. Sprint to boost at jet speed. Tap again or touch down on the ground to land.',
  category: 'kinetic',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0.35,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'movement_mode', mode: 'toggle', speed: 18, boostSpeed: 48, verticalSpeed: 13, accel: 4.5, boostDrain: 10 }],
      feedback: { shake: 0.12, fovKick: 5 },
    },
  ],
  presentation: { icon: 'kinetic_vault', anim: 'none', stats: { speed: '18 m/s, 48 boosted' } },
} satisfies PowerInput;
