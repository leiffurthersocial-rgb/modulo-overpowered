import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GameWorld, makeTransform } from '../game/world';
import { damageDummy, hitStyle } from './bodies';

function dummyWorld() {
  const world = new GameWorld();
  const e = world.entities.create();
  world.transform.add(e, makeTransform(new THREE.Vector3()));
  world.dummy.add(e, { hp: 100, maxHp: 100, stun: 0, flash: 0, flashEl: 'kinetic', jolt: 0, displaced: 0 });
  return { world, e, d: world.dummy.get(e)! };
}

describe('dummy hit reactions', () => {
  it('records the hitting element and starts its tremble', () => {
    const { world, e, d } = dummyWorld();
    damageDummy(world, e, 20, 0, 'lightning');
    expect(d.flashEl).toBe('lightning');
    expect(d.flash).toBe(1);
    expect(d.jolt).toBeGreaterThan(0);
  });

  it('bigger hits tremble longer, and a small tick never shortens a running tremble', () => {
    const { world, e, d } = dummyWorld();
    damageDummy(world, e, 30, 0, 'kinetic');
    const big = d.jolt;
    damageDummy(world, e, 1, 0, 'kinetic');
    expect(d.jolt).toBe(big);
    const { world: w2, e: e2, d: d2 } = dummyWorld();
    damageDummy(w2, e2, 3, 0, 'kinetic');
    expect(big).toBeGreaterThan(d2.jolt);
  });

  it('zero damage only stuns', () => {
    const { world, e, d } = dummyWorld();
    damageDummy(world, e, 0, 1.5, 'fire');
    expect(d.flash).toBe(0);
    expect(d.jolt).toBe(0);
    expect(d.flashEl).toBe('kinetic');
    expect(d.stun).toBeCloseTo(1.5);
  });

  it('unknown elements fall back to a default style', () => {
    expect(hitStyle('plasma')).toBe(hitStyle('nope'));
    expect(hitStyle('fire')).not.toBe(hitStyle('nope'));
  });
});
