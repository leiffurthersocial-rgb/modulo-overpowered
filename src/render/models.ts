import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export interface LoadedModel {
  parts: ModelPart[];
  size: [number, number, number];
}

/** Compressed glTF stores quantized integers; the node transform undoes it. Bake both to floats. */
function bake(mesh: THREE.Mesh): THREE.BufferGeometry {
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const a = src.getAttribute(name);
    if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  g.setIndex(src.index);
  mesh.updateWorldMatrix(true, false);
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

/**
 * Scanned CC0 models (public/assets/models), ready for instancing. Loaded before the
 * level is built; a model that is missing or too slow just isn't there, and props fall
 * back to their greybox `parts`.
 */
export class ModelLibrary {
  private readonly models = new Map<string, LoadedModel>();

  get(key: string | undefined): LoadedModel | undefined {
    return key ? this.models.get(key) : undefined;
  }

  async load(entries: Record<string, { url: string; size: [number, number, number] }>, baseUrl: string, timeoutMs: number): Promise<void> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let closed = false;
    const jobs = Object.entries(entries).map(async ([key, e]) => {
      try {
        const gltf = await loader.loadAsync(baseUrl + e.url);
        const parts: ModelPart[] = [];
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) parts.push({ geometry: bake(m), material: m.material as THREE.Material });
        });
        // After the deadline the level already uses the fallback: don't mix the two.
        if (!closed && parts.length) this.models.set(key, { parts, size: e.size });
      } catch (err) {
        console.warn(`model ${key} failed`, err);
      }
    });
    await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, timeoutMs))]);
    closed = true;
  }
}
