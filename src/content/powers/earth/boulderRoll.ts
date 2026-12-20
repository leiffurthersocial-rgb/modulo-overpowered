import type { PowerInput } from '../../../powers/schema';

/** Dash: curl into a boulder and bowl through whatever is in the way. */
export default {
  id: 'boulder_roll',
  name: 'Boulder Roll',
  description: 'Roll forward as a boulder, bowling over everything in your path.',
  category: 'earth',
  role: 'dash',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.1,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: 'move', strength: 32, mode: 'set', sustain: 0.32, gravity: true, contactRadius: 1.7 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.3 },
      ],
      feedback: { anim: 'slide_start', shake: 0.15, fovKick: 8, vfx: { id: 'earth_burst', at: 'self', scale: 0.5 }, sfx: 'leap' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.2, force: 18, upward: 6, spin: 8, damage: 14, pushFrom: 'caster', applies: { status: 'staggered', duration: 1.2 } }],
      feedback: { shake: 0.3, hitStop: 0.05, vfx: { id: 'earth_burst', at: 'contact', scale: 0.7 }, sfx: 'impact_heavy' },
    },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'kinetic_vault', anim: 'none', trail: { shape: 'force', radius: 0.5 }, stats: { damage: '14 + stagger' } },
} satisfies PowerInput;
