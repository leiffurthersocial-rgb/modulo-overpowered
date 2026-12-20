import type { PowerInput } from '../../../powers/schema';

const swirl = (delay: number) => ({ on: 'activate' as const, delay, feedback: { vfx: { id: 'water_splash' as const, at: 'target' as const, scale: 1.8 } } });

/** Aim and release: a whirlpool drags everything near it into the middle and holds it there. */
export default {
  id: 'whirlpool',
  name: 'Whirlpool',
  description: 'Open a whirlpool that drags everything into its centre, soaked. Then hit the pile with lightning.',
  category: 'water',
  order: 3,
  input: 'aim_release',
  energyCost: 24,
  cooldown: 6,
  recovery: 0.3,
  aim: { range: 28, radius: 6, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 7, duration: 3.5, tickInterval: 0.25, force: -6, damage: 2, applies: { status: 'wet', magnitude: 1, duration: 4 }, style: 'none' }],
      feedback: { anim: 'cast', vfx: { id: 'water_splash', at: 'target', scale: 2.5 }, sfx: 'frost_nova' },
    },
    swirl(0.7),
    swirl(1.4),
    swirl(2.1),
    swirl(2.8),
  ],
  maxDuration: 3.5,
  presentation: { icon: 'singularity', anim: 'cast', stats: { damage: '8/s + wet', duration: '3.5 s' } },
} satisfies PowerInput;
