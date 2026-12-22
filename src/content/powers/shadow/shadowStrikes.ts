import type { PowerInput } from '../../../powers/schema';

const blink = (step: number, distance: number, damage: number, dread: boolean) => ({
  on: 'activate' as const,
  step,
  effects: [
    {
      type: 'teleport' as const,
      direction: 'aim' as const,
      distance,
      pathRadius: 1.5,
      exitSpeed: 2,
      force: 5 + step * 3,
      upward: 2 + step,
      style: 'force' as const,
      width: 0.12,
      damage,
      stun: 0.3,
      ...(dread ? { applies: { status: 'dread' as const, magnitude: 1, duration: 3 } } : {}),
    },
  ],
  feedback: { anim: (['jab', 'cross', 'hook'] as const)[step], vfx: { id: 'shadow_burst' as const, at: 'self' as const, scale: 0.5 }, sfx: 'swing' as const },
});

/**
 * Basic attack: you don't walk up to them, you flicker through them. Each tap blinks you a
 * few metres forward, cutting everything you pass; the third blink is longer and leaves
 * dread on everyone it went through.
 */
export default {
  id: 'shadow_strikes',
  name: 'Phantom Strikes',
  description: 'Each tap blinks you through whatever is in front of you, cutting it. The third blink goes further and fills everyone you passed with dread.',
  category: 'shadow',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.04,
  recovery: 0.22,
  combo: { steps: 3, window: 0.75 },
  stages: [
    blink(0, 4.5, 9, false),
    blink(1, 4.5, 10, false),
    blink(2, 7, 14, true),
    { on: 'hit', step: 0, feedback: { hitStop: 0.04, shake: 0.08, vfx: { id: 'impact_ripple', at: 'impact', scale: 0.5 }, sfx: 'hit' } },
    { on: 'hit', step: 1, feedback: { hitStop: 0.045, shake: 0.09, vfx: { id: 'impact_ripple', at: 'impact', scale: 0.55 }, sfx: 'hit' } },
    { on: 'hit', step: 2, feedback: { hitStop: 0.08, shake: 0.2, flash: 0.05, vfx: { id: 'shadow_burst', at: 'impact', scale: 1 }, sfx: 'implosion' } },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'dread', anim: 'none', stats: { damage: '9 · 10 · 14 + dread', reach: '4.5 · 4.5 · 7 m' } },
} satisfies PowerInput;
