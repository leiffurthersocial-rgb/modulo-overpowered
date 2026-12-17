import type { PowerInput } from '../../../powers/schema';

/** Tap: a gravity tether that rips one target off the ground and hauls it to you, weightless. */
export default {
  id: 'gravity_lash',
  name: 'Gravity Lash',
  description: 'Lash a single target with a gravity tether: it loses its weight and gets hauled toward you. Weightless targets take bonus damage from physical hits.',
  category: 'gravity',
  order: 5,
  input: 'tap',
  energyCost: 14,
  cooldown: 2.2,
  castTime: 0.08,
  recovery: 0.2,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'beam', range: 30, style: 'force', width: 0.1, damage: 12, applies: { status: 'weightless', duration: 2.5 } }],
      feedback: { anim: 'cast', shake: 0.15, vfx: { id: 'gravity_pulse', at: 'hand', scale: 0.5 }, sfx: 'zero_g' },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 1.6, force: -17, upward: 5, falloff: 'none', pushFrom: 'caster', spin: 2 }],
      feedback: { hitStop: 0.04, vfx: { id: 'implosion', at: 'impact', scale: 0.8 }, rumble: { strong: 0.4, weak: 0.4, duration: 0.15 } },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'gravity_lash', anim: 'cast', stats: { damage: '12 + weightless', range: '30 m' } },
} satisfies PowerInput;
