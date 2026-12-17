import { describe, it, expect } from 'vitest';
import { ActionState, InputSource } from './actions';

describe('ActionState', () => {
  it('latches presses until consumed', () => {
    const s = new ActionState();
    s.setButton('jump', InputSource.Keyboard, true);
    s.setButton('jump', InputSource.Keyboard, false);
    expect(s.wasPressed('jump')).toBe(true);
    expect(s.wasReleased('jump')).toBe(true);
    expect(s.isDown('jump')).toBe(false);
    s.consumeEdges();
    expect(s.wasPressed('jump')).toBe(false);
  });

  it('keeps a button down while any source holds it', () => {
    const s = new ActionState();
    s.setButton('power1', InputSource.Keyboard, true);
    s.setButton('power1', InputSource.Mouse, true);
    s.setButton('power1', InputSource.Keyboard, false);
    expect(s.isDown('power1')).toBe(true);
    s.setButton('power1', InputSource.Mouse, false);
    expect(s.isDown('power1')).toBe(false);
  });

  it('combines and clamps movement from several sources', () => {
    const s = new ActionState();
    s.setMove(InputSource.Keyboard, 1, 1);
    s.setMove(InputSource.Gamepad, 0.5, 0);
    s.resolveMove();
    expect(Math.hypot(s.moveX, s.moveY)).toBeCloseTo(1);
  });
});
