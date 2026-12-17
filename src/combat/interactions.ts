import type { InteractionRule, StatusApplication } from '../status/schema';

/** What an incoming hit carries, for interaction matching. */
export interface IncomingHit {
  element: string;
  kinetic: boolean;
  /** Status the hit tries to apply, if any. */
  status?: string;
}

/** Read-only view of a target: true if it has the status or material tag. */
export interface TargetView {
  has(statusOrTag: string): boolean;
}

export interface InteractionOutcome {
  fired: InteractionRule[];
  damageMul: number;
  bonusDamage: number;
  cancelIncomingStatus: boolean;
  remove: string[];
  add: StatusApplication[];
  chainRadiusMul: number;
  vfx: NonNullable<InteractionRule['effects']['vfx']>[];
  detonate: NonNullable<InteractionRule['effects']['detonate']> | null;
}

export function emptyOutcome(): InteractionOutcome {
  return {
    fired: [],
    damageMul: 1,
    bonusDamage: 0,
    cancelIncomingStatus: false,
    remove: [],
    add: [],
    chainRadiusMul: 1,
    vfx: [],
    detonate: null,
  };
}

export function ruleMatches(rule: InteractionRule, hit: IncomingHit, target: TargetView, incomingCancelled: boolean): boolean {
  const w = rule.when;
  if (w.element !== undefined && w.element !== hit.element) return false;
  if (w.kinetic !== undefined && w.kinetic !== hit.kinetic) return false;
  if (w.status !== undefined && (incomingCancelled || w.status !== hit.status)) return false;
  return rule.target.some((t) => target.has(t));
}

/**
 * Pure: evaluates the interaction table in order and merges the results.
 * Rules are evaluated against the target as it was before the hit, so one
 * hit can't chain rules (thaw doesn't immediately enable extinguish).
 */
export function resolveInteractions(
  hit: IncomingHit,
  target: TargetView,
  rules: readonly InteractionRule[],
  out: InteractionOutcome = emptyOutcome(),
): InteractionOutcome {
  for (const rule of rules) {
    if (!ruleMatches(rule, hit, target, out.cancelIncomingStatus)) continue;
    const fx = rule.effects;
    out.fired.push(rule);
    out.damageMul *= fx.damageMul;
    out.bonusDamage += fx.bonusDamage;
    out.chainRadiusMul *= fx.chainRadiusMul;
    if (fx.cancelIncomingStatus) out.cancelIncomingStatus = true;
    for (const s of fx.removeStatus) if (!out.remove.includes(s)) out.remove.push(s);
    for (const a of fx.addStatus) out.add.push(a);
    if (fx.vfx) out.vfx.push(fx.vfx);
    if (fx.detonate && !out.detonate) out.detonate = fx.detonate;
  }
  return out;
}

/** Final damage after interaction multipliers. */
export function finalDamage(base: number, o: InteractionOutcome): number {
  return Math.max(0, base * o.damageMul + (base > 0 || o.bonusDamage > 0 ? o.bonusDamage : 0));
}
