import type { PowerInput } from '../../../powers/schema';

const blade = (step: number, range: number, damage: number, chill: number) => ({
  on: 'activate' as const,
  step,
  effects: [{ type: 'beam' as const, range, style: 'frost' as const, width: 0.16 + step * 0.06, damage, stun: 0.25, applies: { status: 'chilled' as const, magnitude: chill, duration: 4 } }],
  feedback: { anim: (['jab', 'cross', 'lunge'] as const)[step], vfx: { id: 'ice_muzzle' as const, at: 'hand' as const, scale: 0.5 }, sfx: 'frost_cast' as const },
});

/**
 * Basic attack: an ice blade grows from your hand, and it grows longer with every hit of the
 * combo (3.5 → 5 → 7 m). The third thrust leaves a crystal burst and a frost patch where it lands.
 */
export default {
  id: 'rime_strikes',
  name: 'Ice Blade',
  description: 'Thrust a blade of ice that grows longer with each hit: 3.5, then 5, then 7 m. Every hit chills; enough chill freezes.',
  category: 'frost',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.05,
  recovery: 0.2,
  combo: { steps: 3, window: 0.75 },
  stages: [
    blade(0, 3.5, 9, 0.22),
    blade(1, 5, 10, 0.22),
    blade(2, 7, 14, 0.5),
    { on: 'impact', step: 2, effects: [{ type: 'area_effect', origin: 'impact', radius: 2, force: 8, upward: 3, damage: 6, applies: { status: 'chilled', magnitude: 0.3, duration: 4 } }], feedback: { vfx: { id: 'ice_burst', at: 'impact', scale: 0.8 }, decal: { id: 'frost', at: 'impact', radius: 1.8, life: 6 } } },
    { on: 'impact', step: 0, feedback: { hitStop: 0.03, shake: 0.06, vfx: { id: 'ice_burst', at: 'impact', scale: 0.35 }, sfx: 'hit' } },
    { on: 'impact', step: 1, feedback: { hitStop: 0.04, shake: 0.08, vfx: { id: 'ice_burst', at: 'impact', scale: 0.45 }, sfx: 'hit' } },
    { on: 'hit', step: 2, feedback: { hitStop: 0.07, shake: 0.18, flash: 0.04, sfx: 'frost_impact', rumble: { strong: 0.35, weak: 0.4, duration: 0.1 } } },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'fist_frost', anim: 'none', stats: { damage: '9 · 10 · 14 + chill', reach: '3.5 · 5 · 7 m' } },
} satisfies PowerInput;
