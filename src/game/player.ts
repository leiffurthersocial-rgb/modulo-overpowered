import * as THREE from 'three/webgpu';
import type RAPIER from '@dimforge/rapier3d-compat';
import { GROUPS, type Physics, type RigidBody, type Collider, type RayHit } from '../physics/physics';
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
  /** Extra jumps in the air (reset on ground and on walls). */
  airJumps: 1,
  airJumpSpeed: 12,
  /** Horizontal speed an air jump can redirect to (at least walk speed). */
  airJumpSteer: 12,
  /** Holding jump near the apex (|vy| below apexBand) halves gravity: a moment to aim the landing. */
  apexBand: 2.6,
  apexGravity: 0.5,
  /** Max fall speed while gliding (m/s). */
  glideFall: 3.2,
  /** Speed multiplier while hasted (Lightning Overdrive). */
  hasteMul: 2.1,
  /** Horizontal speed a held glide accelerates toward (m/s) and how fast. */
  glideSpeed: 9,
  glideAccel: 18,
  /** Falling is a bit heavier than rising, so jumps feel snappy instead of floaty. */
  fallGravity: 1.25,
};

/** Wall-run / wall-climb tuning (parkour available to every category). */
export const WALL_TUNING = {
  /** Horizontal speed needed to catch a wall. */
  minSpeed: 5,
  /** Ray reach beyond the capsule radius. */
  reach: 0.55,
  /** Max seconds on one wall. */
  maxTime: 1.8,
  /** Gravity multiplier: starts light, ends near normal so runs arc down. */
  gravityStart: 0.1,
  gravityEnd: 0.75,
  /** Speed along the wall (m/s), at least. */
  runSpeed: 11.5,
  /** Small hop when catching the wall. */
  catchLift: 2.5,
  /** Wall jump: out from the wall and up. */
  jumpOut: 8.5,
  jumpUp: 9.5,
  /** Same wall can't be re-caught for this long after leaving it. */
  regrab: 0.45,
  /** Mantle: ledge tops between these heights above the feet can be pulled onto. */
  mantleMin: 0.45,
  mantleMax: 2.0,
  /** Minimum rise speed (m/s) and the longest a mantle may take. */
  mantleRise: 9.5,
  mantleTime: 0.55,
  /** Head-on: run up the wall. */
  /** Falling faster than this (m/s) is too fast to catch a wall or ledge. */
  catchFall: 22,
  climbTime: 0.5,
  climbSpeed: 7.5,
  /** Jump grace after dropping off a wall. */
  coyote: 0.15,
};

/** Slide + momentum tuning: speed you earned (dash, drop, slide) is yours until you waste it. */
export const SLIDE_TUNING = {
  /** Horizontal speed needed to start, and the speed at which the slide runs out. */
  minSpeed: 6,
  endSpeed: 4.5,
  /** Kick on entry, up to `boostCap`; can't be farmed more often than `boostCooldown`. */
  boost: 3.5,
  boostCap: 17,
  boostCooldown: 0.6,
  /** Deceleration on the flat, and acceleration per metre of drop (stairs, ramps). */
  friction: 6.5,
  downhill: 12,
  /** Steering while sliding (rad/s). */
  steer: 2.4,
  /** Jumping out of a slide keeps the speed and adds a bit. */
  jumpBonus: 1.08,
  /** The bonus stops here, so slide-jump chains can't compound forever. */
  jumpCap: 19,
  jumpSpeed: 10.8,
  /** Above max run speed and steering with it: gentle drag instead of a hard clamp. */
  overspeedGround: 9,
  overspeedAir: 2.5,
};

export type MovementMode = 'ground' | 'flight';
/** Below this horizontal speed (m/s), touching the ground in flight lands you. */
export const FLIGHT_LAND_SPEED = 6;
/** Fraction of a sustained impulse's velocity (dash) kept when it ends, so dashes chain into a sprint. */
export const DASH_EXIT_CARRY = 0.5;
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
const _ray: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
const _h = new THREE.Vector3();
const _t = new THREE.Vector3();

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
  private wasPhased = false;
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
  /** Parkour state: read by animation (lean) and camera (tilt). */
  readonly wall = {
    mode: 'none' as 'none' | 'run' | 'climb' | 'mantle',
    /** Mantle: ledge top height and the point on it to pull up onto. */
    ledgeY: 0,
    ledgeX: 0,
    ledgeZ: 0,
    t: 0,
    /** Wall normal (horizontal, unit). */
    nx: 0,
    nz: 0,
    /** +1 wall on the right of travel, -1 on the left. */
    side: 0,
    lastNx: 0,
    lastNz: 0,
    regrab: 0,
    coyote: 0,
    /** Climb is spent until the player lands again. */
    climbUsed: false,
    /** A mantle that failed (timed out) is spent until the player lands again. */
    mantleUsed: false,
  };
  /** Slide state (read by animation and camera). */
  sliding = false;
  /** Slides started so far (frame loop: feedback). */
  slides = 0;
  private slideCooldown = 0;
  /** A fresh press (or holding the button through the air) arms one slide. */
  private slideArmed = false;
  /** How far the last step went down (m): slopes feed the slide. */
  private lastStepY = 0;
  /** Times the player has been knocked out (the Arena ends its run on a change). */
  knockouts = 0;
  /** Wall jumps so far; the frame loop compares it to fire VFX/SFX exactly once each. */
  wallJumps = 0;
  /** Air jumps so far (the frame loop fires VFX/SFX on a change). */
  airJumpCount = 0;
  /** Flight on/off changes so far (frame loop: takeoff / landing feedback). */
  modeChanges = 0;
  private flightGrace = 0;
  private airJumpsLeft = 0;
  /** Mantles so far (same pattern as wallJumps). */
  mantles = 0;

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

  /** Nearest walkable-wall hit around the capsule (horizontal rays), into `_ray`; false if none. */
  private findWall(dx: number, dz: number): boolean {
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len;
    const dirZ = dz / len;
    const reach = PLAYER_RADIUS + WALL_TUNING.reach;
    let best = Infinity;
    let found = false;
    // Perpendiculars and forward diagonals of the travel direction.
    for (let i = 0; i < 4; i++) {
      const sx = i < 2 ? (i === 0 ? 1 : -1) : i === 2 ? 0.7 : -0.7;
      const fw = i < 2 ? 0 : 0.7;
      const rx = -dirZ * sx + dirX * fw;
      const rz = dirX * sx + dirZ * fw;
      if (!this.physics.raycast(this.pos.x, this.pos.y + 0.2, this.pos.z, rx, 0, rz, reach, GROUPS.queryStatic, _ray)) continue;
      if (Math.abs(_ray.ny) > 0.3 || _ray.distance >= best) continue;
      best = _ray.distance;
      found = true;
      _t.set(_ray.nx, 0, _ray.nz).normalize();
    }
    if (!found) return false;
    _ray.nx = _t.x;
    _ray.nz = _t.z;
    return true;
  }

  /** Straight ahead (head-on wall for climbing). */
  private wallAhead(dirX: number, dirZ: number): boolean {
    if (!this.physics.raycast(this.pos.x, this.pos.y + 0.2, this.pos.z, dirX, 0, dirZ, PLAYER_RADIUS + WALL_TUNING.reach, GROUPS.queryStatic, _ray)) return false;
    if (Math.abs(_ray.ny) > 0.3) return false;
    _t.set(_ray.nx, 0, _ray.nz).normalize();
    _ray.nx = _t.x;
    _ray.nz = _t.z;
    return true;
  }

  /**
   * Finds a ledge to pull up onto in front of the player: a wall ahead whose top is
   * between knee and above-head height with room to stand on it. Fills wall.ledge*.
   */
  private findLedge(dirX: number, dirZ: number): boolean {
    if (!this.wallAhead(dirX, dirZ)) return false;
    const nx = _ray.nx;
    const nz = _ray.nz;
    if (dirX * nx + dirZ * nz > -0.55) return false; // only roughly head-on
    const feet = this.pos.y - PLAYER_HEIGHT / 2;
    const M = WALL_TUNING;
    const x = _ray.x - nx * 0.45;
    const z = _ray.z - nz * 0.45;
    const top = feet + M.mantleMax + 0.15;
    if (!this.physics.raycast(x, top, z, 0, -1, 0, top - feet - M.mantleMin, GROUPS.queryStatic, _ray)) return false;
    if (_ray.ny < 0.7 || _ray.distance < 0.01) return false;
    const ledgeY = _ray.y;
    // Room to stand on top.
    if (this.physics.raycast(x, ledgeY + 0.05, z, 0, 1, 0, PLAYER_HEIGHT, GROUPS.queryStatic, _ray)) return false;
    const w = this.wall;
    w.ledgeY = ledgeY;
    w.ledgeX = x;
    w.ledgeZ = z;
    w.nx = nx;
    w.nz = nz;
    return true;
  }

  private startMantle(): void {
    const w = this.wall;
    w.mode = 'mantle';
    w.t = 0;
    this.jumpBuffer = 0;
    this.mantles++;
  }

  private leaveWall(): void {
    const w = this.wall;
    if (w.mode === 'none') return;
    w.lastNx = w.nx;
    w.lastNz = w.nz;
    w.regrab = WALL_TUNING.regrab;
    w.coyote = WALL_TUNING.coyote;
    w.mode = 'none';
  }

  private wallJump(v: THREE.Vector3, nx: number, nz: number): void {
    const W = WALL_TUNING;
    _h.set(v.x, 0, v.z);
    // Keep the run's momentum along the wall, kick out and up.
    _h.addScaledVector(_t.set(nx, 0, nz), -_h.dot(_t));
    v.set(_h.x + nx * W.jumpOut, W.jumpUp, _h.z + nz * W.jumpOut);
    this.leaveWall();
    this.wall.coyote = 0;
    // Every kick re-arms the wall: come back to the same one, run up it and jump again.
    this.wall.climbUsed = false;
    this.wall.mantleUsed = false;
    this.jumpBuffer = 0;
    this.wallJumps++;
    this.airJumpsLeft = GROUND_TUNING.airJumps;
  }

  /**
   * Wall-run (glancing contact while airborne and pushing forward) and wall-climb
   * (head-on). Returns true when it owns this step's velocity.
   */
  private updateWall(dt: number, input: ActionState, g: number): boolean {
    const W = WALL_TUNING;
    const w = this.wall;
    const v = this.velocity;
    w.regrab = Math.max(0, w.regrab - dt);
    w.coyote = Math.max(0, w.coyote - dt);
    if (w.mode === 'mantle') return this.updateMantle(dt);
    // Vault: jump at a waist-high obstacle from the ground.
    if (this.grounded && input.wasPressed('jump') && input.moveY > 0.3) {
      this.moveDirection(input, _h);
      if (this.findLedge(_h.x, _h.z) && w.ledgeY - (this.pos.y - PLAYER_HEIGHT / 2) > 0.45) {
        this.startMantle();
        return this.updateMantle(dt);
      }
    }
    if (this.grounded) {
      w.climbUsed = false;
      w.mantleUsed = false;
      this.leaveWall();
      w.coyote = 0;
      return false;
    }
    const pushing = input.moveY > 0.3;
    if (input.wasPressed('jump')) this.jumpBuffer = GROUND_TUNING.jumpBuffer;
    // Jump shortly after dropping off a wall still counts as a wall jump.
    if (w.mode === 'none' && w.coyote > 0 && this.jumpBuffer > 0) {
      this.wallJump(v, w.lastNx, w.lastNz);
      return true;
    }
    if (w.mode === 'none') {
      const hs = Math.hypot(v.x, v.z);
      if (!pushing || v.y < -W.catchFall) return false;
      // Ledge in reach: pull up instead of running or climbing.
      this.moveDirection(input, _h);
      if (!w.mantleUsed && this.findLedge(_h.x, _h.z)) {
        this.startMantle();
        return this.updateMantle(dt);
      }
      // Travel direction: velocity if moving, else where we're trying to go.
      this.moveDirection(input, _h);
      if (hs > 1) _h.set(v.x / hs, 0, v.z / hs);
      if (hs >= W.minSpeed && this.findWall(_h.x, _h.z)) {
        const along = Math.abs(_h.x * _ray.nx + _h.z * _ray.nz);
        const sameWall = w.regrab > 0 && _ray.nx * w.lastNx + _ray.nz * w.lastNz > 0.9;
        if (along < 0.82 && !sameWall) {
          w.mode = 'run';
          this.airJumpsLeft = GROUND_TUNING.airJumps;
          w.t = 0;
          w.nx = _ray.nx;
          w.nz = _ray.nz;
          // Wall on the right when the travel direction turns left into it.
          w.side = _h.x * _ray.nz - _h.z * _ray.nx > 0 ? -1 : 1;
          v.y = Math.max(v.y, W.catchLift);
          this.jumpBuffer = 0;
        }
      }
      if (w.mode === 'none' && !w.climbUsed) {
        this.moveDirection(input, _h);
        if (this.wallAhead(_h.x, _h.z) && !(w.regrab > 0 && _ray.nx * w.lastNx + _ray.nz * w.lastNz > 0.9) && _h.x * _ray.nx + _h.z * _ray.nz < -0.82) {
          w.mode = 'climb';
          this.airJumpsLeft = GROUND_TUNING.airJumps;
          w.t = 0;
          w.nx = _ray.nx;
          w.nz = _ray.nz;
          w.climbUsed = true;
          this.jumpBuffer = 0;
        }
      }
      if (w.mode === 'none') return false;
    }
    w.t += dt;
    // Run/climb jumps need a fresh press: a jump buffered on the way in must not
    // launch the player off the wall on the catch frame.
    const jumpNow = input.wasPressed('jump') && w.t > dt;
    if (w.mode === 'climb') {
      if (jumpNow) {
        // Kick off backwards from the climb.
        this.wallJump(v, w.nx, w.nz);
        return true;
      }
      const ahead = this.wallAhead(-w.nx, -w.nz);
      if (!ahead || w.t > W.climbTime || !pushing) {
        this.leaveWall();
        // Mantle over a ledge we just cleared.
        if (!ahead) v.set(-w.lastNx * 4, Math.max(v.y, 4), -w.lastNz * 4);
        return false;
      }
      v.set(-w.nx * 1.5, W.climbSpeed * (1 - (w.t / W.climbTime) * 0.4), -w.nz * 1.5);
      return true;
    }
    // Wall-run.
    if (jumpNow) {
      this.wallJump(v, w.nx, w.nz);
      return true;
    }
    const still = this.findWall(v.x - w.nx, v.z - w.nz) && _ray.nx * w.nx + _ray.nz * w.nz > 0.7;
    if (!still || w.t > W.maxTime || !pushing) {
      this.leaveWall();
      return false;
    }
    w.nx = _ray.nx;
    w.nz = _ray.nz;
    // Run along the wall in the direction we were going, toward where the stick points.
    this.moveDirection(input, _h);
    _t.set(v.x, 0, v.z).addScaledVector(_h, 2);
    const into = _t.x * w.nx + _t.z * w.nz;
    _t.x -= w.nx * into;
    _t.z -= w.nz * into;
    if (_t.lengthSq() < 1e-4) _t.set(-w.nz, 0, w.nx);
    _t.normalize();
    const speed = Math.max(Math.hypot(v.x, v.z), W.runSpeed * this.speedMul * (this.hasStatus('haste') ? GROUND_TUNING.hasteMul : 1));
    const k = w.t / W.maxTime;
    v.x = _t.x * speed - w.nx * 1.2;
    v.z = _t.z * speed - w.nz * 1.2;
    v.y -= g * (W.gravityStart + (W.gravityEnd - W.gravityStart) * k * k) * dt;
    v.y = Math.max(v.y, -6);
    return true;
  }

  teleport(p: THREE.Vector3, yaw: number): void {
    this.pos.copy(p);
    this.prevPos.copy(p);
    this.velocity.set(0, 0, 0);
    this.yaw = this.prevYaw = yaw;
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    this.override.active = false;
    this.sliding = false;
    this.wall.mode = 'none';
    this.wall.coyote = 0;
    this.wall.regrab = 0;
    this.wall.climbUsed = false;
  }

  setMovementMode(mode: MovementMode, params: FlightParams | null): void {
    const was = this.mode;
    this.mode = mode;
    this.flight = mode === 'flight' ? params : null;
    if (mode === 'flight') {
      this.kcc.disableSnapToGround();
      if (was !== 'flight') {
        // Take off: a hop so touching the ground doesn't land you again straight away.
        this.velocity.y = Math.max(this.velocity.y, 7);
        this.flightGrace = 0.6;
        this.grounded = false;
        this.leaveWall();
      }
    } else this.kcc.enableSnapToGround(0.35);
    if (was !== mode) this.modeChanges++;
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
    this.knockouts++;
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

  /** Mantle: rise until the feet clear the ledge, then step forward onto it. */
  private updateMantle(dt: number): boolean {
    const w = this.wall;
    const v = this.velocity;
    w.t += dt;
    const feet = this.pos.y - PLAYER_HEIGHT / 2;
    const clear = feet >= w.ledgeY + 0.06;
    const done = clear && Math.hypot(this.pos.x - w.ledgeX, this.pos.z - w.ledgeZ) < 0.25;
    if (w.t > WALL_TUNING.mantleTime || done) {
      w.mode = 'none';
      // Blocked (ceiling, snag): don't re-grab the same ledge every 0.55 s until we land.
      if (!done) {
        w.mantleUsed = true;
        w.climbUsed = true;
      }
      w.lastNx = w.nx;
      w.lastNz = w.nz;
      v.set(-w.nx * 2.5, 0, -w.nz * 2.5);
      return false;
    }
    if (!clear) {
      const up = Math.max(WALL_TUNING.mantleRise, (w.ledgeY + 0.08 - feet) / 0.12);
      v.set(-w.nx * 0.6, Math.min(up, 14), -w.nz * 0.6);
    } else {
      _h.set(w.ledgeX - this.pos.x, 0, w.ledgeZ - this.pos.z).normalize();
      v.set(_h.x * 5.5, 0.5, _h.z * 5.5);
    }
    return true;
  }

  /**
   * Slide: tap descend while moving fast on the ground (or land with it held); it runs until
   * the speed is gone, a jump, or a second tap. Loses speed
   * slowly on the flat, gains it downhill, steers wide, and a jump out keeps all of it.
   */
  private updateSlide(dt: number, input: ActionState): boolean {
    const S = SLIDE_TUNING;
    const v = this.velocity;
    this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    let hs = Math.hypot(v.x, v.z);
    const pressed = input.wasPressed('descend');
    if (pressed || (!this.grounded && input.isDown('descend'))) this.slideArmed = true;
    if (!this.sliding && !input.isDown('descend') && !pressed) this.slideArmed = false;
    if (!this.grounded || (this.sliding ? pressed : !this.slideArmed) || this.hasStatus('slamming') || hs < (this.sliding ? S.endSpeed : S.minSpeed)) {
      if (this.sliding) this.slideArmed = false;
      this.sliding = false;
      return false;
    }
    const dirX = v.x / hs;
    const dirZ = v.z / hs;
    if (!this.sliding) {
      this.sliding = true;
      this.slideArmed = false;
      this.slides++;
      if (this.slideCooldown <= 0 && hs < S.boostCap) hs = Math.min(S.boostCap, hs + S.boost);
      this.slideCooldown = S.boostCooldown;
    }
    const drop = Math.max(0, this.lastStepY);
    hs += drop * S.downhill - S.friction * dt;
    // Steer: rotate the velocity toward the stick, never brake with it.
    let yaw = Math.atan2(dirX, dirZ);
    if (Math.abs(input.moveX) + Math.abs(input.moveY) > 0.2) {
      this.moveDirection(input, _h);
      const want = Math.atan2(_h.x, _h.z);
      const d = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
      yaw += Math.max(-S.steer * dt, Math.min(S.steer * dt, d));
    }
    if (input.wasPressed('jump')) {
      this.sliding = false;
      hs = Math.max(hs, Math.min(S.jumpCap, hs * S.jumpBonus));
      v.y = S.jumpSpeed;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.airJumpsLeft = GROUND_TUNING.airJumps;
    }
    v.x = Math.sin(yaw) * hs;
    v.z = Math.cos(yaw) * hs;
    return true;
  }

  fixedUpdate(dt: number, input: ActionState, loadout: Pick<Loadout, 'drain'>): void {
    this.lastStepY = this.prevPos.y - this.pos.y;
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

    if (this.override.active || this.mode !== 'ground') this.sliding = this.slideArmed = false;
    const wallOwns = !this.override.active && this.mode === 'ground' && this.updateWall(dt, input, g);
    if (!wallOwns && this.wall.mode !== 'none') this.leaveWall(); // dash, slam, flight took over
    if (wallOwns) {
      // Wall-run / climb owns this step.
    } else if (this.override.active) {
      v.copy(this.override.vel);
      if (this.override.gravity) this.override.vel.y -= g * dt;
      this.override.remaining -= dt;
      if (this.override.remaining <= 0) {
        this.override.active = false;
        // Exit with some carry-over momentum instead of a dead stop.
        v.multiplyScalar(DASH_EXIT_CARRY);
      }
    } else if (this.mode === 'flight' && this.flight) {
      const f = this.flight;
      this.boosting = input.isDown('sprint') && loadout.drain(f.boostDrain * dt);
      const speed = this.boosting ? f.boostSpeed : f.speed;
      // Fly along the full camera direction (pitch included) for forward input. A small dead
      // zone around level keeps the default slightly-down camera from steering you into the ground.
      const dz = 0.22;
      const pitch = Math.abs(this.viewPitch) < dz ? 0 : this.viewPitch - Math.sign(this.viewPitch) * dz;
      const cp = Math.cos(pitch);
      _target
        .set(-Math.sin(this.viewYaw) * cp, Math.sin(pitch), -Math.cos(this.viewYaw) * cp)
        .multiplyScalar(input.moveY * speed)
        .addScaledVector(_right, input.moveX * speed);
      const vertical = (input.isDown('jump') ? 1 : 0) - (input.isDown('descend') ? 1 : 0);
      _target.y += vertical * f.verticalSpeed;
      // Takeoff: keep rising for the grace window so you clear head height before hovering.
      if (this.flightGrace > 0) _target.y = Math.max(_target.y, f.verticalSpeed);
      const k = 1 - Math.exp(-f.accel * dt * (this.boosting ? 1.6 : 1));
      v.lerp(_target, k);
    } else if (this.updateSlide(dt, input)) {
      // Slide owns the horizontal velocity; keep pressed to the ground.
      v.y = Math.max(-T.maxFall, v.y - g * dt);
    } else {
      this.boosting = false;
      // Ground / air movement.
      const slamming = this.hasStatus('slamming');
      const maxSpeed = (input.isDown('sprint') ? T.sprintSpeed : T.walkSpeed) * this.speedMul * (this.hasStatus('haste') ? T.hasteMul : 1);
      _wish.copy(_fwd).multiplyScalar(input.moveY).addScaledVector(_right, input.moveX);
      _wish.multiplyScalar(maxSpeed * (slamming ? 0.3 : 1));
      let accel = (this.grounded ? T.groundAccel : T.airAccel) * dt;
      // Momentum: faster than you can run and still steering that way? Turn toward the
      // input, but bleed the extra speed off slowly instead of clamping it.
      const hs = Math.hypot(v.x, v.z);
      const wl = _wish.length();
      if (!slamming && hs > maxSpeed + 0.2 && wl > maxSpeed * 0.5 && _wish.x * v.x + _wish.z * v.z > 0.5 * wl * hs) {
        const keep = Math.max(maxSpeed, hs - (this.grounded ? SLIDE_TUNING.overspeedGround : SLIDE_TUNING.overspeedAir) * dt);
        _wish.multiplyScalar(keep / wl);
        accel = Math.max(accel, hs - keep + accel * 0.5);
      }
      const dx = _wish.x - v.x;
      const dz = _wish.z - v.z;
      const dl = Math.hypot(dx, dz);
      const gliding = !this.grounded && v.y < 0 && input.isDown('jump') && this.hasStatus('gliding');
      if (dl > 0 && !(gliding && _wish.lengthSq() < 0.01)) {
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
      } else if (this.jumpBuffer > 0 && !this.grounded && this.airJumpsLeft > 0 && !slamming) {
        // Air jump: a fresh upward kick that can also change direction.
        this.airJumpsLeft--;
        this.airJumpCount++;
        this.jumpBuffer = 0;
        v.y = Math.max(v.y, T.airJumpSpeed);
        if (_wish.lengthSq() > 0.01) {
          const h = Math.max(Math.hypot(v.x, v.z), T.airJumpSteer * this.speedMul);
          _h.copy(_wish).setY(0).normalize();
          v.x = _h.x * h;
          v.z = _h.z * h;
        }
      }
      if (this.grounded) this.airJumpsLeft = T.airJumps;
      let gy = g;
      if (!this.grounded) {
        if (Math.abs(v.y) < T.apexBand && input.isDown('jump')) gy *= T.apexGravity;
        else if (v.y < 0) gy *= T.fallGravity;
      }
      // Gliding (Air): hold jump while falling to ride the wind: a gentle sink plus forward
      // thrust toward where you steer (or face). Let go to drop normally.
      if (gliding) {
        gy *= 0.25;
        v.y = Math.max(v.y, -T.glideFall);
        if (_wish.lengthSq() > 0.01) _h.copy(_wish).setY(0).normalize();
        else _h.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const hs = Math.hypot(v.x, v.z);
        if (hs < T.glideSpeed) {
          const add = Math.min(T.glideSpeed - hs, T.glideAccel * dt);
          v.x += _h.x * add;
          v.z += _h.z * add;
        }
      }
      v.y = Math.max(-T.maxFall, v.y - gy * dt);
    }

    // Shadow Form: no collisions. Phase is held while still inside geometry, so it can never
    // end with you stuck in a wall. You rise if launched, otherwise hold your height.
    const phased = this.hasStatus('phased');
    if (phased !== this.wasPhased) {
      this.wasPhased = phased;
      this.collider.setCollisionGroups(phased ? GROUPS.phased : GROUPS.player);
    }
    if (phased) {
      const left = this.statuses.get('phased') ?? 0;
      if (left < 0.06 && this.physics.overlapsStatic(this.pos.x, this.pos.y, this.pos.z, PLAYER_RADIUS + 0.05)) this.statuses.set('phased', 0.1);
      // Hold height without counting as grounded (no free air-jump refresh mid-air).
      if (v.y > 0.01) this.grounded = false;
      else v.y = 0;
      this.pos.set(this.pos.x + v.x * dt, this.pos.y + v.y * dt, this.pos.z + v.z * dt);
      this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z });
    } else {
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
      const nh2 = n.x * n.x + n.z * n.z;
      if (nh2 < 1e-4) continue;
      const into = (v.x * n.x + v.z * n.z) / nh2;
      if (into < 0) {
        v.x -= n.x * into;
        v.z -= n.z * into;
      }
    }
    // Flight ends when you settle onto the ground: descend onto it, or drift down onto it
    // slowly. Skimming the ground at speed keeps you flying.
    this.flightGrace = Math.max(0, this.flightGrace - dt);
    if (
      this.mode === 'flight' &&
      this.grounded &&
      this.flightGrace <= 0 &&
      !input.isDown('jump') &&
      (input.isDown('descend') || (Math.hypot(v.x, v.z) < FLIGHT_LAND_SPEED && Math.abs(input.moveX) + Math.abs(input.moveY) < 0.1))
    )
      this.setMovementMode('ground', null);
    if (this.grounded && v.y < 0) v.y = 0;
    else if (_desired.y > 0 && m.y < _desired.y * 0.5) v.y = 0; // ceiling bonk
    if (this.override.active && this.override.vel.y < 0 && this.grounded) this.override.active = false;

    this.pos.set(this.pos.x + m.x, this.pos.y + m.y, this.pos.z + m.z);
    this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y, z: this.pos.z });

    if (!wasGrounded && this.grounded) this.events.landed = Math.max(0.01, -Math.min(preVy, v.y, -0.01));
    }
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
