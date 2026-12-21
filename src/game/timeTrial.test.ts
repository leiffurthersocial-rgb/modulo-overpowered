import * as THREE from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { TEST_BLOCK } from '../content/levels/testBlock';
import { DECOR_KINDS } from '../content/decor';
import { ActionState, InputSource } from '../input/actions';
import { Physics, GROUPS, type RayHit } from '../physics/physics';
import { expandStairs } from './level';
import { Player } from './player';
import { TimeTrial, medalFor, type RouteDef } from './timeTrial';

const DT = 1 / 60;
const v = (x: number, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const line: RouteDef = { id: 'a', name: 'A', par: 10, points: [[0, 0, 0], [20, 0, 0], [40, 0, 0]] };

describe('TimeTrial', () => {
  it('starts on the first ring, needs rings in order and records the best time', () => {
    const t = new TimeTrial([line]);
    t.fixedUpdate(DT, v(-10), v(0));
    expect(t.events.start).toBe(line);
    t.fixedUpdate(DT, v(0), v(10));
    t.fixedUpdate(DT, v(10, 0, 30), v(40, 0, 0)); // skips ring 1
    expect(t.next).toBe(1);
    t.fixedUpdate(DT, v(10), v(30)); // fast mover passes through ring 1 in one step
    expect(t.events.ring).toBe(1);
    t.fixedUpdate(DT, v(30), v(40));
    expect(t.events.finish).toMatchObject({ medal: 'gold', record: true });
    expect(t.active).toBeNull();
    expect(t.best.a?.time).toBeGreaterThan(0);
    expect(t.best.a?.splits).toHaveLength(2);
  });

  it('does not restart while standing in the start ring, does after leaving it', () => {
    const t = new TimeTrial([line]);
    t.fixedUpdate(DT, v(0), v(0));
    t.fixedUpdate(DT, v(0), v(0));
    expect(t.time).toBe(0); // the clock waits for the runner
    t.fixedUpdate(DT, v(8), v(8));
    expect(t.time).toBeCloseTo(DT);
    t.fixedUpdate(DT, v(0), v(0));
    expect(t.time).toBe(0);
  });

  it('is abandoned by wandering off, so brushing a start ring never leaves a clock running', () => {
    const t = new TimeTrial([line]);
    t.fixedUpdate(DT, v(0), v(0));
    t.fixedUpdate(DT, v(0, 0, 10), v(0, 0, 70));
    expect(t.active).toBeNull();
    expect(t.events.abandoned).toBe(true);
  });

  it('reports the gap to the best run at each ring', () => {
    const t = new TimeTrial([line], { a: { time: 9, splits: [4, 9], path: [] } });
    t.fixedUpdate(DT, v(0), v(0));
    t.fixedUpdate(3, v(8), v(18));
    expect(t.events.delta).toBeCloseTo(-1);
  });

  it('a loop can finish in its own start ring', () => {
    const loop: RouteDef = { ...line, points: [[0, 0, 0], [20, 0, 0], [0, 0, 0]] };
    const t = new TimeTrial([loop]);
    for (const x of [0, 10, 20, 10, 0]) t.fixedUpdate(DT, v(x), v(x));
    expect(t.events.finish).not.toBeNull();
  });

  it('gives up after a long time, and grades by par', () => {
    const t = new TimeTrial([line]);
    t.fixedUpdate(DT, v(0), v(0));
    t.fixedUpdate(100, v(8), v(8));
    expect(t.events.abandoned).toBe(true);
    expect([medalFor(9, 10), medalFor(12, 10), medalFor(20, 10)]).toEqual(['gold', 'silver', 'bronze']);
  });
});

/** A simple runner: steers at the next ring, jumps at edges and walls, double-jumps when falling. No powers. */
describe('every route can be run on foot', () => {
  let physics: Physics;
  const ray: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
  beforeAll(async () => {
    physics = await Physics.create();
    const e = new THREE.Euler();
    const q = new THREE.Quaternion();
    const D = Math.PI / 180;
    for (const b of [...TEST_BLOCK.blocks, ...expandStairs(TEST_BLOCK)]) {
      if (!b.collider) continue;
      q.setFromEuler(e.set(b.rot[0] * D, b.rot[1] * D, b.rot[2] * D));
      physics.addStatic({ shape: 'box', size: b.size }, v(...b.pos), { x: q.x, y: q.y, z: q.z, w: q.w });
    }
    for (const d of TEST_BLOCK.decor) {
      const c = DECOR_KINDS.get(d.kind)?.collider;
      if (!c) continue;
      const at = v(...c.offset).applyAxisAngle(v(0, 1), d.yaw * D).add(v(...d.pos));
      q.setFromAxisAngle(v(0, 1), d.yaw * D);
      physics.addStatic({ shape: c.shape, size: c.shape === 'cylinder' ? [c.size[0], c.size[1], 0] : c.size }, at, { x: q.x, y: q.y, z: q.z, w: q.w });
    }
    physics.step();
  });

  it.each(TEST_BLOCK.routes.map((r) => [r.id, r] as const))('%s', (_id, route) => {
    const trial = new TimeTrial([route]);
    const p = new Player(physics);
    const input = new ActionState();
    const [a, b] = [route.points[0]!, route.points[1]!];
    const yawTo = (x: number, z: number): number => Math.atan2(-(x - p.pos.x), -(z - p.pos.z));
    p.teleport(v(...a), Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])));
    input.setMove(InputSource.Script, 0, 1);
    input.setButton('sprint', InputSource.Script, true);
    let held = 0;
    let finish = 0;
    let log = '';
    for (let i = 0; i < 60 * 60 && !finish; i++) {
      const n = route.points[Math.min(trial.next, route.points.length - 1)]!;
      p.viewYaw = yawTo(n[0], n[2]);
      const fx = -Math.sin(p.viewYaw);
      const fz = -Math.cos(p.viewYaw);
      const floorAhead = physics.raycast(p.pos.x + fx * 0.9, p.pos.y, p.pos.z + fz * 0.9, 0, -1, 0, 1.6, GROUPS.queryStatic, ray);
      const wall = physics.raycast(p.pos.x, p.pos.y - 0.3, p.pos.z, fx, 0, fz, 1.6, GROUPS.queryStatic, ray);
      const below = n[1] < p.pos.y - 3; // dropping to the next ring: just run off
      // Only trust a landing that is clearly below the feet, one stride ahead.
      const landing = physics.raycast(p.pos.x + fx * 0.8, p.pos.y - 1, p.pos.z + fz * 0.8, 0, -1, 0, 3, GROUPS.queryStatic, ray);
      const wantJump = p.grounded ? (!floorAhead && !below) || wall : p.velocity.y < -1 && !below && (!landing || wall) && p.pos.y < n[1] + 1.5;
      if (held > 0 && --held === 0) input.setButton('jump', InputSource.Script, false);
      else if (held === 0 && wantJump) {
        input.setButton('jump', InputSource.Script, true);
        held = 18;
      }
      input.resolveMove();
      p.fixedUpdate(DT, input, { drain: () => true });
      physics.step();
      input.consumeEdges();
      trial.fixedUpdate(DT, p.prevPos, p.pos);
      if (trial.events.finish) finish = trial.events.finish.time;
      if (i % 30 === 0) log += `${trial.next}:${p.pos.x.toFixed(0)},${p.pos.y.toFixed(1)},${p.pos.z.toFixed(0)} `;
    }
    expect(finish, log.slice(0, 1500)).toBeGreaterThan(0);
    // Sprint and jump alone earns silver; gold asks for slides or powers.
    expect(finish).toBeLessThan(route.par * 1.3);
    expect(finish).toBeGreaterThan(route.par);
  });
});
