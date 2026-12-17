import type { PowerInput } from '../../../powers/schema';

/** Aim and release: plant a coil that arcs into anything that comes close. */
export default {
  id: 'tesla_coil',
  name: 'Tesla Coil',
  description: 'Plant a tesla coil. For ten seconds it arcs lightning into anything within 7 m, shocking and chaining off metal and wet targets.',
  category: 'lightning',
  order: 5,
  input: 'aim_release',
  energyCost: 28,
  cooldown: 9,
  recovery: 0.25,
  aim: { range: 20, radius: 7, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'summon_prop', archetype: 'tesla_coil', origin: 'target', lifetime: 10, orient: 'random' },
        {
          type: 'zone',
          origin: 'target',
          radius: 7,
          duration: 10,
          tickInterval: 0.6,
          arcHeight: 2.9,
          damage: 7,
          stun: 0.25,
          applies: { status: 'shocked', duration: 0.8 },
          style: 'static_field',
        },
      ],
      feedback: {
        anim: 'cast',
        shake: 0.3,
        vfx: { id: 'lightning_strike', at: 'target', scale: 1.6 },
        light: { at: 'target', intensity: 70, radius: 12, duration: 0.2 },
        decal: { id: 'char', at: 'target', radius: 1.6 },
        sfx: 'lightning_impact',
        rumble: { strong: 0.5, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'tesla_coil', anim: 'cast', stats: { damage: '7 per arc + shock', lasts: '10 s', radius: '7 m' } },
} satisfies PowerInput;
