import type { PowerInput } from '../../../powers/schema';

const cut = (step: number, damage: number, scale: number) => ({
  on: 'hit' as const,
  step,
  feedback: { hitStop: 0.03 + step * 0.015, shake: 0.06 + step * 0.05, vfx: { id: 'wind_cut' as const, at: 'impact' as const, scale }, sfx: 'hit' as const, rumble: { strong: 0.1, weak: 0.3, duration: 0.05 } },
  damage,
});

/**
 * Basic attack: you never touch them. Each tap throws an invisible blade of air that cuts
 * everything in a long, narrow line in front of you, and the cut appears on the target.
 * The third tap is Dismantle: a cage of crossing cuts that shreds everything close in front.
 */
export default {
  id: 'gale_strikes',
  name: 'Cleave',
  description: 'Throw invisible blades of air that cut everything in a 13 m line. The third is Dismantle: a cage of crossing cuts.',
  category: 'air',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.05,
  recovery: 0.18,
  combo: { steps: 3, window: 0.7 },
  stages: [
    ...[0, 1].map((step) => ({
      on: 'activate' as const,
      step,
      effects: [{ type: 'area_effect' as const, origin: 'self' as const, shape: 'cone' as const, coneDeg: 18, radius: 13, falloff: 'none' as const, force: 5, upward: 1.5, spin: 4, damage: 9, stun: 0.2 }],
      feedback: { anim: step === 0 ? ('cross' as const) : ('hook' as const), vfx: { id: 'wind_slash' as const, at: 'self' as const, scale: 1 }, sfx: 'swing' as const, fovKick: 1 },
    })),
    {
      on: 'activate',
      step: 2,
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 50, radius: 9, falloff: 'none', force: 9, upward: 4, spin: 8, damage: 8, stun: 0.4 }],
      feedback: { anim: 'shove', vfx: { id: 'wind_dismantle', at: 'self', scale: 1 }, sfx: 'swing', fovKick: 2, shake: 0.12 },
    },
    {
      on: 'activate',
      step: 2,
      delay: 0.12,
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 50, radius: 9, falloff: 'none', force: 14, upward: 6, spin: 10, damage: 10, stun: 0.6, applies: { status: 'staggered', magnitude: 1, duration: 1 } }],
      feedback: { vfx: { id: 'wind_dismantle', at: 'self', scale: 1.1 }, sfx: 'force_push' },
    },
    ...[cut(0, 0, 0.4), cut(1, 0, 0.5), cut(2, 0, 0.9)].map(({ damage: _d, ...s }) => s),
  ],
  maxDuration: 0.8,
  presentation: { icon: 'cleave', anim: 'none', stats: { damage: '9 · 9 · 8+10', range: '13 m' } },
} satisfies PowerInput;
