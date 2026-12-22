import type { PowerInput } from '../../../powers/schema';

/** Movement: a geyser bursts under you and throws you up, soaking everything around. */
export default {
  id: 'geyser_jump',
  name: 'Geyser Jump',
  description: 'Ride a geyser into the air. It keeps blowing for 3 s and throws up whatever walks into it.',
  category: 'water',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 13,
  cooldown: 1.6,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.4], strength: 23, mode: 'set' },
        { type: 'area_effect', origin: 'self', radius: 3.5, force: 6, upward: 9, damage: 4, applies: { status: 'wet', magnitude: 1, duration: 6 } },
        { type: 'zone', origin: 'self', radius: 1.8, duration: 3, tickInterval: 0.2, upward: 7, damage: 1, applies: { status: 'wet', magnitude: 1, duration: 6 }, style: 'geyser' },
      ],
      feedback: { anim: 'leap', shake: 0.2, fovKick: 6, vfx: { id: 'water_splash', at: 'self', scale: 1.6 }, sfx: 'geyser' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'drop', anim: 'none', stats: { geyser: '3 s' } },
} satisfies PowerInput;
