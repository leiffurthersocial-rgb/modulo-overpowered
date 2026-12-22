import type { PowerInput } from '../../../powers/schema';

/** Dash: curl into a boulder and bowl through whatever is in the way. */
export default {
  id: 'boulder_roll',
  name: 'Boulder Roll',
  description: 'Curl up and roll like a boulder: slower than other dashes, but nothing stops you, nothing hurts you, and everything in your path goes flying.',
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
        { type: 'impulse', direction: 'move', strength: 27, mode: 'set', sustain: 0.55, gravity: true, contactRadius: 1.7 },
        { type: 'status_effect', target: 'self', status: 'invulnerable', duration: 0.55 },
      ],
      feedback: { anim: 'roll', animDuration: 0.55, shake: 0.2, fovKick: 8, vfx: { id: 'earth_burst', at: 'self', scale: 0.5 }, sfx: 'boulder_roll' },
    },
    {
      on: 'contact',
      effects: [{ type: 'area_effect', origin: 'contact', radius: 2.2, force: 18, upward: 6, spin: 8, damage: 14, pushFrom: 'caster', applies: { status: 'staggered', duration: 1.2 } }],
      feedback: { shake: 0.3, hitStop: 0.05, vfx: { id: 'earth_burst', at: 'contact', scale: 0.7 }, sfx: 'impact_heavy' },
    },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'boulder_roll', anim: 'none', trail: { shape: 'boulder', radius: 0.7 }, stats: { damage: '14 + stagger' } },
} satisfies PowerInput;
