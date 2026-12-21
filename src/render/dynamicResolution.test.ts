import { describe, expect, it } from 'vitest';
import { DynamicResolution } from './dynamicResolution';

const run = (d: DynamicResolution, ms: number, seconds: number) => {
  let changes = 0;
  for (let t = 0; t < seconds; t += ms / 1000) if (d.update(ms / 1000)) changes++;
  return changes;
};

describe('DynamicResolution', () => {
  it('stays at full resolution on budget', () => {
    const d = new DynamicResolution();
    expect(run(d, 16.7, 30)).toBe(0);
    expect(d.scale).toBe(1);
  });

  it('steps down under load, but never below the floor', () => {
    const d = new DynamicResolution();
    run(d, 30, 2.5);
    expect(d.scale).toBeLessThan(1);
    run(d, 30, 30);
    expect(d.scale).toBe(0.6);
  });

  it('recovers after a stable stretch and backs off when that fails', () => {
    const d = new DynamicResolution();
    run(d, 25, 1.02);
    expect(d.scale).toBe(0.9);
    run(d, 16.7, 10);
    expect(d.scale).toBe(1);
    run(d, 25, 1.02);
    expect(d.scale).toBe(0.9);
    // The raise failed: the second retry waits longer than the first.
    run(d, 16.7, 10);
    expect(d.scale).toBe(0.9);
    run(d, 16.7, 10);
    expect(d.scale).toBe(1);
  });

  it('ignores hitches such as tab switches', () => {
    const d = new DynamicResolution();
    for (let i = 0; i < 20; i++) d.update(2);
    expect(d.scale).toBe(1);
  });
});
