import { describe, expect, it } from 'vitest';
import type { QualityTier } from '../settings/settings';
import { QualityGovernor, RefreshRate, targetFps } from './qualityGovernor';

const COST: Record<QualityTier, number> = { low: 0.35, medium: 0.6, high: 1, ultra: 1.6 };

/** Simulated device: fixed time plus time per pixel and level, shown at the display rate or the goal. */
function play(g: QualityGovernor, o: { goal: number; gpu: number; fixed?: number; hz?: number; seconds: number }) {
  let changes = 0;
  for (let t = 0; t < o.seconds; ) {
    const ms = Math.max(1000 / Math.min(o.goal, o.hz ?? 60), (o.fixed ?? 0) + o.gpu * COST[g.tier] * g.scale ** 2);
    t += ms / 1000;
    if (g.update(ms / 1000, o.goal)) changes++;
  }
  return changes;
}
const make = (tier: QualityTier, auto: boolean) => {
  const g = new QualityGovernor();
  g.reset(tier, auto);
  return g;
};

describe('QualityGovernor', () => {
  it('leaves a level that meets the goal alone', () => {
    const g = make('high', true);
    expect(play(g, { goal: 60, gpu: 12, seconds: 60 })).toBe(0);
    expect([g.tier, g.scale]).toEqual(['high', 1]);
  });

  it('lowers resolution first, then the level', () => {
    const g = make('high', true);
    play(g, { goal: 60, gpu: 20, seconds: 8 });
    expect(g.tier).toBe('high');
    expect(g.scale).toBeLessThan(1);
    play(g, { goal: 60, gpu: 90, seconds: 30 });
    expect(g.tier).toBe('low');
  });

  it('a chosen level is never changed, only its resolution', () => {
    const g = make('ultra', false);
    play(g, { goal: 60, gpu: 14, seconds: 30 });
    expect(g.tier).toBe('ultra');
    expect(g.scale).toBeLessThan(1);
  });

  it('a lower goal buys better graphics', () => {
    const at60 = make('medium', true);
    const at30 = make('medium', true);
    play(at60, { goal: 60, gpu: 28, seconds: 200 });
    play(at30, { goal: 30, gpu: 28, seconds: 200 });
    expect(at30.tier).toBe('high');
    expect(COST[at60.tier] * at60.scale ** 2).toBeLessThan(COST[at30.tier] * at30.scale ** 2);
  });

  it('settles instead of see-sawing', () => {
    const g = make('high', true);
    play(g, { goal: 60, gpu: 22, seconds: 300 });
    expect(play(g, { goal: 60, gpu: 22, seconds: 300 })).toBeLessThanOrEqual(6);
  });

  it('puts the graphics back when lowering them gains nothing', () => {
    // Low Power Mode: the display itself only runs at 30.
    const g = make('high', true);
    play(g, { goal: 60, gpu: 5, hz: 30, seconds: 30 });
    expect([g.tier, g.scale]).toEqual(['high', 1]);
    const fixed = make('medium', false);
    play(fixed, { goal: 60, gpu: 2, fixed: 40, seconds: 30 });
    expect(fixed.scale).toBe(1);
  });

  it('ignores hitches such as tab switches', () => {
    const g = make('high', true);
    for (let i = 0; i < 20; i++) g.update(2, 60);
    expect(g.scale).toBe(1);
  });
});

describe('target frame rate', () => {
  it('never aims higher than the display', () => {
    const r = new RefreshRate();
    for (let i = 0; i < 100; i++) r.tick(i * 16.67);
    expect(targetFps(120, r.hz)).toBeCloseTo(60, 0);
    for (let i = 0; i < 100; i++) r.tick(5000 + i * 8.33);
    expect(targetFps(120, r.hz)).toBeCloseTo(120, 0);
    expect(targetFps(30, r.hz)).toBe(30);
    expect(targetFps(0, r.hz)).toBe(60);
  });
});
