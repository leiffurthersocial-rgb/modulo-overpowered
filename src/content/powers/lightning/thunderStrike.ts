import type { PowerInput } from '../../../powers/schema';

/** Aim at the ground and release: lightning strikes the spot after a short delay. */
export default {
  id: 'thunder_strike',
  name: 'Thunder Strike',
  description: 'Mark a spot on the ground; a moment later lightning strikes it, stunning everything there.',
  category: 'lightning',
  order: 3,
  input: 'aim_release',
  energyCost: 24,
  cooldown: 3.5,
  recovery: 0.3,
  aim: { range: 30, radius: 4.5, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      feedback: { vfx: { id: 'lightning_warn', at: 'target', scale: 4.5 }, sfx: 'lightning_charge' },
    },
    {
      on: 'activate',
      delay: 0.55,
      effects: [
        {
          type: 'area_effect',
          origin: 'target',
          radius: 4.5,
          force: 14,
          upward: 10,
          damage: 45,
          stun: 1.5,
          applies: { status: 'shocked', duration: 2 },
          affectsPlayer: true,
        },
      ],
      feedback: {
        shake: 0.7,
        hitStop: 0.07,
        vfx: { id: 'lightning_strike', at: 'target', scale: 4.5 },
        decal: { id: 'char', at: 'target', radius: 3.5 },
        light: { at: 'target', intensity: 160, radius: 22, duration: 0.25 },
        flash: 0.5,
        blur: 0.25,
        sfx: 'thunder',
        rumble: { strong: 1, weak: 0.6, duration: 0.35 },
      },
    },
  ],
  maxDuration: 2,
  presentation: { icon: 'thunder_strike', anim: 'cast', stats: { damage: '45 + stun', delay: '0.55 s' } },
} satisfies PowerInput;
