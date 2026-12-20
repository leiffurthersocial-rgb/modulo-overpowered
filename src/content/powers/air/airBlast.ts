import type { PowerInput } from '../../../powers/schema';

/** Tap: a fist of compressed air. Little damage, enormous knockback. */
export default {
  id: 'air_blast',
  name: 'Air Blast',
  description: 'Fire a fist of compressed air. It barely hurts, but it sends things flying across the street.',
  category: 'air',
  order: 1,
  input: 'tap',
  energyCost: 8,
  cooldown: 0.4,
  castTime: 0.05,
  recovery: 0.1,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 60, radius: 0.3, gravity: 0, lifetime: 1 }],
      feedback: { anim: 'cast', shake: 0.08, fovKick: -1.5, vfx: { id: 'wind_gust', at: 'hand', scale: 0.4 }, sfx: 'force_push' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 2.4, force: 24, upward: 7, damage: 10, spin: 8, pushFrom: 'caster', applies: { status: 'staggered', duration: 0.8 } }],
      feedback: { shake: 0.2, hitStop: 0.05, vfx: { id: 'wind_gust', at: 'impact', scale: 1 }, sfx: 'impact_heavy' },
    },
  ],
  maxDuration: 1.2,
  presentation: { icon: 'force_push', anim: 'cast', trail: { shape: 'force', radius: 0.35 }, stats: { damage: '10', knockback: 'huge' } },
} satisfies PowerInput;
