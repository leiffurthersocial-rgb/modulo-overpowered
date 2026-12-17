import type { PowerInput } from '../../../powers/schema';

/** Hold: a rapid stream of force bolts that batter and shove whatever they hit. */
export default {
  id: 'kinetic_barrage',
  name: 'Barrage',
  description: 'Hold to fire a rapid stream of force bolts. Each one shoves; a full burst sends a stack of crates flying.',
  category: 'kinetic',
  order: 4,
  input: 'hold_channel',
  energyCost: 3,
  drainPerSecond: 20,
  cooldown: 0.7,
  channel: { tickInterval: 0.13, maxDuration: 3 },
  recovery: 0.15,
  stages: [
    { on: 'activate', feedback: { sfx: 'force_windup', anim: 'cast_enter' } },
    {
      on: 'tick',
      effects: [{ type: 'projectile', speed: 62, radius: 0.16, gravity: 0, lifetime: 1.2, count: 1, shape: 'orb', color: '#e6dcff' }],
      feedback: { shake: 0.03, fovKick: -0.4, vfx: { id: 'muzzle', at: 'hand', scale: 0.35 }, sfx: 'force_push', rumble: { strong: 0, weak: 0.15, duration: 0.05 } },
    },
    {
      on: 'impact',
      effects: [{ type: 'area_effect', origin: 'impact', radius: 1.4, force: 6.5, upward: 1.5, spin: 2, falloff: 'none', damage: 5, applies: { status: 'staggered', duration: 0.4 } }],
      feedback: { vfx: { id: 'impact_ripple', at: 'impact', scale: 0.5 }, sfx: 'hit' },
    },
  ],
  maxDuration: 3.5,
  presentation: { icon: 'barrage', anim: 'push', stats: { damage: '5 per bolt, ~38/s', status: 'Stagger' } },
} satisfies PowerInput;
