import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LevelDef, BlockDef } from '../content/schema';
import { PROP_ARCHETYPES } from '../content/props';
import { DECOR_KINDS } from '../content/decor';
import { attribute, vec3 } from 'three/tsl';
import type { Physics } from '../physics/physics';
import type { MaterialLibrary } from '../render/materials';
import type { ModelLibrary, ModelPart } from '../render/models';
import { InstanceRegistry } from '../render/instancing';
import { mergeParts, partGeometry, worldUvBox } from '../render/geometry';
import { GameWorld, makeTransform } from './world';
import type { Entity } from '../core/ecs';

const DEG = Math.PI / 180;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _p2 = new THREE.Vector3();
const _q2 = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);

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
        collider: true,
        castShadow: true,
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
  private readonly mergedParts = new Map<string, ModelPart[]>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly physics: Physics,
    private readonly materials: MaterialLibrary,
    private readonly world: GameWorld,
    private readonly models: ModelLibrary,
  ) {
    this.instances = new InstanceRegistry(scene);
  }

  /**
   * Builds merged static geometry (one mesh per material and shadow mode), static
   * colliders, set dressing and the contact-shadow skirts.
   */
  buildStatic(level: LevelDef): THREE.Mesh[] {
    const groups = new Map<string, THREE.BufferGeometry[]>();
    const push = (material: string, castShadow: boolean, g: THREE.BufferGeometry) => {
      const key = `${material}|${castShadow ? 1 : 0}`;
      let list = groups.get(key);
      if (!list) groups.set(key, (list = []));
      list.push(g);
    };
    const blocks = [...level.blocks, ...expandStairs(level)];
    for (const b of blocks) {
      const tile = this.materials.tileSizeFor(b.material);
      const g = worldUvBox(b.size[0], b.size[1], b.size[2], tile);
      _e.set(b.rot[0] * DEG, b.rot[1] * DEG, b.rot[2] * DEG);
      _q.setFromEuler(_e);
      _p.set(b.pos[0], b.pos[1], b.pos[2]);
      _m.compose(_p, _q, _s);
      g.applyMatrix4(_m);
      push(b.material, b.castShadow, g);
      if (b.collider) this.physics.addStatic({ shape: 'box', size: b.size }, _p, { x: _q.x, y: _q.y, z: _q.z, w: _q.w });
    }
    this.buildDecor(level, push);
    const meshes: THREE.Mesh[] = [];
    for (const [key, geoms] of groups) {
      const [material, cast] = key.split('|') as [string, string];
      const merged = mergeGeometries(geoms.map((g) => (g.index ? g.toNonIndexed() : g)), false);
      for (const g of geoms) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, this.materials.get(material));
      mesh.name = `static:${material}`;
      mesh.receiveShadow = true;
      mesh.castShadow = cast === '1';
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.scene.add(mesh);
      meshes.push(mesh);
    }
    const skirts = this.buildContactSkirts(blocks, level);
    if (skirts) meshes.push(skirts);
    return meshes;
  }

  /** Set dressing: each part becomes static geometry, each item an optional static collider. */
  private buildDecor(level: LevelDef, push: (material: string, castShadow: boolean, g: THREE.BufferGeometry) => void): void {
    const item = new THREE.Matrix4();
    const part = new THREE.Matrix4();
    for (const d of level.decor) {
      const kind = DECOR_KINDS.get(d.kind);
      if (!kind) throw new Error(`Unknown decor kind "${d.kind}"`);
      _q.setFromAxisAngle(_up, d.yaw * DEG);
      _p.set(d.pos[0], d.pos[1], d.pos[2]);
      item.compose(_p, _q, _s);
      const model = this.models.get(kind.model);
      // The parts are the stand-in for a model that didn't load.
      for (const pd of model ? [] : kind.parts) {
        const g = partGeometry(pd).clone();
        _e.set(pd.rotation[0] * DEG, pd.rotation[1] * DEG, pd.rotation[2] * DEG);
        _q2.setFromEuler(_e);
        _p2.set(pd.offset[0], pd.offset[1], pd.offset[2]);
        part.compose(_p2, _q2, _s);
        g.applyMatrix4(part.premultiply(item));
        // Merged meshes need matching attributes: decor parts keep uv, drop uv1 etc.
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
        push(pd.material, true, g);
      }
      if (model) {
        _q.setFromAxisAngle(_up, d.yaw * DEG);
        _p2.copy(_p);
        _p2.y += model.size[1] / 2;
        part.compose(_p2, _q, _s);
        const capacity = level.decor.filter((o) => o.kind === d.kind).length;
        for (const [i, mp] of model.parts.entries()) {
          const pool = this.instances.pool(`decor:${kind.id}:${i}`, mp.geometry, mp.material, capacity);
          pool.set(pool.alloc(), part);
          pool.casts = kind.castShadow;
        }
      }
      if (kind.collider) {
        const c = kind.collider;
        _p2.set(c.offset[0], c.offset[1], c.offset[2]).applyAxisAngle(_up, d.yaw * DEG).add(_p);
        _q.setFromAxisAngle(_up, d.yaw * DEG);
        const size: [number, number, number] = c.shape === 'cylinder' ? [c.size[0], c.size[1], 0] : c.size;
        this.physics.addStatic({ shape: c.shape, size }, _p2, { x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      }
    }
  }

  /**
   * Contact-shadow skirts: a soft dark gradient on the ground around everything that
   * stands on it (buildings, platforms, walls, columns). Reads like AO on every tier
   * for one draw call. Axis-aligned footprints only (yaw-rotated blocks are skipped).
   */
  private buildContactSkirts(blocks: readonly BlockDef[], level: LevelDef): THREE.Mesh | null {
    const pos: number[] = [];
    const alpha: number[] = [];
    // Ground surfaces a skirt can lie on: thin horizontal slabs (ground, plaza, roads).
    const floors = blocks.filter((b) => b.size[1] <= 1.01 && b.rot[0] === 0 && b.rot[2] === 0 && b.collider);
    const floorTopAt = (x: number, z: number, maxTop: number): number => {
      let best = 0;
      for (const f of floors) {
        const top = f.pos[1] + f.size[1] / 2;
        if (top > maxTop + 0.02 || top < best) continue;
        if (Math.abs(x - f.pos[0]) <= f.size[0] / 2 && Math.abs(z - f.pos[2]) <= f.size[2] / 2) best = top;
      }
      return best;
    };
    const quad = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number, y: number, ia: number) => {
      // a,b on the inner edge (alpha ia), c,d on the outer edge (alpha 0)
      pos.push(ax, y, az, bx, y, bz, cx, y, cz, ax, y, az, cx, y, cz, dx, y, dz);
      alpha.push(ia, ia, 0, ia, 0, 0);
    };
    const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, y: number, ia: number) => {
      pos.push(ax, y, az, bx, y, bz, cx, y, cz);
      alpha.push(ia, 0, 0);
    };
    for (const b of blocks) {
      if (!b.collider || b.rot[0] !== 0 || b.rot[2] !== 0 || (b.rot[1] % 90 !== 0)) continue;
      const bottom = b.pos[1] - b.size[1] / 2;
      const h = b.size[1];
      if (h < 0.4 || b.tag === 'ground') continue;
      const swap = Math.abs(b.rot[1]) % 180 === 90;
      const hx = (swap ? b.size[2] : b.size[0]) / 2;
      const hz = (swap ? b.size[0] : b.size[2]) / 2;
      const y = floorTopAt(b.pos[0], b.pos[2], bottom) + 0.012;
      if (Math.abs(bottom - (y - 0.012)) > 0.35) continue; // floating (bridge deck, rooftop detail)
      const r = Math.min(3.2, 0.35 + h * 0.12);
      const ia = Math.min(0.55, 0.25 + h * 0.02);
      const [x0, x1, z0, z1] = [b.pos[0] - hx, b.pos[0] + hx, b.pos[2] - hz, b.pos[2] + hz];
      quad(x0, z1, x1, z1, x1, z1 + r, x0, z1 + r, y, ia); // +z side
      quad(x1, z0, x0, z0, x0, z0 - r, x1, z0 - r, y, ia); // -z side
      quad(x1, z1, x1, z0, x1 + r, z0, x1 + r, z1, y, ia); // +x side
      quad(x0, z0, x0, z1, x0 - r, z1, x0 - r, z0, y, ia); // -x side
      tri(x1, z1, x1 + r, z1, x1, z1 + r, y, ia);
      tri(x0, z1, x0, z1 + r, x0 - r, z1, y, ia);
      tri(x1, z0, x1, z0 - r, x1 + r, z0, y, ia);
      tri(x0, z0, x0 - r, z0, x0, z0 - r, y, ia);
    }
    void level;
    if (pos.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('skirtAlpha', new THREE.Float32BufferAttribute(alpha, 1));
    g.computeBoundingSphere();
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.colorNode = vec3(0.05, 0.045, 0.04);
    // Smooth falloff (squared) so the outer edge never shows.
    const a = attribute<'float'>('skirtAlpha');
    m.opacityNode = a.mul(a);
    m.side = THREE.DoubleSide;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
    const mesh = new THREE.Mesh(g, m);
    mesh.name = 'static:contactSkirts';
    mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.scene.add(mesh);
    return mesh;
  }

  /** Spawns a physics prop (also used by the sandbox spawn menu). */
  spawnProp(archetypeId: string, pos: THREE.Vector3, yawDeg: number, fromLevel: boolean): Entity | -1 {
    const a = PROP_ARCHETYPES.get(archetypeId);
    if (!a) throw new Error(`Unknown prop archetype ${archetypeId}`);
    const e = this.world.entities.create();
    const quat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawDeg * DEG);
    let merged = this.mergedParts.get(a.id);
    if (!merged) {
      const model = this.models.get(a.model);
      merged = model
        ? model.parts
        : mergeParts(a.parts).map((m) => ({ geometry: m.geometry, material: this.materials.get(m.material) }));
      this.mergedParts.set(a.id, merged);
    }
    const parts = merged.map((m, i) => {
      const pool = this.instances.pool(`${a.id}:${i}`, m.geometry, m.material, a.capacity);
      return { pool, slot: pool.alloc() };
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
    if (a.dummy) this.world.dummy.add(e, { hp: 100, maxHp: 100, stun: 0, flash: 0, flashEl: 'kinetic', jolt: 0, displaced: 0 });
    this.world.status.add(e, {
      set: new Map(),
      tags: new Set(a.tags),
      locked: false,
      gravity: 1,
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
