import type { PowerInput } from '../../../powers/schema';

/** A wave rolls out in front of you and carries a whole crowd away. */
export default {
  id: 'tidal_wave',
  name: 'Tidal Wave',
  description: 'Send a wave rolling forward that sweeps a whole crowd away and soaks everything.',
  category: 'water',
  order: 3,
  input: 'tap',
  energyCost: 24,
  cooldown: 5,
  castTime: 0.2,
  recovery: 0.25,
  stages: [
    { on: 'windup', feedback: { vfx: { id: 'water_splash', at: 'self', scale: 0.8 } } },
    {
      on: 'activate',
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 70, radius: 13, force: 21, upward: 5, damage: 18, falloff: 'none', applies: { status: 'wet', magnitude: 1, duration: 8 } }],
      feedback: { anim: 'shove', shake: 0.5, hitStop: 0.06, vfx: { id: 'water_splash', at: 'hand', scale: 2.6 }, sfx: 'force_push', rumble: { strong: 0.6, weak: 0.5, duration: 0.25 } },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'tidal_wave', anim: 'push', stats: { damage: '18 + wet', range: '13 m' } },
} satisfies PowerInput;
