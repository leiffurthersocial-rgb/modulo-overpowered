import * as THREE from 'three/webgpu';
import { GROUPS, type Physics, type RayHit } from '../physics/physics';
import type { Player } from './player';

const PITCH_MIN = -1.35;
const PITCH_MAX = 1.25;

const _pivot = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _hit: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };

/** Smooth value noise for camera shake (no allocations). */
function noise(t: number, seed: number): number {
  return Math.sin(t * 17.3 + seed) * 0.5 + Math.sin(t * 31.7 + seed * 2.1) * 0.3 + Math.sin(t * 7.1 + seed * 3.7) * 0.2;
}

/**
 * Over-the-shoulder third-person camera. The aim direction is the camera's
 * forward; powers aim at whatever the crosshair ray hits.
 */
export class OverShoulderCamera {
  yaw = 0;
  private wallTilt = 0;
  pitch = -0.12;
  baseFov = 70;
  private distance = 4;
  private fovKick = 0;
  private trauma = 0;
  private time = 0;
  private smoothY = 0;
  private speedFov = 0;
  /** Set by the game while the player carries something overhead (smoothed into `carryK`). */
  carrying = false;
  private carryK = 0;
  /** Landing dip / slide crouch (m, smoothed). */
  private dip = 0;
  private crouch = 0;
  /** Aim ray results, updated each frame. */
  readonly aimOrigin = new THREE.Vector3();
  readonly aimDir = new THREE.Vector3(0, 0, -1);
  readonly aimPoint = new THREE.Vector3();
  aimEntity = -1;

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly physics: Physics,
  ) {}

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  kickFov(deg: number): void {
    this.fovKick += deg;
  }

  /** Knees-bend dip on landing, scaled by impact speed. */
  land(speed: number): void {
    this.dip = Math.min(0.42, Math.max(this.dip, (speed - 5) * 0.022));
  }

  look(dx: number, dy: number): void {
    this.yaw += dx;
    this.pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, this.pitch + dy));
  }

  snapBehind(yaw: number): void {
    this.yaw = yaw;
    this.pitch = -0.12;
  }

  /** Title screen: circle the hero instead of following the look input. */
  orbit = false;

  update(dt: number, player: Player, renderPos: THREE.Vector3): void {
    this.time += dt;
    const flying = player.mode === 'flight';
    // Vertical smoothing hides stair steps and landing jolts.
    const yRate = player.grounded ? 18 : 30;
    this.smoothY += (renderPos.y - this.smoothY) * Math.min(1, yRate * dt);
    if (Math.abs(renderPos.y - this.smoothY) > 4) this.smoothY = renderPos.y;
    this.dip *= Math.exp(-7 * dt);
    this.crouch += ((player.sliding ? 0.55 : 0) - this.crouch) * Math.min(1, 10 * dt);
    _pivot.set(renderPos.x, this.smoothY + 0.55 - this.dip - this.crouch, renderPos.z);

    const cp = Math.cos(this.pitch);
    _fwd.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _up.crossVectors(_right, _fwd);

    const speed = player.velocity.length();
    // Kept tight in flight: the speed FOV kick already sells speed and would shrink the hero further.
    // Carrying: pull back and further over the shoulder so the load overhead doesn't hide the crosshair.
    this.carryK += ((this.carrying ? 1 : 0) - this.carryK) * Math.min(1, 6 * dt);
    const targetDist = (flying ? 3.1 + Math.min(0.6, speed * 0.012) : 3.6) + 1.6 * this.carryK;
    const shoulder = (flying ? 0.4 : 0.65) + 0.55 * this.carryK;
    _desired.copy(_pivot).addScaledVector(_right, shoulder).addScaledVector(_up, 0.25);
    // Collision: cast from pivot toward the boom end, pull in on hit.
    _dir.copy(_desired).sub(_pivot);
    const sideLen = _dir.length();
    _dir.normalize();
    let side = sideLen;
    if (sideLen > 0.01 && this.physics.raycast(_pivot.x, _pivot.y, _pivot.z, _dir.x, _dir.y, _dir.z, sideLen + 0.2, GROUPS.queryStatic, _hit)) {
      side = Math.max(0, _hit.distance - 0.2);
    }
    _desired.copy(_pivot).addScaledVector(_dir, side);
    let dist = targetDist;
    if (this.physics.raycast(_desired.x, _desired.y, _desired.z, -_fwd.x, -_fwd.y, -_fwd.z, targetDist + 0.3, GROUPS.queryStatic, _hit)) {
      dist = Math.max(0.6, _hit.distance - 0.3);
    }
    // Pull in instantly, ease back out.
    this.distance = dist < this.distance ? dist : this.distance + (dist - this.distance) * Math.min(1, 4 * dt);
    const cam = this.camera;
    cam.position.copy(_desired).addScaledVector(_fwd, -this.distance);

    // Trauma-based shake (translational + roll), quadratic falloff.
    const shake = this.trauma * this.trauma;
    this.trauma = Math.max(0, this.trauma - 1.6 * dt);
    cam.position.addScaledVector(_right, noise(this.time, 1) * shake * 0.35);
    cam.position.addScaledVector(_up, noise(this.time, 2) * shake * 0.35);
    _dir.copy(cam.position).add(_fwd);
    cam.up.set(0, 1, 0);
    cam.lookAt(_dir);
    // Dutch tilt away from the wall while wall-running.
    const tilt = player.wall.mode === 'run' ? -player.wall.side * 0.07 : 0;
    this.wallTilt += (tilt - this.wallTilt) * Math.min(1, dt * 6);
    cam.rotateZ(noise(this.time, 3) * shake * 0.06 + this.wallTilt);

    // FOV: speed-based widening in flight/dash plus decaying kicks.
    const speedT = Math.min(1, Math.max(0, (speed - 11) / 30));
    // Capped lower than it could go: a wide FOV shrinks the hero, and the wake + wind lines already sell speed.
    this.speedFov += (speedT * 13 - this.speedFov) * Math.min(1, 3 * dt);
    this.fovKick *= Math.exp(-6 * dt);
    const fov = this.baseFov + Math.min(22, this.speedFov + this.fovKick);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (this.orbit) {
      // Title screen: circle the hero slowly, who stands right of centre (the menu is on the left).
      const a = this.time * 0.1 + 0.6;
      cam.position.set(_pivot.x + Math.sin(a) * 4.4, _pivot.y + 0.25, _pivot.z + Math.cos(a) * 4.4);
      cam.lookAt(_pivot.x, _pivot.y - 0.1, _pivot.z);
      cam.rotateY(cam.aspect > 1.1 ? 0.3 : 0);
    }
    cam.updateMatrixWorld();

    // Aim ray from the camera through the crosshair.
    this.aimOrigin.copy(cam.position);
    this.aimDir.copy(_fwd);
    const start = this.distance + 0.5; // start past the player
    const ox = cam.position.x + _fwd.x * start;
    const oy = cam.position.y + _fwd.y * start;
    const oz = cam.position.z + _fwd.z * start;
    if (this.physics.raycast(ox, oy, oz, _fwd.x, _fwd.y, _fwd.z, 400, GROUPS.queryAim, _hit, player.body)) {
      this.aimPoint.set(_hit.x, _hit.y, _hit.z);
      this.aimEntity = _hit.entity;
    } else {
      this.aimPoint.set(ox, oy, oz).addScaledVector(_fwd, 400);
      this.aimEntity = -1;
    }
    player.viewYaw = this.yaw;
    player.viewPitch = this.pitch;
  }
}
