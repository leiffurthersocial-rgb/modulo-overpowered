import type { PowerInput } from '../../../powers/schema';

/**
 * Ultimate: you rise into the air and become a second sun. A beat of white-hot silence,
 * then everything within 22 m is blown away and set alight, and the ground burns for 6 s.
 */
export default {
  id: 'supernova',
  name: 'Supernova',
  description: 'Rise and become a second sun, then detonate: everything within 22 m is blasted away and set on fire, and the ground burns.',
  category: 'fire',
  role: 'ultimate',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 1,
  castTime: 0.1,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0], strength: 9, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 2 },
      ],
      feedback: {
        anim: 'leap',
        sfx: 'fire_charge',
        vfx: { id: 'fire_burst', at: 'self', scale: 1.5 },
        light: { at: 'self', intensity: 60, radius: 18, duration: 0.9 },
        grade: { tint: '#ffb070', dark: 0.35, desat: 0.2, duration: 1.6, fadeIn: 0.6, fadeOut: 1 },
      },
    },
    {
      on: 'activate',
      delay: 0.85,
      effects: [
        { type: 'time_scale', scale: 0.25, duration: 0.5 },
        { type: 'area_effect', origin: 'self', radius: 22, force: 44, upward: 20, spin: 10, damage: 70, pushFrom: 'caster', applies: { status: 'burning', magnitude: 2, duration: 6 } },
        { type: 'zone', origin: 'self', radius: 14, duration: 6, tickInterval: 0.5, damage: 6, applies: { status: 'burning', magnitude: 1, duration: 3 }, style: 'fire_ground' },
      ],
      feedback: {
        anim: 'land_heavy',
        shake: 1,
        hitStop: 0.16,
        flash: 0.8,
        blur: 0.8,
        sfx: 'explosion',
        vfx: { id: 'fire_ring', at: 'self', scale: 18 },
        decal: { id: 'scorch', at: 'self', radius: 16, life: 12 },
        light: { at: 'self', intensity: 120, radius: 40, duration: 0.6 },
        rumble: { strong: 1, weak: 1, duration: 0.7 },
      },
    },
    { on: 'activate', delay: 0.9, feedback: { vfx: { id: 'fire_burst', at: 'self', scale: 7 } } },
  ],
  maxDuration: 1.6,
  presentation: { icon: 'cat_fire', anim: 'none', stats: { damage: '70 + burn', radius: '22 m' } },
} satisfies PowerInput;
