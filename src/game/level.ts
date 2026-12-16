import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LevelDef, BlockDef } from '../content/schema';
import { PROP_ARCHETYPES } from '../content/props';
import type { Physics } from '../physics/physics';
import type { MaterialLibrary } from '../render/materials';
import { InstanceRegistry } from '../render/instancing';
import { partGeometry, worldUvBox } from '../render/geometry';
import { GameWorld, makeTransform } from './world';
import type { Entity } from '../core/ecs';

const DEG = Math.PI / 180;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

/** Expands stairs into solid step blocks. */
export function expandStairs(level: LevelDef): BlockDef[] {
  const out: BlockDef[] = [];
  for (const s of level.stairs) {
    const yaw = s.yaw * DEG;
    // Local frame: climbing toward -Z at yaw 0.
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    for (let i = 0; i < s.steps; i++) {
      const h = (i + 1) * s.rise;
      const dist = (i + 0.5) * s.run;
      out.push({
        pos: [s.pos[0] + fx * dist, s.pos[1] + h / 2, s.pos[2] + fz * dist],
        size: [s.width, h, s.run],
        rot: [0, s.yaw, 0],
        material: s.material,
      });
    }
  }
  return out;
}

export interface LevelHandle {
  staticMeshes: THREE.Mesh[];
  propEntities: Entity[];
  drawCallsStatic: number;
}

export class LevelBuilder {
  readonly instances: InstanceRegistry;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
    private readonly materials: MaterialLibrary,
    private readonly world: GameWorld,
  ) {
    this.instances = new InstanceRegistry(scene);
  }

  /** Builds merged static geometry (one mesh per material) + static colliders. */
  buildStatic(level: LevelDef): THREE.Mesh[] {
    const byMaterial = new Map<string, THREE.BufferGeometry[]>();
    const blocks = [...level.blocks, ...expandStairs(level)];
    for (const b of blocks) {
      const tile = this.materials.tileSizeFor(b.material);
      const g = worldUvBox(b.size[0], b.size[1], b.size[2], tile);
      _e.set(b.rot[0] * DEG, b.rot[1] * DEG, b.rot[2] * DEG);
      _q.setFromEuler(_e);
      _p.set(b.pos[0], b.pos[1], b.pos[2]);
      _m.compose(_p, _q, _s);
      g.applyMatrix4(_m);
      let list = byMaterial.get(b.material);
      if (!list) byMaterial.set(b.material, (list = []));
      list.push(g);
      this.physics.addStatic({ shape: 'box', size: b.size }, _p, { x: _q.x, y: _q.y, z: _q.z, w: _q.w });
    }
    const meshes: THREE.Mesh[] = [];
    for (const [key, geoms] of byMaterial) {
      const merged = mergeGeometries(geoms, false);
      for (const g of geoms) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.materials.get(key));
      mesh.name = `static:${key}`;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.scene.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }

  /** Spawns a physics prop (also used by the sandbox spawn menu). */
  spawnProp(archetypeId: string, pos: THREE.Vector3, yawDeg: number, fromLevel: boolean): Entity | -1 {
    const a = PROP_ARCHETYPES.get(archetypeId);
    if (!a) throw new Error(`Unknown prop archetype ${archetypeId}`);
    const e = this.world.entities.create();
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawDeg * DEG);
    const parts = a.parts.map((part, i) => {
      const pool = this.instances.pool(`${a.id}:${i}`, partGeometry(part), this.materials.get(part.material), a.capacity);
      _e.set(part.rotation[0] * DEG, part.rotation[1] * DEG, part.rotation[2] * DEG);
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(...part.offset),
        new THREE.Quaternion().setFromEuler(_e),
        new THREE.Vector3(1, 1, 1),
      );
      return { pool, slot: pool.alloc(), local };
    });
    if (parts.some((p) => p.slot < 0)) {
      // Pool exhausted: refuse spawn rather than render nothing.
      for (const p of parts) p.pool.release(p.slot);
      this.world.entities.destroy(e);
      this.world.entities.flush();
      return -1;
    }
    this.world.transform.add(e, makeTransform(pos, quat));
    const { body, collider } = this.physics.addDynamic(e, a.collider, a.mass, pos, quat, {
      dummy: a.dummy,
      friction: a.friction,
      restitution: a.restitution,
      angularDamping: a.dummy ? 1.5 : 0.3,
      fixed: a.body === 'fixed',
    });
    this.world.body.add(e, { body, collider, mass: a.mass });
    this.world.visual.add(e, { parts, settled: false });
    this.world.prop.add(e, { archetype: a, homePos: pos.clone(), homeQuat: quat.clone(), fromLevel });
    if (a.dummy) this.world.dummy.add(e, { hp: 100, maxHp: 100, stun: 0, flash: 0, displaced: 0 });
    this.world.status.add(e, {
      set: new Map(),
      tags: new Set(a.tags),
      locked: false,
      grace: 0,
      prevSpeed: 0,
      fxAcc: Math.random() * 0.1,
      detonation: null,
      detonateIn: 0,
    });
    if (a.breakable) this.world.breakable.add(e, { hp: a.breakable.hp, maxHp: a.breakable.hp, broken: false });
    return e;
  }

  spawnLevelProps(level: LevelDef): Entity[] {
    const out: Entity[] = [];
    for (const p of level.props) {
      const e = this.spawnProp(p.archetype, new THREE.Vector3(...p.pos), p.yaw, true);
      if (e !== -1) out.push(e);
    }
    for (const s of level.stacks) {
      const a = PROP_ARCHETYPES.get(s.archetype)!;
      const height = a.collider.shape === 'box' ? a.collider.size[1]! : a.collider.size[1]!;
      const yaw = s.yaw * DEG;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const [cx, cy, cz] = s.count;
      for (let ix = 0; ix < cx; ix++) {
        for (let iy = 0; iy < cy; iy++) {
          for (let iz = 0; iz < cz; iz++) {
            const lx = (ix - (cx - 1) / 2) * s.spacing;
            const lz = (iz - (cz - 1) / 2) * s.spacing;
            const pos = new THREE.Vector3(
              s.pos[0] + lx * cos + lz * sin,
              s.pos[1] + (iy + 0.5) * height + iy * 0.01,
              s.pos[2] - lx * sin + lz * cos,
            );
            const e = this.spawnProp(s.archetype, pos, s.yaw, true);
            if (e !== -1) out.push(e);
          }
        }
      }
    }
    return out;
  }
}
