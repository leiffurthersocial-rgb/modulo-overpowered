import type { PowerInput } from '../../../powers/schema';

/** Tap: freeze everything around you, leaving a crystalline frost decal. */
export default {
  id: 'frost_nova',
  name: 'Frost Nova',
  description: 'Blast cold outward, freezing everything close to you.',
  category: 'frost',
  order: 2,
  input: 'tap',
  energyCost: 22,
  cooldown: 4,
  castTime: 0.12,
  recovery: 0.25,
  stages: [
    { on: 'windup', feedback: { vfx: { id: 'ice_muzzle', at: 'self', scale: 1.4 }, sfx: 'frost_windup' } },
    {
      on: 'activate',
      effects: [
        {
          type: 'area_effect',
          origin: 'self',
          radius: 7,
          force: 5,
          upward: 1,
          spin: 0,
          falloff: 'none',
          damage: 12,
          applies: { status: 'chilled', magnitude: 1, duration: 4 },
        },
      ],
      feedback: {
        anim: 'stomp',
        shake: 0.35,
        hitStop: 0.05,
        vfx: { id: 'frost_nova', at: 'self', scale: 7 },
        decal: { id: 'frost', at: 'self', radius: 7, life: 10 },
        light: { at: 'self', intensity: 40, radius: 12, duration: 0.4 },
        flash: 0.12,
        sfx: 'frost_nova',
        rumble: { strong: 0.5, weak: 0.4, duration: 0.2 },
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'frost_nova', anim: 'push', stats: { damage: '12 + freeze', radius: '7 m' } },
} satisfies PowerInput;
