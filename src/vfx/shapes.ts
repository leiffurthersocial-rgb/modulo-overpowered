import * as THREE from 'three/webgpu';
import { abs, atan, clamp, cos, dot, float, fract, mix, normalView, positionGeometry, positionView, positionViewDirection, pow, sin, smoothstep, uniform, uv, vec3 } from 'three/tsl';

// Patterns read positionGeometry: positionLocal already includes the instance matrix.

/** Shared clock for the animated shape materials (advanced by VfxSystem.update). */
export const shapeTime = uniform(0);

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

/** Fades shapes you stand inside of, so they never veil the screen. */
const nearFade = smoothstep(float(5), float(9), positionView.z.negate());

/** Rim brightness: 0 facing the camera, 1 at the silhouette. */
const rim = (power: number) => pow(float(1).sub(clamp(abs(dot(normalView, positionViewDirection)), 0, 1)), float(power));

/** Soap-bubble skin: almost clear in the middle, bright blue rim, a slow sheen running over it. */
export function bubbleMaterial(): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const sheen = sin(positionGeometry.y.mul(5).add(positionGeometry.x.mul(3)).add(shapeTime.mul(3))).mul(0.5).add(0.5);
  mat.colorNode = mix(vec3(0.25, 0.6, 1), vec3(1.1, 1.6, 1.9), rim(2)).add(vec3(0.1, 0.25, 0.3).mul(sheen));
  mat.opacityNode = rim(1.8).mul(0.8).add(sheen.mul(0.06)).add(0.1);
  mat.toneMapped = false;
  return mat;
}

/** Rock with layered dark strata; `glow` adds molten cracks (meteors). */
export function rockMaterial(glow: boolean): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, flatShading: true });
  const p = positionGeometry;
  const n = sin(p.x.mul(3.8).add(sin(p.y.mul(4)).mul(1.6))).mul(sin(p.z.mul(3.4).add(sin(p.x.mul(3)).mul(1.6)))).mul(0.5).add(0.5);
  mat.colorNode = glow ? mix(vec3(0.05, 0.025, 0.015), vec3(0.13, 0.07, 0.04), n) : mix(vec3(0.1, 0.075, 0.05), vec3(0.24, 0.18, 0.12), n);
  if (glow) {
    const crack = pow(float(1).sub(abs(n.sub(0.5)).mul(2)), float(9));
    mat.emissiveNode = vec3(5, 1.25, 0.18).mul(crack).add(vec3(1.6, 0.35, 0.05).mul(rim(2)));
  }
  return mat;
}

/** Jagged rock: a low icosphere with its vertices pushed in and out (same offset for shared corners). */
export function rockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    const h = Math.sin(_p.x * 12.9 + _p.y * 78.2 + _p.z * 37.7) * 43758.5;
    _p.multiplyScalar(0.84 + 0.24 * (h - Math.floor(h)));
    pos.setXYZ(i, _p.x, _p.y, _p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Scythe blade: a flat crescent with its cutting edge toward +Z, tapering to points at the tips. */
export function crescentGeometry(): THREE.BufferGeometry {
  const tip = 1.25;
  const shape = new THREE.Shape();
  shape.moveTo(-Math.sin(tip), Math.cos(tip));
  shape.absarc(0, 0, 1, Math.PI / 2 + tip, Math.PI / 2 - tip, true);
  shape.quadraticCurveTo(0, 0.92, -Math.sin(tip), Math.cos(tip));
  return new THREE.ShapeGeometry(shape, 18).rotateX(Math.PI / 2);
}

/**
 * Shapes that are placed again every frame by whatever they belong to (a zone, a trapped
 * target), so there is no lifetime to keep in sync. One draw call, and none while unused.
 */
class PlacedShapes {
  readonly mesh: THREE.InstancedMesh;
  private used = 0;

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private readonly capacity: number, name: string) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.renderOrder = 3;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = name;
  }

  place(at: THREE.Vector3, yaw: number, sx: number, sy: number, sz: number): void {
    if (this.used >= this.capacity) return;
    _q.setFromAxisAngle(Y, yaw);
    this.mesh.setMatrixAt(this.used++, _m.compose(at, _q, _s.set(sx, sy, sz)));
  }

  /** Shows what was placed since the last call. */
  commit(): void {
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    if (this.used > 0) this.mesh.instanceMatrix.needsUpdate = true;
    this.used = 0;
  }
}

/** A curling wall of water or snow: 1 m wide, 1 m tall, breaking toward +Z. Scale it to the wave. */
function waveGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 40, 12);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const v = pos.getY(i) + 0.5;
    // Lower toward both ends, uneven along the crest; the lip leans over the front.
    const ends = 1 - Math.pow(Math.abs(x) * 2, 12);
    const crest = 0.9 + 0.06 * Math.sin(x * 21) + 0.04 * Math.sin(x * 47 + 1);
    // Steep back, and a lip that curls over and drops at the very top.
    const lip = Math.max(0, v - 0.75) * 4;
    pos.setXYZ(i, x, (v - 0.14 * lip * lip) * ends * crest, -0.9 * (1 - v) * (1 - v) + 0.35 * v * v + 0.45 * lip * lip);
  }
  geo.computeVertexNormals();
  return geo;
}

function waveMaterial(deep: [number, number, number], mid: [number, number, number], foam: [number, number, number]): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const v = uv().y;
  const u = uv().x;
  // Streaks climb the face and break into foam near the lip.
  const flow = sin(u.mul(46).add(sin(v.mul(9).sub(shapeTime.mul(7))).mul(1.6))).mul(0.5).add(0.5);
  const lace = sin(u.mul(83).sub(shapeTime.mul(3))).mul(sin(v.mul(24).sub(shapeTime.mul(11)))).mul(0.5).add(0.5);
  const foamK = clamp(
    smoothstep(float(0.62), float(0.9), v.add(lace.mul(0.2)))
      .add(pow(flow, float(8)).mul(0.45))
      .add(float(1).sub(smoothstep(float(0.04), float(0.2), v.add(lace.mul(0.08))))),
    0,
    1,
  );
  mat.colorNode = mix(mix(vec3(...deep), vec3(...mid), v), vec3(...foam), foamK);
  const ends = smoothstep(float(0), float(0.03), u).mul(smoothstep(float(0), float(0.03), float(1).sub(u)));
  mat.opacityNode = mix(float(0.86), float(0.98), foamK).mul(ends);
  return mat;
}

/** Tornado funnel: radius 1 at the top, 1 m tall, open at both ends. */
function funnelGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const v = i / 12;
    pts.push(new THREE.Vector2(0.16 + 0.84 * Math.pow(v, 1.6), v));
  }
  return new THREE.LatheGeometry(pts, 24);
}

function funnelMaterial(): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ang = atan(positionGeometry.z, positionGeometry.x);
  const y = positionGeometry.y;
  // Two helical bands at different speeds; hard edges so it reads as spinning, not as fog.
  const a = sin(ang.mul(3).add(y.mul(13)).add(shapeTime.mul(13))).mul(0.5).add(0.5);
  const b = cos(ang.mul(5).add(y.mul(24)).add(shapeTime.mul(19))).mul(0.5).add(0.5);
  const band = clamp(pow(a, float(3)).mul(0.75).add(pow(b, float(6)).mul(0.6)), 0, 1);
  mat.colorNode = mix(vec3(0.5, 0.56, 0.56), vec3(1.05, 1.12, 1.1), band);
  mat.opacityNode = band.mul(0.62).add(0.09).mul(smoothstep(float(0), float(0.1), y)).mul(float(1).sub(smoothstep(float(0.72), float(1), y))).mul(nearFade);
  return mat;
}

/** Geyser: a churning white column, wider where it breaks at the top. */
function columnMaterial(): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ang = atan(positionGeometry.z, positionGeometry.x);
  const y = positionGeometry.y;
  const jets = sin(ang.mul(7).add(sin(y.mul(9).sub(shapeTime.mul(15))))).mul(0.5).add(0.5);
  const rise = fract(y.mul(2.5).sub(shapeTime.mul(3.2)));
  const k = clamp(jets.mul(0.6).add(rise.mul(0.5)), 0, 1);
  mat.colorNode = mix(vec3(0.12, 0.42, 0.9), vec3(1.05, 1.2, 1.3), k);
  mat.opacityNode = k.mul(0.55).add(0.25).mul(float(1).sub(smoothstep(float(0.6), float(1), y)));
  return mat;
}

/** Every zone-driven mesh, plus the bubbles around trapped targets. */
export class ShapeField {
  readonly group = new THREE.Group();
  readonly water = new PlacedShapes(waveGeometry(), waveMaterial([0.02, 0.1, 0.32], [0.08, 0.42, 0.85], [0.95, 1.08, 1.15]), 6, 'vfx:wave');
  readonly snow = new PlacedShapes(waveGeometry(), waveMaterial([0.32, 0.45, 0.62], [0.68, 0.82, 0.95], [1.1, 1.18, 1.25]), 4, 'vfx:snow');
  readonly funnel = new PlacedShapes(funnelGeometry(), funnelMaterial(), 6, 'vfx:tornado');
  readonly column = new PlacedShapes(new THREE.CylinderGeometry(1, 0.6, 1, 18, 6, true).translate(0, 0.5, 0), columnMaterial(), 4, 'vfx:geyser');
  readonly bubble = new PlacedShapes(new THREE.IcosahedronGeometry(1, 3), bubbleMaterial(), 24, 'vfx:bubble');
  private readonly all = [this.water, this.snow, this.funnel, this.column, this.bubble];

  constructor() {
    for (const s of this.all) this.group.add(s.mesh);
  }

  commit(): void {
    for (const s of this.all) s.commit();
  }
}
