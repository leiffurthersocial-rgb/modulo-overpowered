import type { PowerInput } from '../../../powers/schema';

/** Charge: draw the light out of the area, then let the dark explode outward. */
export default {
  id: 'eclipse',
  name: 'Eclipse',
  description: 'Hold to pull the light out of the area around you, then release a wave of darkness.',
  category: 'shadow',
  order: 3,
  input: 'hold_charge',
  energyCost: 30,
  charge: { time: 1.2, min: 0.2 },
  cooldown: 7,
  recovery: 0.3,
  stages: [
    { on: 'charge_start', feedback: { anim: 'cast', sfx: 'gravity_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'self', radius: 6, radiusChargeScale: 1.7, force: 12, chargeScale: 1.6, upward: 6, damage: 20, damageChargeScale: 2, applies: { status: 'dread', magnitude: 2, duration: 4 } }],
      feedback: {
        anim: 'stomp',
        shake: 0.6,
        hitStop: 0.08,
        vfx: { id: 'shadow_burst', at: 'self', scale: 4 },
        decal: { id: 'char', at: 'self', radius: 6, life: 8 },
        flash: 0.15,
        sfx: 'implosion',
        rumble: { strong: 0.8, weak: 0.6, duration: 0.3 },
        chargeGrow: 0.8,
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'crush', anim: 'charge', stats: { damage: '20–40 + dread', radius: '6–10 m' } },
} satisfies PowerInput;
