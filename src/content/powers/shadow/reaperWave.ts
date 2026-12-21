import type { PowerInput } from '../../../powers/schema';

/** Sweep a crescent of darkness in front of you that cuts through a whole crowd. */
export default {
  id: 'reaper_wave',
  name: 'Reaper Wave',
  description: 'Sweep a crescent of darkness through everything in front of you. Targets in dread are hurled away.',
  category: 'shadow',
  order: 3,
  input: 'tap',
  energyCost: 20,
  cooldown: 2.5,
  castTime: 0.12,
  recovery: 0.2,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 75, radius: 10, force: 15, upward: 4, damage: 26, falloff: 'none', applies: { status: 'dread', magnitude: 1, duration: 3 } }],
      feedback: { anim: 'shove', shake: 0.35, hitStop: 0.06, vfx: { id: 'force_wave', at: 'self', scale: 1.4 }, sfx: 'force_push' },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'gravity_lash', anim: 'push', stats: { damage: '22 + dread', range: '10 m' } },
} satisfies PowerInput;
