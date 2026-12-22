import type { PowerInput } from '../../../powers/schema';

/**
 * Aim and release: flood a patch of street for 10 s. Everything standing in it stays soaked,
 * so Frost freezes the whole crowd at once and Lightning chains across all of it.
 */
export default {
  id: 'flood',
  name: 'Flood',
  description: 'Flood the street for 10 s. The water turns like a whirlpool, dragging everything around in it and keeping it soaked: freeze it all with Frost, or electrify it with Lightning.',
  category: 'water',
  order: 4,
  input: 'aim_release',
  energyCost: 22,
  cooldown: 8,
  recovery: 0.25,
  aim: { range: 26, radius: 8, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'target', radius: 8, force: 6, upward: 2, damage: 4, applies: { status: 'wet', magnitude: 1, duration: 3 } },
        { type: 'zone', origin: 'target', radius: 8, duration: 10, tickInterval: 0.2, force: 0, swirl: 3.5, damage: 0, applies: { status: 'wet', magnitude: 1, duration: 1.5 }, style: 'flood' },
      ],
      feedback: { anim: 'cast', shake: 0.25, vfx: { id: 'water_splash', at: 'target', scale: 3 }, decal: { id: 'wet', at: 'target', radius: 8.5, life: 10 }, sfx: 'frost_nova' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'flood', anim: 'cast', stats: { radius: '8 m', duration: '10 s soaked' } },
} satisfies PowerInput;
