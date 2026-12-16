import * as THREE from 'three/webgpu';
import type RAPIER from '@dimforge/rapier3d-compat';
import { GROUPS, type Physics, type RigidBody, type Collider } from '../physics/physics';
import type { ActionState } from '../input/actions';
import type { EffectOf } from '../powers/schema';
import type { Loadout } from '../powers/loadout';
import { STATUS_DEFS } from '../content/statuses';

export const PLAYER_RADIUS = 0.4;
export const PLAYER_HEIGHT = 1.8;
const HALF_SEGMENT = PLAYER_HEIGHT / 2 - PLAYER_RADIUS;

/** Ground-movement tuning (data, kept in one place for the feel pass). */
export const GROUND_TUNING = {
  walkSpeed: 7,
  sprintSpeed: 12,
  groundAccel: 70,
  airAccel: 22,
  jumpSpeed: 10,
  gravity: 26,
  maxFall: 55,
  coyoteTime: 0.12,
  jumpBuffer: 0.12,
  turnRate: 14,
};

export type MovementMode = 'ground' | 'flight';
export type FlightParams = EffectOf<'movement_mode'>;

export interface PlayerEvents {
  landed: number; // impact speed, 0 if none this step
  apex: boolean;
}

const _wish = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _target = new THREE.Vector3();
const _desired = { x: 0, y: 0, z: 0 };

export class Player {
  readonly body: RigidBody;
  readonly collider: Collider;
  private readonly kcc: RAPIER.KinematicCharacterController;
  /** Capsule center. */
  readonly pos = new THREE.Vector3();
  readonly prevPos = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  /** Facing yaw (radians, 0 = -Z). */
  yaw = 0;
  prevYaw = 0;
  grounded = false;
  mode: MovementMode = 'ground';
  flight: FlightParams | null = null;
  boosting = false;
  gravityScale = 1;
  /** Seconds of input facing the aim direction (after firing). */
  aimFacing = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private wasRising = false;
  /** Velocity override from sustained impulses (dash). */
  override = { active: false, remaining: 0, gravity: true, vel: new THREE.Vector3() };
  readonly statuses = new Map<string, number>();
  readonly events: PlayerEvents = { landed: 0, apex: false };
  /** Camera yaw/pitch (set by camera each frame; used for camera-relative input). */
  viewYaw = 0;
  viewPitch = 0;
  spawn = new THREE.Vector3();
  spawnYaw = 0;
  /** Seconds since the player last touched ground (for animation). */
  airTime = 0;
  /** Health (explosions, your own Thunder Strike). Regenerates after a delay. */
  maxHp = 100;
  hp = 100;
  private regenWait = 0;
  /** Movement speed multiplier (Lightning passive). */
  speedMul = 1;
  /** Seconds since the last damage (HUD pulse). */
  sinceHurt = 10;

  constructor(private readonly physics: Physics) {
    const R = physics.R;
    this.body = physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.world.createCollider(
      R.ColliderDesc.capsule(HALF_SEGMENT, PLAYER_RADIUS).setCollisionGroups(GROUPS.player),
      this.body,
    );
    this.kcc = physics.world.createCharacterController(0.04);
    this.kcc.setNormalNudgeFactor(0.002);
    this.kcc.setUp({ x: 0, y: 1, z: 0 });
    this.kcc.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.kcc.setMinSlopeSlideAngle((35 * Math.PI) / 180);
    this.kcc.enableAutostep(0.4, 0.25, false);
    this.kcc.enableSnapToGround(0.35);
    this.kcc.setApplyImpulsesToDynamicBodies(true);
    this.kcc.setCharacterMass(90);
    this.kcc.setSlideEnabled(true);
  }

  /** True when the last controller pass touched a steep (non-walkable) surface. */
  private hitWall(): boolean {
    for (let i = this.kcc.numComputedCollisions() - 1; i >= 0; i--) {
      const n = this.kcc.computedCollision(i)?.normal1;
      if (n && Math.abs(n.y) <= 0.6) return true;
    }
    return false;
  }

  teleport(p: THREE.Vector3, yaw: number): void {
    this.pos.copy(p);
    this.prevPos.copy(p);
    this.velocity.set(0, 0, 0);
    this.yaw = this.prevYaw = yaw;
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    this.override.active = false;
  }

  setMovementMode(mode: MovementMode, params: FlightParams | null): void {
    this.mode = mode;
    this.flight = mode === 'flight' ? params : null;
    if (mode === 'flight') this.kcc.disableSnapToGround();
    else this.kcc.enableSnapToGround(0.35);
  }

  /** Velocity change from explosions etc. (already scaled by knockback resistance). */
  knock(x: number, y: number, z: number): void {
    if (this.override.active) return;
    this.velocity.x += x;
    this.velocity.y = Math.max(this.velocity.y, 0) + y;
    this.velocity.z += z;
    if (y > 0) this.grounded = false;
  }

  /** Returns true if this knocked the player out (they respawn at full health). */
  damage(amount: number): boolean {
    if (amount <= 0 || this.hasStatus('invulnerable')) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.regenWait = 3;
    this.sinceHurt = 0;
    if (this.hp > 0) return false;
    this.hp = this.maxHp;
    this.teleport(this.spawn, this.spawnYaw);
    this.addStatus('invulnerable', 1.5);
    return true;
  }

  hasStatus(s: string): boolean {
    return (this.statuses.get(s) ?? 0) > 0;
  }

  addStatus(s: string, duration: number): void {
    this.statuses.set(s, Math.max(this.statuses.get(s) ?? 0, duration));
  }

  /** Camera-relative basis on the ground plane. */
  private basis(): void {
    _fwd.set(-Math.sin(this.viewYaw), 0, -Math.cos(this.viewYaw));
    _right.set(-_fwd.z, 0, _fwd.x);
  }

  /** Move direction from input (world space, unit or zero); falls back to forward. */
  moveDirection(input: ActionState, out: THREE.Vector3, fallbackForward = true): THREE.Vector3 {
    this.basis();
    out.copy(_fwd).multiplyScalar(input.moveY).addScaledVector(_right, input.moveX);
    if (out.lengthSq() < 0.01) {
      if (!fallbackForward) return out.set(0, 0, 0);
      out.copy(_fwd);
    }
    return out.normalize();
  }

  fixedUpdate(dt: number, input: ActionState, loadout: Pick<Loadout, 'drain'>): void {
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;
    this.events.landed = 0;
    this.events.apex = false;
    this.sinceHurt += dt;
    if (this.regenWait > 0) this.regenWait -= dt;
    else if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 12 * dt);
    // Status gravity (weightless): the lowest active gravityScale wins.
    let statusGravity = 1;
    for (const [k, t] of this.statuses) {
      if (t - dt <= 0) this.statuses.delete(k);
      else {
        this.statuses.set(k, t - dt);
        statusGravity = Math.min(statusGravity, STATUS_DEFS.get(k)?.gravityScale ?? 1);
      }
    }
    const T = GROUND_TUNING;
    const g = T.gravity * this.gravityScale * statusGravity;
    const v = this.velocity;
    const preVy = v.y;
    this.basis();

    if (this.override.active) {
      v.copy(this.override.vel);
      if (this.override.gravity) this.override.vel.y -= g * dt;
      this.override.remaining -= dt;
      if (this.override.remaining <= 0) {
        this.override.active = false;
        // Exit with some carry-over momentum instead of a dead stop.
        v.multiplyScalar(0.35);
      }
    } else if (this.mode === 'flight' && this.flight) {
      const f = this.flight;
      this.boosting = input.isDown('sprint') && loadout.drain(f.boostDrain * dt);
      const speed = this.boosting ? f.boostSpeed : f.speed;
      // Fly along the full camera direction (pitch included) for forward input.
      const cp = Math.cos(this.viewPitch);
      _target
        .set(-Math.sin(this.viewYaw) * cp, Math.sin(this.viewPitch), -Math.cos(this.viewYaw) * cp)
        .multiplyScalar(input.moveY * speed)
        .addScaledVector(_right, input.moveX * speed);
      const vertical = (input.isDown('jump') ? 1 : 0) - (input.isDown('descend') ? 1 : 0);
      _target.y += vertical * f.verticalSpeed;
      const k = 1 - Math.exp(-f.accel * dt * (this.boosting ? 1.6 : 1));
      v.lerp(_target, k);
    } else {
      this.boosting = false;
      // Ground / air movement.
      const slamming = this.hasStatus('slamming');
      const maxSpeed = (input.isDown('sprint') ? T.sprintSpeed : T.walkSpeed) * this.speedMul;
      _wish.copy(_fwd).multiplyScalar(input.moveY).addScaledVector(_right, input.moveX);
      _wish.multiplyScalar(maxSpeed * (slamming ? 0.3 : 1));
      const accel = (this.grounded ? T.groundAccel : T.airAccel) * dt;
      const dx = _wish.x - v.x;
      const dz = _wish.z - v.z;
      const dl = Math.hypot(dx, dz);
      if (dl > 0) {
        const s = Math.min(1, accel / dl);
        v.x += dx * s;
        v.z += dz * s;
      }
      // Jump with coyote time + input buffer.
      if (input.wasPressed('jump')) this.jumpBuffer = T.jumpBuffer;
      else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      this.coyote = this.grounded ? T.coyoteTime : Math.max(0, this.coyote - dt);
      if (this.jumpBuffer > 0 && this.coyote > 0) {
        v.y = T.jumpSpeed;
        this.jumpBuffer = 0;
        this.coyote = 0;
        this.grounded = false;
      }
      v.y = Math.max(-T.maxFall, v.y - g * dt);
    }

    // Collide-and-slide through Rapier's character controller.
    _desired.x = v.x * dt;
    _desired.y = v.y * dt;
    _desired.z = v.z * dt;
    this.kcc.computeColliderMovement(this.collider, _desired, undefined, GROUPS.player);
    let m = this.kcc.computedMovement();
    // Rapier occasionally returns a near-zero step on flat ground when the downward
    // component starts in contact. Retry that step horizontally (snap-to-ground keeps us down).
    const want = Math.hypot(_desired.x, _desired.z);
    if (this.grounded && _desired.y <= 0 && want > 1e-3 && Math.hypot(m.x, m.z) < want * 0.5 && !this.hitWall()) {
      _desired.y = 0;
      this.kcc.computeColliderMovement(this.collider, _desired, undefined, GROUPS.player);
      m = this.kcc.computedMovement();
    }
    const wasGrounded = this.grounded;
    this.grounded = this.kcc.computedGrounded();
    // Walls take away only the velocity pushing into them. (Comparing desired vs computed
    // movement per axis zeroed speed whenever the controller returned one degenerate
    // zero step on flat ground, which read as random snags while walking.)
    for (let i = this.kcc.numComputedCollisions() - 1; i >= 0; i--) {
      const hit = this.kcc.computedCollision(i);
      if (!hit) continue;
      const n = hit.normal1;
      if (n.y > 0.6 || n.y < -0.6) continue; // floors (and ceilings, handled below)
      const into = v.x * n.x + v.z * n.z;
      if (into < 0) {
        v.x -= n.x * into;
        v.z -= n.z * into;
      }
    }
    if (this.grounded && v.y < 0) v.y = 0;
    else if (_desired.y > 0 && m.y < _desired.y * 0.5) v.y = 0; // ceiling bonk
    if (this.override.active && this.override.vel.y < 0 && this.grounded) this.override.active = false;

    this.pos.set(this.pos.x + m.x, this.pos.y + m.y, this.pos.z + m.z);
    this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z });

    if (!wasGrounded && this.grounded) this.events.landed = Math.max(0.01, -Math.min(preVy, v.y, -0.01));
    const rising = v.y > 0.5 && !this.grounded;
    if (this.wasRising && !rising && !this.grounded) this.events.apex = true;
    if (!this.grounded && preVy <= 0 && this.hasStatus('slamming') && !this.override.active) this.events.apex = true;
    this.wasRising = rising;
    this.airTime = this.grounded ? 0 : this.airTime + dt;

    // Facing: aim direction while using powers / flying, otherwise movement direction.
    this.aimFacing = Math.max(0, this.aimFacing - dt);
    let targetYaw = this.yaw;
    if (this.aimFacing > 0 || this.mode === 'flight') targetYaw = this.viewYaw;
    else if (Math.hypot(v.x, v.z) > 0.5) targetYaw = Math.atan2(-v.x, -v.z);
    let d = targetYaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, T.turnRate * dt);
  }
}
