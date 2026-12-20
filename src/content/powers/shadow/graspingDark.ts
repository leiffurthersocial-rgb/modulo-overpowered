import type { PowerInput } from '../../../powers/schema';

const grasp = (delay: number) => ({
  on: 'activate' as const,
  delay,
  feedback: { vfx: { id: 'shadow_burst' as const, at: 'target' as const, scale: 2 }, shake: 0.1 },
});

/** Aim and release: a pool of darkness opens and drags everything near it into the middle. */
export default {
  id: 'grasping_dark',
  name: 'Grasping Dark',
  description: 'Open a pool of darkness. It drags everything nearby into its centre and holds it there.',
  category: 'shadow',
  order: 2,
  input: 'aim_release',
  energyCost: 24,
  cooldown: 6,
  recovery: 0.3,
  aim: { range: 28, radius: 5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 6, duration: 3, tickInterval: 0.3, force: -5, damage: 3, stun: 0.35, applies: { status: 'dread', magnitude: 0.5, duration: 2 }, style: 'none' }],
      feedback: { anim: 'cast', vfx: { id: 'shadow_burst', at: 'target', scale: 2.6 }, decal: { id: 'char', at: 'target', radius: 5, life: 5 }, sfx: 'singularity' },
    },
    grasp(0.8),
    grasp(1.6),
    grasp(2.4),
  ],
  maxDuration: 3,
  presentation: { icon: 'singularity', anim: 'cast', stats: { damage: '3 / tick + dread', duration: '3 s' } },
} satisfies PowerInput;
