import { beforeAll, describe, expect, it } from 'vitest';
import { GROUPS, Physics, type RayHit } from './physics';

let physics: Physics;
beforeAll(async () => {
  physics = await Physics.create();
});

const ID = { x: 0, y: 0, z: 0, w: 1 };

describe('prop collision groups', () => {
  it('fixed props block static-world rays (camera, wall-run) and are still found by power queries', () => {
    const e = 7;
    physics.addDynamic(e, { shape: 'box', size: [2.4, 1.4, 2.4] }, 1, { x: 10, y: 0.7, z: 0 }, ID, { fixed: true });
    physics.step();
    const hit = { distance: 0 } as RayHit;
    expect(physics.raycast(0, 0.7, 0, 1, 0, 0, 20, GROUPS.queryStatic, hit)).toBe(true);
    const out: number[] = [];
    expect(physics.overlapSphere(10, 0.7, 0, 2, GROUPS.queryBodies, out)).toBeGreaterThan(0);
    expect(out).toContain(e);
  });

  it('dynamic props are not part of the static world', () => {
    physics.addDynamic(8, { shape: 'box', size: [1, 1, 1] }, 40, { x: 0, y: 0.5, z: 30 }, ID);
    physics.step();
    const hit = { distance: 0 } as RayHit;
    expect(physics.raycast(0, 0.5, 20, 0, 0, 1, 20, GROUPS.queryStatic, hit)).toBe(false);
  });
});
