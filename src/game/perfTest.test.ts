import { describe, expect, it } from 'vitest';
import { isNoop, PERF_STEPS } from './perfTest';
import { displayInterval, isReal, recommend, savings, trimmedMean, verdict, type PerfRow } from './perfReport';
import { TIERS } from '../render/quality';
import { SCENARIOS } from '../content/scenarios';

const HZ60 = 1000 / 60;
const row = (id: string, cost: number, o: Partial<PerfRow> = {}): PerfRow => ({
  id, label: id, group: id.includes(':') ? 'tier' : 'feature', fps: 60, p95: 17, worst: 18, missed: 0, sim: 2, submit: 1, cost, err: 0.05, draws: 100, tris: 1000, ...o,
});

describe('performance report', () => {
  it('averages out a 1 ms clock and ignores hitches', () => {
    // True value 5.4 ms, clock rounded to whole ms, plus two garbage collections.
    const e = trimmedMean([5, 6, 5, 5, 6, 5, 6, 5, 30, 41, 5, 6]);
    expect(e.ms).toBeGreaterThan(5.1);
    expect(e.ms).toBeLessThan(6.1);
    expect(trimmedMean([]).ms).toBeNaN();
  });

  it('finds the display rate despite dropped frames', () => {
    expect(displayInterval([16, 17, 17, 33, 16, 17, 50, 17])).toBeCloseTo(16.7, 0);
    expect(displayInterval([33, 34, 33, 33])).toBeCloseTo(33.3, 0);
  });

  it('compares each feature with the baselines around it, so heat does not count as a feature', () => {
    const s = savings([row('base', 10), row('shadows', 9), row('ao', 12), row('base2', 13)]);
    expect(s.find((x) => x.id === 'shadows')!.ms).toBeCloseTo(2);
    expect(s.find((x) => x.id === 'ao')!.ms).toBeCloseTo(0);
    expect(s.filter(isReal).map((x) => x.id)).toEqual(['shadows']);
  });

  it('does not claim savings inside the noise', () => {
    expect(savings([row('base', 10, { err: 0.5 }), row('bloom', 9.2, { err: 0.5 })]).filter(isReal)).toEqual([]);
  });

  it('recommends the highest level with headroom and never one above a failure', () => {
    const t = (h: number, u: number) => [row('low:view', 3), row('medium:view', 6), row('high:view', h), row('ultra:view', u)];
    expect(recommend(t(11, 15))).toBe('high');
    expect(recommend(t(14, 12))).toBe('medium');
    expect(recommend([row('low:view', 3), row('medium:view', 5, { failed: 'crash' }), row('high:view', 5)])).toBe('low');
    expect(recommend([row('low:view', 3, { sim: 20 }), row('medium:view', 3, { sim: 20 })])).toBe('low');
    expect(recommend([row('base', 5)])).toBeNull();
    expect(verdict([row('low:view', 40)], HZ60)).toContain('Even low is too heavy');
  });

  it('explains failures, Low Power Mode, heat and the processor limit', () => {
    const tour = row('plaza', 4, { group: 'tour', sim: 9 });
    expect(verdict([tour], HZ60)).toContain('processor');
    expect(verdict([tour], 33.3)).toContain('Low Power Mode');
    expect(verdict([row('roofs', NaN, { failed: 'not drawn' }), tour], HZ60)).toContain('1 of 2 steps failed');
    expect(verdict([row('base', 10), row('base4', 13)], HZ60)).toContain('30%');
  });

  it('has unique steps, baselines around every feature and real scenarios', () => {
    expect(new Set(PERF_STEPS.map((s) => s.id)).size).toBe(PERF_STEPS.length);
    const f = PERF_STEPS.filter((s) => s.group === 'feature');
    expect(f[0]!.id).toBe('base');
    expect(f[f.length - 1]!.id).toMatch(/^base/);
    for (const s of PERF_STEPS) if (s.spawn) expect(SCENARIOS.some((x) => x.id === s.spawn)).toBe(true);
  });

  it('leaves out features the level does not use', () => {
    const ids = (q: keyof typeof TIERS) => PERF_STEPS.filter((s) => !isNoop(s, TIERS[q])).map((s) => s.id);
    expect(ids('low')).not.toContain('bloom');
    expect(ids('ultra')).toContain('ao');
    expect(ids('low')).toContain('half');
  });
});
