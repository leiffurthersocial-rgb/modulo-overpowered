import type { PowerInput } from '../../../powers/schema';

const strike = (delay: number) => ({
  on: 'activate' as const,
  delay,
  effects: [{ type: 'area_effect' as const, origin: 'self' as const, radius: 9, force: 12, upward: 8, damage: 22, applies: { status: 'shocked' as const, magnitude: 1, duration: 1.5 } }],
  feedback: { shake: 0.45, hitStop: 0.05, flash: 0.35, sfx: 'thunder' as const, vfx: { id: 'lightning_strike' as const, at: 'self' as const, scale: 2 }, light: { at: 'self' as const, intensity: 80, radius: 26, duration: 0.2 } },
});

/**
 * Ultimate: the sky turns to night and a storm follows you for 6 s. Arcs crawl over the ground
 * around you, shocking everything near, and every 1.2 s the sky strikes you, a living
 * lightning rod, blasting everything close.
 */
export default {
  id: 'judgment',
  name: 'Judgment',
  description: 'Call a storm that follows you for 6 s: arcs shock everything near you, and every 1.2 s lightning strikes you and blasts the area.',
  category: 'lightning',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.35,
  stages: [
    { on: 'windup', feedback: { anim: 'cast_enter', sfx: 'lightning_charge', vfx: { id: 'spark_burst', at: 'self', scale: 1.5 } } },
    {
      on: 'activate',
      effects: [
        { type: 'zone', origin: 'self', radius: 14, duration: 6, tickInterval: 0.4, damage: 5, applies: { status: 'shocked', magnitude: 1, duration: 0.8 }, style: 'storm', follow: true },
        { type: 'status_effect', target: 'self', status: 'haste', duration: 6 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 6 },
      ],
      feedback: { grade: { tint: '#7d94ff', dark: 0.7, desat: 0.5, duration: 6, fadeIn: 0.4, fadeOut: 1.2 }, sfx: 'thunder', shake: 0.3 },
    },
    strike(0.4),
    strike(1.6),
    strike(2.8),
    strike(4),
    strike(5.2),
  ],
  maxDuration: 6.2,
  presentation: { icon: 'cat_lightning', anim: 'none', stats: { duration: '6 s storm', damage: '22 per strike' } },
} satisfies PowerInput;
