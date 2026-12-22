import type { PowerInput } from '../../../powers/schema';

/** Movement: a rocket-jump that scorches the launch spot and leaves burning ground. */
export default {
  id: 'flare_jump',
  name: 'Flare Jump',
  description: 'Blast yourself up and forward. The launch scorches everything around you and leaves fire on the ground.',
  category: 'fire',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 1.6,
  castTime: 0.05,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 0.78, 0.62], strength: 22, mode: 'set' },
        { type: 'area_effect', origin: 'self', radius: 3.6, force: 9, upward: 4, damage: 8, applies: { status: 'burning', magnitude: 0.5, duration: 2.5 } },
        { type: 'zone', origin: 'self', radius: 2.4, duration: 3, tickInterval: 0.5, damage: 3, style: 'fire_ground', applies: { status: 'burning', magnitude: 0.4, duration: 2 } },
      ],
      feedback: {
        anim: 'leap',
        shake: 0.22,
        fovKick: 6,
        blur: 0.3,
        vfx: { id: 'fire_burst', at: 'self', scale: 0.85 },
        decal: { id: 'scorch', at: 'self', radius: 2.2, life: 8 },
        light: { at: 'self', intensity: 35, radius: 8, duration: 0.3 },
        sfx: 'flare_jump',
        rumble: { strong: 0.5, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  presentation: { icon: 'flare_jump', anim: 'none', trail: { shape: 'fireball', radius: 0.35 }, stats: { distance: 'high arc' } },
} satisfies PowerInput;
