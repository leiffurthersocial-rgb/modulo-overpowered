import type { PowerInput } from '../../../powers/schema';

const jet = (step: number, radius: number, coneDeg: number, damage: number, burn: number) => ({
  on: 'activate' as const,
  step,
  effects: [
    { type: 'impulse' as const, direction: 'forward' as const, strength: 6, mode: 'set' as const, sustain: 0.07, assist: { range: 6, coneDeg: 70, stop: 2.5 } },
    { type: 'area_effect' as const, origin: 'self' as const, shape: 'cone' as const, coneDeg, radius, falloff: 'none' as const, force: 5 + step * 4, upward: 2, spin: 3, damage, stun: 0.25, applies: { status: 'burning' as const, magnitude: burn, duration: 3 } },
  ],
  feedback: { anim: (['jab', 'cross', 'hook'] as const)[step], vfx: { id: 'flame_cone' as const, at: 'hand' as const, scale: 0.35 + step * 0.2 }, sfx: 'fire_cast' as const, light: { at: 'hand' as const, intensity: 14, radius: 5, duration: 0.12 } },
});

/**
 * Basic attack: every punch throws a jet of flame a few metres past your fist, so you hit
 * from just outside arm's reach. The third is a wide blaze that sets the whole front alight.
 */
export default {
  id: 'ember_strikes',
  name: 'Blaze Fists',
  description: 'Every punch throws a jet of flame 5 m past your fist. The third is a wide blaze that sets everything in front of you on fire.',
  category: 'fire',
  role: 'basic',
  order: 1,
  input: 'tap',
  energyCost: 0,
  cooldown: 0,
  castTime: 0.05,
  recovery: 0.2,
  combo: { steps: 3, window: 0.7 },
  stages: [
    jet(0, 5, 35, 8, 0.2),
    jet(1, 5, 35, 9, 0.2),
    jet(2, 6.5, 70, 13, 0.7),
    { on: 'hit', step: 0, feedback: { hitStop: 0.03, shake: 0.06, vfx: { id: 'fire_muzzle', at: 'impact', scale: 0.4 }, sfx: 'hit' } },
    { on: 'hit', step: 1, feedback: { hitStop: 0.035, shake: 0.08, vfx: { id: 'fire_muzzle', at: 'impact', scale: 0.5 }, sfx: 'hit' } },
    { on: 'hit', step: 2, feedback: { hitStop: 0.07, shake: 0.2, flash: 0.05, vfx: { id: 'fire_burst', at: 'impact', scale: 0.8 }, sfx: 'fire_impact', rumble: { strong: 0.4, weak: 0.4, duration: 0.1 } } },
  ],
  maxDuration: 0.8,
  presentation: { icon: 'fist_fire', anim: 'none', stats: { damage: '8 · 9 · 13 + burn', reach: '5 m' } },
} satisfies PowerInput;
