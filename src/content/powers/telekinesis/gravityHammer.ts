import type { PowerInput } from '../../../powers/schema';

/** Lift everything at the crosshair, then hammer it into the ground. */
export default {
  id: 'gravity_hammer',
  name: 'Gravity Hammer',
  description: 'Rip everything at the crosshair into the air, then slam it back down into the street.',
  category: 'telekinesis',
  order: 6,
  input: 'aim_release',
  energyCost: 26,
  cooldown: 5,
  recovery: 0.25,
  aim: { range: 30, radius: 4.5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'target', radius: 4.5, force: -2, upward: 13, damage: 6, falloff: 'none', applies: { status: 'weightless', magnitude: 1, duration: 0.7 } }],
      feedback: { anim: 'cast', shake: 0.2, vfx: { id: 'gravity_pulse', at: 'target', scale: 4.5 }, sfx: 'uplift' },
    },
    {
      on: 'activate',
      delay: 0.75,
      effects: [{ type: 'area_effect', origin: 'target', radius: 6, force: 4, upward: -30, damage: 32, falloff: 'none', applies: { status: 'staggered', duration: 1.5 } }],
      feedback: { shake: 0.7, hitStop: 0.1, vfx: { id: 'gravity_crush', at: 'target', scale: 5 }, decal: { id: 'crack', at: 'target', radius: 4, life: 6 }, sfx: 'crush', rumble: { strong: 1, weak: 0.6, duration: 0.3 } },
    },
  ],
  maxDuration: 1.2,
  presentation: { icon: 'crush', anim: 'cast', stats: { damage: '6 + 32', radius: '6 m' } },
} satisfies PowerInput;
