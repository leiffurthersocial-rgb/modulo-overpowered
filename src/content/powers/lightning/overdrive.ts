import type { PowerInput } from '../../../powers/schema';

/**
 * Overdrive: charge your nerves with lightning. For 5 s you run at twice the speed, wall-run any
 * building and leave an afterimage trail; a static field around you shocks whatever you brush past.
 */
export default {
  id: 'overdrive',
  name: 'Overdrive',
  description: 'Supercharge your body for 5 s: run and wall-run twice as fast while arcs leap from you to everything within 4.5 m.',
  category: 'lightning',
  order: 4,
  input: 'tap',
  energyCost: 26,
  cooldown: 7,
  castTime: 0.15,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'status_effect', target: 'self', status: 'haste', duration: 5 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 5 },
        { type: 'zone', origin: 'self', radius: 4.5, duration: 5, tickInterval: 0.25, follow: true, arcHeight: 1.1, damage: 4, stun: 0.3, applies: { status: 'shocked', duration: 0.8 }, style: 'static_field' },
      ],
      feedback: { anim: 'cast', shake: 0.3, fovKick: 10, flash: 0.12, vfx: { id: 'spark_burst', at: 'self', scale: 2 }, sfx: 'lightning_charge' },
    },
  ],
  maxDuration: 5,
  presentation: { icon: 'overdrive', anim: 'cast', trail: { shape: 'spark', radius: 0.4 }, stats: { duration: '5 s', speed: '×2.1' } },
} satisfies PowerInput;
