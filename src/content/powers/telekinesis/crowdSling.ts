import type { PowerInput } from '../../../powers/schema';

/** Lift everything around you into the air, hold it there, then hurl it all along your aim. */
export default {
  id: 'crowd_sling',
  name: 'Crowd Sling',
  description: 'Lift everything around you off the ground, then fling the whole lot where you aim.',
  category: 'telekinesis',
  order: 7,
  input: 'tap',
  energyCost: 30,
  cooldown: 7,
  castTime: 0.15,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'self', radius: 10, force: 0, upward: 9, damage: 0, falloff: 'none', applies: { status: 'weightless', duration: 1.4 } },
      ],
      feedback: { anim: 'cast', shake: 0.2, vfx: { id: 'gravity_pulse', at: 'self', scale: 10 }, sfx: 'gravity_charge' },
    },
    {
      on: 'activate',
      delay: 1,
      effects: [{ type: 'area_effect', origin: 'self', radius: 12, pushFrom: 'aim', force: 26, upward: 2, damage: 20, falloff: 'none', applies: { status: 'staggered', duration: 1.2 } }],
      feedback: { anim: 'shove', shake: 0.5, hitStop: 0.07, fovKick: 8, vfx: { id: 'force_wave', at: 'self', scale: 2 }, sfx: 'force_push' },
    },
  ],
  maxDuration: 1.5,
  presentation: { icon: 'uplift', anim: 'cast', stats: { damage: '20', radius: '10 m' } },
} satisfies PowerInput;
