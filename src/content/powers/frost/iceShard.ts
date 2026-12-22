import type { PowerInput } from '../../../powers/schema';

/** Tap: a fan of three ice shards that chill what they hit (three volleys freeze). */
export default {
  id: 'ice_shard',
  name: 'Ice Shard',
  description: 'Fire a fan of 5 ice shards. Up close they all hit one target; enough chill freezes it solid.',
  category: 'frost',
  order: 1,
  input: 'tap',
  energyCost: 10,
  cooldown: 0.35,
  castTime: 0.05,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'projectile', speed: 58, radius: 0.16, count: 5, spreadDeg: 4, lifetime: 1.6, shape: 'shard' }],
      feedback: { shake: 0.06, vfx: { id: 'ice_muzzle', at: 'hand' }, sfx: 'frost_cast' },
    },
    {
      on: 'impact',
      effects: [
        {
          type: 'area_effect',
          origin: 'impact',
          radius: 1.1,
          force: 4,
          spin: 1,
          falloff: 'none',
          damage: 6,
          applies: { status: 'chilled', magnitude: 0.1, duration: 4 },
        },
      ],
      feedback: { shake: 0.06, vfx: { id: 'ice_burst', at: 'impact', scale: 0.5 }, decal: { id: 'frost', at: 'impact', radius: 0.7 }, sfx: 'frost_impact' },
    },
  ],
  maxDuration: 2,
  presentation: { icon: 'ice_shard', anim: 'cast', stats: { damage: '5 × 6 + chill' } },
} satisfies PowerInput;
