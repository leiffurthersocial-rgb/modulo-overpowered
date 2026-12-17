import { describe, expect, it } from 'vitest';
import { STATUS_DEFS } from '../content/statuses';
import {
  applyStatus,
  gravityMultiplier,
  isImmobilized,
  isStunned,
  knockbackMultiplier,
  moveMultiplier,
  removeStatus,
  tickStatuses,
  type StatusEvent,
  type StatusSet,
} from './statusMath';

const defs = STATUS_DEFS;
const fresh = (): { set: StatusSet; out: StatusEvent[] } => ({ set: new Map(), out: [] });

describe('status math', () => {
  it('weightless lowers gravity and raises knockback until it expires', () => {
    const { set, out } = fresh();
    expect(gravityMultiplier(set, defs)).toBe(1);
    applyStatus(set, defs, 'weightless', 1, 1, out);
    expect(gravityMultiplier(set, defs)).toBeLessThan(0.2);
    expect(knockbackMultiplier(set, defs)).toBeGreaterThan(1.5);
    tickStatuses(set, defs, 1.1, () => 0.5, out);
    expect(gravityMultiplier(set, defs)).toBe(1);
  });

  it('rejects unknown statuses', () => {
    const { set, out } = fresh();
    expect(applyStatus(set, defs, 'nope', 1, 1, out)).toBe(false);
    expect(set.size).toBe(0);
  });

  it('additive stacking is capped at maxMagnitude and keeps the longest duration', () => {
    const { set, out } = fresh();
    applyStatus(set, defs, 'burning', 1.5, 2, out);
    applyStatus(set, defs, 'burning', 1.5, 1, out);
    const b = set.get('burning')!;
    expect(b.magnitude).toBe(defs.get('burning')!.maxMagnitude);
    expect(b.remaining).toBe(2);
  });

  it('chilled turns into frozen at full magnitude', () => {
    const { set, out } = fresh();
    applyStatus(set, defs, 'chilled', 0.5, 4, out);
    expect(moveMultiplier(set, defs)).toBeCloseTo(1 - 0.6 * 0.5);
    expect(set.has('frozen')).toBe(false);
    applyStatus(set, defs, 'chilled', 0.5, 4, out);
    expect(set.has('chilled')).toBe(false);
    expect(set.has('frozen')).toBe(true);
    expect(out.some((e) => e.type === 'transformed' && e.from === 'chilled' && e.to === 'frozen')).toBe(true);
    expect(isImmobilized(set, defs)).toBe(true);
    expect(moveMultiplier(set, defs)).toBe(0);
    expect(knockbackMultiplier(set, defs)).toBeCloseTo(0.4);
  });

  it('burning deals damage per interval scaled by magnitude', () => {
    const { set, out } = fresh();
    applyStatus(set, defs, 'burning', 1, 3, out);
    out.length = 0;
    tickStatuses(set, defs, 1.0, () => 1, out);
    const dots = out.filter((e) => e.type === 'dot');
    expect(dots).toHaveLength(2);
    const total = dots.reduce((a, e) => a + (e.type === 'dot' ? e.damage : 0), 0);
    expect(total).toBeCloseTo(defs.get('burning')!.dot!.damagePerSecond);
  });

  it('spread uses the injected rng', () => {
    const a = fresh();
    applyStatus(a.set, defs, 'burning', 1, 5, a.out);
    tickStatuses(a.set, defs, 0.75, () => 0, a.out);
    expect(a.out.some((e) => e.type === 'spread')).toBe(true);
    const b = fresh();
    applyStatus(b.set, defs, 'burning', 1, 5, b.out);
    tickStatuses(b.set, defs, 0.75, () => 0.99, b.out);
    expect(b.out.some((e) => e.type === 'spread')).toBe(false);
  });

  it('statuses expire and stun is reported', () => {
    const { set, out } = fresh();
    applyStatus(set, defs, 'shocked', 1, 0.5, out);
    expect(isStunned(set, defs)).toBe(true);
    expect(knockbackMultiplier(set, defs)).toBeCloseTo(1.2);
    tickStatuses(set, defs, 0.6, () => 1, out);
    expect(set.size).toBe(0);
    expect(out.at(-1)).toEqual({ type: 'expired', status: 'shocked' });
    expect(isStunned(set, defs)).toBe(false);
  });

  it('removeStatus reports only real removals', () => {
    const { set, out } = fresh();
    expect(removeStatus(set, 'wet', out)).toBe(false);
    applyStatus(set, defs, 'wet', 1, 5, out);
    expect(removeStatus(set, 'wet', out)).toBe(true);
  });
});
