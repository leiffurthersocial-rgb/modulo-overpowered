import type { PowerInput } from '../../../powers/schema';

/** Charge, release: everything around you floats up, hangs for a beat, then flies at the crosshair. */
export default {
  id: 'maelstrom',
  name: 'Maelstrom',
  description: 'Charge, then lift everything around you into the air. A heartbeat later all of it flies at whatever you are aiming at.',
  category: 'telekinesis',
  order: 2,
  input: 'hold_charge',
  energyCost: 28,
  cooldown: 6,
  recovery: 0.2,
  charge: { time: 0.9, min: 0.25 },
  stages: [
    { on: 'charge_start', feedback: { vfx: { id: 'charge', at: 'hand', scale: 0.8 }, sfx: 'gravity_windup' } },
    {
      on: 'activate',
      effects: [
        {
          type: 'area_effect',
          origin: 'self',
          radius: 9,
          radiusChargeScale: 1.4,
          force: 0.6,
          upward: 9,
          falloff: 'none',
          spin: 3,
          damage: 4,
          applies: { status: 'weightless', magnitude: 1, duration: 3.5 },
        },
      ],
      feedback: { anim: 'shove', shake: 0.3, fovKick: 4, vfx: { id: 'impact_ripple', at: 'self', scale: 1.6 }, light: { at: 'self', intensity: 50, radius: 12, duration: 0.4 }, sfx: 'uplift', rumble: { strong: 0.3, weak: 0.5, duration: 0.25 } },
    },
    {
      on: 'activate',
      delay: 0.85,
      effects: [
        {
          type: 'area_effect',
          origin: 'self',
          radius: 15,
          force: 38,
          upward: 2,
          falloff: 'none',
          pushFrom: 'aim',
          requiresStatus: 'weightless',
          spin: 7,
          damage: 18,
          applies: { status: 'staggered', duration: 1 },
        },
      ],
      feedback: { anim: 'throw', shake: 0.45, hitStop: 0.05, fovKick: 7, blur: 0.3, vfx: { id: 'force_wave', at: 'self', scale: 1.2 }, sfx: 'throw', rumble: { strong: 0.7, weak: 0.5, duration: 0.25 } },
    },
  ],
  maxDuration: 1.5,
  presentation: { icon: 'uplift', anim: 'charge', stats: { damage: '18 per object + impacts', radius: '9–13 m lift' } },
} satisfies PowerInput;
