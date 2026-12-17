import type { PowerInput } from '../../../powers/schema';

/** Tap: yank everything in a cone toward you (sets up Grab & Throw and melee). */
export default {
  id: 'force_pull',
  name: 'Force Pull',
  description: 'Yank everything in front of you toward your hands. Pull a target in, then grab it, punch it or throw it back.',
  category: 'kinetic',
  order: 5,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.6,
  castTime: 0.1,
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
          coneDeg: 50,
          radius: 22,
          force: -15,
          upward: 3.5,
          falloff: 'none',
          pushFrom: 'caster',
          spin: 1.5,
          damage: 4,
          applies: { status: 'staggered', duration: 0.9 },
        },
      ],
      feedback: {
        anim: 'shove',
        shake: 0.2,
        fovKick: 2,
        vfx: { id: 'impact_ripple', at: 'hand', scale: 1.2 },
        sfx: 'force_push',
        rumble: { strong: 0.4, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'force_pull', anim: 'push', stats: { range: '22 m', damage: '4 + stagger' } },
} satisfies PowerInput;
