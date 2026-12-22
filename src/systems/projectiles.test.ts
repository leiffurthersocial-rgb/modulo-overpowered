import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { ProjectileSchema } from '../powers/schema';
import type { PowerInstance } from '../powers/runtime';
import { ProjectileSystem } from './projectiles';

function setup(bodies: THREE.Vector3[], target?: THREE.Vector3) {
  const impacts: number[] = [];
  let expired = 0;
  const physics = {
    raycast: () => false,
    overlapSphere: (x: number, y: number, z: number, r: number, _g: number, out: number[]) => {
      let n = 0;
      bodies.forEach((b, i) => {
        if (b.distanceTo(new THREE.Vector3(x, y, z)) < r + 0.4) out[n++] = i;
      });
      return n;
    },
  };
  const last = new THREE.Vector3();
  const sys = new ProjectileSystem(new THREE.Scene(), physics as never, { body: null } as never, {
    onImpact: (inst) => impacts.push(inst.impactEntity),
    onExpire: () => expired++,
    onTrail: (pos) => last.copy(pos),
    seek: (_p, _d, out) => (target ? (out.copy(target), true) : false),
  });
  const inst = { charge: 0, color: '#ffffff', pending: 1, impactPoint: new THREE.Vector3(), impactEntity: -1 } as unknown as PowerInstance;
  const fire = (extra: object, seconds: number) => {
    sys.spawn(inst, ProjectileSchema.parse({ type: 'projectile', speed: 20, radius: 0.3, lifetime: 1, ...extra }), new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
    for (let i = 0; i < Math.round(seconds * 60); i++) sys.fixedUpdate(1 / 60);
  };
  return { sys, inst, impacts, last, fire, expired: () => expired };
}
const row = [3, 6, 9, 12].map((z) => new THREE.Vector3(0, 0, -z));

describe('projectiles', () => {
  it('stop at the first body by default', () => {
    const t = setup(row);
    t.fire({}, 1.2);
    expect(t.impacts).toEqual([0]);
    expect(t.inst.pending).toBe(0);
  });

  it('pierce hits each body once, then stops when used up', () => {
    const t = setup(row);
    t.fire({ pierce: 2 }, 1.2);
    expect(t.impacts).toEqual([0, 1, 2]);
    expect(t.inst.pending).toBe(0);
  });

  it('a piercing projectile that outlives its targets expires once', () => {
    const t = setup(row);
    t.fire({ pierce: 9 }, 1.2);
    expect(t.impacts).toEqual([0, 1, 2, 3]);
    expect(t.expired()).toBe(1);
    expect(t.inst.pending).toBe(0);
  });

  it('homing curves toward the target at the same speed', () => {
    const target = new THREE.Vector3(6, 0, -12);
    const straight = setup([], target);
    straight.fire({}, 0.6);
    const homing = setup([], target);
    homing.fire({ homing: 180 }, 0.6);
    expect(straight.last.x).toBeCloseTo(0);
    expect(homing.last.distanceTo(target)).toBeLessThan(straight.last.distanceTo(target));
    expect(homing.last.x).toBeGreaterThan(3);
  });
});
