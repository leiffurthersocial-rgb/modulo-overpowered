import type { PowerInput } from '../../../powers/schema';

/** Movement: leap, land, and the landing breaks loose an avalanche that rolls on ahead of you. */
export default {
  id: 'avalanche',
  name: 'Avalanche',
  description: 'Leap high and come down hard. The landing breaks loose a wall of snow that rolls 16 m on ahead of you, burying and freezing everything it carries off.',
  category: 'frost',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 1.8,
  castTime: 0.05,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'impulse', direction: [0, 1, 0.45], strength: 22, mode: 'set' }],
      feedback: { anim: 'leap', shake: 0.15, fovKick: 6, vfx: { id: 'snow_burst', at: 'self', scale: 1 }, sfx: 'frost_cast' },
    },
    {
      on: 'land',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'self', radius: 4.5, force: 10, upward: 4, spin: 4, damage: 14, applies: { status: 'chilled', magnitude: 0.6, duration: 4 } },
        { type: 'zone', origin: 'self', radius: 1.3, width: 8, travel: 14, duration: 1.15, tickInterval: 0.1, force: 3.4, upward: 0.7, damage: 2, applies: { status: 'chilled', magnitude: 0.12, duration: 4 }, style: 'snow_wave' },
      ],
      feedback: {
        anim: 'land_heavy',
        shake: 0.5,
        hitStop: 0.06,
        vfx: { id: 'snow_burst', at: 'self', scale: 3 },
        decal: { id: 'frost', at: 'self', radius: 4, life: 8 },
        sfx: 'avalanche',
        rumble: { strong: 0.7, weak: 0.5, duration: 0.5 },
      },
    },
  ],
  endOn: ['land'],
  maxDuration: 4,
  presentation: { icon: 'snow', anim: 'none', trail: { shape: 'shard', radius: 0.4 }, stats: { damage: '14 + 20/s', reach: '16 m' } },
} satisfies PowerInput;
