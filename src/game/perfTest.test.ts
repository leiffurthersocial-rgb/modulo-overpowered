import { describe, expect, it } from 'vitest';
import { PERF_STEPS, recommend, verdict, type PerfRow } from './perfTest';
import { SCENARIOS } from '../content/scenarios';

const row = (id: string, avg: number, gpu = NaN, js = 4, frames = 100): PerfRow => ({ id, label: id, frames, avg, p95: avg, worst: avg, js, submit: 2, gpu, draws: 100, tris: 1000 });

describe('performance report', () => {
  it('names the features that save the most, from frame time without a GPU timer', () => {
    const v = verdict([row('plaza', 20), row('base', 25), row('half', 17), row('shadows', 22), row('post', 24.8)]);
    expect(v).toContain('Slowest scene: plaza, 50 fps');
    expect(v).toContain('half 8.0 ms, shadows 3.0 ms.');
  });

  it('sees feature costs behind the display cap when GPU time is known', () => {
    expect(verdict([row('base', 16.7, 12), row('shadows', 16.7, 8)])).toContain('shadows 4.0 ms');
    expect(verdict([row('base', 16.7), row('shadows', 16.7)])).toContain('hidden');
  });

  it('says when the processor is the limit', () => {
    expect(verdict([row('base', 30, NaN, 28)])).toContain('processor');
    expect(verdict([row('base', 16.7, 5, 9)])).toContain('processor');
  });

  it('never reports numbers for a frozen picture', () => {
    const v = verdict([row('plaza', 16.7, 1, 4, 0), row('base', 16.7, 5)]);
    expect(v).toContain('stopped drawing in 1 of 2');
  });

  it('recommends the highest level with headroom', () => {
    const tiers = (h: number, u: number) => [row('low:view', 16.7, 3), row('medium:view', 16.7, 6), row('high:view', 16.7, h), row('high:combat', 16.7, h), row('ultra:view', 16.7, u)];
    expect(recommend(tiers(11, 15))).toBe('high');
    expect(recommend(tiers(14, 12))).toBe('medium');
    expect(recommend([row('base', 16.7)])).toBeNull();
  });

  it('has unique steps, a baseline, every quality level and real scenarios', () => {
    expect(new Set(PERF_STEPS.map((s) => s.id)).size).toBe(PERF_STEPS.length);
    expect(PERF_STEPS.some((s) => s.id === 'base')).toBe(true);
    expect(PERF_STEPS.filter((s) => s.group === 'tier')).toHaveLength(8);
    for (const s of PERF_STEPS) if (s.spawn) expect(SCENARIOS.some((x) => x.id === s.spawn)).toBe(true);
  });
});
