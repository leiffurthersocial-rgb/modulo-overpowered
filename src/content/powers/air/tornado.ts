import type { PowerInput } from '../../../powers/schema';

/** Aim and release: a tornado touches down and wanders off along your aim, then throws what it caught. */
export default {
  id: 'tornado',
  name: 'Tornado',
  description: 'Drop a tornado that wanders down the street, sucks in everything it passes and whirls it around. After 4 s it bursts and throws the lot into the sky.',
  category: 'air',
  order: 2,
  input: 'aim_release',
  energyCost: 28,
  cooldown: 8,
  recovery: 0.3,
  aim: { range: 24, radius: 5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 5, travel: 3.5, duration: 4, tickInterval: 0.1, force: 0, swirl: 10, swirlHeight: 2.6, damage: 1.2, applies: { status: 'weightless', magnitude: 1, duration: 0.5 }, style: 'tornado' }],
      feedback: { anim: 'cast', shake: 0.25, vfx: { id: 'wind_gust', at: 'target', scale: 2.4 }, sfx: 'tornado', rumble: { strong: 0.3, weak: 0.5, duration: 0.5 } },
    },
    {
      on: 'activate',
      delay: 4,
      effects: [{ type: 'area_effect', origin: 'target', radius: 7, force: 13, upward: 15, spin: 10, falloff: 'none', damage: 24, applies: { status: 'staggered', duration: 1.4 } }],
      feedback: { shake: 0.5, hitStop: 0.06, vfx: { id: 'wind_gust', at: 'target', scale: 5 }, sfx: 'force_push', rumble: { strong: 0.6, weak: 0.5, duration: 0.25 } },
    },
  ],
  maxDuration: 4.3,
  presentation: { icon: 'tornado', anim: 'cast', stats: { damage: '12/s + 24', duration: '4 s' } },
} satisfies PowerInput;
