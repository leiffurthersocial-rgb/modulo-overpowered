import type { PowerInput } from '../../../powers/schema';

/** Dash: break the sound barrier for a moment. A shock cone trails you and bowls everything over. */
export default {
  id: 'sonic_dash',
  name: 'Sonic Dash',
  description: 'Break the sound barrier for a split second. You bowl over everything you pass, and the sonic boom catches up with you where you stop.',
  category: 'kinetic',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 44, mode: 'set', sustain: 0.3, gravity: false, contactRadius: 1.8 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.35 },
      ],
      feedback: { anim: 'dash', shake: 0.18, fovKick: 14, blur: 0.55, vfx: { id: 'force_wave', at: 'self', scale: 0.7 }, sfx: 'force_push' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.4, force: 22, upward: 7, spin: 8, damage: 14, applies: { status: 'staggered', duration: 1 } }],
      feedback: { shake: 0.3, hitStop: 0.05, vfx: { id: 'impact_ripple', at: 'contact', scale: 1 }, sfx: 'impact_heavy' },
    },
    { on: 'contact', once: true, effects: [{ type: 'time_scale', scale: 0.4, duration: 0.25 }] },
    {
      on: 'end',
      effects: [{ type: 'area_effect', origin: 'self', radius: 5, force: 15, upward: 5, spin: 6, damage: 10 }],
      feedback: { shake: 0.3, fovKick: -5, vfx: { id: 'shockwave', at: 'self', scale: 5 }, sfx: 'boost' },
    },
  ],
  maxDuration: 0.3,
  presentation: { icon: 'force_push', anim: 'none', trail: { shape: 'force', radius: 0.45 }, stats: { damage: '14 per target + 10 boom' } },
} satisfies PowerInput;
