import { describe, expect, it } from 'vitest';
import { FrameLimiter } from './frameLimiter';

/** Frames per second over 10 s on a display with this refresh rate (timestamps in whole ms, like Safari). */
function run(hz: number, limit: number): number {
  const l = new FrameLimiter();
  let n = 0;
  for (let i = 0; i < hz * 10; i++) if (l.ready(5000 + Math.round((i * 1000) / hz), limit)) n++;
  return n / 10;
}

describe('FrameLimiter', () => {
  it.each([
    [60, 30, 30],
    [60, 60, 60],
    [60, 120, 60],
    [120, 60, 60],
    [120, 30, 30],
    [120, 120, 120],
    [144, 60, 60],
    [120, 0, 120],
  ])('%i Hz limited to %i gives %i', (hz, limit, fps) => {
    expect(Math.abs(run(hz, limit) - fps)).toBeLessThan(0.6);
  });

  it('does not rush after a hitch', () => {
    const l = new FrameLimiter();
    expect(l.ready(1000, 30)).toBe(true);
    expect(l.ready(2000, 30)).toBe(true);
    expect(l.ready(2008, 30)).toBe(false);
    expect(l.ready(2017, 30)).toBe(false);
    expect(l.ready(2033, 30)).toBe(true);
  });
});
