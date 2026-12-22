import * as THREE from 'three/webgpu';
import { texture, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

const SIZE = 256;
/** Metres until the pattern repeats. */
const PERIOD = 355;
/** Noise cells per period and channel: features of roughly 22, 11, 18 and 9 m. */
const CELLS = [16, 32, 20, 40] as const;
/** Same spread as MaterialX Perlin noise, which the surface styles were tuned with. */
const SPREAD = 0.27;

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One channel of tileable Perlin noise, normalized to `SPREAD`. */
export function tileNoise(size: number, cells: number, seed: number): Float32Array {
  const rand = rng(seed);
  const gx = new Float32Array(cells * cells);
  const gy = new Float32Array(cells * cells);
  for (let i = 0; i < gx.length; i++) {
    const a = rand() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  const out = new Float32Array(size * size);
  const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  const at = (cx: number, cy: number, dx: number, dy: number): number => {
    const k = (cy % cells) * cells + (cx % cells);
    return gx[k]! * dx + gy[k]! * dy;
  };
  let sum = 0;
  let sq = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * cells;
      const v = (y / size) * cells;
      const cx = Math.floor(u);
      const cy = Math.floor(v);
      const fx = u - cx;
      const fy = v - cy;
      const sx = ease(fx);
      const sy = ease(fy);
      const a = at(cx, cy, fx, fy) * (1 - sx) + at(cx + 1, cy, fx - 1, fy) * sx;
      const b = at(cx, cy + 1, fx, fy - 1) * (1 - sx) + at(cx + 1, cy + 1, fx - 1, fy - 1) * sx;
      const n = a * (1 - sy) + b * sy;
      out[y * size + x] = n;
      sum += n;
      sq += n * n;
    }
  }
  const mean = sum / out.length;
  const k = SPREAD / Math.sqrt(sq / out.length - mean * mean);
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! - mean) * k;
  return out;
}

let shared: THREE.DataTexture | null = null;

function noiseTexture(): THREE.DataTexture {
  if (shared) return shared;
  const data = new Uint16Array(SIZE * SIZE * 4);
  CELLS.forEach((cells, c) => {
    const n = tileNoise(SIZE, cells, 11 + c * 7);
    for (let i = 0; i < n.length; i++) data[i * 4 + c] = THREE.DataUtils.toHalfFloat(n[i]!);
  });
  // Half floats: 8 bits would show as steps in the puddle edges.
  shared = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping;
  shared.minFilter = THREE.LinearMipmapLinearFilter;
  shared.magFilter = THREE.LinearFilter;
  shared.generateMipmaps = true;
  shared.name = 'surface-noise';
  shared.needsUpdate = true;
  return shared;
}

export interface SurfaceNoise {
  /** ~22 m patches: colour drift. */
  macro: Node<'float'>;
  /** ~11 m: polish. */
  polish: Node<'float'>;
  /** ~18 m: puddles. */
  pool: Node<'float'>;
  /** ~9 m and ~2.3 m: grime. */
  grime: Node<'float'>;
  fineGrime: Node<'float'>;
  /** ~3 m: puddle edges. */
  finePool: Node<'float'>;
}

/**
 * Every low-frequency noise a surface needs, from two texture reads. This replaced up to six
 * 3D Perlin evaluations per pixel, a large part of the frame at iPad resolution.
 */
export function surfaceNoise(coord: Node<'vec2'>): SurfaceNoise {
  const at = coord.div(PERIOD);
  const lo = vec4(texture(noiseTexture(), at)).toVar();
  // An odd factor, so the two reads never line up into a visible repeat.
  const hi = vec4(texture(noiseTexture(), at.mul(3.83).add(0.37))).toVar();
  return { macro: lo.x, polish: lo.y, pool: lo.z, grime: lo.w, fineGrime: hi.w, finePool: hi.y };
}
