import type { PowerInput } from '../../../powers/schema';

/** Movement: a stone pillar erupts under your feet, lifting you onto a perch that stays for 12 s. */
export default {
  id: 'pillar_launch',
  name: 'Pillar Launch',
  description: 'Raise a 5 m stone pillar under your feet and ride it up. The perch stays; jump off it or fight from it.',
  category: 'earth',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 14,
  cooldown: 2,
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'summon_prop', archetype: 'stone_pillar', origin: 'self', lifetime: 12, orient: 'random' },
        { type: 'area_effect', origin: 'self', radius: 3.5, force: 12, upward: 8, damage: 8, applies: { status: 'staggered', duration: 1 } },
        { type: 'impulse', direction: [0, 1, 0], strength: 9, mode: 'set' },
      ],
      feedback: { anim: 'leap', shake: 0.35, fovKick: 5, vfx: { id: 'earth_burst', at: 'self', scale: 1.4 }, decal: { id: 'crack', at: 'self', radius: 2.4, life: 8 }, sfx: 'slam' },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'pillar_launch', anim: 'none', stats: { height: '5 m', lasts: '12 s' } },
} satisfies PowerInput;
