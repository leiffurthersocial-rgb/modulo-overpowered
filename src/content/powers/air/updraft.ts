import type { PowerInput } from '../../../powers/schema';

/** Movement: a column of wind lifts you high; you drift down slowly after. */
export default {
  id: 'updraft',
  name: 'Updraft',
  description: 'A column of wind throws you higher than any jump, then hold jump to glide for 5 s. The column keeps blowing for 3 s and lifts whatever enters it.',
  category: 'air',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 2.5,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.2], strength: 27, mode: 'set' },
        { type: 'area_effect', origin: 'self', radius: 3, force: 10, upward: 5, damage: 0 },
        { type: 'status_effect', target: 'self', status: 'gliding', duration: 5 },
        { type: 'zone', origin: 'self', radius: 2.4, duration: 3, tickInterval: 0.1, upward: 3, swirl: 5, damage: 0, style: 'tornado' },
      ],
      feedback: { anim: 'leap', shake: 0.12, fovKick: 6, vfx: { id: 'wind_gust', at: 'self', scale: 1.2 }, sfx: 'leap' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'updraft', anim: 'none', stats: { glide: '5 s', column: '3 s' } },
} satisfies PowerInput;
