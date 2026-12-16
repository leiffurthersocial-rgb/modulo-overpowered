import type { PowerInput } from '../../../powers/schema';

/** Tap: a cone of force that sends props and dummies flying. */
export default {
  id: 'force_push',
  name: 'Force Push',
  description: 'Shove a cone of raw force forward, sending props and dummies flying.',
  category: 'kinetic',
  order: 3,
  input: 'tap',
  energyCost: 14,
  cooldown: 1.2,
  castTime: 0.12,
  recovery: 0.2,
  stages: [
    { on: 'windup', feedback: { sfx: 'force_windup' } },
    {
      on: 'activate',
      effects: [
        {
          type: 'area_effect',
          origin: 'hand',
          shape: 'cone',
          coneDeg: 70,
          radius: 10,
          force: 24,
          upward: 6,
          spin: 5,
          damage: 10,
          applies: { status: 'staggered', duration: 0.8 },
        },
      ],
      feedback: {
        shake: 0.3,
        hitStop: 0.04,
        fovKick: -3,
        blur: 0.2,
        vfx: { id: 'force_wave', at: 'hand' },
        sfx: 'force_push',
        rumble: { strong: 0.6, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'force_push', anim: 'push', stats: { damage: '10 + stagger', range: '10 m' } },
} satisfies PowerInput;
