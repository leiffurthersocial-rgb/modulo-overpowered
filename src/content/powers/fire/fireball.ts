import type { PowerInput } from '../../../powers/schema';

/** Tap: a fast, slightly arcing fireball that explodes and sets targets on fire. */
export default {
  id: 'fireball',
  name: 'Fireball',
  description: 'Hurl a fireball that explodes on impact and sets targets ablaze.',
  category: 'fire',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 0.45,
  castTime: 0.08,
  recovery: 0.12,
  stages: [
    { on: 'windup', feedback: { vfx: { id: 'fire_muzzle', at: 'hand', scale: 0.6 }, sfx: 'fire_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 42, radius: 0.3, gravity: -3, lifetime: 2.5, shape: 'fireball' }],
      feedback: { shake: 0.08, fovKick: -1.5, vfx: { id: 'fire_muzzle', at: 'hand' }, sfx: 'fire_cast', rumble: { strong: 0, weak: 0.3, duration: 0.08 } },
    },
    {
      on: 'impact',
      effects: [
        {
          type: 'area_effect',
          origin: 'impact',
          radius: 3,
          force: 7,
          upward: 3,
          damage: 22,
          applies: { status: 'burning', magnitude: 1, duration: 4 },
        },
      ],
      feedback: {
        shake: 0.3,
        hitStop: 0.04,
        vfx: { id: 'fire_burst', at: 'impact', scale: 1.1 },
        decal: { id: 'scorch', at: 'impact', radius: 1.8 },
        light: { at: 'impact', intensity: 40, radius: 9, duration: 0.35 },
        flash: 0.08,
        sfx: 'fire_impact',
        rumble: { strong: 0.4, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  maxDuration: 3,
  presentation: { icon: 'fireball', anim: 'cast', stats: { damage: '22 + burn' } },
} satisfies PowerInput;
