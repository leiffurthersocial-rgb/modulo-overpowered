import type { PowerInput } from '../../../powers/schema';

/**
 * Ultimate: you become the eye of a hurricane. For 6 s a storm wall circles you, sucking
 * everything nearby up into the spin while you drift above it; when it ends, the wall
 * explodes outward and flings everything across the district.
 */
export default {
  id: 'hurricane',
  name: 'Hurricane',
  description: 'Become the eye of a hurricane for 6 s: everything nearby is sucked into the spin and lifted, then the storm explodes outward.',
  category: 'air',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.3,
  stages: [
    { on: 'windup', feedback: { anim: 'cast_enter', sfx: 'zero_g', vfx: { id: 'wind_gust', at: 'self', scale: 2 } } },
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0], strength: 16, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'gliding', duration: 7 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 6 },
        { type: 'zone', origin: 'self', radius: 15, duration: 6, tickInterval: 0.2, force: -5, upward: 4.5, damage: 3, applies: { status: 'staggered', duration: 0.5 }, style: 'none', follow: true },
      ],
      feedback: { anim: 'leap', shake: 0.4, vfx: { id: 'wind_gust', at: 'self', scale: 4 }, grade: { tint: '#cfeee6', dark: 0.45, desat: 0.65, duration: 6, fadeIn: 0.4, fadeOut: 1 } },
    },
    ...[0.6, 1.2, 1.8, 2.4, 3, 3.6, 4.2, 4.8, 5.4].map((delay) => ({ on: 'activate' as const, delay, feedback: { vfx: { id: 'wind_gust' as const, at: 'self' as const, scale: 3.5 }, shake: 0.1 } })),
    {
      on: 'activate',
      delay: 6,
      effects: [{ type: 'area_effect', origin: 'self', radius: 18, force: 45, upward: 12, spin: 12, damage: 45, applies: { status: 'staggered', magnitude: 1, duration: 2 } }],
      feedback: { shake: 0.9, hitStop: 0.12, flash: 0.2, blur: 0.7, sfx: 'force_push', vfx: { id: 'wind_dismantle', at: 'self', scale: 2 }, rumble: { strong: 1, weak: 0.8, duration: 0.5 } },
    },
    { on: 'activate', delay: 6, feedback: { vfx: { id: 'wind_gust', at: 'self', scale: 6 } } },
  ],
  maxDuration: 6.3,
  presentation: { icon: 'cat_air', anim: 'none', stats: { duration: '6 s', damage: '3/tick + 45 blast' } },
} satisfies PowerInput;
