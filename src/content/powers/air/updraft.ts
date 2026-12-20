import type { PowerInput } from '../../../powers/schema';

/** Movement: a column of wind lifts you high; you drift down slowly after. */
export default {
  id: 'updraft',
  name: 'Updraft',
  description: 'A column of wind lifts you higher than any jump, then you glide down slowly for 5 s. Chain it with Tailwind to cross rooftops.',
  category: 'air',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.3,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.2], strength: 27, mode: 'set' },
        { type: 'area_effect', origin: 'self', radius: 3, force: 10, upward: 5, damage: 0 },
        { type: 'status_effect', target: 'self', status: 'gliding', duration: 5 },
      ],
      feedback: { anim: 'leap', shake: 0.12, fovKick: 6, vfx: { id: 'wind_gust', at: 'self', scale: 1.2 }, sfx: 'leap' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'kinetic_vault', anim: 'none', stats: {} },
} satisfies PowerInput;
