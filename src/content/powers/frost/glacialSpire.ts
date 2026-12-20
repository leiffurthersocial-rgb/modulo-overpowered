import type { PowerInput } from '../../../powers/schema';

/** Aim and release: an ice column bursts from the ground. Under enemies it launches them; under you it's a lift. */
export default {
  id: 'glacial_spire',
  name: 'Glacial Spire',
  description: 'Burst a 6 m column of ice out of the ground. It flings whatever stands there into the air. Aim it close to raise it under yourself and ride it up, then wall-run or leap from the top.',
  category: 'frost',
  order: 4,
  input: 'aim_release',
  energyCost: 22,
  cooldown: 2.5,
  recovery: 0.2,
  aim: { range: 20, radius: 1.6, shape: 'circle', snapToSelf: 4.5 },
  stages: [
    {
      on: 'activate',
      effects: [
        { type: 'area_effect', origin: 'target', radius: 2.6, force: 3, upward: 16, falloff: 'none', spin: 3, damage: 26, applies: { status: 'chilled', magnitude: 0.4, duration: 3 } },
        { type: 'summon_prop', archetype: 'ice_spire', origin: 'target', lifetime: 14, orient: 'random' },
      ],
      feedback: {
        anim: 'stomp',
        shake: 0.35,
        hitStop: 0.03,
        vfx: { id: 'ice_wall', at: 'target', scale: 1.6 },
        decal: { id: 'frost', at: 'target', radius: 2.6 },
        sfx: 'ice_wall',
        rumble: { strong: 0.6, weak: 0.3, duration: 0.2 },
      },
    },
  ],
  maxDuration: 0.6,
  presentation: { icon: 'glacial_spire', anim: 'push', stats: { damage: '26 + launch', height: '6 m', lasts: '14 s' } },
} satisfies PowerInput;
