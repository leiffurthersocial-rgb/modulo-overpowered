import type { PowerInput } from '../../../powers/schema';

/** Aim at the ground and release: a burning meteor drops onto the spot and leaves it on fire. */
export default {
  id: 'meteor',
  name: 'Meteor',
  description: 'Mark a spot: a meteor plunges onto it a moment later. Huge blast, and the ground keeps burning.',
  category: 'fire',
  order: 4,
  input: 'aim_release',
  energyCost: 34,
  cooldown: 6,
  recovery: 0.35,
  aim: { range: 34, radius: 6, shape: 'circle' },
  stages: [
    { on: 'activate', feedback: { anim: 'cast', vfx: { id: 'fire_ring', at: 'target', scale: 5 }, sfx: 'fire_charge', fovKick: -2 } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', launch: 'sky', skyHeight: 30, speed: 34, radius: 1.1, gravity: 0, lifetime: 3, shape: 'fireball' }],
    },
    {
      on: 'impact',
      effects: [
        {
          type: 'area_effect',
          origin: 'impact',
          radius: 6,
          force: 20,
          upward: 10,
          spin: 6,
          damage: 60,
          stun: 0.8,
          applies: { status: 'burning', magnitude: 1, duration: 5 },
        },
        {
          type: 'zone',
          origin: 'impact',
          radius: 4,
          duration: 4.5,
          tickInterval: 0.5,
          damage: 4,
          applies: { status: 'burning', magnitude: 0.4, duration: 2 },
          style: 'fire_ground',
        },
      ],
      feedback: {
        shake: 0.85,
        hitStop: 0.09,
        flash: 0.22,
        blur: 0.3,
        vfx: { id: 'fire_burst', at: 'impact', scale: 2.3 },
        decal: { id: 'scorch', at: 'impact', radius: 5 },
        light: { at: 'impact', intensity: 220, radius: 26, duration: 0.5 },
        sfx: 'explosion',
        rumble: { strong: 1, weak: 0.7, duration: 0.4 },
      },
    },
  ],
  maxDuration: 3,
  presentation: { icon: 'meteor', anim: 'cast', stats: { damage: '60 + burning ground', radius: '6 m' } },
} satisfies PowerInput;
