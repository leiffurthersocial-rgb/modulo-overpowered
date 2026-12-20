import type { PowerInput } from '../../../powers/schema';

const spin = (delay: number) => ({ on: 'activate' as const, delay, feedback: { vfx: { id: 'wind_gust' as const, at: 'target' as const, scale: 2 }, shake: 0.08 } });

/** Aim and release: a tornado touches down and spins everything near it up into the sky. */
export default {
  id: 'tornado',
  name: 'Tornado',
  description: 'Drop a tornado that sucks in everything nearby and spins it up into the sky.',
  category: 'air',
  order: 2,
  input: 'aim_release',
  energyCost: 28,
  cooldown: 8,
  recovery: 0.3,
  aim: { range: 30, radius: 5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 5, duration: 4, tickInterval: 0.25, force: -3.5, upward: 5, damage: 3, applies: { status: 'weightless', magnitude: 1, duration: 0.6 }, style: 'none' }],
      feedback: { anim: 'cast', shake: 0.25, vfx: { id: 'wind_gust', at: 'target', scale: 2.4 }, sfx: 'uplift' },
    },
    spin(0.5),
    spin(1),
    spin(1.5),
    spin(2),
    spin(2.5),
    spin(3),
    spin(3.5),
  ],
  maxDuration: 4,
  presentation: { icon: 'singularity', anim: 'cast', stats: { damage: '12/s', duration: '4 s' } },
} satisfies PowerInput;
