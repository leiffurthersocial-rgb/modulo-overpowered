import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { executeEffect, MAX_EXPLODE_EACH, type AbilityServices } from './primitives';
import { AreaEffectSchema } from './schema';
import type { PowerInstance, PowerRuntime } from './runtime';

/**
 * area_effect against stubbed services: targets sit on the +X axis, `burning` marks which
 * ones carry the status, and the combat stub records hits, pushes, clears and explosions.
 */
function setup(count: number, burning: (i: number) => boolean) {
  const pos = new Map<number, THREE.Vector3>();
  const statuses = new Map<number, Set<string>>();
  for (let i = 0; i < count; i++) {
    pos.set(i + 1, new THREE.Vector3(1 + i * 0.1, 0, 0));
    statuses.set(i + 1, new Set(burning(i) ? ['burning'] : []));
  }
  const log = { hits: [] as number[], pushes: [] as { e: number; origin: THREE.Vector3; force: number }[], cleared: [] as number[], explosions: [] as THREE.Vector3[] };
  const player = { pos: new THREE.Vector3(0, 1, 5), viewYaw: 0 };
  const svc = {
    player,
    aim: { dir: new THREE.Vector3(0, 0, -1), point: new THREE.Vector3() },
    world: { held: -1, transform: { get: (e: number) => (pos.has(e) ? { pos: pos.get(e)! } : undefined) } },
    physics: {
      overlapSphere: (_x: number, _y: number, _z: number, _r: number, _g: number, out: number[]) => {
        let n = 0;
        for (const e of pos.keys()) out[n++] = e;
        return n;
      },
    },
    combat: {
      hasStatus: (e: number, id: string) => statuses.get(e)?.has(id) ?? false,
      clearStatus: (e: number, id: string) => (statuses.get(e)?.delete(id), log.cleared.push(e)),
      hit: (e: number) => log.hits.push(e),
      push: (e: number, origin: THREE.Vector3, force: number) => log.pushes.push({ e, origin: origin.clone(), force }),
      explode: (at: THREE.Vector3) => log.explosions.push(at.clone()),
      hitPlayer: () => {},
    },
  } as unknown as AbilityServices;
  const inst = { source: -1, charge: 0, element: 'fire', areaHits: [] as number[], hitFired: false, impactPoint: new THREE.Vector3(), targetPoint: new THREE.Vector3() } as unknown as PowerInstance;
  const triggers: string[] = [];
  const rt = { trigger: (_i: PowerInstance, t: string) => triggers.push(t) } as unknown as PowerRuntime;
  return { svc, inst, rt, log, player, triggers, statuses };
}

const area = (extra: object) => AreaEffectSchema.parse({ type: 'area_effect', origin: 'self', radius: 10, force: 5, falloff: 'none', ...extra });

describe('area_effect', () => {
  it('requiresStatus only hits targets with that status; consumesStatus removes it', () => {
    const { svc, inst, rt, log, statuses, triggers } = setup(4, (i) => i % 2 === 0);
    executeEffect(area({ requiresStatus: 'burning', consumesStatus: true }), inst, svc, rt);
    expect(log.hits).toEqual([1, 3]);
    expect(log.cleared).toEqual([1, 3]);
    expect(statuses.get(1)!.has('burning')).toBe(false);
    expect(triggers).toEqual(['hit']);
  });

  it('without requiresStatus hits everything and clears nothing', () => {
    const { svc, inst, rt, log } = setup(3, () => false);
    executeEffect(area({}), inst, svc, rt);
    expect(log.hits).toEqual([1, 2, 3]);
    expect(log.cleared).toEqual([]);
  });

  it('explodeEach detonates at each hit target, capped per activation', () => {
    const { svc, inst, rt, log } = setup(MAX_EXPLODE_EACH + 5, () => true);
    executeEffect(area({ requiresStatus: 'burning', explodeEach: { radius: 4, force: 10, damage: 30 } }), inst, svc, rt);
    expect(log.explosions).toHaveLength(MAX_EXPLODE_EACH);
    expect(log.explosions[0]!.x).toBeCloseTo(1);
    expect(log.explosions[1]!.x).toBeCloseTo(1.1);
  });

  it("pushFrom 'caster' pushes relative to the player, not the effect origin", () => {
    const { svc, inst, rt, log, player } = setup(1, () => false);
    executeEffect(area({ pushFrom: 'caster', force: -12 }), inst, svc, rt);
    expect(log.pushes[0]!.origin.equals(player.pos)).toBe(true);
    expect(log.pushes[0]!.force).toBe(-12);
    log.pushes.length = 0;
    executeEffect(area({ force: 8 }), inst, svc, rt);
    expect(log.pushes[0]!.origin.equals(player.pos)).toBe(false);
  });

  it("pushFrom 'aim' pushes each target straight at the crosshair point", () => {
    const { svc, inst, rt, log } = setup(1, () => false);
    svc.aim.point.set(1, 0, -20); // target 1 sits at (1, 0, 0)
    executeEffect(area({ pushFrom: 'aim', force: 30 }), inst, svc, rt);
    const o = log.pushes[0]!.origin;
    // Push direction = target - origin: must point from (1,0,0) toward (1,0,-20).
    const dir = new THREE.Vector3(1, 0, 0).sub(o).normalize();
    expect(dir.z).toBeCloseTo(-1);
    expect(Math.abs(dir.x)).toBeLessThan(1e-6);
  });
});
