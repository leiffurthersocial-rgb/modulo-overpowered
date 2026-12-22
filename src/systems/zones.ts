import * as THREE from 'three/webgpu';
import type { Entity } from '../core/ecs';
import { GROUPS, type Physics, type RayHit } from '../physics/physics';
import type { GameWorld } from '../game/world';
import type { CombatSystem, HitSpec } from '../combat/combat';
import type { PowerInstance } from '../powers/runtime';
import type { EffectOf } from '../powers/schema';
import { lerpCharge } from '../powers/primitives';

const MAX_ZONES = 32;
const _hits: Entity[] = [];
const _targets: Entity[] = [];
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _from = new THREE.Vector3();
const _ray: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
const _spec: HitSpec = { damage: 0, stun: 0, applies: undefined, element: '', kinetic: false, inst: null };

export interface Zone {
  active: boolean;
  inst: PowerInstance | null;
  fx: EffectOf<'zone'> | null;
  center: THREE.Vector3;
  elapsed: number;
  tickAcc: number;
  /** Final radius (charge applied). */
  radius: number;
  /** Current radius (grows for rings). */
  current: number;
  hit: Set<Entity>;
  /** Unit heading of travelling zones (horizontal). */
  dir: THREE.Vector3;
}

export interface ZoneRenderer {
  zone(z: Zone, dt: number): void;
}

/**
 * `zone` primitive backend: lingering areas (burning ground) and expanding rings
 * and travelling lanes (waves). Pooled; each tick hits everything inside through CombatSystem.
 */
export class ZoneSystem {
  readonly zones: Zone[] = [];
  /** The caster's position, for zones with `follow` (set by Game). */
  followPos: THREE.Vector3 | null = null;
  /** Caster velocity: a following lane (the wave you surf) faces where you are going. */
  followVel: THREE.Vector3 | null = null;

  constructor(
    private readonly physics: Physics,
    private readonly world: GameWorld,
    private readonly combat: CombatSystem,
  ) {
    for (let i = 0; i < MAX_ZONES; i++) {
      this.zones.push({ active: false, inst: null, fx: null, center: new THREE.Vector3(), elapsed: 0, tickAcc: 0, radius: 0, current: 0, hit: new Set(), dir: new THREE.Vector3(0, 0, -1) });
    }
  }

  spawn(inst: PowerInstance, fx: EffectOf<'zone'>, center: THREE.Vector3, heading?: THREE.Vector3): void {
    // Reuse the oldest zone when the pool is full.
    let z = this.zones.find((x) => !x.active);
    if (!z) z = this.zones.reduce((a, b) => (a.elapsed > b.elapsed ? a : b));
    z.active = true;
    z.inst = inst;
    z.fx = fx;
    z.center.copy(center);
    // Snap to the ground below so ground fire sits on stairs and platforms.
    if (this.physics.raycast(center.x, center.y + 1, center.z, 0, -1, 0, 6, GROUPS.queryStatic, _ray)) z.center.y = _ray.y;
    z.elapsed = 0;
    z.tickAcc = fx.tickInterval; // tick on spawn
    z.radius = fx.radius * lerpCharge(inst.charge, fx.radiusChargeScale);
    z.current = fx.growTime > 0 ? fx.growFrom : z.radius;
    z.hit.clear();
    if (heading) {
      z.dir.copy(heading).setY(0);
      if (z.dir.lengthSq() < 1e-6) z.dir.set(0, 0, -1);
      z.dir.normalize();
    }
  }

  clear(): void {
    for (const z of this.zones) {
      z.active = false;
      z.inst = null;
    }
  }

  fixedUpdate(dt: number): void {
    for (const z of this.zones) {
      if (!z.active || !z.fx || !z.inst) continue;
      const fx = z.fx;
      z.elapsed += dt;
      if (fx.follow && this.followPos) {
        z.center.set(this.followPos.x, this.followPos.y - 0.9, this.followPos.z);
        if (fx.width !== undefined && this.followVel) {
          _v.copy(this.followVel).setY(0);
          if (_v.lengthSq() > 4) z.dir.copy(_v).normalize();
        }
      }
      if (fx.travel > 0 && !this.advance(z, fx, z.inst, dt)) {
        z.active = false;
        z.inst = null;
        continue;
      }
      if (fx.growTime > 0) {
        const k = Math.min(1, z.elapsed / fx.growTime);
        z.current = fx.growFrom + (z.radius - fx.growFrom) * (1 - (1 - k) * (1 - k));
      }
      z.tickAcc += dt;
      while (z.tickAcc >= fx.tickInterval) {
        z.tickAcc -= fx.tickInterval;
        this.tick(z, fx, z.inst);
      }
      if (z.elapsed >= fx.duration) {
        z.active = false;
        z.inst = null;
      }
    }
  }

  /** Rolls a travelling zone forward over the ground; false once a wall or a big drop ends it. */
  private advance(z: Zone, fx: EffectOf<'zone'>, inst: PowerInstance, dt: number): boolean {
    const step = fx.travel * dt;
    if (this.physics.raycast(z.center.x, z.center.y + 1.2, z.center.z, z.dir.x, 0, z.dir.z, step + 0.5, GROUPS.queryStatic, _ray)) return false;
    z.center.addScaledVector(z.dir, step);
    if (!this.physics.raycast(z.center.x, z.center.y + 1.2, z.center.z, 0, -1, 0, 8, GROUPS.queryStatic, _ray)) return false;
    z.center.y = _ray.y;
    inst.targetPoint.copy(z.center);
    return true;
  }

  private tick(z: Zone, fx: EffectOf<'zone'>, inst: PowerInstance): void {
    const r = z.current;
    const lane = fx.width !== undefined ? fx.width / 2 : 0;
    const reach = lane > 0 ? Math.hypot(lane, r) : r;
    const n = this.physics.overlapSphere(z.center.x, z.center.y + 0.6, z.center.z, reach + 0.6, GROUPS.queryBodies, _hits);
    _targets.length = 0;
    for (let i = 0; i < n; i++) _targets.push(_hits[i]!);
    const inner = fx.ringWidth !== undefined ? r - fx.ringWidth : -1;
    for (const e of _targets) {
      if (e === this.world.held) continue;
      const t = this.world.transform.get(e);
      if (!t) continue;
      _v.copy(t.pos).sub(z.center).setY(0);
      const d = _v.length();
      if (lane > 0) {
        const along = _v.dot(z.dir);
        if (Math.abs(along) > r + 0.6 || Math.abs(_v.x * z.dir.z - _v.z * z.dir.x) > lane + 0.6) continue;
      } else if (d > r + 0.6 || d < inner) continue;
      if (fx.hitOnce) {
        if (z.hit.has(e)) continue;
        z.hit.add(e);
      }
      _spec.damage = fx.damage;
      _spec.stun = fx.stun;
      _spec.applies = fx.applies;
      _spec.element = inst.element;
      _spec.kinetic = inst.element === 'kinetic';
      _spec.inst = inst;
      this.combat.hit(e, _spec);
      if (fx.arcHeight > 0) {
        _a.set(z.center.x, z.center.y + fx.arcHeight, z.center.z);
        this.combat.arc(_a, t.pos);
      }
      if (fx.force !== 0 || fx.upward !== 0) {
        // Lanes carry things along with them; round zones push out from (or pull into) the center.
        const from = lane > 0 ? _from.copy(t.pos).sub(z.dir) : z.center;
        this.combat.push(e, from, fx.force, fx.upward, 1, fx.force < 0 ? 0.6 : 3);
      }
      if (fx.swirl > 0) this.combat.orbit(e, z.center, r * fx.swirlRadius, fx.swirl, z.dir.x * fx.travel, z.dir.z * fx.travel, fx.swirlHeight);
    }
  }

  render(r: ZoneRenderer, dt: number): void {
    for (const z of this.zones) if (z.active) r.zone(z, dt);
  }
}
