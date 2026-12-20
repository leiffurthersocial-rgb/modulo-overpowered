import type { PowerInput } from '../../../powers/schema';

/** Movement: a stone pillar punches up under your feet and throws you skyward. */
export default {
  id: 'pillar_launch',
  name: 'Pillar Launch',
  description: 'A pillar of stone erupts under you and hurls you into the air, knocking back anything close.',
  category: 'earth',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 1.8,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.25], strength: 25, mode: 'set' },
        { type: 'area_effect', origin: 'self', radius: 3.5, force: 12, upward: 6, damage: 8, applies: { status: 'staggered', duration: 1 } },
      ],
      feedback: { anim: 'leap', shake: 0.3, fovKick: 6, vfx: { id: 'earth_burst', at: 'self', scale: 1.2 }, decal: { id: 'crack', at: 'self', radius: 2, life: 6 }, sfx: 'slam' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'kinetic_vault', anim: 'none', stats: {} },
} satisfies PowerInput;
