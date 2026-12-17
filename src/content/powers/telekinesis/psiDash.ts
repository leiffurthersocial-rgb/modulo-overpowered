import type { PowerInput } from '../../../powers/schema';

/** Dash: throw yourself where you look (up included), shoving everything you pass aside. */
export default {
  id: 'psi_dash',
  name: 'Psi Dash',
  description: 'Hurl yourself telekinetically wherever you are looking, even straight up a building. Anything in the way is thrown aside.',
  category: 'telekinesis',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'aim', strength: 34, mode: 'set', sustain: 0.24, gravity: false, contactRadius: 1.6 },
        { type: 'status_effect', target: 'self', status: 'afterimage', duration: 0.35 },
      ],
      feedback: { anim: 'dash', shake: 0.12, fovKick: 12, blur: 0.45, vfx: { id: 'gravity_pulse', at: 'self', scale: 0.45 }, sfx: 'zero_g' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.2, force: 18, upward: 6, spin: 6, damage: 10, pushFrom: 'caster', applies: { status: 'weightless', magnitude: 1, duration: 1.5 } }],
      feedback: { shake: 0.25, hitStop: 0.04, vfx: { id: 'impact_ripple', at: 'contact', scale: 0.8 }, sfx: 'impact_heavy' },
    },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'gravity_lash', anim: 'none', stats: { damage: '10 + weightless' } },
} satisfies PowerInput;
