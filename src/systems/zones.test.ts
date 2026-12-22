import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ZoneSchema } from '../powers/schema';
import type { PowerInstance } from '../powers/runtime';
import { ZoneSystem } from './zones';

/** Flat ground at y = 0, an optional wall, and one body per given position. */
function setup(bodies: THREE.Vector3[], wallZ = -Infinity) {
  const pushes: { e: number; from: THREE.Vector3; force: number }[] = [];
  const hits: number[] = [];
  const orbits: number[][] = [];
  const physics = {
    raycast: (_x: number, y: number, z: number, _dx: number, dy: number, dz: number, len: number, _g: number, out: { y: number }) => {
      if (dy < 0) return (out.y = 0), y <= len;
      return dz < 0 && z - len < wallZ;
    },
    overlapSphere: (_x: number, _y: number, _z: number, _r: number, _g: number, out: number[]) => bodies.map((_, i) => (out[i] = i)).length,
  };
  const world = { held: -1, transform: { get: (e: number) => ({ pos: bodies[e]! }) } };
  const combat = {
    hit: (e: number) => hits.push(e),
    push: (e: number, from: THREE.Vector3, force: number) => pushes.push({ e, from: from.clone(), force }),
    orbit: (_e: number, _c: THREE.Vector3, radius: number, speed: number, cx: number, cz: number) => orbits.push([radius, speed, cx, cz]),
  };
  const zones = new ZoneSystem(physics as never, world as never, combat as never);
  const inst = { charge: 0, element: 'water', targetPoint: new THREE.Vector3() } as unknown as PowerInstance;
  return { zones, inst, pushes, hits, orbits };
}
const zone = (extra: object) => ZoneSchema.parse({ type: 'zone', origin: 'self', radius: 1.5, duration: 1, tickInterval: 0.1, ...extra });
const run = (z: ZoneSystem, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) z.fixedUpdate(1 / 60);
};
const north = new THREE.Vector3(0, -0.4, -1);

describe('zones', () => {
  it('a travelling lane rolls along the flattened aim and takes the target point with it', () => {
    const { zones, inst } = setup([]);
    zones.spawn(inst, zone({ travel: 12, width: 10 }), new THREE.Vector3(), north);
    run(zones, 0.5);
    expect(inst.targetPoint.z).toBeCloseTo(-6, 0);
    expect(inst.targetPoint.x).toBeCloseTo(0);
  });

  it('a lane hits across its width only, and carries bodies along its heading', () => {
    const { zones, inst, hits, pushes } = setup([new THREE.Vector3(4, 0, 0), new THREE.Vector3(8, 0, 0), new THREE.Vector3(0, 0, 5)]);
    zones.spawn(inst, zone({ width: 10, force: 4 }), new THREE.Vector3(), north);
    run(zones, 0.05);
    expect(hits).toEqual([0]);
    const dir = new THREE.Vector3(4, 0, 0).sub(pushes[0]!.from);
    expect(dir.z).toBeCloseTo(-1);
    expect(dir.x).toBeCloseTo(0);
  });

  it('stops at a wall', () => {
    const { zones, inst } = setup([], -5);
    zones.spawn(inst, zone({ travel: 12, width: 10 }), new THREE.Vector3(), north);
    run(zones, 0.9);
    expect(zones.zones.some((z) => z.active)).toBe(false);
    expect(inst.targetPoint.z).toBeGreaterThan(-5);
  });

  it('swirl steers bodies into an orbit that travels with the zone', () => {
    const { zones, inst, orbits } = setup([new THREE.Vector3(3, 0, 0)]);
    zones.spawn(inst, zone({ radius: 5, swirl: 9, travel: 3 }), new THREE.Vector3(), north);
    run(zones, 0.05);
    expect(orbits[0]![0]).toBeCloseTo(2.5);
    expect(orbits[0]![1]).toBe(9);
    expect(orbits[0]![3]).toBeCloseTo(-3);
  });
});
