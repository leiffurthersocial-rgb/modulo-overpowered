import type { PowerInput } from '../../../powers/schema';

/** Charge, then release: everything around you loses its weight and floats up. */
export default {
  id: 'uplift',
  name: 'Uplift',
  description: 'Charge, then switch off gravity around you. Props and dummies float up helplessly and fly much further when hit.',
  category: 'gravity',
  order: 2,
  input: 'hold_charge',
  energyCost: 20,
  cooldown: 5,
  recovery: 0.3,
  charge: { time: 0.9, min: 0.2 },
  stages: [
    { on: 'charge_start', feedback: { vfx: { id: 'charge', at: 'hand', scale: 0.8 }, sfx: 'gravity_windup' } },
    {
      on: 'activate',
      effects: [
        {
          type: 'area_effect',
          origin: 'self',
          radius: 7,
          radiusChargeScale: 1.5,
          force: 1.5,
          upward: 7,
          chargeScale: 1.3,
          falloff: 'none',
          spin: 2,
          damage: 6,
          applies: { status: 'weightless', magnitude: 1, duration: 4 },
        },
      ],
      feedback: {
        anim: 'shove',
        shake: 0.3,
        fovKick: 4,
        vfx: { id: 'gravity_pulse', at: 'self', scale: 1.3 },
        light: { at: 'self', intensity: 50, radius: 12, duration: 0.4 },
        sfx: 'uplift',
        rumble: { strong: 0.3, weak: 0.5, duration: 0.25 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'uplift', anim: 'charge', stats: { radius: '7–10 m', status: 'Weightless 4 s' } },
} satisfies PowerInput;
