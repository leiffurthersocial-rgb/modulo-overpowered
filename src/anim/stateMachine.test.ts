import { describe, it, expect } from 'vitest';
import { BlendState, OverlayState, selectState, type AnimParams } from './stateMachine';

const base: AnimParams = {
  speed: 0,
  verticalSpeed: 0,
  grounded: true,
  flying: false,
  dashing: false,
  slamming: false,
  sliding: false,
  sinceLanded: 10,
  landImpact: 0,
  airTime: 0,
};

describe('selectState', () => {
  it('picks locomotion by speed', () => {
    expect(selectState(base)).toBe('idle');
    expect(selectState({ ...base, speed: 4 })).toBe('walk');
    expect(selectState({ ...base, speed: 11 })).toBe('run');
  });

  it('airborne: jump while rising, fall after a beat', () => {
    expect(selectState({ ...base, grounded: false, verticalSpeed: 6, airTime: 0.1 })).toBe('jump');
    expect(selectState({ ...base, grounded: false, verticalSpeed: -3, airTime: 0.5 })).toBe('fall');
    // brief ungrounded moments (stairs) don't flicker to fall
    expect(selectState({ ...base, grounded: false, verticalSpeed: -1, airTime: 0.05 })).toBe('idle');
  });

  it('hard landings play land, soft ones do not', () => {
    expect(selectState({ ...base, sinceLanded: 0.05, landImpact: 15 })).toBe('land');
    expect(selectState({ ...base, sinceLanded: 0.05, landImpact: 4 })).toBe('idle');
  });

  it('action states take priority', () => {
    expect(selectState({ ...base, dashing: true, flying: true })).toBe('dash');
    expect(selectState({ ...base, flying: true, speed: 20 })).toBe('fly_forward');
    expect(selectState({ ...base, slamming: true, grounded: false, airTime: 1 })).toBe('slam');
  });
});

describe('BlendState', () => {
  it('weights always sum to 1 and converge to the target', () => {
    const b = new BlendState();
    const seq = ['walk', 'run', 'jump', 'fall', 'land', 'idle'] as const;
    for (const s of seq) {
      for (let i = 0; i < 10; i++) {
        b.update(s, 1 / 60);
        const sum = b.weights.reduce((a, x) => a + x, 0);
        expect(sum).toBeCloseTo(1, 4);
      }
    }
    for (let i = 0; i < 60; i++) b.update('idle', 1 / 60);
    expect(b.weight('idle')).toBeCloseTo(1, 3);
  });
});

describe('OverlayState', () => {
  it('fades in and out', () => {
    const o = new OverlayState();
    for (let i = 0; i < 30; i++) o.update('charge', 1 / 60);
    expect(o.weight).toBeGreaterThan(0.9);
    for (let i = 0; i < 120; i++) o.update('none', 1 / 60);
    expect(o.weight).toBe(0);
    expect(o.current).toBe('none');
  });
});
