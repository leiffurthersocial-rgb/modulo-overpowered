import type { PowerInput } from '../../../powers/schema';

/** Tap for a quick fireball; hold to grow it into a heavy one with a much bigger blast. */
export default {
  id: 'fireball',
  name: 'Fireball',
  description: 'Tap to hurl a fireball. Hold to grow it, then release for a far bigger explosion that leaves the ground burning.',
  category: 'fire',
  order: 1,
  input: 'hold_charge',
  energyCost: 12,
  energyCostCharged: 12,
  charge: { time: 0.9, min: 0, delay: 0.18 },
  cooldown: 0.45,
  castTime: 0.08,
  recovery: 0.12,
  stages: [
    { on: 'charge_start', feedback: { sfx: 'fire_windup' } },
    { on: 'windup', feedback: { vfx: { id: 'fire_muzzle', at: 'hand', scale: 0.6 } } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 42, chargeScale: 1.1, radius: 0.3, radiusChargeScale: 2.4, gravity: -3, lifetime: 2.5, shape: 'fireball' }],
      feedback: { shake: 0.08, fovKick: -1.5, vfx: { id: 'fire_muzzle', at: 'hand' }, sfx: 'fire_cast', rumble: { strong: 0, weak: 0.3, duration: 0.08 } },
    },
    {
      on: 'impact',
      effects: [
        {
          type: 'area_effect',
          origin: 'impact',
          radius: 3,
          radiusChargeScale: 2,
          force: 7,
          chargeScale: 2.2,
          upward: 3,
          damage: 22,
          damageChargeScale: 2.6,
          applies: { status: 'burning', magnitude: 1, duration: 4 },
        },
        { type: 'zone', origin: 'impact', radius: 1.2, radiusChargeScale: 2.6, duration: 1.8, tickInterval: 0.45, damage: 3, applies: { status: 'burning', magnitude: 0.4, duration: 2 }, style: 'fire_ground' },
      ],
      feedback: {
        shake: 0.3,
        chargeGrow: 1,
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
  presentation: { icon: 'fireball', anim: 'cast', stats: { damage: '22-57 + burn' } },
} satisfies PowerInput;
