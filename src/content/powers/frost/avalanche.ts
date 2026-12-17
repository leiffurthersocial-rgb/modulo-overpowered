import type { PowerInput } from '../../../powers/schema';

/** Movement: a high leap; you come down hard and the landing flash-freezes the ground around you. */
export default {
  id: 'avalanche',
  name: 'Avalanche',
  description: 'Leap high and crash down in a burst of frost that chills everything around you and freezes what was already chilled.',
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
      feedback: { anim: 'leap', shake: 0.15, fovKick: 6, vfx: { id: 'ice_burst', at: 'self', scale: 0.6 }, sfx: 'frost_cast' },
    },
    {
      on: 'land',
      once: true,
      effects: [
        { type: 'area_effect', origin: 'self', radius: 6, force: 10, upward: 4, spin: 4, damage: 14, applies: { status: 'chilled', magnitude: 1, duration: 4 } },
        { type: 'zone', origin: 'self', radius: 4, duration: 3, tickInterval: 0.4, style: 'frost_field', applies: { status: 'chilled', magnitude: 0.35, duration: 2 } },
      ],
      feedback: {
        anim: 'land_heavy',
        shake: 0.5,
        hitStop: 0.06,
        vfx: { id: 'frost_nova', at: 'self', scale: 6 },
        decal: { id: 'frost', at: 'self', radius: 4, life: 8 },
        sfx: 'frost_nova',
        rumble: { strong: 0.7, weak: 0.5, duration: 0.25 },
      },
    },
  ],
  endOn: ['land'],
  maxDuration: 4,
  presentation: { icon: 'frost_nova', anim: 'none', trail: { shape: 'shard', radius: 0.4 }, stats: { damage: '14 on landing', status: 'Chilled' } },
} satisfies PowerInput;
