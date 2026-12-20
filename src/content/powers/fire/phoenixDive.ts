import type { PowerInput } from '../../../powers/schema';

/** Leap wreathed in fire, hang at the top, then dive and detonate, leaving the ground burning. */
export default {
  id: 'phoenix_dive',
  name: 'Phoenix Dive',
  description: 'Burst into the air, then dive like a comet: the landing explodes and sets the ground alight.',
  category: 'fire',
  order: 5,
  input: 'tap',
  energyCost: 28,
  cooldown: 5,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.45], strength: 17, mode: 'set' },
        { type: 'status_effect', target: 'self', status: 'slamming', duration: 4 },
      ],
      feedback: { anim: 'leap', shake: 0.2, vfx: { id: 'fire_burst', at: 'self', scale: 0.8 }, sfx: 'fire_cast' },
    },
    {
      on: 'apex',
      once: true,
      effects: [{ type: 'impulse', direction: [0, -0.8, 0.6], strength: 52, mode: 'set' }],
      feedback: { fovKick: 12, blur: 0.4, sfx: 'dive' },
    },
    {
      on: 'land',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'self', radius: 8, force: 15, upward: 8, damage: 34, spin: 5, applies: { status: 'burning', magnitude: 1, duration: 4 } },
        { type: 'zone', origin: 'self', radius: 5, duration: 4, tickInterval: 0.5, damage: 4, applies: { status: 'burning', duration: 2 }, style: 'fire_ground' },
      ],
      feedback: {
        anim: 'land_heavy',
        shake: 0.8,
        hitStop: 0.08,
        vfx: { id: 'fire_burst', at: 'self', scale: 2.6 },
        decal: { id: 'scorch', at: 'self', radius: 4.5, life: 10 },
        light: { at: 'self', intensity: 80, radius: 14, duration: 0.5 },
        flash: 0.15,
        sfx: 'slam',
        rumble: { strong: 1, weak: 0.7, duration: 0.35 },
      },
    },
  ],
  endOn: ['land'],
  maxDuration: 5,
  presentation: { icon: 'flare_jump', anim: 'none', trail: { shape: 'fireball', radius: 0.45 }, stats: { damage: '34 + burning ground', radius: '8 m' } },
} satisfies PowerInput;
