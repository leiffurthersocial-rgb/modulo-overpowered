import type { PowerInput } from '../../../powers/schema';

/** Dash: surf forward on a rushing wave, soaking and shoving everything you pass. */
export default {
  id: 'riptide',
  name: 'Riptide',
  description: 'Surf forward on a rushing wave. Everything you pass is soaked and washed aside.',
  category: 'water',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 36, mode: 'set', sustain: 0.3, gravity: false, contactRadius: 1.7 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.35 },
      ],
      feedback: { anim: 'slide_start', shake: 0.12, fovKick: 10, blur: 0.35, vfx: { id: 'water_splash', at: 'self', scale: 0.7 }, sfx: 'ice_slide' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.4, force: 14, upward: 4, damage: 8, pushFrom: 'caster', applies: { status: 'wet', magnitude: 1, duration: 6 } }],
      feedback: { shake: 0.2, hitStop: 0.03, vfx: { id: 'water_splash', at: 'contact', scale: 0.8 } },
    },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'ice_slide', anim: 'none', trail: { shape: 'force', radius: 0.5 }, stats: { damage: '8 + wet' } },
} satisfies PowerInput;
