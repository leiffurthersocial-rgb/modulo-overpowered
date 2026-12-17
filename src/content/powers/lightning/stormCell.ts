import type { PowerInput } from '../../../powers/schema';

const bolt = (delay: number) => ({
  on: 'activate' as const,
  delay,
  effects: [
    {
      type: 'area_effect' as const,
      origin: 'target' as const,
      radius: 3.2,
      force: 6,
      upward: 5,
      damage: 14,
      stun: 0.5,
      applies: { status: 'shocked', duration: 1.2 },
    },
  ],
  feedback: {
    shake: 0.25,
    hitStop: 0.03,
    vfx: { id: 'lightning_strike' as const, at: 'target' as const, scale: 2.4 },
    light: { at: 'target' as const, intensity: 90, radius: 16, duration: 0.18 },
    flash: 0.12,
    sfx: 'lightning_impact',
  },
});

/** Aim and release: a storm cell hangs over the spot and hammers it with bolts. */
export default {
  id: 'storm_cell',
  name: 'Storm Cell',
  description: 'Mark a spot: a storm settles over it, crackles along the ground and strikes it four times.',
  category: 'lightning',
  order: 4,
  input: 'aim_release',
  energyCost: 30,
  cooldown: 6,
  recovery: 0.3,
  aim: { range: 30, radius: 4, shape: 'circle' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'zone', origin: 'target', radius: 4, duration: 2.6, tickInterval: 0.5, damage: 2, applies: { status: 'shocked', duration: 0.6 }, style: 'static_field' }],
      feedback: { anim: 'cast', vfx: { id: 'lightning_warn', at: 'target', scale: 4 }, sfx: 'lightning_charge' },
    },
    bolt(0.45),
    bolt(1.0),
    bolt(1.5),
    { ...bolt(2.05), feedback: { ...bolt(2.05).feedback, shake: 0.45, sfx: 'thunder', decal: { id: 'char' as const, at: 'target' as const, radius: 3 } } },
  ],
  maxDuration: 2.6,
  presentation: { icon: 'storm_cell', anim: 'cast', stats: { damage: '4 × 14 + shock', duration: '2.5 s' } },
} satisfies PowerInput;
