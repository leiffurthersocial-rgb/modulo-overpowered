import type { PowerInput } from '../../../powers/schema';

/**
 * Aim and release: open a black hole on the ground that drags everything in,
 * then implodes and throws it all back out.
 */
export default {
  id: 'singularity',
  name: 'Vortex',
  description: 'Open a black hole where you aim. It drags everything nearby into its core for two seconds, then implodes and hurls it all outward.',
  category: 'telekinesis',
  order: 2,
  input: 'aim_release',
  energyCost: 26,
  cooldown: 6,
  recovery: 0.3,
  aim: { range: 32, radius: 7, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        {
          type: 'zone',
          origin: 'target',
          radius: 7,
          duration: 2,
          tickInterval: 0.1,
          force: -1.6,
          upward: 0.9,
          swirl: 6,
          swirlRadius: 0.3,
          damage: 1,
          style: 'gravity_well',
        },
      ],
      feedback: { anim: 'cast', shake: 0.15, fovKick: -2, sfx: 'singularity', rumble: { strong: 0.2, weak: 0.4, duration: 0.4 } },
    },
    {
      on: 'activate',
      delay: 2,
      effects: [
        {
          type: 'area_effect',
          origin: 'target',
          radius: 7,
          force: 24,
          upward: 9,
          damage: 32,
          spin: 8,
          applies: { status: 'staggered', duration: 1.2 },
        },
      ],
      feedback: {
        shake: 0.7,
        hitStop: 0.08,
        blur: 0.35,
        vfx: { id: 'implosion', at: 'target', scale: 1.2 },
        decal: { id: 'dent', at: 'target', radius: 3.5 },
        light: { at: 'target', intensity: 120, radius: 18, duration: 0.4 },
        flash: 0.25,
        sfx: 'implosion',
        rumble: { strong: 1, weak: 0.7, duration: 0.4 },
      },
    },
  ],
  maxDuration: 3,
  presentation: { icon: 'singularity', anim: 'cast', stats: { damage: '32 burst', pull: '2 s, 8 m' } },
} satisfies PowerInput;
