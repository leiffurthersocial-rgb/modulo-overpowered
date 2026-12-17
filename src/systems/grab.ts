import * as THREE from 'three/webgpu';
import { GROUPS, type Physics } from '../physics/physics';
import type { GameWorld } from '../game/world';
import type { Player } from '../game/player';
import type { PowerInstance, PowerRuntime } from '../powers/runtime';
import type { EffectOf } from '../powers/schema';
import type { Entity } from '../core/ecs';

const _cands: Entity[] = [];
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();
const _target = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3(0, 1, 0);

/** grab_throw primitive backend: picks up props/dummies, holds them overhead, throws along the aim. */
export class GrabSystem {
  private holdOffset: [number, number, number] = [0, 2.4, 0.4];
  private pullSpeed = 7;
  /** How the held object is carried (animation picks the pose from this). */
  carry: 'hands' | 'telekinesis' = 'hands';
  private floatT = 0;
  private throwSpeed = 40;
  private extraHeight = 0;
  private pickupT = 0;

  constructor(
    private readonly physics: Physics,
    private readonly world: GameWorld,
    private readonly player: Player,
    private readonly aim: { point: THREE.Vector3; dir: THREE.Vector3 },
    private readonly aimEntity: () => number,
    /** Kinetic passive: thrown objects fly faster and hit harder. */
    private readonly passive: () => { thrownDamage?: number; thrownSpeed?: number } = () => ({}),
    /** Spawns `archetype` at `at` (ground level) for fallback grabs; returns the entity or -1. */
    private readonly spawnFallback: (archetype: string, at: THREE.Vector3) => number = () => -1,
  ) {}

  /** Carry pose for the hands: underside height above the feet, forward offset, half width. */
  readonly gripInfo = { y: 0, z: 0, halfWidth: 0.2 };

  get holding(): boolean {
    return this.world.held !== -1;
  }

  execute(inst: PowerInstance, fx: EffectOf<'grab_throw'>, rt: PowerRuntime): void {
    if (this.holding) this.throw(inst, rt);
    else this.grab(inst, fx, rt);
  }

  private grab(inst: PowerInstance, fx: EffectOf<'grab_throw'>, rt: PowerRuntime): void {
    const p = this.player;
    _f.set(-Math.sin(p.viewYaw), 0, -Math.cos(p.viewYaw));
    const cx = p.pos.x + _f.x * fx.range * 0.5;
    const cz = p.pos.z + _f.z * fx.range * 0.5;
    const n = this.physics.overlapSphere(cx, p.pos.y, cz, fx.range, GROUPS.queryBodies, _cands);
    const cosHalf = Math.cos(((fx.coneDeg / 2) * Math.PI) / 180);
    const aimed = this.aimEntity();
    let best: Entity | -1 = -1;
    let bestScore = Infinity;
    for (let i = 0; i < n; i++) {
      const e = _cands[i]!;
      const prop = this.world.prop.get(e);
      const b = this.world.body.get(e);
      const t = this.world.transform.get(e);
      if (!prop || !b || !t || !prop.archetype.grabbable || b.mass > fx.maxMass) continue;
      // Frozen bodies are stuck to the ground: shatter them instead.
      if (this.world.status.get(e)?.locked) continue;
      _v.copy(t.pos).sub(p.pos);
      _v.y = 0;
      const dist = _v.length();
      if (dist > fx.range + 1) continue;
      const cos = dist > 0.01 ? _v.divideScalar(dist).dot(_f) : 1;
      if (cos < cosHalf && dist > 1.2) continue;
      const score = dist + (1 - cos) * 4 - (e === aimed ? 3 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    if (best === -1 && fx.fallbackProp) {
      _v.set(p.pos.x + _f.x * 3, p.pos.y - 0.9, p.pos.z + _f.z * 3);
      const e = this.spawnFallback(fx.fallbackProp, _v);
      if (e !== -1 && this.world.body.has(e)) best = e;
    }
    if (best === -1) return;
    const b = this.world.body.get(best)!;
    const prop = this.world.prop.get(best)!;
    b.body.setBodyType(this.physics.R.RigidBodyType.KinematicPositionBased, true);
    b.collider.setCollisionGroups(GROUPS.held);
    this.world.held = best;
    this.holdOffset = fx.holdOffset;
    this.throwSpeed = fx.throwSpeed;
    this.pullSpeed = fx.pullSpeed;
    this.carry = fx.carry;
    const size = prop.archetype.collider.size;
    this.extraHeight = (prop.archetype.collider.shape === 'box' ? size[1]! : size[1] ?? size[0]!) / 2;
    const half = prop.archetype.collider.shape === 'box' ? Math.min(size[0]!, size[2] ?? size[0]!) / 2 : size[0]!;
    this.gripInfo.y = fx.holdOffset[1];
    this.gripInfo.z = fx.holdOffset[2];
    this.gripInfo.halfWidth = Math.min(0.42, Math.max(0.14, half * 0.85));
    this.pickupT = 0;
    inst.contactPoint.copy(this.world.transform.get(best)!.pos);
    const dummy = this.world.dummy.get(best);
    if (dummy) dummy.stun = Math.max(dummy.stun, 2);
    rt.trigger(inst, 'grab');
  }

  private throw(inst: PowerInstance, rt: PowerRuntime): void {
    const e = this.world.held;
    const b = this.world.body.get(e);
    const t = this.world.transform.get(e);
    const prop = this.world.prop.get(e);
    this.world.held = -1;
    if (!b || !t || !prop) return;
    b.body.setBodyType(this.physics.R.RigidBodyType.Dynamic, true);
    b.collider.setCollisionGroups(prop.archetype.dummy ? GROUPS.dummy : GROUPS.dynamic);
    _v.copy(this.aim.point).sub(t.pos);
    if (_v.lengthSq() < 1) _v.copy(this.aim.dir);
    _v.normalize();
    const massFactor = Math.min(1, Math.max(0.45, Math.sqrt(300 / b.mass)));
    const mods = this.passive();
    const speed = this.throwSpeed * massFactor * (mods.thrownSpeed ?? 1);
    inst.damageMul = mods.thrownDamage ?? 1;
    b.body.setLinvel({ x: _v.x * speed, y: _v.y * speed + 2, z: _v.z * speed }, true);
    b.body.setAngvel({ x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 6 }, true);
    inst.source = e;
    inst.pending++;
    this.world.thrown.add(e, { inst, ttl: 3, prevSpeed: speed });
    this.player.aimFacing = 0.6;
    rt.trigger(inst, 'throw');
  }

  /** Drops the held object (e.g. on reset/swap). */
  release(): void {
    const e = this.world.held;
    if (e === -1) return;
    this.world.held = -1;
    const b = this.world.body.get(e);
    const prop = this.world.prop.get(e);
    if (!b || !prop) return;
    b.body.setBodyType(this.physics.R.RigidBodyType.Dynamic, true);
    b.collider.setCollisionGroups(prop.archetype.dummy ? GROUPS.dummy : GROUPS.dynamic);
  }

  fixedUpdate(dt: number, rt: PowerRuntime): void {
    const e = this.world.held;
    if (e !== -1) {
      const b = this.world.body.get(e);
      const t = this.world.transform.get(e);
      if (!b || !t) {
        this.world.held = -1;
      } else {
        const p = this.player;
        const yaw = p.yaw;
        const fx = -Math.sin(yaw);
        const fz = -Math.cos(yaw);
        const [ox, oy, oz] = this.holdOffset;
        this.floatT += dt;
        const bob = this.carry === 'telekinesis' ? Math.sin(this.floatT * 2.6) * 0.14 : 0;
        _target.set(p.pos.x + fx * oz - fz * ox, p.pos.y + oy + this.extraHeight - 0.9 + bob, p.pos.z + fz * oz + fx * ox);
        this.pickupT = Math.min(1, this.pickupT + dt * this.pullSpeed);
        // Telekinesis keeps a soft follow so the object trails your movement a little.
        const k = this.pickupT < 1 ? Math.min(0.35, dt * this.pullSpeed * 2.2) : this.carry === 'telekinesis' ? Math.min(1, dt * 14) : 1;
        _v.copy(t.pos).lerp(_target, k);
        b.body.setNextKinematicTranslation({ x: _v.x, y: _v.y, z: _v.z });
        _q.setFromAxisAngle(_axis, yaw);
        _q.slerp(t.quat, 1 - Math.min(1, dt * 10));
        b.body.setNextKinematicRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      }
    }
    // Thrown objects: detect impact as a sharp speed drop.
    const th = this.world.thrown;
    for (let i = th.size - 1; i >= 0; i--) {
      const ent = th.entities[i]!;
      const tr = th.data[i]!;
      const b = this.world.body.get(ent);
      const t = this.world.transform.get(ent);
      tr.ttl -= dt;
      if (!b || !t) {
        tr.inst.pending--;
        th.remove(ent);
        continue;
      }
      const lv = b.body.linvel();
      const speed = Math.hypot(lv.x, lv.y, lv.z);
      const hit = tr.prevSpeed > 9 && speed < tr.prevSpeed * 0.6;
      if (hit || tr.ttl <= 0) {
        tr.inst.pending--;
        th.remove(ent);
        if (hit) {
          tr.inst.impactPoint.copy(t.pos);
          rt.trigger(tr.inst, 'impact');
        }
        continue;
      }
      tr.prevSpeed = speed;
    }
  }
}
