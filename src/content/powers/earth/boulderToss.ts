import type { PowerInput } from '../../../powers/schema';

/** Hold to rip up a bigger boulder, release to lob it: it lands hard and scatters rock. */
export default {
  id: 'boulder_toss',
  name: 'Boulder Toss',
  description: 'Rip a boulder from the ground and throw it. Hold to grow it into a building-wrecker. Jagged rock bursts up where it lands.',
  category: 'earth',
  order: 1,
  input: 'hold_charge',
  energyCost: 14,
  charge: { time: 1, min: 0, delay: 0.15 },
  cooldown: 0.9,
  castTime: 0.1,
  recovery: 0.15,
  stages: [
    { on: 'charge_start', feedback: { vfx: { id: 'dust', at: 'self' }, sfx: 'force_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 30, chargeScale: 1.1, radius: 0.55, radiusChargeScale: 2.1, gravity: -9, lifetime: 3, shape: 'boulder' }],
      feedback: { anim: 'throw', shake: 0.15, vfx: { id: 'earth_burst', at: 'hand', scale: 0.4 }, sfx: 'throw' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 3, radiusChargeScale: 1.8, force: 12, chargeScale: 1.8, upward: 6, damage: 22, damageChargeScale: 2.2, applies: { status: 'staggered', duration: 1.2 } }],
      feedback: { shake: 0.45, hitStop: 0.07, vfx: { id: 'rock_spikes', at: 'impact', scale: 2 }, decal: { id: 'crack', at: 'impact', radius: 2.4 }, sfx: 'slam', chargeGrow: 1 },
    },
  ],
  maxDuration: 3.2,
  presentation: { icon: 'boulder_roll', anim: 'charge', stats: { damage: '22–48', radius: '3–5 m' } },
} satisfies PowerInput;
