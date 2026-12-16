import * as THREE from 'three/webgpu';
import type { PartDef } from '../content/schema';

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
