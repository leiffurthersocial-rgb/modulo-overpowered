import type { PowerInput } from '../../../powers/schema';

/** Movement: rise and hang in the air, weightless, so you can rain powers down from above. */
export default {
  id: 'levitate',
  name: 'Levitate',
  description: 'Lift yourself off the ground and hang there for a few seconds. Everything near your takeoff floats up with you.',
  category: 'telekinesis',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 2.5,
  castTime: 0.05,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.12], strength: 9, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'weightless', duration: 2 },
        { type: 'area_effect', origin: 'self', radius: 4, force: 1, upward: 6, damage: 0, spin: 2, applies: { status: 'weightless', magnitude: 1, duration: 2.5 } },
      ],
      feedback: { anim: 'leap', shake: 0.15, fovKick: 4, vfx: { id: 'impact_ripple', at: 'self', scale: 0.9 }, sfx: 'zero_g', rumble: { strong: 0.2, weak: 0.3, duration: 0.15 } },
    },
  ],
  presentation: { icon: 'zero_g', anim: 'none', trail: { shape: 'force', radius: 0.3 }, stats: { airtime: '2 s hover' } },
} satisfies PowerInput;
