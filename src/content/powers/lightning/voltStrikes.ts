import type { PowerInput } from '../../../powers/schema';

/**
 * Basic attack: snap your fingers and a short bolt jumps to whatever you point at, no
 * wind-up. The third snap is a full discharge that chains to two more targets.
 */
export default {
  id: 'volt_strikes',
  name: 'Static Snap',
  description: 'Snap short bolts at anything within 16 m. The third snap discharges and chains to two more targets.',
  category: 'lightning',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.03,
  recovery: 0.16,
  combo: { steps: 3, window: 0.7 },
  stages: [
    ...[0, 1].map((step) => ({
      on: 'activate' as const,
      step,
      effects: [{ type: 'beam' as const, range: 16, style: 'lightning' as const, width: 0.05, damage: 8, stun: 0.15 }],
      feedback: { anim: step === 0 ? ('jab' as const) : ('cross' as const), sfx: 'lightning_cast' as const, rumble: { strong: 0.05, weak: 0.25, duration: 0.05 } },
    })),
    {
      on: 'activate',
      step: 2,
      effects: [{ type: 'beam', range: 18, style: 'lightning', width: 0.1, damage: 12, stun: 0.4, applies: { status: 'shocked', magnitude: 1, duration: 1 } }],
      feedback: { anim: 'cast', flash: 0.06, shake: 0.1, sfx: 'lightning_cast' },
    },
    {
      on: 'impact',
      step: 2,
      effects: [{ type: 'chain', jumps: 2, radius: 6, falloff: 0.8, damage: 9, applies: { status: 'shocked', magnitude: 1, duration: 0.8 } }],
      feedback: { hitStop: 0.05, shake: 0.15, vfx: { id: 'spark_burst', at: 'impact', scale: 0.8 }, light: { at: 'impact', intensity: 22, radius: 6, duration: 0.15 }, sfx: 'lightning_impact' },
    },
    { on: 'hit', step: 0, feedback: { hitStop: 0.025, shake: 0.05, vfx: { id: 'sparks', at: 'impact', scale: 0.4 }, sfx: 'hit' } },
    { on: 'hit', step: 1, feedback: { hitStop: 0.03, shake: 0.06, vfx: { id: 'sparks', at: 'impact', scale: 0.5 }, sfx: 'hit' } },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'fist_lightning', anim: 'none', stats: { damage: '8 · 8 · 12 + chain', range: '16 m' } },
} satisfies PowerInput;
