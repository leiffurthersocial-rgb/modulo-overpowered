import type { PowerInput } from '../../../powers/schema';

/**
 * Ultimate: aim at a spot and tear a hole in gravity. For 3 s everything within 16 m, cargo blocks
 * included, is dragged into a grinding ball above it; then the hole collapses and blasts the
 * whole ball outward.
 */
export default {
  id: 'gravity_collapse',
  name: 'Gravity Collapse',
  description: 'Tear a hole in gravity: for 3 s everything within 16 m, cargo blocks included, is crushed into a ball above it, then it collapses and blasts outward.',
  category: 'telekinesis',
  role: 'ultimate',
  order: 1,
  input: 'aim_release',
  energyCost: 0,
  cooldown: 1,
  recovery: 0.3,
  aim: { range: 40, radius: 12, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 16, duration: 3, tickInterval: 0.15, force: -11, upward: 3.2, swirl: 9, swirlRadius: 0.2, damage: 4, applies: { status: 'weightless', magnitude: 1, duration: 0.6 }, style: 'gravity_well' }],
      feedback: { anim: 'cast', shake: 0.5, sfx: 'singularity', vfx: { id: 'implosion', at: 'target', scale: 3 }, grade: { tint: '#8a6cff', dark: 0.55, desat: 0.4, duration: 3.2, fadeIn: 0.3, fadeOut: 0.8 } },
    },
    {
      on: 'activate',
      delay: 3,
      effects: [
        { type: 'time_scale', scale: 0.2, duration: 0.4 },
        { type: 'area_effect', origin: 'target', radius: 14, force: 48, upward: 14, spin: 14, damage: 60, applies: { status: 'staggered', magnitude: 1, duration: 2 } },
      ],
      feedback: { shake: 1, hitStop: 0.15, flash: 0.5, blur: 0.6, sfx: 'explosion', vfx: { id: 'shockwave', at: 'target', scale: 14 }, decal: { id: 'dent', at: 'target', radius: 9, life: 12 }, rumble: { strong: 1, weak: 1, duration: 0.6 } },
    },
  ],
  maxDuration: 3.4,
  presentation: { icon: 'cat_gravity', anim: 'charge', stats: { radius: '16 m', damage: '4/tick + 60' } },
} satisfies PowerInput;
