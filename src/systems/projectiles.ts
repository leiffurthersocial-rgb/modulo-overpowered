import * as THREE from 'three/webgpu';
import { abs, dot, float, mix, normalView, positionViewDirection, pow, vec3 } from 'three/tsl';
import { GROUPS, type Physics, type RayHit } from '../physics/physics';
import type { PowerInstance } from '../powers/runtime';
import type { EffectOf } from '../powers/schema';
import { lerpCharge } from '../powers/primitives';
import type { Player } from '../game/player';
import type { Entity } from '../core/ecs';

const MAX = 48;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _hit: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
const _overlap: Entity[] = [];
const _z = new THREE.Vector3(0, 0, 1);
const _dir = new THREE.Vector3();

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
}

export interface ProjectileCallbacks {
  onImpact(inst: PowerInstance, point: THREE.Vector3): void;
  onExpire(inst: PowerInstance): void;
  onTrail(pos: THREE.Vector3, vel: THREE.Vector3, color: THREE.Color, radius: number, shape: ProjectileShape): void;
}

/** Pooled projectiles, swept with raycasts each fixed step, drawn as one instanced mesh. */
export class ProjectileSystem {
  private readonly pool: Proj[] = [];
  readonly mesh: THREE.InstancedMesh;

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
    // Low-poly icosahedron: round enough for orbs, faceted like a crystal when stretched into a shard.
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = MAX;
    this.mesh.name = 'projectiles';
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
      });
      this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    scene.add(this.mesh);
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
    p.color.set(fx.color ?? inst.color).multiplyScalar(fx.shape === 'shard' ? 1.6 : 2.5); // HDR for bloom
    this.mesh.setColorAt(i, p.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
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

  fixedUpdate(dt: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.prev.copy(p.pos);
      p.vel.y += p.gravity * dt;
      const speed = p.vel.length();
      const step = speed * dt;
      if (speed > 0) {
        const dx = p.vel.x / speed;
        const dy = p.vel.y / speed;
        const dz = p.vel.z / speed;
        if (this.physics.raycast(p.pos.x, p.pos.y, p.pos.z, dx, dy, dz, step + p.radius, GROUPS.queryAim, _hit, this.player.body)) {
          p.pos.set(_hit.x - dx * p.radius * 0.5, _hit.y - dy * p.radius * 0.5, _hit.z - dz * p.radius * 0.5);
          this.finish(p, true, _hit.entity);
          continue;
        }
      }
      p.pos.addScaledVector(p.vel, dt);
      if (this.physics.overlapSphere(p.pos.x, p.pos.y, p.pos.z, p.radius, GROUPS.queryBodies, _overlap) > 0) {
        this.finish(p, true, _overlap[0]!);
        continue;
      }
      this.cb.onTrail(p.pos, p.vel, p.color, p.radius, p.shape);
      p.life -= dt;
      if (p.life <= 0) this.finish(p, false, -1);
    }
  }

  render(alpha: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i]!;
      if (p.active) {
        _p.lerpVectors(p.prev, p.pos, alpha);
        if (p.shape === 'shard') {
          // Crystal shard: stretched along its flight direction.
          _q.setFromUnitVectors(_z, _dir.copy(p.vel).normalize());
          _s.set(p.radius * 0.7, p.radius * 0.7, p.radius * 3.6);
        } else {
          _q.identity();
          _s.setScalar(p.shape === 'fireball' ? p.radius * 1.25 : p.radius);
        }
        _m.compose(_p, _q, _s);
      } else {
        _m.makeScale(0, 0, 0);
      }
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
