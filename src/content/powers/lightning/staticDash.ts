import type { PowerInput } from '../../../powers/schema';

/**
 * Tap: Flash Step. You become the bolt: vanish, reappear 14 m ahead and everything on the line between
 * is shocked and flung aside. Blink-style instant travel reads faster than any dash can (RESEARCH.md §4).
 */
export default {
  id: 'static_dash',
  name: 'Flash Step',
  description: 'Become lightning: vanish and reappear ahead, shocking and scattering everything on the path.',
  category: 'lightning',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 0.8,
  stages: [
    {
      on: 'activate',
      effects: [
        {
          type: 'teleport',
          direction: 'move',
          distance: 14,
          pathRadius: 1.7,
          exitSpeed: 11,
          force: 11,
          upward: 4,
          width: 0.34,
          damage: 18,
          stun: 0.5,
          applies: { status: 'shocked', duration: 1.4 },
        },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.25 },
      ],
      feedback: {
        anim: 'dash',
        shake: 0.18,
        fovKick: 14,
        blur: 0.55,
        flash: 0.25,
        vfx: { id: 'spark_burst', at: 'self' },
        light: { intensity: 30, radius: 10, duration: 0.18, at: 'self' },
        sfx: 'lightning_dash',
      },
    },
    { on: 'impact', feedback: { vfx: { id: 'dash_burst', at: 'impact' } } },
    { on: 'hit', once: true, effects: [{ type: 'time_scale', scale: 0.35, duration: 0.28 }], feedback: { shake: 0.28, hitStop: 0.05, sfx: 'lightning_impact' } },
  ],
  maxDuration: 0.4,
  presentation: { icon: 'static_dash', anim: 'none', trail: { shape: 'spark', radius: 0.35 }, stats: { damage: '18 per target', range: '14 m' } },
} satisfies PowerInput;
