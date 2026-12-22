import { describe, expect, it } from 'vitest';
import { tileNoise } from './noiseTexture';

describe('tileNoise', () => {
  const n = tileNoise(64, 8, 3);
  it('is centred and has the spread the surfaces were tuned for', () => {
    const mean = n.reduce((a, b) => a + b, 0) / n.length;
    expect(mean).toBeCloseTo(0, 5);
    expect(Math.sqrt(n.reduce((a, b) => a + b * b, 0) / n.length)).toBeCloseTo(0.27, 3);
  });
  it('tiles without a seam', () => {
    let inside = 0;
    let seam = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 63; x++) inside = Math.max(inside, Math.abs(n[y * 64 + x + 1]! - n[y * 64 + x]!));
      seam = Math.max(seam, Math.abs(n[y * 64]! - n[y * 64 + 63]!));
    }
    expect(seam).toBeLessThanOrEqual(inside * 1.05);
  });
});
