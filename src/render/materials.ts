import * as THREE from 'three/webgpu';
import {
  abs,
  attribute,
  clamp,
  color,
  dot,
  float,
  fract,
  fwidth,
  max,
  min,
  mix,
  normalGeometry,
  normalMap,
  normalView,
  positionViewDirection,
  pow,
  positionGeometry,
  smoothstep,
  texture,
  vec2,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import { MATERIAL_DEFS } from '../content/materials';
import type { MaterialDef } from '../content/schema';
import { FLAT_MATERIAL } from './geometry';
import { applySurface } from './surfaces';

export interface AssetManifest {
  version: number;
  materials: { key: string; color: string; normal: string; orm: string; tileSize: number; hasMetalness: boolean }[];
  hdris: Record<string, string>;
  /** Scanned props and set dressing (src/render/models.ts). */
  models?: Record<string, { url: string; size: [number, number, number] }>;
  characters?: Record<string, { url: string; clips: string[]; height: number }>;
  /** Sample family → variant URLs (src/content/audio.ts). */
  audio?: Record<string, string[]>;
}


/** Anti-aliased grid line mask for a 2D coordinate (1 on lines, 0 elsewhere). */
function gridMask(coord: Node<'vec2'>, cell: number, widthPx: number): Node<'float'> {
  const g = coord.div(cell);
  // Clamp: a projection axis parallel to the face has zero derivative (0/0 = NaN speckles).
  const fw = max(fwidth(g), vec2(1e-4, 1e-4));
  const d = abs(fract(g.sub(0.5)).sub(0.5)).div(fw);
  const dist = min(d.x, d.y);
  const mask = float(1).sub(min(dist.div(widthPx), float(1)));
  // When a cell shrinks to a few pixels the lines alias into moiré: fade to average coverage.
  const fade = smoothstep(0.12, 0.4, max(fw.x, fw.y));
  return mix(mask, float(0.12 * widthPx), fade);
}

/**
 * Procedural "prototype grid" color node, triplanar in geometry space.
 * Static level meshes are merged in world space, so geometry space == world space.
 * Compiles to both WGSL and GLSL via TSL.
 */
function gridColorNode(def: MaterialDef): Node<'vec3'> {
  const g = def.grid!;
  const p = positionGeometry;
  const w = pow(abs(normalGeometry), vec3(4, 4, 4));
  const wSum = w.x.add(w.y).add(w.z);
  const minor = (c: Node<'vec2'>) => gridMask(c, g.cell, 1.0);
  const major = (c: Node<'vec2'>) => gridMask(c, g.cell * g.major, 1.8);
  const lineOf = (c: Node<'vec2'>) => max(minor(c).mul(0.45), major(c));
  const lines = lineOf(p.zy).mul(w.x).add(lineOf(p.xz).mul(w.y)).add(lineOf(p.xy).mul(w.z)).div(wSum);
  return mix(color(def.color), color(g.lineColor), lines);
}

/** One material for every untextured prop part; `mergeParts` bakes the look into vertices. */
function createFlatMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial();
  m.name = FLAT_MATERIAL;
  const colRough = attribute<'vec4'>('aColRough', 'vec4');
  const emMetal = attribute<'vec4'>('aEmMetal', 'vec4');
  m.colorNode = colRough.xyz;
  m.roughnessNode = colRough.w;
  m.emissiveNode = emMetal.xyz;
  m.metalnessNode = emMetal.w;
  return m;
}

export class MaterialLibrary {
  private readonly materials = new Map<string, THREE.MeshStandardNodeMaterial>();
  private readonly textureLoader = new THREE.TextureLoader();
  /** World-space tile size per texture set (from manifest); used for level UVs. */
  readonly tileSizes = new Map<string, number>();
  anisotropy = 4;

  constructor() {
    for (const def of MATERIAL_DEFS.values()) this.materials.set(def.key, this.createBase(def));
    this.materials.set(FLAT_MATERIAL, createFlatMaterial());
  }

  private createBase(def: MaterialDef): THREE.MeshStandardNodeMaterial {
    const m = new THREE.MeshStandardNodeMaterial({
      color: new THREE.Color(def.color),
      roughness: def.roughness,
      metalness: def.metalness,
    });
    m.name = def.key;
    if (def.opacity < 1) {
      m.transparent = true;
      m.opacity = def.opacity;
    }
    if (def.grid) m.colorNode = gridColorNode(def);
    else applySurface(m, def);
    if (def.emissive) {
      m.emissive = new THREE.Color(def.emissive);
      m.emissiveIntensity = def.emissiveIntensity ?? 1;
    }
    if (def.rim) {
      const fres = pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), float(def.rim.power));
      const base = color(def.emissive ?? '#000000').mul(def.emissiveIntensity ?? 1);
      m.emissiveNode = base.add(color(def.rim.color).mul(fres.mul(def.rim.intensity)));
    }
    // Textured materials start as flat color until the texture set streams in.
    if (def.textureSet && !def.style && !def.detailOnly) m.color.multiplyScalar(0.75);
    return m;
  }

  get(key: string): THREE.MeshStandardNodeMaterial {
    const m = this.materials.get(key);
    if (!m) throw new Error(`Unknown material "${key}"`);
    return m;
  }

  tileSizeFor(materialKey: string): number {
    const def = MATERIAL_DEFS.get(materialKey);
    if (def?.textureSet) return this.tileSizes.get(def.textureSet) ?? 4;
    return 4;
  }

  /** Reads tile sizes from the manifest (needed before building level UVs). */
  applyManifestMeta(manifest: AssetManifest): void {
    for (const m of manifest.materials) this.tileSizes.set(m.key, m.tileSize);
  }

  /** Streams textures for every material that references a texture set. Non-blocking. */
  async streamTextures(manifest: AssetManifest, baseUrl: string): Promise<void> {
    const sets = new Map(manifest.materials.map((m) => [m.key, m]));
    const cache = new Map<string, Promise<THREE.Texture>>();
    const load = (url: string, srgb: boolean): Promise<THREE.Texture> => {
      let p = cache.get(url);
      if (!p) {
        p = this.textureLoader.loadAsync(baseUrl + url).then((t) => {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          t.anisotropy = this.anisotropy;
          return t;
        });
        cache.set(url, p);
      }
      return p;
    };
    const jobs: Promise<void>[] = [];
    for (const def of MATERIAL_DEFS.values()) {
      if (!def.textureSet) continue;
      const set = sets.get(def.textureSet);
      if (!set) continue;
      const mat = this.get(def.key);
      jobs.push(
        Promise.all([load(set.color, true), load(set.normal, false), load(set.orm, false)])
          .then(([map, normal, orm]) => {
            if (def.style || def.detailOnly) {
              const scanned = def.style?.type === 'scan' || (def.style?.type === 'facade' && def.style.scan);
              if (scanned) {
                mat.map = map;
                mat.roughnessMap = orm;
                mat.aoMap = orm;
                mat.roughness = def.roughness;
              }
              // Procedural surface: the scan only adds micro detail through its normal map.
              // Glass and puddles stay flat (mat.userData.smooth, set by applySurface).
              const strength = def.style?.type === 'scan' ? def.style.bump : scanned ? 1 : 0.6;
              const smooth = mat.userData.smooth as Node<'float'> | undefined;
              if (smooth) mat.normalNode = normalMap(texture(normal), vec2(float(1).sub(smooth).mul(strength)));
              else {
                mat.normalMap = normal;
                mat.normalScale.set(strength, strength);
              }
              mat.needsUpdate = true;
              return;
            }
            mat.color.set(def.color);
            mat.map = map;
            mat.normalMap = normal;
            mat.aoMap = orm;
            mat.roughnessMap = orm;
            mat.roughness = 1;
            if (set.hasMetalness) {
              mat.metalnessMap = orm;
              mat.metalness = 1;
            }
            mat.needsUpdate = true;
          })
          .catch((err: unknown) => console.warn(`texture set ${def.textureSet} failed`, err)),
      );
    }
    await Promise.all(jobs);
  }
}
