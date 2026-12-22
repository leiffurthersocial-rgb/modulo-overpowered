import { describe, it, expect } from 'vitest';
import { FixedStepClock, FIXED_DT } from './clock';

describe('FixedStepClock', () => {
  it('runs one step per 60 Hz frame', () => {
    const c = new FixedStepClock();
    let steps = 0;
    for (let i = 0; i < 60; i++) steps += c.advance(FIXED_DT);
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
  });

  it('runs two steps per 30 Hz frame and keeps alpha in [0,1)', () => {
    const c = new FixedStepClock();
    const steps = c.advance(2 * FIXED_DT + 0.001);
    expect(steps).toBe(2);
    expect(c.alpha).toBeGreaterThanOrEqual(0);
    expect(c.alpha).toBeLessThan(1);
  });

  it('caps steps after a long stall', () => {
    const c = new FixedStepClock();
    expect(c.advance(5)).toBeLessThanOrEqual(5);
    expect(c.accumulator).toBe(0);
  });

  it('hit-stop freezes simulation then resumes', () => {
    const c = new FixedStepClock();
    c.addHitStop(0.05);
    expect(c.advance(0.03)).toBe(0);
    expect(c.advance(0.03)).toBe(0);
    expect(c.advance(FIXED_DT * 1.01)).toBe(1);
  });

  it('time-scale effects slow the sim and expire', () => {
    const c = new FixedStepClock();
    c.pushTimeScale(0.25, 0.5);
    let steps = 0;
    for (let i = 0; i < 30; i++) steps += c.advance(FIXED_DT);
    expect(steps).toBeLessThan(15);
    for (let i = 0; i < 120; i++) c.advance(FIXED_DT);
    expect(c.timeScale).toBeCloseTo(1, 2);
  });

  it('stacked time-scales use the minimum', () => {
    const c = new FixedStepClock();
    c.baseScale = 0.5;
    c.pushTimeScale(0.2, 1);
    expect(c.targetScale).toBe(0.2);
  });
});
