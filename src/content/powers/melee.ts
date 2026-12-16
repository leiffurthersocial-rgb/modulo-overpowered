import type { PowerInput } from '../../powers/schema';
import type { StatusApplicationSchema } from '../../status/schema';
import type { z } from 'zod';

type StatusApplicationInput = z.input<typeof StatusApplicationSchema>;
import type { VfxId } from '../../vfx/presetIds';

/**
 * Shared template for each category's basic attack: a 3-hit melee combo with a
 * short lunge, hit-confirm feedback (hit-stop, shake, sparks) and an
 * element-flavoured finisher. Pure data: the combo/step/'hit' machinery is
 * generic (src/powers/runtime.ts).
 *
 * This file lives outside the category folders, so the power glob doesn't load it.
 */
export interface MeleeOptions {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  /** VFX on regular hits / on the finisher. */
  hitVfx: VfxId;
  finisherVfx: VfxId;
  finisherSfx: string;
  /** Status the finisher applies (element signature). */
  finisherApplies?: StatusApplicationInput;
  /** Status small hits apply, if any. */
  hitApplies?: StatusApplicationInput;
  /** Finisher knockback (kinetic hits harder). */
  finisherForce?: number;
  finisherDamage?: number;
}

export function meleeCombo(o: MeleeOptions): PowerInput {
  // The lunge closes the gap first; the hit lands when the lunge ends (delay = sustain).
  const COMBO_ANIMS = ['jab', 'cross', 'hook'] as const;
  const lunge = (step: number, strength: number, sustain: number) => ({
    on: 'activate' as const,
    step,
    effects: [{ type: 'impulse' as const, direction: 'forward' as const, strength, mode: 'set' as const, sustain, assist: { range: 7, coneDeg: 80, stop: 1.4 } }],
    feedback: { sfx: 'swing', anim: COMBO_ANIMS[step] },
  });
  const jab = (step: number, damage: number) => ({
    on: 'activate' as const,
    step,
    delay: 0.09,
    effects: [
      {
        type: 'area_effect' as const,
        origin: 'self' as const,
        shape: 'cone' as const,
        coneDeg: 110,
        radius: 3,
        falloff: 'none' as const,
        force: 6,
        upward: 2,
        spin: 3,
        damage,
        stun: 0.25,
        applies: o.hitApplies,
      },
    ],
  });
  return {
    id: o.id,
    name: o.name,
    description: o.description,
    category: o.category,
    role: 'basic',
    order: 1,
    input: 'tap',
    energyCost: 0,
    cooldown: 0,
    castTime: 0.06,
    recovery: 0.2,
    combo: { steps: 3, window: 0.7 },
    stages: [
      lunge(0, 8, 0.09),
      jab(0, 9),
      lunge(1, 8, 0.09),
      jab(1, 10),
      lunge(2, 11, 0.1),
      {
        on: 'activate',
        step: 2,
        delay: 0.1,
        effects: [
          {
            type: 'area_effect',
            origin: 'self',
            radius: 3.4,
            force: o.finisherForce ?? 12,
            upward: 5,
            spin: 6,
            damage: o.finisherDamage ?? 16,
            stun: 0.7,
            applies: o.finisherApplies,
          },
        ],
        feedback: { fovKick: 2 },
      },
      {
        on: 'hit',
        step: 0,
        feedback: { hitStop: 0.035, shake: 0.07, vfx: { id: o.hitVfx, at: 'impact', scale: 0.45 }, sfx: 'hit', rumble: { strong: 0.15, weak: 0.3, duration: 0.06 } },
      },
      {
        on: 'hit',
        step: 1,
        feedback: { hitStop: 0.04, shake: 0.09, vfx: { id: o.hitVfx, at: 'impact', scale: 0.55 }, sfx: 'hit', rumble: { strong: 0.2, weak: 0.35, duration: 0.07 } },
      },
      {
        on: 'hit',
        step: 2,
        feedback: {
          hitStop: 0.075,
          shake: 0.22,
          flash: 0.05,
          vfx: { id: o.finisherVfx, at: 'impact', scale: 0.8 },
          light: { at: 'impact', intensity: 25, radius: 6, duration: 0.2 },
          sfx: o.finisherSfx,
          rumble: { strong: 0.5, weak: 0.4, duration: 0.12 },
        },
      },
    ],
    maxDuration: 1,
    presentation: { icon: o.icon, anim: 'none', stats: { damage: '9 · 10 · ' + String(o.finisherDamage ?? 16) } },
  };
}
