import type { PowerInput } from '../../../powers/schema';

/** A real wave: a 10 m wall of water that rolls down the street with the crowd in it. */
export default {
  id: 'tidal_wave',
  name: 'Tidal Wave',
  description: 'Raise a 10 m wide wall of water and send it rolling 24 m down the street. It picks up everything in its way, carries it along and leaves it soaked.',
  category: 'water',
  order: 3,
  input: 'tap',
  energyCost: 24,
  cooldown: 5,
  castTime: 0.2,
  recovery: 0.25,
  stages: [
    { on: 'windup', feedback: { anim: 'cast_enter', vfx: { id: 'water_splash', at: 'self', scale: 0.8 }, sfx: 'force_windup' } },
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'self', radius: 1.5, width: 10, travel: 15, duration: 1.6, tickInterval: 0.1, force: 3.8, upward: 0.8, damage: 2.5, stun: 0.3, applies: { status: 'wet', magnitude: 1, duration: 8 }, style: 'wave' }],
      feedback: { anim: 'shove', shake: 0.45, fovKick: 5, sfx: 'wave_roll', rumble: { strong: 0.6, weak: 0.5, duration: 0.6 } },
    },
    {
      // It breaks where it ends.
      on: 'activate',
      delay: 1.6,
      effects: [{ type: 'area_effect', origin: 'target', radius: 5, force: 10, upward: 6, damage: 12, applies: { status: 'wet', magnitude: 1, duration: 8 } }],
      feedback: { shake: 0.3, vfx: { id: 'water_splash', at: 'target', scale: 3 }, decal: { id: 'wet', at: 'target', radius: 6, life: 8 }, sfx: 'frost_nova' },
    },
  ],
  maxDuration: 1.8,
  presentation: { icon: 'tidal_wave', anim: 'none', stats: { damage: '25/s + 12', range: '24 m', width: '10 m' } },
} satisfies PowerInput;
