import type { PowerInput } from '../../../powers/schema';

const grasp = (delay: number) => ({
  on: 'activate' as const,
  delay,
  feedback: { vfx: { id: 'shadow_claws' as const, at: 'target' as const, scale: 2.4 } },
});

/**
 * Aim and release: hands of darkness rise from a pool and drag everyone in it to the middle,
 * filling them with dread: one tight pack, ready for a Reaper Wave. (Stone Prison is the
 * hard root; this one gathers.)
 */
export default {
  id: 'night_snare',
  name: 'Night Snare',
  description: 'Open a pool of darkness. Claws drag everyone in it to the centre and fill them with dread. Follow with Reaper Wave to hurl the whole pack.',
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
        { type: 'zone', origin: 'target', radius: 5, duration: 3, tickInterval: 0.2, force: -3.2, damage: 2, applies: { status: 'staggered', duration: 0.4 }, style: 'shadow_claws' },
      ],
      feedback: { anim: 'cast', shake: 0.2, vfx: { id: 'shadow_burst', at: 'target', scale: 2.4 }, decal: { id: 'char', at: 'target', radius: 5, life: 4 }, sfx: 'claws' },
    },
    grasp(0.75),
    grasp(1.5),
    grasp(2.25),
  ],
  maxDuration: 3,
  presentation: { icon: 'night_snare', anim: 'cast', stats: { damage: '8 + 8/s', duration: '3 s pull' } },
} satisfies PowerInput;
