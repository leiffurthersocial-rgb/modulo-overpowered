import type { PowerInput } from '../../../powers/schema';

/** Hold to grow a lance of ice, release to throw it: it skewers everything on the line. */
export default {
  id: 'ice_lance',
  name: 'Ice Lance',
  description: 'Hold to grow a lance of ice, then throw it. It flies straight through up to 8 targets and freezes every one of them solid.',
  category: 'frost',
  order: 4,
  input: 'hold_charge',
  energyCost: 20,
  charge: { time: 1, min: 0, delay: 0.15 },
  cooldown: 2.6,
  castTime: 0.06,
  recovery: 0.15,
  stages: [
    { on: 'charge_start', feedback: { anim: 'cast_enter', sfx: 'frost_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 60, chargeScale: 1.2, radius: 0.3, radiusChargeScale: 2.2, lifetime: 1.6, pierce: 8, shape: 'shard' }],
      feedback: { anim: 'throw', shake: 0.14, fovKick: -2, vfx: { id: 'ice_muzzle', at: 'hand', scale: 1.4 }, sfx: 'frost_cast', rumble: { strong: 0.2, weak: 0.4, duration: 0.1 } },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', single: true, radius: 2, falloff: 'none', force: 4, upward: 1, spin: 0, damage: 24, damageChargeScale: 2.2, applies: { status: 'chilled', magnitude: 1, duration: 4 } }],
      feedback: { shake: 0.2, hitStop: 0.035, vfx: { id: 'ice_burst', at: 'impact', scale: 0.9 }, decal: { id: 'frost', at: 'impact', radius: 1.4 }, sfx: 'frost_impact', chargeGrow: 0.6 },
    },
  ],
  maxDuration: 2.2,
  presentation: { icon: 'ice_shard', anim: 'charge', stats: { damage: '24–53 per target', pierces: '8 targets' } },
} satisfies PowerInput;
