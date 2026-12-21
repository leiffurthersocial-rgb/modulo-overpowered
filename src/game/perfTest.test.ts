import { describe, expect, it } from 'vitest';
import { PERF_STEPS, summarize, verdict, type PerfRow } from './perfTest';

const row = (id: string, avg: number, js = 4): PerfRow => summarize(id, id, [avg, avg], [js], 100, 1000);

describe('performance report', () => {
  it('names the feature that saves the most', () => {
    const v = verdict([row('plaza', 20), row('base', 25), row('half', 17), row('shadows', 22), row('post', 24.8)]);
    expect(v).toContain('Slowest view: base, 40 fps');
    expect(v).toMatch(/half 8\.0 ms, shadows 3\.0 ms\.$/);
  });

  it('says so when the display rate hides the answer, or the CPU is the limit', () => {
    expect(verdict([row('base', 16.7), row('half', 16.7)])).toContain('refresh rate');
    expect(verdict([row('base', 30, 28)])).toContain('JavaScript');
  });

  it('has one baseline and unique steps', () => {
    expect(new Set(PERF_STEPS.map((s) => s.id)).size).toBe(PERF_STEPS.length);
    expect(PERF_STEPS.some((s) => s.id === 'base')).toBe(true);
  });
});
