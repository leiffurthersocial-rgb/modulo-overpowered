import { describe, expect, it } from 'vitest';
import { ActionState } from './stateMachine';

describe('ActionState', () => {
  it('fades in, holds, fades out and clears', () => {
    const a = new ActionState();
    a.play('jab', 0.3, 0.1, 0.2);
    a.update(0.05);
    expect(a.weight).toBeCloseTo(0.5, 5);
    a.update(0.1);
    expect(a.weight).toBe(1);
    a.update(0.25); // t = 0.4, 0.1 into the fade-out
    expect(a.weight).toBeCloseTo(0.5, 5);
    a.update(0.2);
    expect(a.current).toBeNull();
    expect(a.weight).toBe(0);
  });

  it('restarts on a new play and bumps the serial', () => {
    const a = new ActionState();
    a.play('jab', 0.3);
    a.update(0.2);
    const s = a.serial;
    a.play('cross', 0.3);
    expect(a.serial).toBe(s + 1);
    expect(a.time).toBe(0);
    expect(a.current).toBe('cross');
  });
});
