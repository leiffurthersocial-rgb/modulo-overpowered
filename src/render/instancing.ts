import * as THREE from 'three/webgpu';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * A fixed-capacity InstancedMesh with slot allocation. One pool per
 * (geometry, material) pair keeps every prop type at one draw call.
 */
export class InstancePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly free: number[] = [];
  private highWater = 0;
  private dirty = false;
  /** Set to false to keep this pool out of every shadow pass. */
  set casts(on: boolean) {
    this.mesh.userData.noShadow = !on;
    if (!on) this.mesh.castShadow = false;
  }

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, readonly capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Instances move every frame; a stale bounding sphere would cull them wrongly.
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  alloc(): number {
    const slot = this.free.pop() ?? this.highWater++;
    if (slot >= this.capacity) {
      this.highWater = this.capacity;
      return -1;
    }
    this.mesh.count = Math.max(this.mesh.count, slot + 1);
    this.mesh.visible = true;
    return slot;
  }

  release(slot: number): void {
    if (slot < 0) return;
    this.mesh.setMatrixAt(slot, ZERO);
    this.free.push(slot);
    // An emptied pool leaves the render list (main and shadow passes) until reused.
    if (this.used === 0) {
      this.free.length = 0;
      this.highWater = 0;
      this.mesh.count = 0;
      this.mesh.visible = false;
    }
    this.dirty = true;
  }

  set(slot: number, m: THREE.Matrix4): void {
    if (slot < 0) return;
    this.mesh.setMatrixAt(slot, m);
    this.dirty = true;
  }

  setColor(slot: number, c: THREE.Color): void {
    if (slot < 0) return;
    this.mesh.setColorAt(slot, c);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  get used(): number {
    return this.highWater - this.free.length;
  }

  flush(): void {
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.dirty = false;
    }
  }
}

export class InstanceRegistry {
  private readonly pools = new Map<string, InstancePool>();
  constructor(private readonly scene: THREE.Scene) {}

  pool(key: string, geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number): InstancePool {
    let p = this.pools.get(key);
    if (!p) {
      p = new InstancePool(geometry, material, capacity);
      p.mesh.name = `inst:${key}`;
      this.scene.add(p.mesh);
      this.pools.set(key, p);
    }
    return p;
  }

  flush(): void {
    for (const p of this.pools.values()) p.flush();
  }

  /** Every pool's mesh (the performance test hides them to measure what props cost). */
  get meshes(): THREE.Mesh[] {
    return [...this.pools.values()].map((p) => p.mesh);
  }

  setShadows(enabled: boolean): void {
    for (const p of this.pools.values()) p.mesh.castShadow = enabled && !p.mesh.userData.noShadow;
  }
}
