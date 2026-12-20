import * as THREE from 'three/webgpu';
import {
  abs,
  color,
  float,
  floor,
  fract,
  fwidth,
  max,
  min,
  mix,
  mx_noise_float,
  normalWorld,
  positionWorld,
  select,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { MaterialDef } from '../content/schema';

/**
 * Procedural "premium greybox" surfaces (ADR-016), written in TSL so they compile
 * to WGSL and GLSL. Everything is in world space: static level meshes are merged in
 * world space and props are instanced, so tiles keep their size on any box.
 *
 * Cost: one noise call + a handful of ALU per pixel; no extra texture fetches.
 */

type F = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;

export interface SurfaceNodes {
  color: V3;
  roughness: F;
  metalness?: F;
  emissive?: V3;
}

/** Cheap 2D hash → [0, 1). */
function hash2(p: V2): F {
  const q = fract(p.mul(vec2(0.1031, 0.1103)));
  const d = q.x.mul(q.y.add(19.19)).add(q.y.mul(q.x.add(33.33)));
  return fract(q.x.add(q.y).add(d).mul(43.7585).add(q.x.mul(17.13))) as F;
}

/**
 * The surface's 2D coordinate: horizontal faces use world XZ, walls use (along-wall, Y).
 * Returns [coord, isUp] where isUp is 1 on up/down faces.
 */
function planarCoord(): [V2, F] {
  const n = abs(normalWorld);
  const up = smoothstep(0.55, 0.75, n.y) as F;
  const wallU = select(n.x.greaterThan(n.z), positionWorld.z, positionWorld.x);
  const wall = vec2(wallU, positionWorld.y);
  const flat = vec2(positionWorld.x, positionWorld.z);
  return [mix(wall, flat, up) as V2, up];
}

/** 1 inside a joint line of width `w` (m) around cell edges, anti-aliased. */
function jointMask(local: V2, size: V2, w: number): F {
  if (w <= 0) return float(0) as F;
  const dist = min(local, float(1).sub(local)).mul(size); // metres to the nearest edge, per axis
  const e = min(dist.x, dist.y);
  const fw = max(fwidth(e), float(1e-4));
  return float(1).sub(smoothstep(float(w * 0.5).sub(fw), float(w * 0.5).add(fw), e)) as F;
}

/** Low-frequency grime: breaks up tiling and flatness at the scale of metres. */
function grimeNoise(amount: number): F {
  if (amount <= 0) return float(1) as F;
  const n = mx_noise_float(positionWorld.mul(0.11)).mul(0.6).add(mx_noise_float(positionWorld.mul(0.43)).mul(0.4));
  return float(1).add(n.mul(amount)) as F;
}

/** Darkening toward the ground on vertical faces (contact AO). */
export function contactAONode(height: number): F {
  if (height <= 0) return float(1) as F;
  const vertical = float(1).sub(smoothstep(0.5, 0.8, abs(normalWorld.y)));
  const t = smoothstep(0, height, positionWorld.y);
  return mix(float(1), mix(float(0.55), float(1), t), vertical) as F;
}

function slabs(def: MaterialDef, s: Extract<NonNullable<MaterialDef['style']>, { type: 'slabs' }>): SurfaceNodes {
  const [coord] = planarCoord();
  const size = vec2(s.cell[0], s.cell[1]);
  let c = coord.div(size);
  if (s.stagger) c = vec2(c.x.add(floor(c.y).mul(0.5)), c.y);
  const id = floor(c);
  const local = fract(c);
  const h = hash2(id.add(vec2(7.0, 3.0)));
  const tone = float(1).add(h.sub(0.5).mul(2 * s.variation));
  let base: V3 = color(def.color).mul(tone) as V3;
  if (s.accent) base = mix(base, color(s.accent).mul(tone), h.greaterThan(1 - s.accentChance).select(float(1), float(0))) as V3;
  const j = jointMask(local, size, s.joint);
  const grime = grimeNoise(s.grime);
  // Macro drift (~30 m): slightly warmer / cooler patches so large areas never read as one
  // repeated tile, scaled with the grime amount.
  const macro = mx_noise_float(positionWorld.mul(0.035));
  const drift = vec3(macro.mul(0.07), macro.mul(0.035), macro.mul(-0.02)).mul(s.grime * 8).add(1);
  base = base.mul(drift) as V3;
  if (s.joint > 0) {
    // Worn bevel: each slab darkens a little toward its edges, so joints read as depth.
    const edge = min(local, float(1).sub(local)).mul(size);
    const bevel = smoothstep(float(0), float(0.06), min(edge.x, edge.y));
    base = base.mul(mix(float(0.84), float(1), bevel)) as V3;
  }
  let col = mix(base.mul(grime), color(s.jointColor), j) as V3;
  // Polished / scuffed patches: low-frequency roughness drift, plus per-slab variation.
  const polish = mx_noise_float(positionWorld.mul(0.09)).mul(0.16);
  let rough = mix(float(def.roughness).add(h.sub(0.5).mul(0.12)).add(polish), float(1), j).clamp(0.04, 1) as F;
  if (s.wet > 0) {
    // Puddles: a low-frequency noise threshold on up faces. The water is a mirror (roughness
    // ~0.04) over a darkened surface, with a damp, darker rim; joints fill first.
    const [, up] = planarCoord();
    const n = mx_noise_float(vec3(positionWorld.x.mul(0.05), float(0), positionWorld.z.mul(0.07)))
      .add(mx_noise_float(positionWorld.mul(0.31)).mul(0.25))
      .add(j.mul(0.12));
    const t = 0.36 - s.wet * 1.3;
    const pool = smoothstep(t, t + 0.05, n).mul(up) as F;
    const damp = smoothstep(t - 0.14, t, n).mul(up) as F;
    col = col.mul(mix(float(1), float(0.72), damp)).mul(mix(float(1), float(0.55), pool)) as V3;
    rough = mix(mix(rough, rough.mul(0.55), damp), float(0.035), pool) as F;
  }
  return { color: col, roughness: rough };
}

function facade(def: MaterialDef, s: Extract<NonNullable<MaterialDef['style']>, { type: 'facade' }>): SurfaceNodes {
  const [coord, up] = planarCoord();
  const u = coord.x.div(s.bay);
  const vAbove = coord.y.sub(s.base);
  const v = vAbove.div(s.floor);
  const cell = vec2(floor(u), floor(v));
  const fu = fract(u);
  const fv = fract(v);
  // Window rectangle inside each bay/floor cell, anti-aliased with fwidth.
  const fwu = max(fwidth(u), float(1e-4));
  const fwv = max(fwidth(v), float(1e-4));
  const inU = smoothstep(float(0.06).sub(fwu), float(0.06).add(fwu), fu).mul(float(1).sub(smoothstep(float(0.94).sub(fwu), float(0.94).add(fwu), fu)));
  const inV = smoothstep(float(0.3).sub(fwv), float(0.3).add(fwv), fv).mul(float(1).sub(smoothstep(float(0.88).sub(fwv), float(0.88).add(fwv), fv)));
  // A solid pilaster every 4th bay breaks the grid into readable bays.
  const bay4 = fract(u.div(4));
  const pilaster = smoothstep(float(0.02).sub(fwu.div(4)), float(0.02).add(fwu.div(4)), bay4).mul(float(1).sub(smoothstep(float(0.98).sub(fwu.div(4)), float(0.98).add(fwu.div(4)), bay4)));
  const aboveBase = smoothstep(-0.02, 0.02, vAbove);
  const win = inU.mul(inV).mul(pilaster).mul(aboveBase).mul(float(1).sub(up)) as F;
  // Shopfront: tall glazing between the pilasters, under a dark fascia band.
  let shop = float(0) as F;
  let fascia = float(0) as F;
  if (s.shops && s.base > 0) {
    const vb = coord.y.div(s.base);
    const fwb = max(fwidth(vb), float(1e-4));
    const sU = smoothstep(float(0.05).sub(fwu), float(0.05).add(fwu), fu).mul(float(1).sub(smoothstep(float(0.95).sub(fwu), float(0.95).add(fwu), fu)));
    const sV = smoothstep(float(0.04).sub(fwb), float(0.04).add(fwb), vb).mul(float(1).sub(smoothstep(float(0.7).sub(fwb), float(0.7).add(fwb), vb)));
    shop = sU.mul(sV).mul(pilaster).mul(float(1).sub(up)) as F;
    fascia = smoothstep(float(0.76).sub(fwb), float(0.76).add(fwb), vb).mul(float(1).sub(smoothstep(float(0.92).sub(fwb), float(0.92).add(fwb), vb))).mul(float(1).sub(up)) as F;
  }
  // Slab line at each floor + a darker plinth band at the ground floor.
  const slabLine = float(1).sub(smoothstep(float(0.035).sub(fwv), float(0.035).add(fwv), fv)).mul(aboveBase).mul(0.18);
  const plinth = float(1).sub(aboveBase).mul(0.12);
  const grime = grimeNoise(s.grime);
  const wall = color(def.color).mul(grime).mul(float(1).sub(slabLine).sub(plinth));
  const roofCol = color(s.roof ?? def.color).mul(grime).mul(0.82);
  const h = hash2(cell.add(floor(positionWorld.x.add(positionWorld.z).div(40)).mul(13.0)));
  const lit = h.greaterThan(1 - s.litChance).select(float(1), float(0)).mul(win);
  // Glass varies a touch per pane so the grid doesn't read as one decal.
  const glass = color(s.glass).mul(float(0.85).add(h.mul(0.3)));
  const shopId = hash2(vec2(floor(u), floor(positionWorld.x.add(positionWorld.z).div(23))).add(vec2(31.0, 5.0)));
  const shopGlass = color(s.glass).mul(0.75);
  let col = mix(mix(wall, roofCol, up), glass, win) as V3;
  col = mix(mix(col, color('#26282c'), fascia), shopGlass, shop) as V3;
  const glazing = win.add(shop);
  const rough = mix(mix(float(def.roughness), float(0.06), glazing), float(0.5), fascia) as F;
  // Most shops are lit inside (a warm, dim glow low in the glazing); a few are dark.
  const shopLit = shop.mul(shopId.greaterThan(0.3).select(float(1), float(0))).mul(float(1).sub(smoothstep(0.1, 0.7, coord.y.div(s.base)).mul(0.6)));
  const emissive = color(s.lit)
    .mul(lit.mul(s.litIntensity).mul(float(0.7).add(h.mul(0.6))))
    .add(color('#ffc890').mul(shopLit.mul(0.12).mul(float(0.7).add(shopId.mul(0.5))))) as V3;
  return { color: col, roughness: rough, metalness: mix(float(def.metalness), float(0.1), glazing) as F, emissive };
}

/** Applies a material's procedural style (if any) and contact AO to a node material. */
export function applySurface(m: THREE.MeshStandardNodeMaterial, def: MaterialDef): void {
  const ao = contactAONode(def.contactAO);
  if (!def.style) {
    if (def.contactAO > 0) m.colorNode = color(def.color).mul(ao);
    return;
  }
  const s = def.style.type === 'slabs' ? slabs(def, def.style) : facade(def, def.style);
  m.colorNode = def.contactAO > 0 ? s.color.mul(ao) : s.color;
  m.roughnessNode = s.roughness;
  if (s.metalness) m.metalnessNode = s.metalness;
  if (s.emissive) m.emissiveNode = s.emissive;
}
