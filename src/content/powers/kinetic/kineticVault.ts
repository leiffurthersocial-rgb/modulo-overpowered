import type { PowerInput } from '../../../powers/schema';

/** Movement: a huge super-jump whose takeoff shoves everything nearby. */
export default {
  id: 'kinetic_vault',
  name: 'Kinetic Vault',
  description: 'Super-jump high into the air. The takeoff blasts nearby objects away.',
  category: 'kinetic',
  role: 'movement',
  order: 1,
  input: 'tap',
  energyCost: 12,
  cooldown: 1.4,
  castTime: 0.08,
  stages: [
    { on: 'windup', feedback: { vfx: { id: 'dust', at: 'self', scale: 0.6 } } },
    {
      on: 'activate',
      effects: [
        { type: 'impulse', direction: [0, 1, 0.3], strength: 24, mode: 'set' },
        { type: 'area_effect', origin: 'self', radius: 4.2, force: 12, upward: 6, damage: 6, spin: 5 },
      ],
      feedback: {
        anim: 'leap',
        shake: 0.28,
        fovKick: 5,
        vfx: { id: 'impact_ripple', at: 'self', scale: 0.9 },
        decal: { id: 'crack', at: 'self', radius: 2, life: 8 },
        sfx: 'leap',
        rumble: { strong: 0.6, weak: 0.3, duration: 0.15 },
      },
    },
  ],
  presentation: { icon: 'kinetic_vault', anim: 'none', stats: { height: 'very high' } },
} satisfies PowerInput;
