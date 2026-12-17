import type { PowerInput } from '../../../powers/schema';

/**
 * The signature telekinesis move: rip whatever you aim at loose from up to 34 m away,
 * float it at your shoulder, then tap again to fire it like a cannon shell.
 */
export default {
  id: 'launch',
  name: 'Launch',
  description: 'Tear the object you aim at loose from across the street and float it at your shoulder. Tap again to fire it at the crosshair. Cars included.',
  category: 'telekinesis',
  order: 1,
  input: 'tap',
  energyCost: 10,
  cooldown: 0.5,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'grab_throw', range: 34, coneDeg: 28, maxMass: 3000, holdOffset: [1.9, 2.2, 1.1], throwSpeed: 62, pullSpeed: 2.6, carry: 'telekinesis', fallbackProp: 'rubble' }],
    },
    {
      on: 'grab',
      feedback: { anim: 'cast_enter', shake: 0.18, hitStop: 0.03, fovKick: -2, vfx: { id: 'gravity_pulse', at: 'contact', scale: 0.7 }, sfx: 'zero_g', rumble: { strong: 0.2, weak: 0.4, duration: 0.15 } },
    },
    { on: 'throw', feedback: { anim: 'cast', shake: 0.3, fovKick: 6, blur: 0.25, vfx: { id: 'force_wave', at: 'hand', scale: 0.5 }, sfx: 'throw', rumble: { strong: 0.4, weak: 0.3, duration: 0.12 } } },
    {
      on: 'impact',
      once: true,
      effects: [{ type: 'area_effect', origin: 'impact', radius: 4, force: 14, upward: 5, spin: 6, damage: 40, applies: { status: 'staggered', duration: 1 } }],
      feedback: {
        shake: 0.55,
        hitStop: 0.08,
        vfx: { id: 'impact_ripple', at: 'impact', scale: 1.5 },
        decal: { id: 'dent', at: 'impact', radius: 2 },
        light: { at: 'impact', intensity: 40, radius: 10, duration: 0.25 },
        sfx: 'impact_heavy',
        rumble: { strong: 0.8, weak: 0.5, duration: 0.25 },
      },
    },
  ],
  maxDuration: 8,
  presentation: { icon: 'grab', anim: 'cast', stats: { damage: '40 on impact', range: '34 m' } },
} satisfies PowerInput;
