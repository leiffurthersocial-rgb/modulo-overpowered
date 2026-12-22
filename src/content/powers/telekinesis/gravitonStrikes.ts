import type { PowerInput } from '../../../powers/schema';

/** One gesture of the combo: it works on everything along your aim, out to 16 m. */
const gesture = (step: number, damage: number, force: number, upward: number) => ({
  type: 'area_effect' as const,
  origin: 'self' as const,
  shape: 'cone' as const,
  coneDeg: 24,
  radius: 16,
  falloff: 'none' as const,
  pushFrom: 'caster' as const,
  force,
  upward,
  spin: 3 + step,
  damage,
  stun: 0.4,
});
/**
 * Basic attack: you never touch them. Lift, yank, slam: three gestures that play targets
 * like puppets from across the street.
 */
export default {
  id: 'graviton_strikes',
  name: 'Puppeteer',
  description: 'Three gestures that work from 16 m away: lift the target, yank it toward you, then slam it into the ground.',
  category: 'telekinesis',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.05,
  recovery: 0.22,
  combo: { steps: 3, window: 0.8 },
  stages: [
    {
      on: 'activate',
      step: 0,
      effects: [{ ...gesture(0, 7, 0, 7), applies: { status: 'weightless', magnitude: 1, duration: 0.7 } }],
      feedback: { anim: 'cast', sfx: 'zero_g' },
    },
    {
      on: 'activate',
      step: 1,
      effects: [{ ...gesture(1, 8, -13, 3), applies: { status: 'weightless', magnitude: 1, duration: 0.6 } }],
      feedback: { anim: 'hook', sfx: 'swing' },
    },
    { on: 'activate', step: 2, effects: [gesture(2, 18, 2, -30)], feedback: { anim: 'stomp', fovKick: -2, sfx: 'swing' } },
    { on: 'hit', step: 0, feedback: { hitStop: 0.03, shake: 0.06, vfx: { id: 'gravity_pulse', at: 'impact', scale: 0.8 }, sfx: 'hit' } },
    { on: 'hit', step: 1, feedback: { hitStop: 0.035, shake: 0.08, vfx: { id: 'impact_ripple', at: 'impact', scale: 0.6 }, sfx: 'hit' } },
    {
      on: 'hit',
      step: 2,
      feedback: { hitStop: 0.07, shake: 0.28, flash: 0.04, vfx: { id: 'gravity_crush', at: 'impact', scale: 0.6 }, decal: { id: 'dent', at: 'impact', radius: 1.6, life: 6 }, sfx: 'crush', rumble: { strong: 0.5, weak: 0.4, duration: 0.12 } },
    },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'fist_gravity', anim: 'none', stats: { damage: '7 · 8 · 18', range: '16 m' } },
} satisfies PowerInput;
