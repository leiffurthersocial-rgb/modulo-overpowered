import type { PowerInput } from '../../../powers/schema';

/** Rip the air out of the area: everything around you is sucked straight at you. */
export default {
  id: 'vacuum',
  name: 'Vacuum',
  description: 'Tear the air out of the area. Everything within 13 m is sucked straight toward you.',
  category: 'air',
  order: 3,
  input: 'tap',
  energyCost: 20,
  cooldown: 5,
  castTime: 0.12,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'self', radius: 13, force: -17, upward: 3, damage: 6, falloff: 'none', pushFrom: 'caster', applies: { status: 'staggered', duration: 1 } }],
      feedback: { anim: 'cast', shake: 0.35, hitStop: 0.05, fovKick: 6, vfx: { id: 'wind_gust', at: 'self', scale: 3 }, sfx: 'implosion' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'force_pull', anim: 'cast', stats: { damage: '6', radius: '13 m' } },
} satisfies PowerInput;
