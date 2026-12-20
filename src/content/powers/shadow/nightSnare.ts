import type { PowerInput } from '../../../powers/schema';

const grasp = (delay: number) => ({
  on: 'activate' as const,
  delay,
  feedback: { vfx: { id: 'shadow_burst' as const, at: 'target' as const, scale: 1.6 } },
});

/**
 * Aim and release: hands of darkness rise from a pool and hold everyone standing in it in
 * place, filling them with dread. Nothing is pulled: they are pinned where they stand, ready
 * for a Reaper Wave or Umbral Step through the pack.
 */
export default {
  id: 'night_snare',
  name: 'Night Snare',
  description: 'Open a pool of darkness. Everyone standing in it is held in place and filled with dread for 3 s.',
  category: 'shadow',
  order: 2,
  input: 'aim_release',
  energyCost: 22,
  cooldown: 6,
  recovery: 0.3,
  aim: { range: 28, radius: 5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'target', radius: 5, force: 0, upward: 0, damage: 8, applies: { status: 'dread', magnitude: 1, duration: 4 } },
        { type: 'zone', origin: 'target', radius: 5, duration: 3, tickInterval: 0.25, force: 0, damage: 2, applies: { status: 'rooted', duration: 0.5 }, style: 'none' },
      ],
      feedback: { anim: 'cast', shake: 0.2, vfx: { id: 'shadow_burst', at: 'target', scale: 2.4 }, decal: { id: 'char', at: 'target', radius: 5, life: 4 }, sfx: 'singularity' },
    },
    grasp(0.75),
    grasp(1.5),
    grasp(2.25),
  ],
  maxDuration: 3,
  presentation: { icon: 'night_snare', anim: 'cast', stats: { damage: '8 + 8/s', duration: '3 s held' } },
} satisfies PowerInput;
