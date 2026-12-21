import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialDef, PartDef } from '../content/schema';
import { MATERIAL_DEFS } from '../content/materials';

/** Material key for parts whose look lives in vertex attributes (see `mergeParts`). */
export const FLAT_MATERIAL = 'propFlat';
const DEG = Math.PI / 180;

/**
 * Box geometry whose UVs are in world units / tileSize, so textures keep a
 * constant texel density on boxes of any size (no stretching on buildings).
 */
export function worldUvBox(w: number, h: number, d: number, tile: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 verts each).
  const faceDims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceDims[f]!;
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
    }
  }
  return g;
}

const partCache = new Map<string, THREE.BufferGeometry>();

/** Shared geometry for a prop part (cached by shape + size). */
export function partGeometry(part: PartDef): THREE.BufferGeometry {
  const [a, b, c] = part.size;
  const key = `${part.geometry}:${a}:${b}:${c}`;
  let g = partCache.get(key);
  if (g) return g;
  switch (part.geometry) {
    case 'box':
      g = new THREE.BoxGeometry(a, b, c);
      break;
    case 'cylinder':
      g = new THREE.CylinderGeometry(a, a, b, 18);
      break;
    case 'sphere':
      g = new THREE.SphereGeometry(a, 16, 12);
      break;
    case 'cone':
      // [bottom radius, height, top radius]
      g = new THREE.CylinderGeometry(c, a, b, 14);
      break;
    case 'ico':
      // [radius, detail, 0]: low-poly foliage blobs.
      g = new THREE.IcosahedronGeometry(a, Math.round(b));
      break;
    case 'capsule':
      g = new THREE.CapsuleGeometry(a, Math.max(0.01, b - 2 * a), 6, 14);
      break;
  }
  partCache.set(key, g);
  return g;
}

/** Plain colour/roughness/metalness/emissive: can share one vertex-attribute material. */
export function isFlatMaterial(def: MaterialDef): boolean {
  return !def.textureSet && !def.style && !def.grid && !def.rim && !def.contactAO && def.opacity >= 1;
}

export interface MergedParts {
  material: string;
  geometry: THREE.BufferGeometry;
}

/**
 * Bakes a prop's parts into as few geometries as possible: all flat-material parts share
 * one (colour + roughness and emissive + metalness as vertex attributes), and textured
 * parts merge per material. One draw call per returned entry, in every shadow pass too.
 */
export function mergeParts(parts: readonly PartDef[]): MergedParts[] {
  const groups = new Map<string, THREE.BufferGeometry[]>();
  for (const part of parts) {
    const def = MATERIAL_DEFS.get(part.material);
    if (!def) throw new Error(`Unknown material "${part.material}"`);
    const src = partGeometry(part);
    const g = src.index ? src.toNonIndexed() : src.clone();
    const rot = new THREE.Euler(part.rotation[0] * DEG, part.rotation[1] * DEG, part.rotation[2] * DEG);
    g.applyMatrix4(
      new THREE.Matrix4().compose(new THREE.Vector3(...part.offset), new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1)),
    );
    const flat = isFlatMaterial(def);
    if (flat) {
      g.deleteAttribute('uv');
      const n = g.getAttribute('position').count;
      const c = new THREE.Color(def.color);
      const em = new THREE.Color(def.emissive ?? '#000000').multiplyScalar(def.emissiveIntensity ?? 1);
      const colRough = new Float32Array(n * 4);
      const emMetal = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        colRough.set([c.r, c.g, c.b, def.roughness], i * 4);
        emMetal.set([em.r, em.g, em.b, def.metalness], i * 4);
      }
      g.setAttribute('aColRough', new THREE.BufferAttribute(colRough, 4));
      g.setAttribute('aEmMetal', new THREE.BufferAttribute(emMetal, 4));
    }
    const key = flat ? FLAT_MATERIAL : part.material;
    const list = groups.get(key);
    if (list) list.push(g);
    else groups.set(key, [g]);
  }
  return [...groups].map(([material, geoms]) => {
    const geometry = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    return { material, geometry };
  });
}
