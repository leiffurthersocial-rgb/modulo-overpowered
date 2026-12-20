import type { PowerInput } from '../../../powers/schema';

/** Aim and release: raise a wall of ice that blocks projectiles and shatters when hit hard. */
export default {
  id: 'ice_wall',
  name: 'Ice Wall',
  description: 'Raise a wall of ice that blocks projectiles and bodies. Hit it hard to shatter it.',
  category: 'frost',
  order: 5,
  input: 'aim_release',
  energyCost: 20,
  cooldown: 5,
  recovery: 0.2,
  aim: { range: 18, radius: 3, shape: 'wall' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'summon_prop', archetype: 'ice_wall', origin: 'target', lifetime: 12, orient: 'face_player' }],
      feedback: {
        shake: 0.25,
        vfx: { id: 'ice_wall', at: 'target', scale: 3 },
        decal: { id: 'frost', at: 'target', radius: 3.2 },
        sfx: 'ice_wall',
        rumble: { strong: 0.4, weak: 0.2, duration: 0.2 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'ice_wall', anim: 'push', stats: { health: '80', lasts: '12 s' } },
} satisfies PowerInput;
