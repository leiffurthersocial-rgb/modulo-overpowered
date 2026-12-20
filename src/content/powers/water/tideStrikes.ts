import type { PowerInput } from '../../../powers/schema';

const lash = (step: number, range: number, damage: number, pull: number) => ({
  on: 'activate' as const,
  step,
  effects: [{ type: 'beam' as const, range, style: 'force' as const, width: 0.18 + step * 0.05, damage, stun: 0.25, applies: { status: 'wet' as const, magnitude: 1, duration: 4 } }],
  feedback: { anim: (['hook', 'cross', 'throw'] as const)[step], vfx: { id: 'water_splash' as const, at: 'hand' as const, scale: 0.35 }, sfx: 'swing' as const },
  pull,
});

/**
 * Basic attack: whips of water with real reach. Each lash soaks what it hits and yanks it a
 * little toward you; the third is a long crack of the whip that drags the target to your feet.
 */
export default {
  id: 'tide_strikes',
  name: 'Water Whips',
  description: 'Lash whips of water out to 9 m. Every lash soaks the target and yanks it toward you; the third drags it to your feet.',
  category: 'water',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.05,
  recovery: 0.2,
  combo: { steps: 3, window: 0.75 },
  stages: [
    ...[lash(0, 9, 8, -5), lash(1, 9, 8, -5), lash(2, 12, 12, -13)].flatMap(({ pull, ...s }) => [
      s,
      {
        on: 'impact' as const,
        step: s.step,
        effects: [{ type: 'area_effect' as const, origin: 'impact' as const, radius: 1.4, force: pull, upward: 2 + s.step * 2, pushFrom: 'caster' as const, falloff: 'none' as const, damage: 0 }],
        feedback: { hitStop: 0.03 + s.step * 0.02, shake: 0.06 + s.step * 0.06, vfx: { id: 'water_splash' as const, at: 'impact' as const, scale: 0.5 + s.step * 0.3 }, sfx: 'hit' as const },
      },
    ]),
  ],
  maxDuration: 0.8,
  presentation: { icon: 'riptide', anim: 'none', stats: { damage: '8 · 8 · 12 + wet', reach: '9 · 9 · 12 m' } },
} satisfies PowerInput;
