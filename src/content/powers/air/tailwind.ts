import type { PowerInput } from '../../../powers/schema';

/** Dash: ride a gust wherever you look, even upward, knocking everything aside. */
export default {
  id: 'tailwind',
  name: 'Tailwind',
  description: 'Ride a gust wherever you look, even straight up. Anything in the way is blown aside.',
  category: 'air',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 10,
  cooldown: 0.7,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'aim', strength: 40, mode: 'set', sustain: 0.22, gravity: false, contactRadius: 1.6 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.3 },
        { type: 'status_effect', target: 'self', status: 'gliding', duration: 2 },
      ],
      feedback: { anim: 'dash', shake: 0.1, fovKick: 14, blur: 0.45, vfx: { id: 'wind_gust', at: 'self', scale: 0.6 }, sfx: 'leap' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.4, force: 20, upward: 7, damage: 8, spin: 6, pushFrom: 'caster', applies: { status: 'staggered', duration: 0.8 } }],
      feedback: { shake: 0.2, hitStop: 0.03, vfx: { id: 'wind_gust', at: 'contact', scale: 0.8 } },
    },
  ],
  maxDuration: 0.7,
  presentation: { icon: 'cat_air', anim: 'none', trail: { shape: 'force', radius: 0.4 }, stats: { damage: '8' } },
} satisfies PowerInput;
