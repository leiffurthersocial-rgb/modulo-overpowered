import type { PowerInput } from '../../../powers/schema';

/** Tap: a short dash that shocks everything you pass through. */
export default {
  id: 'static_dash',
  name: 'Static Dash',
  description: 'Dash a short distance as a bolt, shocking everything you pass through.',
  category: 'lightning',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 0.9,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 40, mode: 'set', sustain: 0.26, gravity: false, contactRadius: 1.4 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.35 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.3 },
      ],
      feedback: { anim: 'dash', shake: 0.12, fovKick: 12, blur: 0.5, vfx: { id: 'dash_burst', at: 'self' }, sfx: 'lightning_dash' },
    },
    {
      on: 'contact',
      effects: [
        {
          type: 'area_effect',
          origin: 'contact',
          radius: 2,
          force: 12,
          upward: 4,
          spin: 6,
          damage: 16,
          applies: { status: 'shocked', duration: 1.2 },
        },
      ],
      feedback: { shake: 0.25, hitStop: 0.03, vfx: { id: 'spark_burst', at: 'contact' }, sfx: 'lightning_impact' },
    },
    { on: 'contact', once: true, effects: [{ type: 'time_scale', scale: 0.35, duration: 0.3 }] },
  ],
  maxDuration: 1,
  presentation: { icon: 'static_dash', anim: 'none', trail: { shape: 'spark', radius: 0.35 }, stats: { damage: '16 per target' } },
} satisfies PowerInput;
