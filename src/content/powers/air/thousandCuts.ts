import type { PowerInput } from '../../../powers/schema';

const flurry = (delay: number) => ({
  on: 'activate' as const,
  delay,
  feedback: { shake: 0.05, vfx: { id: 'wind_cut' as const, at: 'target' as const, scale: 3 }, sfx: 'swing' as const },
});

/**
 * Aim and release: a dome of invisible blades opens on a spot. Everything inside is shredded
 * and held half off the ground by the cuts, a beat of silence, then one great cross-cut
 * throws the lot. The big brother of the Cleave basic attack.
 */
export default {
  id: 'thousand_cuts',
  name: 'Thousand Cuts',
  description: 'Open a storm of invisible blades on a spot. Everything inside is shredded in mid-air, then one final cut throws it all outward.',
  category: 'air',
  order: 3,
  input: 'aim_release',
  energyCost: 26,
  cooldown: 5,
  recovery: 0.3,
  aim: { range: 30, radius: 5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 5, duration: 1.2, tickInterval: 0.12, force: -0.6, upward: 1.9, damage: 2.5, applies: { status: 'staggered', duration: 0.4 }, style: 'none' }],
      feedback: { anim: 'cast', shake: 0.12, vfx: { id: 'wind_cut', at: 'target', scale: 3 }, sfx: 'swing' },
    },
    ...[0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84, 0.96, 1.08].map(flurry),
    {
      on: 'activate',
      delay: 1.4,
      effects: [{ type: 'area_effect', origin: 'target', radius: 6, force: 24, upward: 9, damage: 30, spin: 10, stun: 0.6, applies: { status: 'staggered', duration: 1.2 } }],
      feedback: { shake: 0.6, hitStop: 0.12, flash: 0.12, vfx: { id: 'wind_cut', at: 'target', scale: 5.5 }, sfx: 'slam', rumble: { strong: 0.8, weak: 0.5, duration: 0.25 } },
    },
  ],
  maxDuration: 1.7,
  presentation: { icon: 'thousand_cuts', anim: 'cast', stats: { damage: '25 + 30', radius: '5 m' } },
} satisfies PowerInput;
