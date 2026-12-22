import type { PowerInput } from '../../../powers/schema';

/** Tap: an instant bolt that chains to up to three more targets. */
export default {
  id: 'arc_bolt',
  name: 'Arc Bolt',
  description: 'An instant bolt of lightning that chains to up to 4 nearby targets, and much further through water.',
  category: 'lightning',
  order: 1,
  input: 'tap',
  energyCost: 10,
  cooldown: 0.5,
  castTime: 0.05,
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'beam', range: 45, style: 'lightning', width: 0.1, damage: 18, applies: { status: 'shocked', duration: 0.6 } }],
      feedback: { shake: 0.1, flash: 0.1, sfx: 'lightning_cast', rumble: { strong: 0.1, weak: 0.4, duration: 0.1 } },
    },
    {
      on: 'impact',
      effects: [{ type: 'chain', jumps: 4, radius: 8, falloff: 0.75, damage: 14, applies: { status: 'shocked', duration: 0.8 } }],
      feedback: {
        shake: 0.18,
        hitStop: 0.03,
        vfx: { id: 'spark_burst', at: 'impact' },
        light: { at: 'impact', intensity: 30, radius: 7, duration: 0.15 },
        sfx: 'lightning_impact',
      },
    },
  ],
  maxDuration: 1,
  presentation: { icon: 'arc_bolt', anim: 'cast', stats: { damage: '18, chains ×4' } },
} satisfies PowerInput;
