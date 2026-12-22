import { describe, it, expect } from 'vitest';
import { adjustTierForBenchmark, detectTier, percentile, TIERS } from './quality';

describe('quality tiers', () => {
  it('detects sensible starting tiers', () => {
    expect(detectTier({ backend: 'webgpu', deviceMemory: 16, cores: 12, touch: false })).toBe('high');
    expect(detectTier({ backend: 'webgpu', touch: true })).toBe('medium');
    expect(detectTier({ backend: 'webgl2', deviceMemory: 8, cores: 8, touch: false })).toBe('medium');
    expect(detectTier({ backend: 'webgpu', deviceMemory: 2, cores: 8, touch: false })).toBe('low');
  });

  it('benchmark drops slow devices and promotes fast ones once', () => {
    expect(adjustTierForBenchmark('high', 35)).toBe('low');
    expect(adjustTierForBenchmark('high', 22)).toBe('medium');
    expect(adjustTierForBenchmark('medium', 6)).toBe('high');
    expect(adjustTierForBenchmark('high', 6)).toBe('high');
    expect(adjustTierForBenchmark('low', 40)).toBe('low');
  });

  it('cascaded shadows only on high and ultra, and only with shadows on', () => {
    expect(TIERS.low.csm || TIERS.medium.csm).toBe(false);
    expect(TIERS.high.csm && TIERS.ultra.csm).toBe(true);
    for (const t of Object.values(TIERS)) if (t.csm) expect(t.shadows).toBe(true);
  });

  it('tiers scale monotonically', () => {
    const order = ['low', 'medium', 'high', 'ultra'] as const;
    for (let i = 1; i < order.length; i++) {
      expect(TIERS[order[i]!].particlesGlow).toBeGreaterThanOrEqual(TIERS[order[i - 1]!].particlesGlow);
      expect(TIERS[order[i]!].shadowMapSize).toBeGreaterThanOrEqual(TIERS[order[i - 1]!].shadowMapSize);
    }
  });

  it('percentile', () => {
    expect(percentile([1, 2, 3, 4], 75)).toBe(4);
    expect(percentile([], 50)).toBe(0);
  });
});
