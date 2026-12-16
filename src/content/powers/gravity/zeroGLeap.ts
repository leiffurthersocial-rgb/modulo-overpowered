import type { PowerInput } from '../../../powers/schema';

/** Movement: a long, floaty low-gravity leap. Not flight: you always come back down. */
export default {
  id: 'zero_g_leap',
  name: 'Zero-G Leap',
  description: 'Drop your own weight and leap. You hang in the air and glide a long way before gravity takes you back.',
  category: 'gravity',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.6,
  castTime: 0.06,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 0.7, 1], strength: 12, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'weightless', duration: 1.4 },
        { type: 'area_effect', origin: 'self', radius: 3.5, force: 2, upward: 5, damage: 0, spin: 2, applies: { status: 'weightless', magnitude: 1, duration: 1.5 } },
      ],
      feedback: {
        anim: 'leap',
        shake: 0.15,
        fovKick: 6,
        vfx: { id: 'gravity_pulse', at: 'self', scale: 0.5 },
        sfx: 'zero_g',
        rumble: { strong: 0.2, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  presentation: { icon: 'zero_g', anim: 'none', stats: { airtime: 'long', status: 'Floats nearby props' } },
} satisfies PowerInput;
