import * as THREE from 'three/webgpu';
import { abs, dot, float, mix, normalView, positionViewDirection, pow, vec3 } from 'three/tsl';
import { GROUPS, type Physics, type RayHit } from '../physics/physics';
import type { PowerInstance } from '../powers/runtime';
import type { EffectOf } from '../powers/schema';
import { lerpCharge } from '../powers/primitives';
import type { Player } from '../game/player';
import type { Entity } from '../core/ecs';
import { bubbleMaterial, crescentGeometry, rockGeometry, rockMaterial } from '../vfx/shapes';

const MAX = 48;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _hit: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
const _overlap: Entity[] = [];
const _z = new THREE.Vector3(0, 0, 1);
const _dir = new THREE.Vector3();
const _seek = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _c = new THREE.Color();

export type ProjectileShape = EffectOf<'projectile'>['shape'];

interface Proj {
  active: boolean;
  inst: PowerInstance | null;
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  gravity: number;
  life: number;
  color: THREE.Color;
  shape: ProjectileShape;
  /** Bodies it may still fly through. */
  pierce: number;
  /** Turn rate toward the nearest target (rad/s). */
  homing: number;
  age: number;
  /** Bodies already hit (piercing). */
  struck: Entity[];
}

/** Which mesh draws a shape. */
type Look = 'energy' | 'rock' | 'meteor' | 'bubble' | 'void' | 'crescent';
const LOOK: Record<ProjectileShape, Look | null> = {
  orb: 'energy',
  fireball: 'energy',
  shard: 'energy',
  meteor: 'meteor',
  boulder: 'rock',
  bubble: 'bubble',
  void: 'void',
  crescent: 'crescent',
  gust: null, // compressed air: only its trail shows
};
/** Rock brings its own colors. */
const WHITE = new THREE.Color(1, 1, 1);

export interface ProjectileCallbacks {
  onImpact(inst: PowerInstance, point: THREE.Vector3): void;
  onExpire(inst: PowerInstance): void;
  onTrail(pos: THREE.Vector3, vel: THREE.Vector3, color: THREE.Color, radius: number, shape: ProjectileShape): void;
  /** Position of the target a homing projectile should turn to, if any. */
  seek(pos: THREE.Vector3, dir: THREE.Vector3, out: THREE.Vector3): boolean;
}

/** Pooled projectiles, swept with raycasts each fixed step, drawn as one instanced mesh per look. */
export class ProjectileSystem {
  private readonly pool: Proj[] = [];
  private readonly meshes: Record<Look, THREE.InstancedMesh>;

  constructor(
    scene: THREE.Scene,
    private readonly physics: Physics,
    private readonly player: Player,
    private readonly cb: ProjectileCallbacks,
  ) {
    const mat = new THREE.MeshBasicNodeMaterial({ color: 0xffffff });
    mat.toneMapped = false;
    // Energy-ball read: white-hot where the surface faces the camera, the element colour
    // deepening toward the rim (multiplied by the per-instance HDR colour).
    const facing = pow(abs(dot(normalView, positionViewDirection)), float(2.2));
    mat.colorNode = mix(vec3(0.45, 0.4, 0.38), vec3(1.5, 1.4, 1.3), facing);

    // Darkness: a black core that only its violet rim gives away.
    const dark = new THREE.MeshBasicNodeMaterial();
    const edge = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), float(2));
    dark.colorNode = mix(vec3(0.01, 0, 0.02), vec3(1.5, 0.35, 2.8), edge);
    dark.toneMapped = false;
    const blade = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    blade.toneMapped = false;
    const make = (name: Look, geo: THREE.BufferGeometry, m: THREE.Material): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, m, MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, _c.setRGB(1, 1, 1));
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      mesh.name = `projectiles:${name}`;
      scene.add(mesh);
      return mesh;
    };
    this.meshes = {
      energy: make('energy', new THREE.IcosahedronGeometry(1, 2), mat),
      rock: make('rock', rockGeometry(), rockMaterial(false)),
      meteor: make('meteor', rockGeometry(), rockMaterial(true)),
      bubble: make('bubble', new THREE.IcosahedronGeometry(1, 3), bubbleMaterial()),
      void: make('void', new THREE.IcosahedronGeometry(1, 2), dark),
      crescent: make('crescent', crescentGeometry(), blade),
    };
    for (let i = 0; i < MAX; i++) {
      this.pool.push({
        active: false,
        inst: null,
        pos: new THREE.Vector3(),
        prev: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        radius: 0.2,
        gravity: 0,
        life: 0,
        color: new THREE.Color(),
        shape: 'orb',
        pierce: 0,
        homing: 0,
        age: 0,
        struck: [],
      });
    }
  }

  get activeCount(): number {
    let n = 0;
    for (const p of this.pool) if (p.active) n++;
    return n;
  }

  spawn(inst: PowerInstance, fx: EffectOf<'projectile'>, origin: THREE.Vector3, dir: THREE.Vector3): void {
    const i = this.pool.findIndex((p) => !p.active);
    if (i < 0) {
      inst.pending--;
      return;
    }
    const p = this.pool[i]!;
    p.active = true;
    p.inst = inst;
    p.pos.copy(origin);
    p.prev.copy(origin);
    p.vel.copy(dir).multiplyScalar(fx.speed * lerpCharge(inst.charge, fx.chargeScale));
    p.radius = fx.radius * lerpCharge(inst.charge, fx.radiusChargeScale);
    p.gravity = fx.gravity;
    p.life = fx.lifetime;
    p.shape = fx.shape;
    p.pierce = fx.pierce;
    p.homing = (fx.homing * Math.PI) / 180;
    p.age = 0;
    p.struck.length = 0;
    p.color.set(fx.color ?? inst.color).multiplyScalar(fx.shape === 'shard' ? 1.6 : 2.5); // HDR for bloom
  }

  /** Ends all projectiles (level reset). */
  clear(): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.active = false;
      if (p.inst) p.inst.pending--;
      p.inst = null;
    }
  }

  private finish(p: Proj, hit: boolean, entity: Entity | -1): void {
    p.active = false;
    const inst = p.inst!;
    p.inst = null;
    inst.pending--;
    if (hit) {
      inst.impactPoint.copy(p.pos);
      inst.impactEntity = entity;
      this.cb.onImpact(inst, p.pos);
    } else {
      this.cb.onExpire(inst);
    }
  }

  /** Bends the flight path toward the nearest target, keeping the speed. */
  private steer(p: Proj, dt: number): void {
    const speed = p.vel.length();
    if (speed < 0.01) return;
    _dir.copy(p.vel).divideScalar(speed);
    if (!this.cb.seek(p.pos, _dir, _seek)) return;
    _seek.sub(p.pos).normalize();
    const angle = _dir.angleTo(_seek);
    if (angle < 1e-3) return;
    _dir.lerp(_seek, Math.min(1, (p.homing * dt) / angle)).normalize();
    p.vel.copy(_dir).multiplyScalar(speed);
  }

  /** Hits every new body inside the projectile; true once it has nothing left to pierce with. */
  private strike(p: Proj, n: number): boolean {
    // Copy: impacts run their own overlap queries.
    const found = _overlap.slice(0, n);
    for (const e of found) {
      if (p.struck.includes(e)) continue;
      if (p.pierce <= 0) {
        this.finish(p, true, e);
        return true;
      }
      p.pierce--;
      p.struck.push(e);
      const inst = p.inst!;
      inst.impactPoint.copy(p.pos);
      inst.impactEntity = e;
      this.cb.onImpact(inst, p.pos);
      if (!p.active) return true;
    }
    return false;
  }

  fixedUpdate(dt: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.prev.copy(p.pos);
      p.age += dt;
      if (p.homing > 0) this.steer(p, dt);
      p.vel.y += p.gravity * dt;
      const speed = p.vel.length();
      const step = speed * dt;
      if (speed > 0) {
        const dx = p.vel.x / speed;
        const dy = p.vel.y / speed;
        const dz = p.vel.z / speed;
        if (this.physics.raycast(p.pos.x, p.pos.y, p.pos.z, dx, dy, dz, step + (p.pierce > 0 ? 0.3 : p.radius), p.pierce > 0 || p.struck.length > 0 ? GROUPS.queryStatic : GROUPS.queryAim, _hit, this.player.body)) {
          p.pos.set(_hit.x - dx * p.radius * 0.5, _hit.y - dy * p.radius * 0.5, _hit.z - dz * p.radius * 0.5);
          this.finish(p, true, _hit.entity);
          continue;
        }
      }
      p.pos.addScaledVector(p.vel, dt);
      const n = this.physics.overlapSphere(p.pos.x, p.pos.y, p.pos.z, p.radius, GROUPS.queryBodies, _overlap);
      if (n > 0 && this.strike(p, n)) continue;
      this.cb.onTrail(p.pos, p.vel, p.color, p.radius, p.shape);
      p.life -= dt;
      if (p.life <= 0) this.finish(p, false, -1);
    }
  }

  render(alpha: number): void {
    for (const k in this.meshes) this.meshes[k as Look].count = 0;
    for (const p of this.pool) {
      const look = p.active ? LOOK[p.shape] : null;
      if (!look) continue;
      const mesh = this.meshes[look];
      const i = mesh.count++;
      _p.lerpVectors(p.prev, p.pos, alpha);
      _q.identity();
      _s.setScalar(p.radius);
      if (p.shape === 'shard') {
        // Crystal shard: stretched along its flight direction.
        _q.setFromUnitVectors(_z, _dir.copy(p.vel).normalize());
        _s.set(p.radius * 0.7, p.radius * 0.7, p.radius * 3.6);
      } else if (p.shape === 'crescent') {
        // Blade banked so the camera behind it sees the blade, cutting edge first.
        _q.setFromEuler(_e.set(-Math.atan2(p.vel.y, Math.hypot(p.vel.x, p.vel.z)), Math.atan2(p.vel.x, p.vel.z), 0.65));
        _s.setScalar(p.radius * Math.min(1, 0.5 + p.age * 5));
      } else if (look === 'rock' || look === 'meteor') {
        _q.setFromEuler(_e.set(p.age * 7, Math.atan2(p.vel.x, p.vel.z), 0));
        _s.setScalar(p.radius * 1.15);
      } else if (p.shape === 'bubble') {
        const w = Math.sin(p.age * 14) * 0.09;
        _s.set(p.radius * (1 + w), p.radius * (1 - w), p.radius * (1 + w));
      } else if (p.shape === 'fireball') _s.setScalar(p.radius * 1.25);
      mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      mesh.setColorAt(i, look === 'rock' || look === 'meteor' ? WHITE : p.color);
    }
    for (const k in this.meshes) {
      const mesh = this.meshes[k as Look];
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
