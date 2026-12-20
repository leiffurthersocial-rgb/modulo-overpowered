import type { PowerInput } from '../../../powers/schema';

/** Hold to grow a lance of ice, release to throw it: a full charge freezes on contact. */
export default {
  id: 'ice_lance',
  name: 'Ice Lance',
  description: 'Hold to grow a lance of ice, then throw it. A full charge freezes whatever it hits solid.',
  category: 'frost',
  order: 7,
  input: 'hold_charge',
  energyCost: 16,
  charge: { time: 1, min: 0, delay: 0.15 },
  cooldown: 1.6,
  castTime: 0.06,
  recovery: 0.15,
  stages: [
    { on: 'charge_start', feedback: { sfx: 'frost_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 55, chargeScale: 1.2, radius: 0.22, radiusChargeScale: 2, gravity: -2, lifetime: 2, shape: 'shard' }],
      feedback: { anim: 'throw', shake: 0.1, vfx: { id: 'ice_muzzle', at: 'hand' }, sfx: 'frost_cast' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 1.6, radiusChargeScale: 1.6, force: 10, chargeScale: 1.5, upward: 2, damage: 18, damageChargeScale: 2.2, applies: { status: 'chilled', magnitude: 0.8, duration: 4 } }],
      feedback: { shake: 0.25, hitStop: 0.05, vfx: { id: 'ice_burst', at: 'impact' }, decal: { id: 'frost', at: 'impact', radius: 1.6 }, sfx: 'frost_impact', chargeGrow: 1 },
    },
  ],
  maxDuration: 2.2,
  presentation: { icon: 'ice_shard', anim: 'charge', trail: { shape: 'shard', radius: 0.4 }, stats: { damage: '18–40 + freeze' } },
} satisfies PowerInput;
