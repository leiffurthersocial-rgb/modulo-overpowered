import * as THREE from 'three/webgpu';
import {
  abs,
  cameraPosition,
  color,
  float,
  Fn,
  If,
  floor,
  fract,
  fwidth,
  materialColor,
  materialRoughness,
  max,
  min,
  mix,
  normalWorld,
  positionWorld,
  select,
  smoothstep,
  step,
  vec2,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';
import type { MaterialDef } from '../content/schema';
import { surfaceNoise, type SurfaceNoise } from './noiseTexture';

/**
 * Procedural "premium greybox" surfaces (ADR-016), written in TSL so they compile
 * to WGSL and GLSL. Everything is in world space: static level meshes are merged in
 * world space and props are instanced, so tiles keep their size on any box.
 *
 * Cost: two fetches from a shared noise texture plus some ALU per pixel.
 */

type F = Node<'float'>;
type V2 = Node<'vec2'>;
type V3 = Node<'vec3'>;

export interface SurfaceNodes {
  color: V3;
  roughness: F;
  metalness?: F;
  emissive?: V3;
  /** 0..1 mask of smooth areas (glass, puddles) where the scanned normal map must fade out. */
  smooth?: F;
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
function grimeNoise(n: SurfaceNoise, amount: number): F {
  if (amount <= 0) return float(1) as F;
  return float(1).add(n.grime.mul(0.6).add(n.fineGrime.mul(0.4)).mul(amount)) as F;
}

/** Darkening toward the ground on vertical faces (contact AO). */
export function contactAONode(height: number): F {
  if (height <= 0) return float(1) as F;
  const vertical = float(1).sub(smoothstep(0.5, 0.8, abs(normalWorld.y)));
  const t = smoothstep(0, height, positionWorld.y);
  return mix(float(1), mix(float(0.55), float(1), t), vertical) as F;
}

/**
 * Puddles: a low-frequency noise threshold on up faces. The water is a mirror (roughness
 * ~0.04) over a darkened surface, with a damp, darker rim; joints (`fill`) go first.
 */
function puddles(noise: SurfaceNoise, up: F, wet: number, col: V3, rough: F, fill: F): SurfaceNodes {
  if (wet <= 0) return { color: col, roughness: rough };
  const n = noise.pool.add(noise.finePool.mul(0.25)).add(fill.mul(0.12));
  const t = 0.36 - wet * 1.3;
  const pool = smoothstep(t, t + 0.05, n).mul(up) as F;
  const damp = smoothstep(t - 0.14, t, n).mul(up) as F;
  return {
    color: col.mul(mix(float(1), float(0.72), damp)).mul(mix(float(1), float(0.55), pool)) as V3,
    roughness: mix(mix(rough, rough.mul(0.55), damp), float(0.035), pool) as F,
    smooth: pool,
  };
}

/** Scanned set (map × tint) plus world-space drift, so a 4 m tile never reads as a pattern. */
function scan(s: Extract<NonNullable<MaterialDef['style']>, { type: 'scan' }>): SurfaceNodes {
  const [coord, up] = planarCoord();
  const n = surfaceNoise(coord);
  const macro = n.macro;
  const drift = vec3(macro.mul(0.9), macro, macro.mul(1.1)).mul(s.grime).add(1);
  const col = materialColor.rgb.mul(s.gain).mul(grimeNoise(n, s.grime)).mul(drift) as V3;
  const rough = materialRoughness.add(macro.mul(0.12)).clamp(0.05, 1) as F;
  return puddles(n, up, s.wet, col, rough, float(0) as F);
}

function slabs(def: MaterialDef, s: Extract<NonNullable<MaterialDef['style']>, { type: 'slabs' }>): SurfaceNodes {
  const [coord, up] = planarCoord();
  const n = surfaceNoise(coord);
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
  const grime = grimeNoise(n, s.grime);
  // Macro drift (~30 m): slightly warmer / cooler patches so large areas never read as one
  // repeated tile, scaled with the grime amount.
  const macro = n.macro;
  const drift = vec3(macro.mul(0.07), macro.mul(0.035), macro.mul(-0.02)).mul(s.grime * 8).add(1);
  base = base.mul(drift) as V3;
  if (s.joint > 0) {
    // Worn bevel: each slab darkens a little toward its edges, so joints read as depth.
    const edge = min(local, float(1).sub(local)).mul(size);
    const bevel = smoothstep(float(0), float(0.06), min(edge.x, edge.y));
    base = base.mul(mix(float(0.84), float(1), bevel)) as V3;
  }
  // Joints finer than a pixel fade to their average instead of shimmering (container ribs).
  const px = fwidth(coord.x).div(s.cell[0]).max(fwidth(coord.y).div(s.cell[1]));
  const cover = Math.min(1, (2 * s.joint) / s.cell[0] + (2 * s.joint) / s.cell[1]);
  const joint = mix(j, float(cover), smoothstep(0.25, 0.7, px));
  const col = mix(base.mul(grime), color(s.jointColor), joint) as V3;
  // Polished / scuffed patches: low-frequency roughness drift, plus per-slab variation.
  const polish = n.polish.mul(0.16);
  const rough = mix(float(def.roughness).add(h.sub(0.5).mul(0.12)).add(polish), float(1), j).clamp(0.04, 1) as F;
  const w = puddles(n, up, s.wet, col, rough, j);
  return { color: w.color, roughness: w.roughness, smooth: w.smooth };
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
  const grime = grimeNoise(surfaceNoise(coord), s.grime);
  const base = s.scan ? materialColor.rgb.mul(s.gain) : color(def.color);
  const wall = base.mul(grime).mul(float(1).sub(slabLine).sub(plinth));
  const roofCol = color(s.roof ?? def.color).mul(grime).mul(0.82);
  const h = hash2(cell.add(floor(positionWorld.x.add(positionWorld.z).div(40)).mul(13.0)));
  const lit = h.greaterThan(1 - s.litChance).select(float(1), float(0)).mul(win);
  const shopId = hash2(vec2(floor(u), floor(positionWorld.x.add(positionWorld.z).div(23))).add(vec2(31.0, 5.0)));
  const glazing = win.add(shop) as F;

  // Interior mapping (Joost van Dongen's technique): trace the view ray into a box room
  // behind each pane, so windows have real parallax without any geometry.
  const isShop = float(1).sub(aboveBase);
  const roomV = mix(fv, coord.y.div(Math.max(s.base, 0.1)), isShop) as F;
  const roomH = mix(float(s.floor), float(Math.max(s.base, 0.1)), isShop);
  const view = positionWorld.sub(cameraPosition);
  const n = abs(normalWorld);
  const viewU = select(n.x.greaterThan(n.z), view.z, view.x);
  const inward = max(view.dot(normalWorld).negate(), float(1e-3));
  const safe = (x: F): F => select(abs(x).lessThan(1e-4), float(1e-4), x) as F;
  const rdU = safe(viewU.div(s.bay) as F);
  const rdV = safe(view.y.div(roomH) as F);
  const tU = step(0, rdU).sub(fu).div(rdU);
  const tV = step(0, rdV).sub(roomV).div(rdV);
  const tW = float(ROOM_DEPTH).div(inward);
  const t = min(min(tU, tV), tW);
  const hitU = fu.add(rdU.mul(t));
  const hitV = roomV.add(rdV.mul(t));
  const depth = inward.mul(t).div(ROOM_DEPTH);
  const onBack = step(tW, min(tU, tV));
  const onLevel = float(1).sub(onBack).mul(step(tV, tU));
  const ceiling = onLevel.mul(step(0, rdV));
  // Room paint varies per cell; the lower back wall carries a dark band (furniture, counters).
  const paint = mix(vec3(0.62, 0.55, 0.46), vec3(0.42, 0.47, 0.54), hash2(cell.add(vec2(3.0, 17.0))));
  const furniture = onBack.mul(step(hitV, float(0.22).add(hash2(vec2(floor(hitU.mul(5)), cell.y.add(cell.x))).mul(0.26)))).mul(0.6);
  const surface = mix(mix(float(0.42), float(1), onBack), mix(float(0.16), float(0.7), step(0, rdV)), onLevel).mul(float(1).sub(furniture));
  const lamp = ceiling.mul(smoothstep(0.24, 0.1, abs(hitU.sub(0.5)))).mul(smoothstep(0.3, 0.2, abs(depth.sub(0.45))));
  const room = paint.mul(surface).mul(float(1).sub(depth.mul(0.35)));
  // Blinds: some panes are covered from the top down.
  const blindH = hash2(cell.add(vec2(11.0, 29.0)));
  const blind = step(float(1.25).sub(blindH.mul(0.75)), fv).mul(win).mul(aboveBase);
  // Window frame + centre mullion, and a soft shadow under the lintel: the pane sits back.
  const edgeU = min(fu, float(1).sub(fu)).sub(0.06);
  const frame = max(smoothstep(float(0.03).add(fwu), float(0.03), edgeU), smoothstep(float(0.012).add(fwu), float(0.012), abs(fu.sub(0.5)))).mul(glazing) as F;
  const lintel = mix(float(1), float(0.35), smoothstep(0.76, 0.88, fv).mul(win));

  const glass = mix(color(s.glass).mul(0.35), vec3(0.5, 0.49, 0.46), blind).mul(lintel);
  let col = mix(mix(wall, roofCol, up), glass, glazing) as V3;
  // Shop signs: each unit (four bays) gets its own muted colour band on the fascia.
  const unit = hash2(vec2(floor(u.div(4)), floor(positionWorld.x.add(positionWorld.z).div(60))).add(vec2(5.0, 41.0)));
  const signTint = select(unit.lessThan(0.25), color('#7a2f28'), select(unit.lessThan(0.5), color('#23505a'), select(unit.lessThan(0.7), color('#8a6a2c'), color('#26282c'))));
  col = mix(mix(col, signTint, fascia), color('#2b2e33'), frame) as V3;
  const wallRough = s.scan ? materialRoughness : float(def.roughness);
  const rough = mix(mix(mix(wallRough, float(0.07), glazing), float(0.5), fascia), float(0.55), max(frame, blind)) as F;
  // Rooms glow by daylight bounce; lit rooms and most shops have their lamps on.
  const shopLit = shop.mul(shopId.greaterThan(0.3).select(float(1), float(0)));
  const lights = lit.mul(s.litIntensity).mul(float(0.7).add(h.mul(0.6))).add(shopLit.mul(mix(float(0.12), float(0.34), hash2(vec2(shopId, 9.0)))));
  // Lamp colour varies from tungsten to daylight tubes, so windows don't all glow orange.
  const lampTint = mix(color(s.lit), vec3(0.86, 0.94, 1), hash2(cell.add(vec2(19.0, 7.0))).mul(0.85)) as V3;
  const open = glazing.mul(float(1).sub(max(frame, blind)));
  const rooms = room
    .mul(mix(vec3(0.05, 0.055, 0.065), lampTint.mul(1.3), lights.clamp(0, 1)))
    .add(lampTint.mul(lamp).mul(lights).mul(2))
    .mul(open)
    .add(color(s.lit).mul(blind).mul(lit).mul(0.35))
    .mul(lintel) as V3;
  // Rooms are traced only where there is glass: most of a wall isn't.
  const emissive = Fn(() => {
    const out = vec3(0).toVar();
    If(glazing.greaterThan(0.003), () => {
      out.assign(rooms);
    });
    return out;
  })() as unknown as V3;
  return { color: col, roughness: rough, metalness: mix(float(def.metalness), float(0), glazing) as F, emissive, smooth: glazing };
}

const ROOM_DEPTH = 5;

/** Applies a material's procedural style (if any) and contact AO to a node material. */
export function applySurface(m: THREE.MeshStandardNodeMaterial, def: MaterialDef): void {
  const ao = contactAONode(def.contactAO);
  if (!def.style) {
    if (def.contactAO > 0) m.colorNode = color(def.color).mul(ao);
    return;
  }
  const s = def.style.type === 'slabs' ? slabs(def, def.style) : def.style.type === 'scan' ? scan(def.style) : facade(def, def.style);
  m.colorNode = def.contactAO > 0 ? s.color.mul(ao) : s.color;
  m.roughnessNode = s.roughness;
  if (s.metalness) m.metalnessNode = s.metalness;
  if (s.emissive) m.emissiveNode = s.emissive;
  if (s.smooth) m.userData.smooth = s.smooth;
}
