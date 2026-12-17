import type { PowerInput } from '../../../powers/schema';

/** Aim and release: multiply gravity on a spot and slam everything there into the ground. */
export default {
  id: 'crush',
  name: 'Crush',
  description: 'Multiply gravity on a spot: everything there is slammed into the ground. Floating targets fall from height and take the full hit.',
  category: 'telekinesis',
  order: 3,
  input: 'aim_release',
  energyCost: 18,
  cooldown: 2.5,
  recovery: 0.25,
  aim: { range: 28, radius: 4.5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        {
          type: 'area_effect',
          origin: 'target',
          radius: 4.5,
          force: 3,
          upward: -34,
          falloff: 'none',
          spin: 3,
          damage: 30,
          applies: { status: 'staggered', duration: 1 },
        },
      ],
      feedback: {
        anim: 'stomp',
        shake: 0.55,
        hitStop: 0.07,
        fovKick: -3,
        vfx: { id: 'gravity_crush', at: 'target' },
        decal: { id: 'dent', at: 'target', radius: 3.2 },
        flash: 0.12,
        sfx: 'crush',
        rumble: { strong: 0.9, weak: 0.4, duration: 0.25 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'crush', anim: 'cast', stats: { damage: '30', radius: '4.5 m' } },
} satisfies PowerInput;
