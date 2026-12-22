import * as THREE from 'three/webgpu';
import { attribute, uniform, uv, float, vec3, vec4, smoothstep, length, atan, sin, abs, pow, max, select, mix, Fn, fract, floor, materialOpacity, positionGeometry, positionWorld, cameraPosition, normalView, positionViewDirection, dot, clamp } from 'three/tsl';
import { GpuParticles, SHAPE, type EmitParams } from './particles';
import type { DecalId, VfxId, BeamStyle, PROJECTILE_SHAPES } from './presetIds';
import type { Zone } from '../systems/zones';
import { ShapeField, shapeTime } from './shapes';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const fractN = (x: number): number => x - Math.floor(x);
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _tA = new THREE.Color();
const _tB = new THREE.Color();
const _dir = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const _cen = new THREE.Vector3();

/** Shared emit record (filled per particle, never retained). */
const E: EmitParams = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, size0: 1, size1: 1, drag: 0, gravity: 0, shape: 0, a: new THREE.Color(), b: new THREE.Color(), alpha: 1 };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Element palettes for the particle language (linear HDR). */
// Fire stays saturated: hot additive values desaturate toward white under AgX.
const FIRE_A = new THREE.Color(2.1, 0.9, 0.2);
const FIRE_B = new THREE.Color(0.85, 0.11, 0.01);
const EMBER_A = new THREE.Color(4, 1.7, 0.35);
const EMBER_B = new THREE.Color(2.2, 0.5, 0.08);
const SMOKE_A = new THREE.Color(0.2, 0.185, 0.17);
const SMOKE_B = new THREE.Color(0.42, 0.41, 0.4);
const VOLT_A = new THREE.Color(3.2, 4.2, 6.0);
const VOLT_B = new THREE.Color(0.6, 1.2, 4.0);
const ICE_A = new THREE.Color(2.4, 3.0, 3.4);
const ICE_B = new THREE.Color(0.5, 1.4, 2.2);
const MIST_A = new THREE.Color(0.82, 0.93, 1.0);
const MIST_B = new THREE.Color(0.9, 0.96, 1.0);
const STEAM_A = new THREE.Color(0.92, 0.93, 0.95);
const DUST_A = new THREE.Color(0.52, 0.48, 0.42);
const DUST_B = new THREE.Color(0.7, 0.68, 0.64);
const FORCE_A = new THREE.Color(2.6, 2.2, 3.6);
const FORCE_B = new THREE.Color(0.7, 0.45, 1.6);
const WATER = new THREE.Color(0.3, 0.6, 1.0);
const GRAV_A = new THREE.Color(2.6, 0.45, 3.4);
const GRAV_B = new THREE.Color(0.85, 0.06, 1.7);
const VOID_A = new THREE.Color(0.035, 0.01, 0.06);
const VOID_B = new THREE.Color(0.12, 0.04, 0.16);
/** Shadow: ink-black smoke with a cold violet glow at its edges. */
const SHADOW_A = new THREE.Color(1.3, 0.35, 2.6);
const SHADOW_B = new THREE.Color(0.35, 0.05, 0.75);
const INK_A = new THREE.Color(0.02, 0.008, 0.035);
const INK_B = new THREE.Color(0.08, 0.03, 0.12);
/** Earth: warm brown dust and rock; the glow is a dull ember-ochre, used sparingly. */
const EARTH_DUST_A = new THREE.Color(0.55, 0.44, 0.32);
const EARTH_DUST_B = new THREE.Color(0.36, 0.28, 0.2);
const EARTH_A = new THREE.Color(1.6, 0.95, 0.4);
const EARTH_B = new THREE.Color(0.6, 0.3, 0.1);
/** Water: bright foam and deep-blue spray. */
const WATER_A = new THREE.Color(0.9, 1.5, 2.0);
const WATER_B = new THREE.Color(0.1, 0.45, 1.0);
const FOAM_A = new THREE.Color(0.9, 0.95, 1.0);
const FOAM_B = new THREE.Color(0.55, 0.72, 0.9);
/** Air: pale, almost white streaks; shape (swirls, long streaks) carries it, not colour. */
const AIR_A = new THREE.Color(1.3, 1.45, 1.45);
const AIR_B = new THREE.Color(0.45, 0.65, 0.6);
const WHITE = new THREE.Color(1, 1, 1);
/** Explosion hot core (white-yellow, well above the bloom threshold). */
const HOT_A = new THREE.Color(4.6, 3.5, 1.9);
const HOT_B = new THREE.Color(2.8, 1.05, 0.2);
/** Sooty explosion smoke (alpha-blended, reads dark against the warm paving). */
const SOOT_A = new THREE.Color(0.075, 0.06, 0.05);
const SOOT_B = new THREE.Color(0.23, 0.2, 0.18);
/** Lightning sheath: saturated electric blue so the bolt doesn't read as plain white. */
const VOLT_HALO = new THREE.Color(0.3, 0.85, 2.4);
/** Flamethrower stream: less hot than FIRE_A so dozens of overlapping tongues stay orange. */
const STREAM_A = new THREE.Color(1.25, 0.42, 0.07);
const STREAM_B = new THREE.Color(0.6, 0.06, 0.008);

const DEBRIS_COLORS = {
  wood: new THREE.Color(0.42, 0.28, 0.16),
  metal: new THREE.Color(0.45, 0.47, 0.5),
  ice: new THREE.Color(0.8, 1.0, 1.15),
  concrete: new THREE.Color(0.55, 0.54, 0.52),
  rock: new THREE.Color(0.46, 0.38, 0.3),
};
export type DebrisKind = keyof typeof DEBRIS_COLORS;

/** Lit, tumbling debris chunks (shatter, splinters). CPU pool: few, short-lived, collide with a floor height. */
class DebrisPool {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly spin: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private readonly floor: Float32Array;
  private readonly colors: Float32Array;
  private cursor = 0;
  alive = 0;

  constructor(readonly capacity: number) {
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0.1 });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, WHITE);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'vfx:debris';
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.spin = new Float32Array(capacity * 4);
    this.life = new Float32Array(capacity);
    this.size = new Float32Array(capacity * 3);
    this.floor = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 3);
  }

  emit(at: THREE.Vector3, n: number, speed: number, size: number, color: THREE.Color, floorY: number): void {
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      const i3 = i * 3;
      this.cursor = (this.cursor + 1) % this.capacity;
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const sp = speed * rnd(0.4, 1);
      this.pos[i3] = at.x;
      this.pos[i3 + 1] = at.y;
      this.pos[i3 + 2] = at.z;
      this.vel[i3] = r * Math.cos(th) * sp;
      this.vel[i3 + 1] = Math.abs(u) * sp + speed * 0.4;
      this.vel[i3 + 2] = r * Math.sin(th) * sp;
      this.spin[i * 4] = Math.random() - 0.5;
      this.spin[i * 4 + 1] = Math.random() - 0.5;
      this.spin[i * 4 + 2] = Math.random() - 0.5;
      this.spin[i * 4 + 3] = rnd(4, 14);
      const s = size * rnd(0.5, 1.2);
      this.size[i3] = s;
      this.size[i3 + 1] = s * rnd(0.4, 1);
      this.size[i3 + 2] = s * rnd(0.3, 0.9);
      this.life[i] = rnd(1.2, 2.2);
      this.floor[i] = floorY;
      const v = rnd(0.8, 1.15);
      this.colors[i3] = color.r * v;
      this.colors[i3 + 1] = color.g * v;
      this.colors[i3 + 2] = color.b * v;
    }
  }

  update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) continue;
      const i3 = i * 3;
      this.vel[i3 + 1]! -= 22 * dt;
      this.pos[i3]! += this.vel[i3]! * dt;
      this.pos[i3 + 1]! += this.vel[i3 + 1]! * dt;
      this.pos[i3 + 2]! += this.vel[i3 + 2]! * dt;
      const fy = this.floor[i]! + this.size[i3 + 1]! * 0.5;
      if (this.pos[i3 + 1]! < fy) {
        this.pos[i3 + 1] = fy;
        this.vel[i3 + 1] = Math.abs(this.vel[i3 + 1]!) * 0.3;
        this.vel[i3]! *= 0.6;
        this.vel[i3 + 2]! *= 0.6;
        this.spin[i * 4 + 3]! *= 0.6;
      }
      const lifeK = Math.min(1, this.life[i]! * 2.5);
      _n.set(this.spin[i * 4]!, this.spin[i * 4 + 1]!, this.spin[i * 4 + 2]!).normalize();
      _q.setFromAxisAngle(_n, this.spin[i * 4 + 3]! * this.life[i]!);
      _p.set(this.pos[i3]!, this.pos[i3 + 1]!, this.pos[i3 + 2]!);
      _s.set(this.size[i3]! * lifeK, this.size[i3 + 1]! * lifeK, this.size[i3 + 2]! * lifeK);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(alive, _m);
      _c.setRGB(this.colors[i3]!, this.colors[i3 + 1]!, this.colors[i3 + 2]!);
      this.mesh.setColorAt(alive, _c);
      alive++;
    }
    this.alive = alive;
    this.mesh.count = alive;
    this.mesh.visible = alive > 0;
    if (alive > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
}

interface Beam {
  t: number;
  dur: number;
  width: number;
  style: BeamStyle;
  from: THREE.Vector3;
  to: THREE.Vector3;
  color: THREE.Color;
  jitterT: number;
}

const BEAM_SEGMENTS = 14;
const MAX_BEAMS = 72;
/** Scratch for wind slashes (never aliased with the preset's own scratch). */
const _sc = new THREE.Vector3();
const _sh = new THREE.Vector3();
const _sl = new THREE.Vector3();
const _s0 = new THREE.Vector3();
const _s1 = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0);

/**
 * Camera-facing ribbons for beams, chains and lightning bolts. Lightning is
 * jagged and re-randomized every few frames (flicker), then fades to an afterglow.
 */
class BeamRenderer {
  readonly mesh: THREE.Mesh;
  private readonly beams: Beam[] = [];
  private readonly posArr: Float32Array;
  private readonly colArr: Float32Array;
  private readonly geo: THREE.BufferGeometry;
  private readonly offsets: Float32Array;

  constructor() {
    const verts = MAX_BEAMS * (BEAM_SEGMENTS + 1) * 2;
    this.posArr = new Float32Array(verts * 3);
    this.colArr = new Float32Array(verts * 4);
    this.offsets = new Float32Array(MAX_BEAMS * (BEAM_SEGMENTS + 1) * 2);
    const idx: number[] = [];
    for (let b = 0; b < MAX_BEAMS; b++) {
      const base = b * (BEAM_SEGMENTS + 1) * 2;
      for (let s = 0; s < BEAM_SEGMENTS; s++) {
        const i = base + s * 2;
        idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colArr, 4).setUsage(THREE.DynamicDrawUsage));
    // Across-ribbon coordinate (0 / 1 on the two edges) for a hot core and a soft halo.
    const uvs = new Float32Array(verts * 2);
    for (let v = 0; v < verts; v++) uvs[v * 2 + 1] = v % 2;
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    mat.colorNode = Fn(() => {
      const vc = attribute<'vec4'>('color', 'vec4');
      const across = float(1).sub(abs(uv().y.mul(2).sub(1)));
      // Additive blending multiplies by alpha, so the falloff lives in colour only:
      // applying it to both squared the halo away and left a bare white hairline.
      const halo = pow(across, float(1.3));
      const core = smoothstep(float(0.62), float(0.95), across);
      const col = mix(vc.xyz.mul(halo), vec3(2.2, 2.2, 2.2), core.mul(0.85));
      return vec4(col, vc.w);
    })();
    mat.toneMapped = false;
    mat.fog = false;
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'vfx:beams';
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    for (let i = 0; i < MAX_BEAMS; i++) {
      this.beams.push({ t: 1, dur: 1, width: 0.1, style: 'lightning', from: new THREE.Vector3(), to: new THREE.Vector3(), color: new THREE.Color(), jitterT: 0 });
    }
  }

  add(from: THREE.Vector3, to: THREE.Vector3, style: BeamStyle, color: THREE.Color, width: number, dur: number): void {
    let idx = this.beams.findIndex((x) => x.t >= x.dur);
    if (idx < 0) idx = 0;
    const b = this.beams[idx]!;
    b.t = 0;
    b.dur = dur;
    b.width = width;
    b.style = style;
    b.from.copy(from);
    b.to.copy(to);
    b.color.copy(color);
    b.jitterT = 0;
    this.jitter(idx, b);
  }

  private jitter(i: number, b: Beam): void {
    const len = b.from.distanceTo(b.to);
    const amp = b.style === 'lightning' ? Math.min(1.6, 0.12 + len * 0.06) : b.style === 'force' ? 0 : 0.04;
    const o = i * (BEAM_SEGMENTS + 1) * 2;
    for (let s = 0; s <= BEAM_SEGMENTS; s++) {
      const edge = s === 0 || s === BEAM_SEGMENTS ? 0 : 1;
      this.offsets[o + s * 2] = (Math.random() - 0.5) * 2 * amp * edge;
      this.offsets[o + s * 2 + 1] = (Math.random() - 0.5) * 2 * amp * edge;
    }
  }

  update(dt: number, camPos: THREE.Vector3): void {
    let used = 0;
    for (let i = 0; i < MAX_BEAMS; i++) {
      const b = this.beams[i]!;
      const base = i * (BEAM_SEGMENTS + 1) * 2;
      if (b.t >= b.dur) {
        for (let v = 0; v < (BEAM_SEGMENTS + 1) * 2; v++) this.colArr[(base + v) * 4 + 3] = 0;
        continue;
      }
      used = i + 1;
      b.t += dt;
      b.jitterT += dt;
      if (b.style === 'lightning' && b.jitterT > 0.045 && b.t < b.dur * 0.6) {
        b.jitterT = 0;
        this.jitter(i, b);
      }
      const k = Math.min(1, b.t / b.dur);
      // Lightning: instant full brightness, then an afterglow; other styles fade smoothly.
      const bright = b.style === 'lightning' ? (k < 0.35 ? 1 : (0.35 * (1 - k)) / 0.65) : 1 - k;
      const width = b.width * (b.style === 'lightning' ? (k < 0.35 ? 1 : 0.5) : 1 - k * 0.5);
      _dir.copy(b.to).sub(b.from);
      const len = _dir.length();
      _dir.divideScalar(Math.max(1e-4, len));
      _a.copy(b.from).lerp(b.to, 0.5).sub(camPos);
      _n.crossVectors(_dir, _a).normalize(); // side vector facing camera
      _b.crossVectors(_dir, _n).normalize(); // second jitter axis
      for (let s = 0; s <= BEAM_SEGMENTS; s++) {
        const f = s / BEAM_SEGMENTS;
        const ox = this.offsets[base + s * 2]!;
        const oy = this.offsets[base + s * 2 + 1]!;
        _p.copy(b.from).addScaledVector(_dir, len * f).addScaledVector(_n, ox).addScaledVector(_b, oy);
        const taper = b.style === 'lightning' ? 0.6 + 0.4 * Math.sin(f * Math.PI) : 1;
        const w = width * taper * 0.5;
        const v0 = base + s * 2;
        const p0 = v0 * 3;
        this.posArr[p0] = _p.x + _n.x * w;
        this.posArr[p0 + 1] = _p.y + _n.y * w;
        this.posArr[p0 + 2] = _p.z + _n.z * w;
        this.posArr[p0 + 3] = _p.x - _n.x * w;
        this.posArr[p0 + 4] = _p.y - _n.y * w;
        this.posArr[p0 + 5] = _p.z - _n.z * w;
        for (let v = 0; v < 2; v++) {
          const ci = (v0 + v) * 4;
          this.colArr[ci] = b.color.r * bright;
          this.colArr[ci + 1] = b.color.g * bright;
          this.colArr[ci + 2] = b.color.b * bright;
          this.colArr[ci + 3] = bright;
        }
      }
    }
    this.mesh.visible = used > 0;
    this.geo.setDrawRange(0, used * BEAM_SEGMENTS * 6);
    if (used > 0) {
      this.geo.getAttribute('position').needsUpdate = true;
      this.geo.getAttribute('color').needsUpdate = true;
    }
  }
}

const DECAL_TYPES: Record<DecalId, number> = { scorch: 0, frost: 1, char: 2, crack: 3, dent: 4, wet: 5 };
const MAX_DECALS = 32;

/** Fading ground decals (scorch, frost, char, crack), drawn procedurally in one instanced mesh. */
class DecalRenderer {
  readonly mesh: THREE.InstancedMesh;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly life = new Float32Array(MAX_DECALS);
  private readonly maxLife = new Float32Array(MAX_DECALS);
  private cursor = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(MAX_DECALS * 4), 4);
    this.info.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('dInfo', this.info);
    const I = attribute<'vec4'>('dInfo', 'vec4');
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.colorNode = Fn(() => {
      const c = uv().sub(0.5).mul(2);
      const r = length(c);
      const ang = atan(c.y, c.x);
      const seed = I.z;
      const type = I.x;
      // Irregular radius: decals never read as perfect circles.
      const edge = float(0.78).add(sin(ang.mul(5).add(seed)).mul(0.08)).add(sin(ang.mul(11).add(seed.mul(2.3))).mul(0.05));
      const blob = smoothstep(edge, edge.mul(0.45), r);
      // Frost: thin hairline crystals of varied length, not a starburst.
      const sector = floor(ang.mul(14 / 6.2832).add(seed));
      const rayLen = fract(sin(sector.mul(12.9898)).mul(43758.5)).mul(0.5).add(0.35);
      const thin = pow(abs(sin(ang.mul(14).add(seed))), float(60));
      const crystal = smoothstep(float(0.5), float(0.95), thin).mul(smoothstep(rayLen, rayLen.mul(0.4), r)).mul(0.7);
      const grain = fract(sin(c.x.mul(91.7).add(c.y.mul(47.3))).mul(43758.5));
      const scorchA = blob.mul(0.85).mul(float(0.85).add(grain.mul(0.15)));
      const frostA = max(blob.mul(0.42), crystal.mul(0.75));
      // Impact cracks: ~9 uneven, wandering fissures of random length that taper outward,
      // over a faint dust disc. Warm grey rather than black so they sit in sunlit paving.
      // Zigzag with a constant sideways amplitude (angle offset / r): straight-ish jagged
      // polylines, never smooth S-curves.
      const zig = abs(fract(r.mul(5.5).add(seed.mul(0.37))).sub(0.5)).sub(0.25);
      const angW = ang.add(zig.mul(0.07).div(max(r, float(0.15))));
      const secF = angW.mul(9 / 6.2832).add(seed);
      const sec = floor(secF);
      const hA = fract(sin(sec.mul(12.9898)).mul(43758.5));
      const hL = fract(sin(sec.mul(78.233)).mul(12345.6));
      const fLen = hL.mul(0.55).add(0.4);
      const fDist = abs(fract(secF).sub(hA.mul(0.5).add(0.25))).mul(6.2832 / 9).mul(r);
      const fW = mix(float(0.032), float(0.005), r.div(fLen).clamp(0, 1));
      const fissure = smoothstep(fW, fW.mul(0.3), fDist).mul(smoothstep(fLen, fLen.mul(0.75), r)).mul(smoothstep(float(0.04), float(0.12), r));
      const crackA = max(blob.mul(0.2), fissure.mul(0.62));
      const charA = max(blob.mul(0.5), fissure.mul(0.45));
      // Gravity dent: a soft dark bowl with a lighter compressed rim.
      const rim = smoothstep(float(0.12), float(0), abs(r.sub(edge.mul(0.8))));
      const dentA = max(blob.mul(0.32), rim.mul(0.3));
      // Flood: a dark, soaked sheet with a slightly darker waterline.
      const wetA = max(blob.mul(0.5), rim.mul(0.25));
      const alpha = select(
        type.lessThan(0.5),
        scorchA,
        select(type.lessThan(1.5), frostA, select(type.lessThan(2.5), charA, select(type.lessThan(3.5), crackA, select(type.lessThan(4.5), dentA, wetA)))),
      );
      const crackCol = mix(vec3(0.5, 0.46, 0.41), vec3(0.3, 0.27, 0.24), fissure);
      const dentCol = mix(vec3(0.1, 0.08, 0.13), vec3(0.55, 0.5, 0.6), rim);
      const col = select(
        type.lessThan(0.5),
        vec3(0.03, 0.025, 0.02),
        select(
          type.lessThan(1.5),
          mix(vec3(0.35, 0.7, 0.9), vec3(0.85, 0.97, 1.05), crystal),
          select(type.lessThan(2.5), vec3(0.04, 0.04, 0.05), select(type.lessThan(3.5), crackCol, select(type.lessThan(4.5), dentCol, vec3(0.04, 0.08, 0.12)))),
        ),
      );
      return vec4(col, alpha.mul(I.y));
    })();
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_DECALS);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = MAX_DECALS;
    this.mesh.receiveShadow = false;
    this.mesh.name = 'vfx:decals';
    this.mesh.renderOrder = 1;
    for (let i = 0; i < MAX_DECALS; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.mesh.visible = false;
  }

  add(id: DecalId, at: THREE.Vector3, radius: number, life: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_DECALS;
    _q.setFromAxisAngle(Y, Math.random() * Math.PI * 2);
    _m.compose(_p.set(at.x, at.y + 0.04, at.z), _q, _s.set(radius, 1, radius));
    this.mesh.setMatrixAt(i, _m);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.info.setXYZW(i, DECAL_TYPES[id], 1, Math.random() * 100, 0);
    this.info.needsUpdate = true;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    let any = false;
    let changed = false;
    for (let i = 0; i < MAX_DECALS; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      const k = this.life[i]! / this.maxLife[i]!;
      // Hold, then fade out over the last 40%.
      if (k < 0.4) {
        this.info.setY(i, Math.max(0, k / 0.4));
        changed = true;
      }
      if (this.life[i]! <= 0) {
        this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        this.mesh.instanceMatrix.needsUpdate = true;
      } else any = true;
    }
    if (changed) this.info.needsUpdate = true;
    this.mesh.visible = any;
  }

  clear(): void {
    this.life.fill(0);
    for (let i = 0; i < MAX_DECALS; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
  }
}

const MAX_SPIKES = 96;

/**
 * Faceted ice crystals that erupt from the ground (Frost Nova, Glacial Spire) and sink
 * back: lit, flat-shaded instanced cones, so frost reads as hard-edged geometry
 * rather than another particle haze. One draw call.
 */
/**
 * Gravity's void: small pool of black spheres with a hot magenta fresnel rim. Particles
 * cannot do this (additive glow brightens, and the alpha-blended smoke draws under the
 * glow), so the dark core is real geometry drawn after both particle pools.
 */
const MAX_ORBS = 8;
class VoidOrbs {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.Mesh[] = [];
  private readonly mats: THREE.MeshBasicNodeMaterial[] = [];
  private readonly t = new Float32Array(MAX_ORBS).fill(1);
  private readonly life = new Float32Array(MAX_ORBS).fill(1);
  private readonly radius = new Float32Array(MAX_ORBS);
  /** Wall-clock age for the breathing pulse (t is clamped while a zone holds the orb). */
  private readonly phase = new Float32Array(MAX_ORBS);
  /** Kept alive by a zone this frame or last: never evicted for a one-shot. */
  private readonly held = new Uint8Array(MAX_ORBS);

  constructor() {
    const geo = new THREE.SphereGeometry(1, 24, 16);
    const fres = pow(float(1).sub(clamp(abs(dot(normalView, positionViewDirection)), 0, 1)), float(2.6));
    for (let i = 0; i < MAX_ORBS; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
      mat.colorNode = mix(vec3(0.012, 0.0, 0.03), vec3(2.6, 0.5, 3.4), fres);
      mat.toneMapped = false;
      mat.fog = false;
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.renderOrder = 5;
      m.frustumCulled = false;
      m.name = 'vfx:void';
      this.meshes.push(m);
      this.mats.push(mat);
      this.group.add(m);
    }
  }

  /** A void that pops in, holds, then collapses over `life` seconds. */
  spawn(at: THREE.Vector3, radius: number, life: number): void {
    // Free slot first; otherwise evict the one-shot closest to its end.
    let i = -1;
    let best = -1;
    for (let k = 0; k < MAX_ORBS; k++) {
      if (this.t[k]! >= this.life[k]!) {
        i = k;
        break;
      }
      const age = this.t[k]! / this.life[k]!;
      if (!this.held[k] && age > best) {
        best = age;
        i = k;
      }
    }
    if (i < 0) return;
    this.t[i] = 0;
    this.phase[i] = 0;
    this.held[i] = 0;
    this.life[i] = life;
    this.radius[i] = radius;
    this.meshes[i]!.position.copy(at);
    this.meshes[i]!.visible = true;
  }

  /** Keep a persistent void alive at `at` (zones call this every frame). */
  keep(at: THREE.Vector3, radius: number): void {
    for (let k = 0; k < MAX_ORBS; k++) {
      if (this.t[k]! < this.life[k]! && this.meshes[k]!.position.distanceToSquared(at) < 0.04) {
        // Hold in the "full size" part of the curve.
        this.t[k] = Math.min(this.t[k]!, this.life[k]! * 0.5);
        this.radius[k] = radius;
        this.held[k] = 2;
        return;
      }
    }
    this.spawn(at, radius, 0.5);
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_ORBS; i++) {
      if (this.t[i]! >= this.life[i]!) continue;
      this.t[i]! += dt;
      this.phase[i]! += dt;
      if (this.held[i]! > 0) this.held[i]!--;
      const k = this.t[i]! / this.life[i]!;
      const m = this.meshes[i]!;
      if (k >= 1) {
        m.visible = false;
        continue;
      }
      const grow = Math.min(1, k / 0.15);
      const shrink = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      // Slight breathing so a held singularity looks alive.
      const pulse = 1 + Math.sin(this.phase[i]! * 22) * 0.05;
      m.scale.setScalar(Math.max(0.01, this.radius[i]! * (1 - Math.pow(1 - grow, 3)) * shrink * pulse));
      this.mats[i]!.opacity = 0.97 * shrink;
    }
  }
}

/** Look of a spike field: ice glows at its facet edges, rock is dull and solid, shadow is black with a violet rim. */
interface SpikeLook {
  color: string;
  roughness: number;
  opacity: number;
  core: [number, number, number];
  rim: [number, number, number];
}
const ICE_SPIKES: SpikeLook = { color: '#9fe4ff', roughness: 0.1, opacity: 0.78, core: [0.12, 0.42, 0.62], rim: [0.75, 1.5, 2] };
const ROCK_SPIKES: SpikeLook = { color: '#6d5844', roughness: 0.95, opacity: 1, core: [0, 0, 0], rim: [0.05, 0.035, 0.02] };
const SHADOW_SPIKES: SpikeLook = { color: '#0a0610', roughness: 0.6, opacity: 0.94, core: [0.01, 0, 0.02], rim: [1.1, 0.25, 2.1] };

class CrystalSpikes {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos = new Float32Array(MAX_SPIKES * 3);
  private readonly rot = new Float32Array(MAX_SPIKES * 4);
  private readonly size = new Float32Array(MAX_SPIKES * 2);
  private readonly t = new Float32Array(MAX_SPIKES).fill(1);
  private readonly life = new Float32Array(MAX_SPIKES).fill(1);
  private cursor = 0;
  private active = 0;

  constructor(name: string, look: SpikeLook) {
    const geo = new THREE.ConeGeometry(1, 1, 5, 1).translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardNodeMaterial({ color: look.color, roughness: look.roughness, metalness: 0, flatShading: true, transparent: look.opacity < 1, opacity: look.opacity });
    // Faint cold core + a bright fresnel rim on the facet edges: glassy ice, not paper cones.
    const rim = pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), float(2.5));
    mat.emissiveNode = vec3(...look.core).add(vec3(...look.rim).mul(rim));
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_SPIKES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.name = name;
    for (let i = 0; i < MAX_SPIKES; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.mesh.visible = false;
  }

  /** One crystal: base at `at`, leaning outward along (dx, dz) by `lean` radians. */
  add(at: THREE.Vector3, dx: number, dz: number, lean: number, radius: number, height: number, life: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_SPIKES;
    this.pos[i * 3] = at.x;
    this.pos[i * 3 + 1] = at.y - 0.05;
    this.pos[i * 3 + 2] = at.z;
    // Tilt about the horizontal axis perpendicular to the lean direction, plus a random spin.
    _a.set(dz, 0, -dx).normalize();
    _q.setFromAxisAngle(_a, lean);
    _q2.setFromAxisAngle(Y, Math.random() * Math.PI * 2);
    _q.multiply(_q2);
    this.rot[i * 4] = _q.x;
    this.rot[i * 4 + 1] = _q.y;
    this.rot[i * 4 + 2] = _q.z;
    this.rot[i * 4 + 3] = _q.w;
    this.size[i * 2] = radius;
    this.size[i * 2 + 1] = height;
    this.t[i] = 0;
    this.life[i] = life;
    this.active = MAX_SPIKES;
    this.mesh.visible = true;
  }

  /** A jagged ring of crystals between rMin and rMax, tallest near the middle of the band. */
  ring(centerIn: THREE.Vector3, rMin: number, rMax: number, count: number, hMin: number, hMax: number, life = 1.6): void {
    const center = _cen.copy(centerIn);
    for (let k = 0; k < count; k++) {
      const th = (k / count) * Math.PI * 2 + rnd(-0.15, 0.15);
      const r = rnd(rMin, rMax);
      const dx = Math.cos(th);
      const dz = Math.sin(th);
      _p.set(center.x + dx * r, center.y, center.z + dz * r);
      const mid = 1 - Math.abs((r - rMin) / Math.max(0.01, rMax - rMin) - 0.5) * 1.2;
      const h = rnd(hMin, hMax) * (0.6 + 0.4 * mid);
      this.add(_p, dx, dz, rnd(0.25, 0.6), h * rnd(0.16, 0.24), h, life * rnd(0.85, 1.15));
      // A smaller shard leaning the other way beside most crystals.
      if (Math.random() < 0.6) this.add(_p, -dz, dx, rnd(0.4, 0.8), h * 0.12, h * 0.55, life * rnd(0.8, 1));
    }
  }

  /** Spikes around a circle leaning over its middle, like closing fingers (stone cage, shadow claws). */
  cage(center: THREE.Vector3, radius: number, count: number, height: number, life: number): void {
    const phase = Math.random() * Math.PI;
    for (let k = 0; k < count; k++) {
      const th = phase + (k / count) * Math.PI * 2;
      const dx = Math.cos(th);
      const dz = Math.sin(th);
      const h = height * rnd(0.8, 1.15);
      _p.set(center.x + dx * radius, center.y, center.z + dz * radius);
      this.add(_p, -dx, -dz, rnd(0.4, 0.62), h * 0.13, h, life * rnd(0.9, 1.1));
    }
  }

  update(dt: number): void {
    if (this.active === 0) return;
    let any = false;
    for (let i = 0; i < MAX_SPIKES; i++) {
      if (this.t[i]! >= this.life[i]!) continue;
      this.t[i]! += dt;
      const t = this.t[i]!;
      const life = this.life[i]!;
      if (t >= life) {
        this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
        continue;
      }
      any = true;
      // Snap up (0.1 s, slight overshoot), hold, then sink into the ground over the last 30%.
      const grow = t < 0.1 ? (t / 0.1) * 1.08 : t < 0.16 ? 1.08 - ((t - 0.1) / 0.06) * 0.08 : 1;
      const sink = t > life * 0.7 ? (t - life * 0.7) / (life * 0.3) : 0;
      const h = this.size[i * 2 + 1]! * grow;
      const rad = this.size[i * 2]! * Math.min(1, grow * 1.3);
      _q.set(this.rot[i * 4]!, this.rot[i * 4 + 1]!, this.rot[i * 4 + 2]!, this.rot[i * 4 + 3]!);
      _p.set(this.pos[i * 3]!, this.pos[i * 3 + 1]! - sink * h, this.pos[i * 3 + 2]!);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s.set(rad, h, rad)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!any) this.active = 0;
    this.mesh.visible = any;
  }

  clear(): void {
    this.t.fill(1);
    this.life.fill(1);
    for (let i = 0; i < MAX_SPIKES; i++) this.mesh.setMatrixAt(i, _m.makeScale(0, 0, 0));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
    this.active = 0;
  }
}

interface Ring {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicNodeMaterial;
  t: number;
  dur: number;
  radius: number;
}

interface FlashLight {
  light: THREE.PointLight;
  t: number;
  dur: number;
  intensity: number;
}

type TrailShape = 'spark' | 'force' | (typeof PROJECTILE_SHAPES)[number];

/**
 * All visual effects. Presets are keyed by the ids in presetIds.ts and give each
 * element its own shape language: fire billows and flickers (flame puffs, rising
 * embers, smoke); lightning is jagged and instant (bolts, streak sparks,
 * afterglow); frost is hard-edged (diamond crystals, ice chunks, low mist);
 * kinetic is ripples and dust (rings, dust clouds, debris).
 */
export class VfxSystem {
  /** Soft-edged particles: the post pipeline draws these at half resolution (PostFX). */
  readonly soft = new THREE.Group();
  readonly glow: GpuParticles;
  readonly smoke: GpuParticles;
  readonly debris: DebrisPool;
  private readonly beams: BeamRenderer;
  private readonly decals: DecalRenderer;
  private readonly spikes = new CrystalSpikes('vfx:crystals', ICE_SPIKES);
  private readonly rocks = new CrystalSpikes('vfx:rocks', ROCK_SPIKES);
  private readonly claws = new CrystalSpikes('vfx:claws', SHADOW_SPIKES);
  /** Waves, tornadoes, geysers and bubbles (placed again every frame). */
  readonly shapes = new ShapeField();
  private readonly voids = new VoidOrbs();
  private readonly rings: Ring[] = [];
  private readonly lights: FlashLight[] = [];
  private lightBudget = 1;
  private readonly wind: THREE.InstancedMesh;
  private readonly windMat: THREE.MeshBasicNodeMaterial;
  private readonly windSeed: Float32Array;
  private readonly windPhase: Float32Array;
  readonly chargeOrb: THREE.Mesh;
  private readonly chargeMat: THREE.MeshBasicNodeMaterial;
  private chargeT = 0;
  private readonly aimMesh: THREE.Mesh;
  private readonly aimColor = uniform(new THREE.Color(1, 1, 1));
  private readonly aimShape = uniform(0);
  private readonly aimTime = uniform(0);
  windStrength = 0;
  /** Emission multiplier from the quality tier (zones, trails). */
  density = 1;
  /** Ground height lookup for debris (injected by Game). */
  groundAt: (x: number, y: number, z: number) => number = (_x, y) => y - 1;

  constructor(scene: THREE.Scene, maxLights = 3) {
    this.glow = new GpuParticles(4096, true, 'vfx:glow');
    this.smoke = new GpuParticles(1536, false, 'vfx:smoke');
    this.debris = new DebrisPool(240);
    this.beams = new BeamRenderer();
    this.decals = new DecalRenderer();
    this.soft.add(this.glow.mesh, this.smoke.mesh);
    scene.add(this.soft, this.debris.mesh, this.beams.mesh, this.decals.mesh, this.spikes.mesh, this.rocks.mesh, this.claws.mesh, this.shapes.group, this.voids.group);

    const ringGeo = new THREE.RingGeometry(0.82, 1, 72).rotateX(-Math.PI / 2);
    // Soft-edged band: bright leading edge, feathered trailing edge (no hard white stripe edge-on).
    const ringR = length(positionGeometry.xz);
    const ringProfile = smoothstep(float(0.82), float(0.96), ringR).mul(smoothstep(float(1), float(0.975), ringR));
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      // Fade where the ring sweeps past the lens, so it never becomes a hard band on screen.
      const nearFade = smoothstep(float(2), float(9), length(positionWorld.sub(cameraPosition)));
      mat.opacityNode = materialOpacity.mul(ringProfile).mul(nearFade);
      mat.toneMapped = false;
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.name = 'vfx:ring';
      scene.add(mesh);
      this.rings.push({ mesh, mat, t: 1, dur: 1, radius: 1 });
    }
    // Point lights are created once (a changing light count recompiles every material); idle ones sit at intensity 0.
    for (let i = 0; i < maxLights; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 10, 2);
      light.castShadow = false;
      scene.add(light);
      this.lights.push({ light, t: 1, dur: 1, intensity: 0 });
    }

    const WIND = 48;
    this.windMat = new THREE.MeshBasicNodeMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.wind = new THREE.InstancedMesh(new THREE.BoxGeometry(0.034, 0.034, 2.6), this.windMat, WIND);
    this.wind.frustumCulled = false;
    this.wind.visible = false;
    this.wind.name = 'vfx:wind';
    this.windSeed = new Float32Array(WIND * 2);
    this.windPhase = new Float32Array(WIND);
    for (let i = 0; i < WIND; i++) {
      this.windSeed[i * 2] = Math.random() * Math.PI * 2;
      this.windSeed[i * 2 + 1] = 1.5 + Math.random() * 5;
      this.windPhase[i] = Math.random() * 30;
    }
    scene.add(this.wind);

    this.chargeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.chargeMat.toneMapped = false;
    this.chargeOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), this.chargeMat);
    this.chargeOrb.visible = false;
    this.chargeOrb.name = 'vfx:charge';
    scene.add(this.chargeOrb);

    // Aim-and-release preview: a pulsing ground circle or a wall footprint.
    const aimMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 });
    aimMat.toneMapped = false;
    aimMat.colorNode = Fn(() => {
      const c = uv().sub(0.5).mul(2);
      const circle = length(c);
      const rect = max(abs(c.x), abs(c.y));
      const d = select(this.aimShape.lessThan(0.5), circle, rect);
      const edge = smoothstep(float(0.86), float(0.95), d).mul(float(1).sub(smoothstep(float(0.95), float(1), d)));
      const pulse = sin(d.mul(14).sub(this.aimTime.mul(7))).mul(0.5).add(0.5);
      const inside = float(1).sub(smoothstep(float(0.85), float(0.95), d));
      const fill = float(1).sub(smoothstep(float(0.2), float(0.95), d)).mul(0.12).add(pulse.mul(0.08).mul(inside));
      return vec4(vec3(this.aimColor as unknown as THREE.Node<'vec3'>).mul(2), edge.add(fill));
    })();
    this.aimMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), aimMat);
    this.aimMesh.visible = false;
    this.aimMesh.name = 'vfx:aim';
    this.aimMesh.renderOrder = 5;
    scene.add(this.aimMesh);
  }

  /** Quality tier budget: particle counts, emission density and point lights. */
  setBudget(glow: number, smoke: number, lights: number, density: number): void {
    this.glow.setLimit(glow);
    this.smoke.setLimit(smoke);
    this.lightBudget = Math.min(lights, this.lights.length);
    this.density = density;
    for (let i = this.lightBudget; i < this.lights.length; i++) this.lights[i]!.light.intensity = 0;
  }

  get particleCount(): number {
    return this.glow.alive + this.smoke.alive + this.debris.alive;
  }

  // ------------------------------------------------------------------ emit helpers
  private put(pool: GpuParticles, at: THREE.Vector3, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, drag: number, grav: number, shape: number, a: THREE.Color, b: THREE.Color, alpha = 1): void {
    E.x = at.x;
    E.y = at.y;
    E.z = at.z;
    E.vx = vx;
    E.vy = vy;
    E.vz = vz;
    E.life = life;
    E.size0 = s0;
    E.size1 = s1;
    E.drag = drag;
    E.gravity = grav;
    E.shape = shape;
    E.a.copy(a);
    E.b.copy(b);
    E.alpha = alpha;
    pool.emit(E);
  }

  /** Random direction (uniform on sphere, optional upward bias) into _dir. */
  private randDir(upBias = 0): THREE.Vector3 {
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    return _dir.set(r * Math.cos(th), u + upBias, r * Math.sin(th)).normalize();
  }

  private burst(pool: GpuParticles, at: THREE.Vector3, n: number, speed: number, life: number, s0: number, s1: number, drag: number, grav: number, shape: number, a: THREE.Color, b: THREE.Color, alpha = 1, upBias = 0): void {
    for (let i = 0; i < n; i++) {
      const d = this.randDir(upBias);
      const sp = speed * rnd(0.35, 1);
      this.put(pool, at, d.x * sp, d.y * sp, d.z * sp, life * rnd(0.6, 1.3), s0 * rnd(0.6, 1.3), s1 * rnd(0.6, 1.3), drag, grav, shape, a, b, alpha);
    }
  }

  ring(at: THREE.Vector3, radius: number, color: THREE.Color, dur = 0.45, normal?: THREE.Vector3): void {
    const r = this.rings.find((x) => x.t >= x.dur) ?? this.rings[0]!;
    r.t = 0;
    r.dur = dur;
    r.radius = radius;
    r.mat.color.copy(color);
    r.mesh.position.set(at.x, at.y + 0.15, at.z);
    if (normal) r.mesh.quaternion.setFromUnitVectors(Y, normal);
    else r.mesh.quaternion.identity();
    r.mesh.visible = true;
  }

  light(at: THREE.Vector3, color: string, intensity: number, radius: number, dur: number): void {
    if (this.lightBudget <= 0) return;
    // Reuse a free light, else the one closest to finishing.
    let best = this.lights[0]!;
    for (let i = 0; i < this.lightBudget; i++) {
      const l = this.lights[i]!;
      if (l.t >= l.dur) {
        best = l;
        break;
      }
      if (l.dur - l.t < best.dur - best.t) best = l;
    }
    best.t = 0;
    best.dur = dur;
    best.intensity = intensity;
    best.light.color.set(color);
    best.light.distance = radius;
    best.light.position.set(at.x, at.y + 1.2, at.z);
  }

  decal(id: DecalId, at: THREE.Vector3, radius: number, life: number): void {
    this.decals.add(id, at, radius, life);
  }

  beam(from: THREE.Vector3, to: THREE.Vector3, style: BeamStyle, colorHex: string, width: number): void {
    _c.set(colorHex);
    if (style === 'lightning') {
      const len = from.distanceTo(to);
      // Wide blue sheath + a tighter bright strand; the ribbon shader adds the white core.
      // Sized to read at 20-30 m on an iPad screen (review: bolts were thin scribbles).
      // Keep the sheath's HDR level modest: AgX bleaches very bright blues to white.
      _c.multiplyScalar(0.2).add(VOLT_HALO);
      this.beams.add(from, to, style, _c, Math.max(0.42, width * 2.6), 0.55);
      _c.set(colorHex).lerp(WHITE, 0.4).multiplyScalar(1.6);
      this.beams.add(from, to, style, _c, Math.max(0.16, width * 1.4), 0.32);
      // Forks: 2-3 short branches off the main channel, angled toward the target.
      const forks = 2 + (Math.random() < 0.5 ? 1 : 0);
      for (let f = 0; f < forks; f++) {
        _a.copy(from).lerp(to, rnd(0.25, 0.75));
        _b.copy(to).sub(from).normalize().multiplyScalar(len * rnd(0.12, 0.28)).add(this.randDir(0).multiplyScalar(len * rnd(0.1, 0.22))).add(_a);
        this.beams.add(_a, _b, style, _c, Math.max(0.12, width * 1.1), rnd(0.14, 0.24));
      }
      for (let i = 0; i < 8; i++) {
        const d = this.randDir(0.3);
        const sp = rnd(4, 12);
        this.put(this.glow, to, d.x * sp, d.y * sp, d.z * sp, rnd(0.15, 0.35), 0.05, 0.02, 3, 10, SHAPE.streak, VOLT_A, VOLT_B);
      }
      this.put(this.glow, to, 0, 0, 0, 0.16, 0.8, 0.35, 0, 0, SHAPE.soft, VOLT_A, VOLT_B, 0.45);
    } else if (style === 'frost') {
      // Straight, hard ray (no jitter) + crystals shed along it + cold mist at the contact.
      _c.lerp(WHITE, 0.35).multiplyScalar(1.3);
      this.beams.add(from, to, style, _c, Math.max(0.32, width * 2.4), 0.14);
      this.beams.add(from, to, style, _c, Math.max(0.09, width * 0.7), 0.11);
      for (let i = 0; i < 3; i++) {
        _a.copy(from).lerp(to, Math.random());
        this.put(this.glow, _a, rnd(-0.5, 0.5), rnd(-0.2, 0.6), rnd(-0.5, 0.5), rnd(0.3, 0.6), 0.09, 0.02, 2, -0.5, SHAPE.diamond, ICE_A, ICE_B);
      }
      this.put(this.smoke, to, rnd(-0.6, 0.6), rnd(0.2, 0.8), rnd(-0.6, 0.6), rnd(0.6, 1.0), 0.35, 1.1, 2, -0.3, SHAPE.soft, MIST_A, MIST_B, 0.22);
      this.put(this.glow, to, 0, 0, 0, 0.12, 0.6, 0.3, 0, 0, SHAPE.soft, ICE_A, ICE_B, 0.4);
    } else if (style === 'water') {
      // A whip: the lash bows out to one side and snaps straight at the tip, shedding drops.
      const len = from.distanceTo(to);
      _dir.copy(to).sub(from).normalize();
      _a.crossVectors(_dir, Y).normalize().multiplyScalar(len * rnd(0.1, 0.16) * (Math.random() < 0.5 ? -1 : 1));
      const SEG = 6;
      for (let i = 0; i < SEG; i++) {
        const t0 = i / SEG;
        const t1 = (i + 1) / SEG;
        _s0.copy(from).lerp(to, t0).addScaledVector(_a, Math.sin(t0 * Math.PI)).setY(from.y + (to.y - from.y) * t0 + Math.sin(t0 * Math.PI * 2) * 0.25);
        _s1.copy(from).lerp(to, t1).addScaledVector(_a, Math.sin(t1 * Math.PI)).setY(from.y + (to.y - from.y) * t1 + Math.sin(t1 * Math.PI * 2) * 0.25);
        const w = width * (1.5 - t0);
        this.beams.add(_s0, _s1, 'force', _c.copy(WATER_B).multiplyScalar(1.3), w * 2.2, 0.26);
        this.beams.add(_s0, _s1, 'force', _c.copy(WATER_A).multiplyScalar(0.9), w * 0.8, 0.2);
        this.put(this.glow, _s1, _a.x * 2 + rnd(-1, 1), rnd(0, 2.5), _a.z * 2 + rnd(-1, 1), rnd(0.3, 0.55), 0.07, 0.03, 0.8, 14, SHAPE.soft, WATER_A, WATER_B, 0.8);
      }
    } else {
      _c.multiplyScalar(1.4);
      this.beams.add(from, to, style, _c, width, 0.25);
    }
  }

  // ------------------------------------------------------------------ presets
  play(id: VfxId, at: THREE.Vector3, colorHex: string | undefined, scale: number, dir?: THREE.Vector3): void {
    _c.set(colorHex ?? '#ffffff');
    const s = scale;
    switch (id) {
      // --- generic
      case 'burst': {
        _c.multiplyScalar(3);
        this.burst(this.glow, at, 40 * s, 14 * s, 0.5, 0.18 * s, 0.05, 3, 6, SHAPE.streak, _c, WHITE);
        this.burst(this.glow, at, 4, 1, 0.2, 1.4 * s, 2.6 * s, 1, 0, SHAPE.soft, _c, _c, 0.8);
        this.burst(this.smoke, at, 10 * s, 2.5 * s, 1.1, 0.6 * s, 1.8 * s, 2.5, -0.5, SHAPE.soft, DUST_A, DUST_B, 0.45, 0.4);
        this.ring(at, 4 * s, _c, 0.35);
        break;
      }
      case 'muzzle':
        this.burst(this.glow, at, 10, 6, 0.18, 0.12, 0.03, 6, 0, SHAPE.streak, _c.multiplyScalar(3), WHITE);
        break;
      case 'sparks':
        this.burst(this.glow, at, 18, 10, 0.4, 0.07, 0.02, 2, 12, SHAPE.streak, _c.multiplyScalar(3), WHITE);
        break;
      case 'charge':
        this.chargeMat.color.copy(_c).multiplyScalar(2.5);
        this.chargeT = 0;
        break;
      case 'dash_burst': {
        _c.multiplyScalar(1.8);
        const back = dir ?? _b.set(0, 0, 1);
        for (let i = 0; i < 30; i++) {
          _p.set(at.x + rnd(-0.4, 0.4), at.y + 0.9 + rnd(-0.6, 0.6), at.z + rnd(-0.4, 0.4));
          this.put(this.glow, _p, -back.x * 14 + rnd(-3, 3), rnd(-1.5, 1.5), -back.z * 14 + rnd(-3, 3), rnd(0.2, 0.4), 0.08, 0.02, 4, 0, SHAPE.streak, _c, VOLT_B);
        }
        this.burst(this.smoke, at, 6, 2, 0.6, 0.5, 1.4, 3, -0.3, SHAPE.soft, DUST_A, DUST_B, 0.4, 0.3);
        break;
      }
      // --- fire: billowing, flickering, embers, smoke
      case 'fire_muzzle': {
        for (let i = 0; i < 10; i++) {
          const d = this.randDir(0.6);
          this.put(this.glow, at, d.x * 2, d.y * 2 + 1, d.z * 2, rnd(0.18, 0.3), rnd(0.15, 0.3), rnd(0.4, 0.6), 3, -4, SHAPE.flame, FIRE_A, FIRE_B);
        }
        this.embers(at, 4, 4);
        break;
      }
      case 'fire_burst':
        this.fireBurst(at, s);
        break;
      case 'flame_cone': {
        // One channel tick of the flamethrower: flame puffs streaming along the aim.
        const d0 = _a.copy(dir ?? _b.set(0, 0, -1));
        const n = Math.round(22 * this.density);
        for (let i = 0; i < n; i++) {
          const r = this.randDir(0);
          _b.copy(d0).addScaledVector(r, 0.22).normalize();
          const sp = rnd(13, 20);
          // Born a little down the stream (not all stacked on the palm) and in a cooler
          // orange: seen from behind, overlapping tongues would otherwise add up to white.
          _p.copy(at).addScaledVector(_b, rnd(0.25, 1.1));
          this.put(this.glow, _p, _b.x * sp, _b.y * sp, _b.z * sp, rnd(0.3, 0.48), rnd(0.2, 0.3), rnd(1.5, 2.6), 2.6, -5, SHAPE.flame, STREAM_A, STREAM_B, 0.42);
        }
        // Billows: where the stream slows it rolls up into big, slow, rising fireballs,
        // which gives the flamethrower its shape instead of a straight jet of sparks.
        const nb = Math.round(4 * this.density) + 1;
        for (let i = 0; i < nb; i++) {
          _p.copy(d0).multiplyScalar(rnd(3.2, 6)).add(at);
          _p.x += rnd(-0.5, 0.5);
          _p.z += rnd(-0.5, 0.5);
          this.put(this.glow, _p, d0.x * 4 + rnd(-1, 1), rnd(1.2, 2.6), d0.z * 4 + rnd(-1, 1), rnd(0.4, 0.65), rnd(0.9, 1.3), rnd(2.2, 3.2), 2, -2.5, SHAPE.flame, FIRE_A, FIRE_B, 0.32);
        }
        if (Math.random() < 0.7) {
          _p.copy(d0).multiplyScalar(6).add(at);
          this.put(this.smoke, _p, d0.x * 4, 1.5, d0.z * 4, rnd(1, 1.6), 0.8, 2.6, 1.5, -1.2, SHAPE.soft, SMOKE_A, SMOKE_B, 0.35);
        }
        this.embers(at, 2, 8, d0);
        break;
      }
      case 'fire_ring':
        this.fireBurst(at, s * 0.8);
        this.ring(at, 5 * s, _c.copy(FIRE_A).multiplyScalar(0.7), 0.5);
        break;
      case 'embers':
        this.embers(at, 14 * s, 6 * s);
        break;
      // --- lightning: jagged, instant, afterglow
      case 'lightning_warn': {
        // `s` is the strike radius in metres: the ring marks the area exactly.
        this.ring(at, s, _c.copy(VOLT_A).multiplyScalar(0.5), 0.55);
        for (let i = 0; i < 14; i++) {
          _p.set(at.x + rnd(-0.7, 0.7) * s, at.y + 0.1, at.z + rnd(-0.7, 0.7) * s);
          this.put(this.glow, _p, 0, rnd(3, 8), 0, rnd(0.2, 0.45), 0.06, 0.02, 1, 0, SHAPE.streak, VOLT_A, VOLT_B);
        }
        break;
      }
      case 'lightning_strike': {
        const sky = _s.set(at.x + rnd(-4, 4), at.y + 45, at.z + rnd(-4, 4));
        this.beam(sky, at, 'lightning', '#9fd8ff', 0.6);
        // Ground flash: a hot white-blue disc that blooms, then the blue afterglow.
        this.put(this.glow, at, 0, 0.2, 0, 0.12, 1.6 * s, 2.4 * s, 0, 0, SHAPE.soft, WHITE, VOLT_A, 0.9);
        _a.copy(sky).lerp(at, 0.55);
        _p.set(at.x + rnd(-5, 5), at.y + rnd(2, 8), at.z + rnd(-5, 5));
        this.beams.add(_a, _p, 'lightning', _c.copy(VOLT_HALO).multiplyScalar(0.8), 0.25, 0.2);
        for (let i = 0; i < 40 + 6 * s; i++) {
          const d = this.randDir(0.5);
          const sp = rnd(8, 22);
          this.put(this.glow, at, d.x * sp, Math.abs(d.y) * sp, d.z * sp, rnd(0.2, 0.55), 0.09, 0.02, 2.5, 18, SHAPE.streak, VOLT_A, VOLT_B);
        }
        this.put(this.glow, at, 0, 0, 0, 0.22, 1.2 * s, 1.6 * s, 0, 0, SHAPE.soft, VOLT_A, VOLT_B, 0.6);
        this.burst(this.smoke, at, 10, 5, 1.4, 1, 3.4, 2.4, -0.8, SHAPE.soft, DUST_A, DUST_B, 0.5, 0.2);
        this.ring(at, 1.2 * s, _c.copy(VOLT_A).multiplyScalar(0.8), 0.4);
        this.debris.emit(at, 10, 9, 0.22, DEBRIS_COLORS.concrete, this.groundAt(at.x, at.y + 1, at.z));
        break;
      }
      case 'spark_burst': {
        for (let i = 0; i < 26 * s; i++) {
          const d = this.randDir(0.2);
          const sp = rnd(8, 20);
          this.put(this.glow, at, d.x * sp, d.y * sp, d.z * sp, rnd(0.18, 0.4), 0.07, 0.02, 2.5, 14, SHAPE.streak, VOLT_A, VOLT_B);
        }
        // Small, short flash: several contacts in one dash must not add up to a white-out.
        this.put(this.glow, at, 0, 0, 0, 0.12, 0.6 * s, 1 * s, 0, 0, SHAPE.soft, VOLT_A, VOLT_B, 0.35);
        // A forked arc jumping off the target sells "shocked" better than more glow.
        _a.set(at.x + rnd(-0.6, 0.6), at.y + rnd(0.4, 1.2), at.z + rnd(-0.6, 0.6));
        this.beams.add(at, _a, 'lightning', _c.copy(VOLT_HALO), 0.14, 0.16);
        break;
      }
      case 'static_trail': {
        for (let i = 0; i < 3; i++) {
          _p.set(at.x + rnd(-0.5, 0.5), at.y + rnd(0.2, 1.8), at.z + rnd(-0.5, 0.5));
          const d = this.randDir(0);
          this.put(this.glow, _p, d.x * 4, d.y * 4, d.z * 4, rnd(0.1, 0.22), 0.05, 0.02, 4, 0, SHAPE.streak, VOLT_A, VOLT_B);
        }
        break;
      }
      // --- frost: crystalline, hard-edged, mist
      case 'ice_muzzle': {
        for (let i = 0; i < 8; i++) {
          const d = this.randDir(0.2);
          this.put(this.glow, at, d.x * 3, d.y * 3, d.z * 3, rnd(0.2, 0.35), rnd(0.08, 0.14), 0.02, 3, 4, SHAPE.diamond, ICE_A, ICE_B);
        }
        this.burst(this.smoke, at, 2, 0.8, 0.8, 0.3, 0.9, 2, -0.2, SHAPE.soft, MIST_A, MIST_B, 0.35);
        break;
      }
      case 'ice_burst': {
        for (let i = 0; i < 18 * s; i++) {
          const d = this.randDir(0.35);
          const sp = rnd(4, 10) * s;
          this.put(this.glow, at, d.x * sp, d.y * sp, d.z * sp, rnd(0.55, 0.9), rnd(0.12, 0.26), 0.04, 1.6, 12, SHAPE.diamond, ICE_A, ICE_B);
        }
        this.burst(this.smoke, at, 6 * s, 1.4, 1.4, 0.6 * s, 2 * s, 2.2, 0.3, SHAPE.soft, MIST_A, MIST_B, 0.4);
        this.debris.emit(at, Math.round(4 * s), 5, 0.14, DEBRIS_COLORS.ice, this.groundAt(at.x, at.y + 0.5, at.z));
        break;
      }
      case 'frost_nova': {
        // `s` is the nova radius in metres.
        const n = Math.round((40 + 4 * s) * this.density);
        for (let i = 0; i < n; i++) {
          const th = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
          const sp = rnd(1.5, 2.6) * s;
          _p.set(at.x + Math.cos(th) * 0.8, at.y + rnd(0.1, 0.6), at.z + Math.sin(th) * 0.8);
          this.put(this.glow, _p, Math.cos(th) * sp, rnd(0, 2.5), Math.sin(th) * sp, rnd(0.4, 0.6), rnd(0.18, 0.32), 0.05, 2.4, 3, SHAPE.diamond, ICE_A, ICE_B);
        }
        for (let i = 0; i < 16 + 2 * s; i++) {
          const th = Math.random() * Math.PI * 2;
          const sp = rnd(0.6, 1.3) * s;
          // Ground-hugging and thin: the crystals are the read, the mist only grounds them.
          _p.set(at.x, at.y + 0.15, at.z);
          this.put(this.smoke, _p, Math.cos(th) * sp, 0.02, Math.sin(th) * sp, rnd(1, 1.6), 0.5, 1.4, 2.2, 0, SHAPE.soft, MIST_A, MIST_B, 0.16);
        }
        // Crystals erupt from the ground in a jagged ring: the hard-edged frost read.
        _p.set(at.x, this.groundAt(at.x, at.y + 1, at.z), at.z);
        this.spikes.ring(_p, s * 0.35, s * 0.95, Math.round(14 + 3 * s), 0.5, 1.4);
        this.ring(at, s, _c.copy(ICE_A).multiplyScalar(0.7), 0.5);
        this.ring(at, s * 0.65, _c.copy(ICE_B), 0.35);
        break;
      }
      case 'shatter': {
        this.debris.emit(at, Math.round(18 * s), 8, 0.22 * Math.max(0.6, s * 0.6), DEBRIS_COLORS.ice, this.groundAt(at.x, at.y + 1, at.z));
        this.burst(this.glow, at, 26 * s, 9, 0.6, 0.22, 0.04, 2, 14, SHAPE.diamond, ICE_A, ICE_B, 1, 0.3);
        this.put(this.glow, at, 0, 0, 0, 0.14, 1.5 * s, 2.4 * s, 0, 0, SHAPE.soft, ICE_A, ICE_B, 0.7);
        this.burst(this.smoke, at, 6, 2, 1.2, 0.6, 2, 2, -0.2, SHAPE.soft, MIST_A, MIST_B, 0.45);
        break;
      }
      case 'steam':
        this.steam(at, 2 * s, 1.6);
        break;
      case 'ice_wall': {
        for (let i = 0; i < 30; i++) {
          _p.set(at.x + rnd(-2.5, 2.5), at.y + 0.1, at.z + rnd(-0.6, 0.6));
          this.put(this.glow, _p, rnd(-1, 1), rnd(4, 9), rnd(-1, 1), rnd(0.4, 0.7), rnd(0.15, 0.3), 0.05, 1.5, 10, SHAPE.diamond, ICE_A, ICE_B);
        }
        this.burst(this.smoke, at, 12, 3, 1.6, 0.8, 2.8, 2, -0.3, SHAPE.soft, MIST_A, MIST_B, 0.5, 0.2);
        // Cold mist pooling along the base, lingering after the burst.
        const gy = this.groundAt(at.x, at.y + 1, at.z) + 0.2;
        for (let i = 0; i < 12; i++) {
          _p.set(at.x + rnd(-3, 3), gy, at.z + rnd(-1, 1));
          this.put(this.smoke, _p, rnd(-0.4, 0.4), 0.05, rnd(-0.4, 0.4), rnd(2, 3.2), 0.8, 2.2, 0.8, 0, SHAPE.soft, MIST_A, MIST_B, 0.22);
        }
        this.debris.emit(at, 8, 6, 0.2, DEBRIS_COLORS.concrete, at.y);
        // Crystals cluster around the wall's base and linger a little longer than the burst.
        _p.set(at.x, this.groundAt(at.x, at.y + 1, at.z), at.z);
        this.spikes.ring(_p, 0.6, 3, 12, 0.5, 1.3, 3);
        break;
      }
      case 'snow_burst': {
        // Powder: a fat, low white cloud with glinting flakes, no crystals.
        this.burst(this.smoke, at, Math.round(10 + 4 * s), 5 * Math.sqrt(s), 1, 0.4 * Math.sqrt(s), 1.3 * Math.sqrt(s), 2.2, 0.6, SHAPE.soft, MIST_B, MIST_A, 0.4, 0.15);
        this.burst(this.glow, at, Math.round(16 * s), 6 * Math.sqrt(s), 0.8, 0.09, 0.03, 1.5, 5, SHAPE.diamond, ICE_A, ICE_B, 0.8, 0.5);
        break;
      }
      // --- kinetic: ripples, dust, debris
      case 'dust':
        this.burst(this.smoke, at, 12 * s, 2.5 * s, 1, 0.4 * s, 1.4 * s, 3, -0.3, SHAPE.soft, DUST_A, DUST_B, 0.55, 0.5);
        break;
      case 'shockwave': {
        this.ring(at, s, _c.copy(FORCE_A), 0.55);
        this.ring(at, s * 0.6, _c.copy(WHITE).multiplyScalar(2), 0.35);
        const n = Math.round(56 * this.density + 8);
        for (let i = 0; i < n; i++) {
          const th = (i / n) * Math.PI * 2 + rnd(-0.06, 0.06);
          const sp = s * rnd(0.75, 1.2);
          _p.set(at.x + Math.cos(th) * 1.5, at.y + 0.25, at.z + Math.sin(th) * 1.5);
          this.put(this.smoke, _p, Math.cos(th) * sp, rnd(0.5, 2), Math.sin(th) * sp, rnd(0.9, 1.4), 0.6, 2.2, 2.6, -0.3, SHAPE.soft, DUST_A, DUST_B, 0.6);
        }
        this.debris.emit(at, 22, 11, 0.28, DEBRIS_COLORS.concrete, at.y);
        // Ground-hugging flash instead of a 6 m dome: the slam reads as hitting the floor.
        _p.set(at.x, at.y + 0.15, at.z);
        this.put(this.glow, _p, 0, 0, 0, 0.14, 1.6, 3.2, 0, 0, SHAPE.soft, FORCE_A, FORCE_B, 0.4);
        this.ring(at, s * 0.35, _c.copy(WHITE).multiplyScalar(3), 0.2);
        break;
      }
      case 'force_wave': {
        // Distortion ripples travelling along the aim, plus dust kicked up at the feet.
        const d0 = _a.copy(dir ?? _b.set(0, 0, -1));
        for (let k = 0; k < 3; k++) {
          _p.copy(at).addScaledVector(d0, 1.5 + k * 2.2);
          this.ring(_p, 1.4 + k * 1.3, _c.copy(FORCE_A).multiplyScalar(1.3 - k * 0.3), 0.3 + k * 0.06, d0);
        }
        // Bright leading front: the "air punch" read the review found too faint.
        _p.copy(at).addScaledVector(d0, 1);
        this.ring(_p, 1.1, _c.copy(WHITE).multiplyScalar(2.2), 0.18, d0);
        this.put(this.glow, _p, d0.x * 10, d0.y * 10, d0.z * 10, 0.16, 1.2, 2.6, 4, 0, SHAPE.soft, FORCE_A, FORCE_B, 0.45);
        for (let i = 0; i < 26; i++) {
          const r = this.randDir(0);
          _b.copy(d0).addScaledVector(r, 0.45).normalize();
          const sp = rnd(14, 24);
          this.put(this.glow, at, _b.x * sp, _b.y * sp, _b.z * sp, rnd(0.18, 0.32), 0.07, 0.02, 3, 0, SHAPE.streak, FORCE_A, FORCE_B, 0.7);
        }
        _p.copy(at).setY(at.y - 1.2);
        this.burst(this.smoke, _p, 8, 4, 0.9, 0.5, 1.6, 3, -0.2, SHAPE.soft, DUST_A, DUST_B, 0.5, 0.3);
        break;
      }
      case 'gravity_pulse':
        this.gravityPulse(at, s);
        break;
      case 'earth_burst': {
        // Rock and dirt: chunky debris thrown up, a rolling brown dust cloud, a low ochre flash.
        this.debris.emit(at, Math.round(10 + 8 * s), 7 + 2 * s, 0.24 * Math.max(0.7, Math.sqrt(s)), DEBRIS_COLORS.rock, this.groundAt(at.x, at.y + 1, at.z));
        this.burst(this.smoke, at, Math.round(12 + 8 * s), 3 + 2 * s, 1.6, 0.5 * Math.sqrt(s), 2.4 * Math.sqrt(s), 2, -0.2, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.7, 0.4);
        this.put(this.glow, at, 0, 0.3, 0, 0.14, 0.5 * s, 1.2 * s, 0, 0, SHAPE.soft, EARTH_A, EARTH_B, 0.35);
        this.ring(at, Math.max(1, s * 0.9), _c.copy(EARTH_A).multiplyScalar(0.5), 0.35);
        break;
      }
      case 'rock_spikes':
        // `s` is the radius: jagged stone bursting up and leaning outward.
        this.debris.emit(at, Math.round(8 + 3 * s), 7, 0.24, DEBRIS_COLORS.rock, this.groundAt(at.x, at.y + 1, at.z));
        this.burst(this.smoke, at, Math.round(8 + 2 * s), 1.5 + s, 1.5, 0.5, 2.2, 2, -0.2, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.65, 0.3);
        _p.set(at.x, this.groundAt(at.x, at.y + 1, at.z), at.z);
        this.rocks.ring(_p, s * 0.3, s, Math.round(8 + 1.6 * s), 0.6, 1.9, 2.6);
        break;
      case 'rock_cage': {
        // `s` is the radius: stone fingers close over everything inside.
        _p.set(at.x, this.groundAt(at.x, at.y + 1, at.z), at.z);
        this.debris.emit(at, 14, 6, 0.22, DEBRIS_COLORS.rock, _p.y);
        for (let i = 0; i < 16; i++) {
          const th = (i / 16) * Math.PI * 2;
          _a.set(at.x + Math.cos(th) * s, _p.y + 0.2, at.z + Math.sin(th) * s);
          this.put(this.smoke, _a, rnd(-0.6, 0.6), rnd(0.6, 1.6), rnd(-0.6, 0.6), rnd(1, 1.6), 0.5, 1.9, 1.8, -0.2, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.6);
        }
        _s0.copy(_p);
        this.rocks.cage(_s0, s, 12, 3.4, 3.6);
        this.rocks.cage(_s0, s * 0.72, 7, 2, 3.5);
        break;
      }
      case 'shadow_claws':
        // `s` is the radius: black claws snap shut over the spot.
        _s0.set(at.x, this.groundAt(at.x, at.y + 1, at.z), at.z);
        this.claws.cage(_s0, s, 9, 2.6, 0.9);
        this.burst(this.smoke, at, 8, 2, 0.9, 0.5, 1.8, 2, -0.5, SHAPE.soft, INK_A, INK_B, 0.8, 0.5);
        break;
      case 'water_stream': {
        // One channel tick of the pressure jet: a tight, fast core and a skirt of spray.
        const d0 = _a.copy(dir ?? _b.set(0, 0, -1));
        const n = Math.round(20 * this.density) + 4;
        for (let i = 0; i < n; i++) {
          const r = this.randDir(0);
          const core = i % 4 !== 0;
          _b.copy(d0).addScaledVector(r, core ? 0.035 : 0.13).normalize();
          const sp = rnd(28, 40);
          _p.copy(at).addScaledVector(_b, rnd(0.3, 3));
          if (core) this.put(this.glow, _p, _b.x * sp, _b.y * sp, _b.z * sp, rnd(0.28, 0.42), 0.15, 0.24, 0.6, 3, SHAPE.streak, WATER_B, WATER_B, 0.6);
          else this.put(this.smoke, _p, _b.x * sp * 0.6, _b.y * sp * 0.6, _b.z * sp * 0.6, rnd(0.3, 0.5), 0.14, 0.8, 1.6, 4, SHAPE.soft, FOAM_A, FOAM_B, 0.4);
        }
        break;
      }
      case 'water_splash': {
        // A crown of droplets arcing up and falling back, foam mist, a bright ring on the ground.
        for (let i = 0; i < 26 + 12 * s; i++) {
          const d = this.randDir(0.3);
          const sp = rnd(4, 10) * Math.sqrt(s);
          this.put(this.glow, at, d.x * sp, Math.abs(d.y) * sp + 3, d.z * sp, rnd(0.5, 0.9), 0.09, 0.05, 0.6, 14, SHAPE.streak, WATER_A, WATER_B);
        }
        this.burst(this.smoke, at, Math.round(8 + 6 * s), 2.5 * Math.sqrt(s), 1.2, 0.4 * Math.sqrt(s), 1.8 * Math.sqrt(s), 2, 0.3, SHAPE.soft, FOAM_A, FOAM_B, 0.5, 0.3);
        this.ring(at, Math.max(1, s), _c.copy(WATER_A).multiplyScalar(0.7), 0.5);
        break;
      }
      case 'wind_slash':
      case 'wind_dismantle': {
        // Cleave: a razor-thin crescent of air cuts across the space in front of you at a
        // random diagonal. Dismantle: a cage of crossing cuts. No colour, only shape: bright
        // hairlines with a faint wider afterglow, plus fine streaks thrown along the cut.
        const fwd = _sh.copy(dir ?? _UP).setY(0);
        if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
        fwd.normalize();
        const n = id === 'wind_dismantle' ? 5 : 1;
        for (let k = 0; k < n; k++) {
          _sc.copy(at).addScaledVector(fwd, (id === 'wind_dismantle' ? 5.5 : 5) * Math.max(0.6, s)).setY(at.y + 0.9 + (n > 1 ? rnd(-0.6, 0.8) : 0));
          if (n > 1) _sc.addScaledVector(_s0.set(-fwd.z, 0, fwd.x), rnd(-1.4, 1.4));
          const tilt = (n > 1 ? (k / n) * Math.PI + rnd(-0.2, 0.2) : (Math.random() < 0.5 ? -1 : 1) * rnd(0.35, 0.9));
          // Line axis: horizontal side vector rotated `tilt` toward up.
          _sl.set(-fwd.z * Math.cos(tilt), Math.sin(tilt), fwd.x * Math.cos(tilt));
          const half = (n > 1 ? 2.2 : 3.4) * Math.max(0.6, s);
          const SEG = 5;
          for (let i = 0; i < SEG; i++) {
            const t0 = (i / SEG) * 2 - 1;
            const t1 = ((i + 1) / SEG) * 2 - 1;
            _s0.copy(_sc).addScaledVector(_sl, t0 * half).addScaledVector(fwd, (1 - t0 * t0) * 0.9);
            _s1.copy(_sc).addScaledVector(_sl, t1 * half).addScaledVector(fwd, (1 - t1 * t1) * 0.9);
            const mid = 1 - Math.abs((t0 + t1) / 2);
            this.beams.add(_s0, _s1, 'force', _c.copy(AIR_A).multiplyScalar(2.2), 0.03 + 0.07 * mid, 0.2);
            this.beams.add(_s0, _s1, 'force', _c.copy(AIR_B).multiplyScalar(0.9), 0.12 + 0.3 * mid, 0.12);
          }
          for (let i = 0; i < 10; i++) {
            const t = rnd(-1, 1);
            _s0.copy(_sc).addScaledVector(_sl, t * half);
            const sp = rnd(10, 22);
            this.put(this.glow, _s0, fwd.x * sp, rnd(-1, 1), fwd.z * sp, rnd(0.12, 0.22), 0.04, 0.015, 0, 0, SHAPE.streak, AIR_A, AIR_B, 0.8);
          }
        }
        break;
      }
      case 'wind_cut': {
        // A cut appears on the target itself: one or two hairline slashes across it.
        // Large scales (Thousand Cuts) scatter many long cuts through a dome instead.
        const storm = s > 2;
        for (let k = 0; k < (storm ? 6 : s > 0.6 ? 2 : 1); k++) {
          _sc.copy(at);
          if (storm) _sc.set(at.x + rnd(-s, s), at.y + rnd(0.6, 2.6), at.z + rnd(-s, s));
          const tilt = rnd(0, Math.PI);
          const yaw = rnd(0, Math.PI * 2);
          _sl.set(Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt), Math.sin(yaw) * Math.cos(tilt));
          const half = 0.9 + 0.6 * s;
          _s0.copy(_sc).addScaledVector(_sl, -half);
          _s1.copy(_sc).addScaledVector(_sl, half);
          this.beams.add(_s0, _s1, 'force', _c.copy(WHITE).multiplyScalar(2.5), 0.05, 0.16);
          this.beams.add(_s0, _s1, 'force', _c.copy(AIR_B), 0.25, 0.1);
        }
        this.burst(this.glow, at, 10, 9, 0.18, 0.06, 0.02, 2, 0, SHAPE.streak, AIR_A, AIR_B, 0.8, 0);
        break;
      }
      case 'wind_gust': {
        // Long pale streaks fanning out flat, plus a few swirling motes: wind has no colour, only shape.
        const d0 = _a.copy(dir ?? _b.set(0, 0, 0));
        const flat = d0.lengthSq() < 0.01;
        for (let i = 0; i < 28 + 10 * s; i++) {
          const r = this.randDir(0);
          if (flat) r.y *= 0.2;
          else r.multiplyScalar(0.35).add(d0).normalize();
          const sp = rnd(14, 26);
          this.put(this.glow, at, r.x * sp, r.y * sp + 0.5, r.z * sp, rnd(0.25, 0.45), 0.05, 0.03, 2.2, 0, SHAPE.streak, AIR_A, AIR_B, 0.6);
        }
        this.burst(this.smoke, at, Math.round(6 + 4 * s), 5, 0.8, 0.4, 1.8 * Math.sqrt(s), 2.5, 0, SHAPE.soft, DUST_A, DUST_B, 0.25, 0.1);
        this.ring(at, Math.max(1.2, s), _c.copy(AIR_A).multiplyScalar(0.55), 0.35);
        break;
      }
      case 'shadow_burst': {
        // Ink: a dark smoke bloom that swallows light, torn by violet wisps flung outward.
        for (let i = 0; i < 14 + 8 * s; i++) {
          const d = this.randDir(0.1);
          const sp = rnd(1.5, 4.5) * Math.sqrt(s);
          this.put(this.smoke, at, d.x * sp, d.y * sp * 0.6 + 0.4, d.z * sp, rnd(0.7, 1.3), 0.4 * Math.sqrt(s), rnd(1.4, 2.4) * Math.sqrt(s), 2.2, -0.4, SHAPE.soft, INK_A, INK_B, 0.85);
        }
        for (let i = 0; i < 18 + 10 * s; i++) {
          const d = this.randDir(0.2);
          const sp = rnd(6, 15) * Math.sqrt(s);
          this.put(this.glow, at, d.x * sp, d.y * sp, d.z * sp, rnd(0.25, 0.5), 0.07, 0.02, 3, 0, SHAPE.streak, SHADOW_A, SHADOW_B);
        }
        this.put(this.glow, at, 0, 0, 0, 0.18, 0.4 * s, 1.1 * s, 0, 0, SHAPE.soft, SHADOW_A, SHADOW_B, 0.45);
        this.ring(at, Math.max(1, s), _c.copy(SHADOW_A).multiplyScalar(0.9), 0.4);
        break;
      }
      case 'implosion':
        this.implosion(at, s);
        break;
      case 'gravity_crush':
        this.gravityCrush(at, s);
        break;
      case 'impact_ripple': {
        // Tinted by the caster's element (kinetic violet, telekinesis pink); defaults to force.
        if (colorHex) {
          _tA.set(colorHex).multiplyScalar(1.6);
          _tB.set(colorHex).multiplyScalar(0.7);
        } else {
          _tA.copy(FORCE_A);
          _tB.copy(FORCE_B);
        }
        this.ring(at, 3.5 * s, _c.copy(_tA).multiplyScalar(1.3), 0.4);
        this.ring(at, 2 * s, _c.copy(WHITE).multiplyScalar(1.8), 0.25);
        // Upright ripple along the hit direction (when known) + a small hot core; no big sprite
        // (a 2 m+ soft glow on the caster read as a bubble hiding the hero).
        if (dir) this.ring(at, 1.6 * s, _c.copy(_tB).multiplyScalar(3.4), 0.3, dir);
        this.put(this.glow, at, 0, 0, 0, 0.12, 0.5 * s, 1.1 * s, 0, 0, SHAPE.soft, _tA, _tB, 0.35);
        this.burst(this.smoke, at, 18 * s, 3.4, 0.9, 0.5, 2, 2.6, -0.3, SHAPE.soft, DUST_A, DUST_B, 0.6, 0.4);
        this.debris.emit(at, 8, 7, 0.2, DEBRIS_COLORS.concrete, this.groundAt(at.x, at.y + 1, at.z));
        break;
      }
    }
  }

  // --- gravity: inward spirals, a dark core, things lifting or slamming down
  private gravityPulse(at: THREE.Vector3, s: number): void {
    const r = 6 * s;
    this.ring(at, r, _c.copy(GRAV_A).multiplyScalar(1.2), 0.6);
    this.ring(at, r * 0.55, _c.copy(GRAV_B).multiplyScalar(1.6), 0.45);
    this.gravityCore(_s.set(at.x, at.y + 1, at.z), 0.5 * Math.max(0.6, s), 0.5);
    const n = Math.round(44 * s * this.density + 8);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;
      _p.set(at.x + Math.cos(th) * rr, at.y + rnd(0, 0.6), at.z + Math.sin(th) * rr);
      this.put(this.glow, _p, 0, rnd(6, 13), 0, rnd(0.4, 0.8), 0.07, 0.02, 1.6, 0, SHAPE.streak, GRAV_A, GRAV_B, 0.8);
    }
    this.burst(this.smoke, at, 10 * s, 2, 1.2, 0.6, 2, 2, -0.6, SHAPE.soft, DUST_A, DUST_B, 0.4, 0.6);
    this.put(this.glow, at, 0, 0.5, 0, 0.3, 2.5 * s, 4 * s, 0, 0, SHAPE.soft, GRAV_B, GRAV_B, 0.5);
  }

  /**
   * Gravity's signature shape: a black core that swallows light, ringed by magenta
   * streaks orbiting and falling into it. Reads at a glance even without colour.
   */
  private gravityCore(at: THREE.Vector3, r: number, life: number): void {
    this.voids.spawn(at, r, life);
    this.put(this.glow, at, 0, 0, 0, life * 0.8, r * 3.6, r * 2.2, 0, 0, SHAPE.soft, GRAV_B, GRAV_B, 0.35);
    const n = Math.round(30 * this.density + 8);
    for (let i = 0; i < n; i++) {
      const d = this.randDir(0);
      // Start on a shell, move tangentially + inward: orbiting streaks that spiral in.
      _p.copy(at).addScaledVector(d, r * rnd(1.6, 2.4));
      _a.set(-d.z, rnd(-0.3, 0.3), d.x).normalize();
      const sp = rnd(5, 9) * r;
      this.put(this.glow, _p, _a.x * sp - d.x * sp, _a.y * sp - d.y * sp, _a.z * sp - d.z * sp, rnd(0.22, 0.4), 0.11, 0.04, 0.5, 0, SHAPE.streak, GRAV_A, GRAV_B);
    }
  }

  private implosion(at: THREE.Vector3, s: number): void {
    // Everything rushes into the core, then the core bursts outward.
    for (let i = 0; i < 40 * s; i++) {
      const d = this.randDir(0);
      _p.copy(at).addScaledVector(d, 4.5 * s);
      this.put(this.glow, _p, -d.x * 22 * s, -d.y * 22 * s, -d.z * 22 * s, 0.2, 0.08, 0.03, 0, 0, SHAPE.streak, GRAV_A, GRAV_B);
    }
    for (let i = 0; i < 50 * s; i++) {
      const d = this.randDir(0.2);
      const sp = rnd(10, 26) * s;
      this.put(this.glow, at, d.x * sp, d.y * sp, d.z * sp, rnd(0.25, 0.55), 0.09, 0.02, 2.4, 6, SHAPE.streak, GRAV_A, GRAV_B);
    }
    this.put(this.glow, at, 0, 0, 0, 0.18, 1, 6 * s, 0, 0, SHAPE.soft, GRAV_A, GRAV_B, 0.8);
    this.gravityCore(at, 0.9 * s, 0.6);
    this.burst(this.smoke, at, 12 * s, 6, 1.2, 0.8, 3, 2.4, -0.4, SHAPE.soft, DUST_A, DUST_B, 0.45, 0.3);
    this.ring(at, 7 * s, _c.copy(GRAV_A).multiplyScalar(1.3), 0.45);
    this.ring(at, 4 * s, _c.copy(WHITE).multiplyScalar(1.4), 0.3);
    this.debris.emit(at, 12, 9, 0.22, DEBRIS_COLORS.concrete, this.groundAt(at.x, at.y + 1, at.z));
  }

  private gravityCrush(at: THREE.Vector3, s: number): void {
    const r = 4.5 * s;
    for (let i = 0; i < 46 * s; i++) {
      const th = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * r;
      _p.set(at.x + Math.cos(th) * rr, at.y + rnd(5, 10), at.z + Math.sin(th) * rr);
      this.put(this.glow, _p, 0, -rnd(28, 40), 0, rnd(0.18, 0.3), 0.09, 0.03, 0, 0, SHAPE.streak, GRAV_A, GRAV_B);
    }
    this.ring(at, r * 1.3, _c.copy(GRAV_A).multiplyScalar(0.7), 0.4);
    const n = Math.round(30 * this.density + 8);
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      _p.set(at.x + Math.cos(th) * r * 0.5, at.y + 0.2, at.z + Math.sin(th) * r * 0.5);
      this.put(this.smoke, _p, Math.cos(th) * 9, rnd(0.2, 1.2), Math.sin(th) * 9, rnd(0.8, 1.3), 0.6, 2.2, 2.6, -0.2, SHAPE.soft, DUST_A, DUST_B, 0.55);
    }
    this.debris.emit(at, 16, 8, 0.24, DEBRIS_COLORS.concrete, this.groundAt(at.x, at.y + 1, at.z));
  }

  /**
   * Explosion: white-hot core -> orange flame tongues -> dark rising soot, plus embers.
   * Flame count grows with sqrt(scale) (sizes still scale linearly) so big blasts like
   * Meteor stay a fireball with smoke instead of a screen-wide orange haze.
   */
  private fireBurst(at: THREE.Vector3, s: number): void {
    const k = Math.sqrt(s);
    for (let i = 0; i < 6 * k; i++) {
      const d = this.randDir(0.2);
      const sp = rnd(1, 3) * s;
      this.put(this.glow, at, d.x * sp, d.y * sp + 0.5, d.z * sp, rnd(0.14, 0.22), rnd(0.5, 0.8) * s, rnd(0.9, 1.3) * s, 4, 0, SHAPE.soft, HOT_A, HOT_B, 0.85);
    }
    for (let i = 0; i < 22 * k; i++) {
      const d = this.randDir(0.25);
      const sp = rnd(3, 9) * s;
      this.put(this.glow, at, d.x * sp, d.y * sp + 1, d.z * sp, rnd(0.35, 0.65), rnd(0.45, 0.8) * s, rnd(1.1, 1.8) * s, 3.2, -6, SHAPE.flame, FIRE_A, FIRE_B, 0.5);
    }
    this.embers(at, 40 * k, 12 * s);
    // Soot rises out of the fire and outlives it: the dark read the flat cloud lacked.
    this.burst(this.smoke, at, 14 * k, 2.4 * s, 2.6, 0.8 * s, 3.4 * s, 1.6, -2.2, SHAPE.soft, SOOT_A, SOOT_B, 0.62, 0.7);
    this.burst(this.smoke, at, 6 * k, 3 * s, 1.4, 0.6 * s, 2.2 * s, 2.4, -0.4, SHAPE.soft, DUST_A, DUST_B, 0.4, 0.1);
    this.put(this.glow, at, 0, 0, 0, 0.1, 1.6 * s, 2.6 * s, 0, 0, SHAPE.soft, FIRE_A, FIRE_B, 0.28);
    this.ring(at, 3.2 * s, _c.copy(FIRE_A).multiplyScalar(0.6), 0.3);
  }

  private embers(at: THREE.Vector3, n: number, speed: number, dir?: THREE.Vector3): void {
    for (let i = 0; i < n; i++) {
      const d = this.randDir(0.8);
      if (dir) d.addScaledVector(dir, 1.5).normalize();
      const sp = speed * rnd(0.4, 1);
      this.put(this.glow, at, d.x * sp, d.y * sp, d.z * sp, rnd(0.7, 1.5), 0.05, 0.02, 1.2, 4, SHAPE.streak, EMBER_A, EMBER_B);
    }
  }

  /** Dense steam cloud (thaw / extinguish). */
  steam(at: THREE.Vector3, radius: number, duration: number): void {
    const n = Math.round(10 + radius * 8);
    for (let i = 0; i < n; i++) {
      const d = this.randDir(0.6);
      const sp = rnd(0.6, 2.2) * Math.sqrt(radius);
      this.put(this.smoke, at, d.x * sp, d.y * sp + 0.8, d.z * sp, duration * rnd(0.6, 1.1), radius * 0.35, radius * rnd(0.9, 1.5), 1.2, -0.8, SHAPE.soft, STEAM_A, MIST_B, 0.7);
    }
  }

  /**
   * Per-element hit reaction on a body (k = 0..1 hit strength): each element splashes off a
   * target its own way, so a fireball, a bolt and a punch never look like the same hit.
   */
  hitReact(element: string, at: THREE.Vector3, k: number): void {
    const n = Math.max(3, Math.round((6 + 10 * k) * this.density));
    const r = 1 + 0.6 * k;
    // One-frame white-hot core so every hit lands with a pop before the element takes over.
    this.put(this.glow, at, 0, 0, 0, 0.07, 0.9 * r, 1.3 * r, 0, 0, SHAPE.soft, HOT_A, WHITE, 0.9);
    switch (element) {
      case 'fire':
        // Upward licks with a dark smoke core.
        this.burst(this.glow, at, n, 6 * r, 0.5, 0.07, 0.02, 1.5, -4, SHAPE.streak, EMBER_A, EMBER_B, 1, 0.7);
        this.burst(this.glow, at, 4, 1.6, 0.35, 0.5 * r, 0.9 * r, 2, -3, SHAPE.flame, FIRE_A, FIRE_B, 1, 0.8);
        this.burst(this.smoke, at, 3, 1.2, 1, 0.4, 1.5 * r, 2, -1.2, SHAPE.soft, SOOT_A, SOOT_B, 0.55, 0.9);
        break;
      case 'lightning':
        // Hard, fast, jagged streaks thrown wide, plus an electric halo.
        this.burst(this.glow, at, n + 6, 14 * r, 0.16, 0.12, 0.03, 4, 0, SHAPE.streak, VOLT_A, VOLT_B, 1, 0);
        this.put(this.glow, at, 0, 0, 0, 0.14, 1.1 * r, 1.8 * r, 0, 0, SHAPE.soft, VOLT_HALO, VOLT_B, 0.8);
        break;
      case 'frost':
        // Angular shards that fall, plus cold mist.
        this.burst(this.glow, at, n, 6 * r, 0.6, 0.16, 0.06, 2, 9, SHAPE.diamond, ICE_A, ICE_B, 1, 0.4);
        this.burst(this.smoke, at, 3, 1, 0.9, 0.5, 1.6 * r, 2.5, 0, SHAPE.soft, MIST_A, MIST_B, 0.4, 0.2);
        break;
      case 'water':
        // Droplet fan that arcs back down, and foam.
        this.burst(this.glow, at, n + 2, 7 * r, 0.6, 0.1, 0.05, 0.8, 12, SHAPE.soft, WATER_A, WATER_B, 1, 0.9);
        this.burst(this.smoke, at, 3, 1.5, 0.6, 0.35, 1.2 * r, 3, 1, SHAPE.soft, FOAM_A, FOAM_B, 0.55, 0.4);
        break;
      case 'earth':
        // Dark chunky debris and a heavy dust puff.
        this.debris.emit(at, Math.max(3, Math.round(4 + 6 * k)), 5 + 4 * k, 0.17, DEBRIS_COLORS.concrete, this.groundAt(at.x, at.y + 0.5, at.z));
        this.burst(this.smoke, at, 4, 2.4, 1, 0.5, 1.8 * r, 2.5, -0.3, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.6, 0.3);
        break;
      case 'shadow':
        // Ink wisps that drift up slowly, with violet edges.
        this.burst(this.smoke, at, 4, 1.8, 0.8, 0.5, 1.4 * r, 2, -1.8, SHAPE.soft, INK_A, INK_B, 0.85, 0.6);
        this.burst(this.glow, at, n, 4 * r, 0.45, 0.1, 0.03, 2, -2, SHAPE.streak, SHADOW_A, SHADOW_B, 1, 0.4);
        break;
      case 'air':
        // Thin fast streaks and a pale pressure puff.
        this.burst(this.glow, at, n + 4, 12 * r, 0.22, 0.14, 0.04, 5, 0, SHAPE.streak, AIR_A, AIR_B, 0.9, 0);
        this.put(this.smoke, at, 0, 0, 0, 0.3, 0.6 * r, 2 * r, 0, 0, SHAPE.soft, MIST_A, MIST_B, 0.3);
        break;
      case 'gravity':
        // Magenta pulse that swells then fades.
        this.put(this.glow, at, 0, 0, 0, 0.25, 0.3 * r, 1.8 * r, 0, 0, SHAPE.soft, GRAV_A, GRAV_B, 0.85);
        this.burst(this.glow, at, n, 3 * r, 0.35, 0.14, 0.02, 5, 0, SHAPE.soft, GRAV_A, GRAV_B, 0.8, 0);
        break;
      default:
        // Kinetic: white-hot flecks and a flat dust ring.
        this.burst(this.glow, at, n, 9 * r, 0.24, 0.1, 0.03, 3, 5, SHAPE.streak, HOT_A, HOT_B, 1, 0.2);
        this.burst(this.smoke, at, 4, 2.5, 0.6, 0.4, 1.5 * r, 3, 0, SHAPE.soft, DUST_A, DUST_B, 0.45, 0);
    }
  }

  /** Breaking props: splinters, metal shards or ice chunks. */
  breakApart(at: THREE.Vector3, kind: DebrisKind): void {
    this.debris.emit(at, 14, 6, 0.26, DEBRIS_COLORS[kind], this.groundAt(at.x, at.y + 0.5, at.z));
    if (kind === 'ice') this.play('shatter', at, undefined, 1.4);
    else this.burst(this.smoke, at, 8, 2, 1, 0.5, 1.6, 2.5, -0.3, SHAPE.soft, DUST_A, DUST_B, 0.5, 0.3);
  }

  /** Explosion (detonating barrels). */
  explosion(at: THREE.Vector3, radius: number): void {
    this.fireBurst(at, radius / 3);
    this.debris.emit(at, 16, 12, 0.22, DEBRIS_COLORS.metal, this.groundAt(at.x, at.y + 0.5, at.z));
    this.decal('scorch', _p.set(at.x, this.groundAt(at.x, at.y + 0.5, at.z), at.z), radius * 0.6, 14);
  }

  /** Projectile trails by shape. */
  trail(at: THREE.Vector3, vel: THREE.Vector3, color: THREE.Color, radius: number, shape: TrailShape): void {
    if (shape === 'meteor') {
      // Burning rock: a thick fire wake and a long smoke column.
      for (let i = 0; i < 3; i++) this.put(this.glow, at, rnd(-1.5, 1.5) - vel.x * 0.06, rnd(-1, 1.5) - vel.y * 0.06, rnd(-1.5, 1.5) - vel.z * 0.06, rnd(0.3, 0.5), radius * 1.2, radius * 2, 2, -4, SHAPE.flame, FIRE_A, FIRE_B, 0.75);
      this.put(this.glow, at, rnd(-4, 4), rnd(0, 5), rnd(-4, 4), rnd(0.6, 1.1), 0.06, 0.02, 1, 3, SHAPE.streak, EMBER_A, EMBER_B);
      if (Math.random() < 0.7) this.put(this.smoke, at, rnd(-0.5, 0.5), 0.6, rnd(-0.5, 0.5), rnd(1.4, 2.2), radius * 1.1, radius * 3, 0.8, -0.4, SHAPE.soft, SOOT_A, SOOT_B, 0.5);
      return;
    }
    if (shape === 'boulder') {
      if (Math.random() < 0.6) this.put(this.smoke, at, rnd(-0.6, 0.6), rnd(-0.2, 0.6), rnd(-0.6, 0.6), rnd(0.6, 1), radius * 0.7, radius * 2.2, 1.5, 0.3, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.45);
      if (Math.random() < 0.12) this.debris.emit(at, 1, 2.5, 0.14, DEBRIS_COLORS.rock, this.groundAt(at.x, at.y + 0.5, at.z));
      return;
    }
    if (shape === 'bubble') {
      if (Math.random() < 0.7) this.put(this.glow, at, rnd(-1.2, 1.2), rnd(-0.5, 1.5), rnd(-1.2, 1.2), rnd(0.3, 0.6), 0.07, 0.03, 1, 7, SHAPE.soft, WATER_A, WATER_B, 0.8);
      if (Math.random() < 0.35) this.put(this.smoke, at, -vel.x * 0.05, 0.3, -vel.z * 0.05, rnd(0.3, 0.6), radius * 0.6, radius * 1.8, 2, 0.6, SHAPE.soft, FOAM_A, FOAM_B, 0.35);
      return;
    }
    if (shape === 'void' || shape === 'crescent') {
      // Ink torn off by the speed, with violet sparks at its edge.
      const w = shape === 'crescent' ? radius * 0.8 : radius * 0.3;
      for (let i = 0; i < (shape === 'crescent' ? 3 : 1); i++) {
        _p.set(at.x + rnd(-w, w), at.y + rnd(-0.15, 0.15), at.z + rnd(-w, w));
        this.put(this.smoke, _p, -vel.x * 0.05, rnd(-0.2, 0.5), -vel.z * 0.05, rnd(0.35, 0.6), Math.min(0.5, radius * 1.1), 0.9, 2, -0.4, SHAPE.soft, INK_A, INK_B, 0.75);
        this.put(this.glow, _p, rnd(-1.5, 1.5), rnd(-0.5, 1.5), rnd(-1.5, 1.5), rnd(0.2, 0.4), 0.09, 0.02, 2, 0, SHAPE.streak, SHADOW_A, SHADOW_B);
      }
      return;
    }
    if (shape === 'gust') {
      // Nothing to see but the air it drags along: streaks winding around the path.
      const a = Math.random() * Math.PI * 2;
      _dir.copy(vel).normalize();
      _a.crossVectors(_dir, Math.abs(_dir.y) > 0.9 ? Z : Y).normalize();
      _b.crossVectors(_dir, _a);
      for (let i = 0; i < 2; i++) {
        const th = a + i * Math.PI;
        _p.copy(at).addScaledVector(_a, Math.cos(th) * radius).addScaledVector(_b, Math.sin(th) * radius);
        this.put(this.glow, _p, vel.x * 0.12, vel.y * 0.12, vel.z * 0.12, rnd(0.16, 0.3), 0.06, 0.02, 1, 0, SHAPE.streak, AIR_A, AIR_B, 0.75);
      }
      if (Math.random() < 0.3) this.put(this.smoke, at, 0, 0, 0, 0.35, radius * 0.6, radius * 2.2, 1, 0, SHAPE.soft, MIST_A, MIST_B, 0.2);
      return;
    }
    if (shape === 'spark') {
      // Jagged and instant: short-lived streaks thrown sideways off the path, plus a hot core.
      for (let i = 0; i < 3; i++) this.put(this.glow, at, rnd(-6, 6), rnd(-3, 6), rnd(-6, 6), rnd(0.12, 0.24), 0.09, 0.03, 0, 0, SHAPE.streak, VOLT_A, VOLT_B);
      this.put(this.glow, at, 0, 0, 0, 0.12, radius * 1.2, radius * 0.3, 0, 0, SHAPE.soft, VOLT_A, VOLT_B, 0.7);
      return;
    }
    if (shape === 'force') {
      // Kinetic / psionic: a soft tinted wake that swells and fades, with a few dust motes.
      this.put(this.glow, at, -vel.x * 0.03, -vel.y * 0.03, -vel.z * 0.03, rnd(0.2, 0.32), radius * 0.6, radius * 2.2, 0, 0, SHAPE.soft, color, color, 0.35);
      if (Math.random() < 0.3 * this.density) this.put(this.smoke, at, rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1), rnd(0.5, 0.8), radius, radius * 3, 1.5, 0, SHAPE.soft, DUST_A, DUST_B, 0.2);
      return;
    }
    if (shape === 'fireball') {
      this.put(this.glow, at, rnd(-0.6, 0.6), rnd(0, 1), rnd(-0.6, 0.6), rnd(0.18, 0.3), radius * 1.6, radius * 3, 3, -4, SHAPE.flame, FIRE_A, FIRE_B);
      if (Math.random() < 0.35) this.put(this.glow, at, rnd(-2, 2), rnd(0, 3), rnd(-2, 2), rnd(0.5, 0.9), 0.04, 0.02, 1, 3, SHAPE.streak, EMBER_A, EMBER_B);
      if (Math.random() < 0.25 * this.density) this.put(this.smoke, at, 0, 1, 0, rnd(0.8, 1.3), radius * 2, radius * 6, 1.5, -1, SHAPE.soft, SMOKE_A, SMOKE_B, 0.3);
    } else if (shape === 'shard') {
      if (Math.random() < 0.6) this.put(this.glow, at, -vel.x * 0.02, 0, -vel.z * 0.02, rnd(0.15, 0.3), radius * 0.8, 0.02, 2, 2, SHAPE.diamond, ICE_A, ICE_B, 0.8);
      if (Math.random() < 0.15 * this.density) this.put(this.smoke, at, 0, 0.2, 0, 0.7, radius * 2, radius * 5, 2, 0, SHAPE.soft, MIST_A, MIST_B, 0.25);
    } else {
      this.put(this.glow, at, 0, 0, 0, 0.25, radius * 1.4, radius * 0.2, 0, 0, SHAPE.soft, color, color);
    }
  }

  /** Status ambience on burning / shocked / frozen / wet bodies (called a few times per second). */
  statusFx(id: string, at: THREE.Vector3, magnitude: number): void {
    if (id === 'burning') {
      _p.set(at.x + rnd(-0.3, 0.3), at.y + rnd(-0.6, 0.6), at.z + rnd(-0.3, 0.3));
      this.put(this.glow, _p, rnd(-0.3, 0.3), rnd(0.5, 1.5), rnd(-0.3, 0.3), rnd(0.35, 0.6), rnd(0.25, 0.45) * (0.6 + magnitude * 0.4), 0.7, 2, -5, SHAPE.flame, FIRE_A, FIRE_B);
      if (Math.random() < 0.3) this.embers(_p, 1, 3);
      if (Math.random() < 0.15) this.put(this.smoke, _p, 0, 1.4, 0, 1.4, 0.4, 1.6, 1, -1, SHAPE.soft, SMOKE_A, SMOKE_B, 0.3);
    } else if (id === 'shocked') {
      _p.set(at.x + rnd(-0.4, 0.4), at.y + rnd(-0.8, 0.8), at.z + rnd(-0.4, 0.4));
      const d = this.randDir(0);
      this.put(this.glow, _p, d.x * 5, d.y * 5, d.z * 5, rnd(0.06, 0.14), 0.05, 0.02, 3, 0, SHAPE.streak, VOLT_A, VOLT_B);
    } else if (id === 'frozen' || id === 'chilled') {
      if (Math.random() < (id === 'frozen' ? 0.6 : 0.25)) {
        _p.set(at.x + rnd(-0.4, 0.4), at.y + rnd(-0.9, 0.5), at.z + rnd(-0.4, 0.4));
        this.put(this.smoke, _p, rnd(-0.2, 0.2), -0.3, rnd(-0.2, 0.2), rnd(0.8, 1.2), 0.2, 0.7, 1.5, 0.5, SHAPE.soft, MIST_A, MIST_B, 0.3);
      }
    } else if (id === 'wet') {
      if (Math.random() < 0.2) {
        _p.set(at.x + rnd(-0.3, 0.3), at.y + rnd(-0.4, 0.6), at.z + rnd(-0.3, 0.3));
        this.put(this.glow, _p, 0, -1, 0, 0.5, 0.05, 0.03, 0, 8, SHAPE.streak, WATER, WATER, 0.6);
      }
    }
  }

  /** Lingering zone visuals (called per frame for each active zone). */
  zone(z: Zone, dt: number): void {
    const fx = z.fx;
    if (!fx) return;
    const life = 1 - z.elapsed / fx.duration;
    switch (fx.style) {
      case 'fire_ground': {
        // Burning ground: a handful of stable fire patches (hash-placed from the zone's
        // centre) that each build a proper flame column with smoke, instead of a random
        // carpet of identical tongues.
        const seed = z.center.x * 12.9898 + z.center.z * 78.233;
        const patches = Math.min(14, 3 + Math.round(z.radius * z.radius * 0.35));
        const n = Math.round(z.radius * z.radius * dt * 7 * this.density * Math.min(1, life * 3));
        for (let i = 0; i < n; i++) {
          const k = Math.floor(Math.random() * patches);
          const h1 = fractN(Math.sin(seed + k * 3.17) * 43758.5);
          const h2 = fractN(Math.sin(seed + k * 7.91) * 24634.6);
          const size = 0.6 + fractN(h1 * 7.3) * 0.9;
          const th = h1 * Math.PI * 2;
          const r = Math.sqrt(h2) * z.radius * 0.92;
          const jr = Math.sqrt(Math.random()) * 0.35 * size;
          const ja = Math.random() * Math.PI * 2;
          _p.set(z.center.x + Math.cos(th) * r + Math.cos(ja) * jr, z.center.y + 0.05, z.center.z + Math.sin(th) * r + Math.sin(ja) * jr);
          const core = 1 - jr / (0.35 * size + 1e-3);
          // Tongues taper as they rise; deep orange-red so overlaps on bright paving stay
          // saturated instead of adding up to a pale peach.
          const sz = (0.16 + 0.26 * core) * size;
          this.put(this.glow, _p, rnd(-0.2, 0.2), rnd(1.8, 3.2) * (0.7 + core * 0.5), rnd(-0.2, 0.2), rnd(0.35, 0.6), sz, sz * rnd(0.45, 0.8), 1.5, -3.5, SHAPE.flame, STREAM_A, STREAM_B, 0.7);
          if (Math.random() < 0.09 * this.density) {
            _a.set(_p.x, _p.y + 1.2 * size, _p.z);
            this.put(this.smoke, _a, rnd(-0.2, 0.2), rnd(1, 1.8), rnd(-0.2, 0.2), rnd(1.4, 2.2), 0.5 * size, 1.9 * size, 1, -0.8, SHAPE.soft, SMOKE_A, SMOKE_B, 0.32);
          }
          if (Math.random() < 0.1) this.put(this.glow, _p, rnd(-1, 1), rnd(2, 5), rnd(-1, 1), rnd(0.7, 1.3), 0.04, 0.02, 1, 3, SHAPE.streak, EMBER_A, EMBER_B);
        }
        break;
      }
      case 'fire_ring': {
        const circ = Math.PI * 2 * z.current;
        const n = Math.round(circ * dt * 14 * this.density) + 2;
        for (let i = 0; i < n; i++) {
          const th = Math.random() * Math.PI * 2;
          const r = z.current - Math.random() * (fx.ringWidth ?? 1);
          _p.set(z.center.x + Math.cos(th) * r, z.center.y + 0.2, z.center.z + Math.sin(th) * r);
          // Tall wall of flame tongues (~1.5 m) riding the expanding front.
          this.put(this.glow, _p, Math.cos(th) * 2, rnd(4.5, 7.5), Math.sin(th) * 2, rnd(0.38, 0.62), rnd(0.45, 0.7), rnd(1.1, 1.6), 2.4, -5, SHAPE.flame, FIRE_A, FIRE_B, 0.6);
        }
        if (Math.random() < dt * 30 * this.density) {
          const th = Math.random() * Math.PI * 2;
          _p.set(z.center.x + Math.cos(th) * z.current, z.center.y + 1.6, z.center.z + Math.sin(th) * z.current);
          this.put(this.smoke, _p, 0, rnd(1.2, 2), 0, rnd(1.2, 1.8), 0.8, 2.4, 1, -0.6, SHAPE.soft, SOOT_A, SOOT_B, 0.4);
        }
        break;
      }
      case 'gravity_well': {
        // Streaks spiralling into a dark core that hovers above the ground.
        const n = Math.round(z.radius * dt * 42 * this.density) + 1;
        for (let i = 0; i < n; i++) {
          const th = Math.random() * Math.PI * 2;
          const rr = z.radius * rnd(0.55, 1);
          const h = rnd(0.2, 2.8);
          _p.set(z.center.x + Math.cos(th) * rr, z.center.y + h, z.center.z + Math.sin(th) * rr);
          const sp = rr * 2.6;
          // Inward plus tangential (swirl), aimed at the core height.
          _a.set(-Math.cos(th) * 0.8 - Math.sin(th) * 0.6, (1.5 - h) / rr, -Math.sin(th) * 0.8 + Math.cos(th) * 0.6).normalize();
          this.put(this.glow, _p, _a.x * sp, _a.y * sp, _a.z * sp, rr / sp, 0.1, 0.03, 0, 0, SHAPE.streak, GRAV_A, GRAV_B, 1);
        }
        _p.set(z.center.x, z.center.y + 1.5, z.center.z);
        const pulse = 1 + Math.sin(z.elapsed * 18) * 0.08;
        this.voids.keep(_p, 0.75 * pulse);
        // Glowing accretion rim around the dark core.
        if (Math.random() < dt * 40) this.put(this.glow, _p, 0, 0, 0, 0.15, 3.4 * pulse, 2.6, 0, 0, SHAPE.soft, GRAV_A, GRAV_B, 0.45);
        if (Math.random() < dt * 2.5) this.ring(_a.set(z.center.x, z.center.y, z.center.z), z.radius, _c.copy(GRAV_B).multiplyScalar(0.8), 0.5);
        break;
      }
      case 'wave':
      case 'snow_wave': {
        // A real wall of water (or powder) with spray torn off its lip.
        const snow = fx.style === 'snow_wave';
        const rise = Math.min(1, z.elapsed * 5) * Math.min(1, life * 5);
        const w = fx.width ?? z.radius * 2;
        const h = Math.min(5.4, 1.4 + w * 0.22) * rise;
        const yaw = Math.atan2(z.dir.x, z.dir.z);
        _p.copy(z.center);
        (snow ? this.shapes.snow : this.shapes.water).place(_p, yaw, w, h, h * 0.85);
        for (let i = this.emitCount(w * 9 * this.density * rise, dt); i > 0; i--) {
          const side = rnd(-0.48, 0.48) * w;
          _p.set(z.center.x + z.dir.z * side + z.dir.x * h * 0.4, z.center.y + h * rnd(0.75, 1), z.center.z - z.dir.x * side + z.dir.z * h * 0.4);
          const v = fx.travel * rnd(0.7, 1.15);
          if (snow) this.put(this.smoke, _p, z.dir.x * v, rnd(-0.5, 1.5), z.dir.z * v, rnd(0.6, 1), 0.5, 1.7, 1.4, 1, SHAPE.soft, MIST_B, MIST_A, 0.5);
          else if (i % 2) this.put(this.glow, _p, z.dir.x * v, rnd(1, 4), z.dir.z * v, rnd(0.4, 0.8), 0.09, 0.04, 0.4, 13, SHAPE.soft, WATER_A, WATER_B, 0.85);
          else this.put(this.smoke, _p, z.dir.x * v * 0.8, rnd(0, 1.5), z.dir.z * v * 0.8, rnd(0.4, 0.8), 0.35, 1.3, 1.5, 3, SHAPE.soft, FOAM_A, FOAM_B, 0.5);
        }
        // Foam boiling along the foot.
        for (let i = this.emitCount(w * 4 * this.density, dt); i > 0; i--) {
          const side = rnd(-0.5, 0.5) * w;
          _p.set(z.center.x + z.dir.z * side + z.dir.x, z.center.y + 0.2, z.center.z - z.dir.x * side + z.dir.z);
          this.put(this.smoke, _p, z.dir.x * fx.travel * 0.6, 0.6, z.dir.z * fx.travel * 0.6, rnd(0.5, 0.9), 0.5, 1.5, 1.5, 0, SHAPE.soft, snow ? MIST_B : FOAM_A, snow ? MIST_A : FOAM_B, 0.55);
        }
        break;
      }
      case 'tornado': {
        const k = Math.min(1, z.elapsed * 3) * Math.min(1, life * 4);
        const h = Math.max(5, z.radius * 1.9) * k;
        _p.copy(z.center);
        this.shapes.funnel.place(_p, 0, z.radius * 0.95 * k, h, z.radius * 0.95 * k);
        // Dust and scraps climbing the outside of the funnel.
        for (let i = this.emitCount((22 + z.radius * 5) * this.density, dt); i > 0; i--) {
          const th = Math.random() * Math.PI * 2;
          const v = Math.random();
          const r = z.radius * (0.2 + 0.8 * Math.pow(v, 1.6)) * rnd(0.9, 1.15);
          _p.set(z.center.x + Math.cos(th) * r, z.center.y + v * h, z.center.z + Math.sin(th) * r);
          const sp = 7 + z.radius;
          if (i % 3) this.put(this.glow, _p, Math.sin(th) * sp, rnd(1, 4), -Math.cos(th) * sp, rnd(0.25, 0.4), 0.07, 0.02, 0.5, 0, SHAPE.streak, AIR_A, AIR_B, 0.55);
          else this.put(this.smoke, _p, Math.sin(th) * sp * 0.5, rnd(0.5, 2), -Math.cos(th) * sp * 0.5, rnd(0.5, 0.9), 0.4, 1.4, 1, -0.4, SHAPE.soft, DUST_A, DUST_B, 0.32);
        }
        break;
      }
      case 'geyser': {
        const k = Math.min(1, z.elapsed * 6) * Math.min(1, life * 4);
        const h = (5.5 + Math.sin(z.elapsed * 9) * 0.5) * k;
        _p.copy(z.center);
        this.shapes.column.place(_p, z.elapsed * 2, z.radius * 0.6, h, z.radius * 0.6);
        for (let i = this.emitCount(60 * this.density, dt); i > 0; i--) {
          _p.set(z.center.x + rnd(-0.5, 0.5), z.center.y + h * rnd(0.6, 0.95), z.center.z + rnd(-0.5, 0.5));
          this.put(this.glow, _p, rnd(-4, 4), rnd(1, 5), rnd(-4, 4), rnd(0.5, 0.9), 0.09, 0.04, 0.5, 14, SHAPE.soft, WATER_A, WATER_B, 0.8);
          if (i % 3 === 0) this.put(this.smoke, _p, rnd(-2, 2), rnd(0, 1.5), rnd(-2, 2), rnd(0.6, 1), 0.5, 1.8, 1.5, 2, SHAPE.soft, FOAM_A, FOAM_B, 0.4);
        }
        break;
      }
      case 'shadow_claws': {
        // Black claws keep breaking out of a pool of ink, leaning toward the middle.
        for (let i = this.emitCount(3 + z.radius * 2.4, dt); i > 0; i--) {
          const th = Math.random() * Math.PI * 2;
          const r = z.radius * rnd(0.45, 1);
          const h = rnd(1.2, 2.8);
          _s0.set(z.center.x + Math.cos(th) * r, z.center.y, z.center.z + Math.sin(th) * r);
          this.claws.add(_s0, -Math.cos(th), -Math.sin(th), rnd(0.3, 0.75), h * 0.1, h, rnd(0.5, 0.9));
        }
        for (let i = this.emitCount(z.radius * 5 * this.density, dt); i > 0; i--) {
          const th = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * z.radius;
          _p.set(z.center.x + Math.cos(th) * r, z.center.y + 0.15, z.center.z + Math.sin(th) * r);
          this.put(this.smoke, _p, -Math.cos(th) * 1.5, rnd(0.1, 0.5), -Math.sin(th) * 1.5, rnd(0.7, 1.2), 0.6, 1.7, 1, 0, SHAPE.soft, INK_A, INK_B, 0.75);
          if (i % 3 === 0) this.put(this.glow, _p, 0, rnd(1.5, 4), 0, rnd(0.3, 0.6), 0.06, 0.02, 1, 0, SHAPE.streak, SHADOW_A, SHADOW_B);
        }
        break;
      }
      case 'darkness': {
        // Light being pulled in: ink and violet streaks stream to the middle from the edge.
        for (let i = this.emitCount(z.radius * 9 * this.density, dt); i > 0; i--) {
          const th = Math.random() * Math.PI * 2;
          const r = z.radius * rnd(0.6, 1);
          const sp = r * 1.7;
          _p.set(z.center.x + Math.cos(th) * r, z.center.y + rnd(0.1, 2.6), z.center.z + Math.sin(th) * r);
          if (i % 2) this.put(this.smoke, _p, -Math.cos(th) * sp, 0, -Math.sin(th) * sp, 0.5, 0.9, 0.3, 0, 0, SHAPE.soft, INK_A, INK_B, 0.6);
          else this.put(this.glow, _p, -Math.cos(th) * sp * 1.4 - Math.sin(th) * 3, 0, -Math.sin(th) * sp * 1.4 + Math.cos(th) * 3, 0.4, 0.09, 0.02, 0, 0, SHAPE.streak, SHADOW_A, SHADOW_B);
        }
        break;
      }
      case 'storm': {
        // A dark cell hangs over the spot (soot-coloured puffs at cloud height) and arcs
        // crawl across the ground under it between strikes.
        if (Math.random() < dt * 22 * this.density) {
          const th = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * z.radius * 1.3;
          _p.set(z.center.x + Math.cos(th) * r, z.center.y + rnd(8.5, 10.5), z.center.z + Math.sin(th) * r);
          this.put(this.smoke, _p, rnd(-0.6, 0.6), rnd(-0.1, 0.2), rnd(-0.6, 0.6), rnd(1.4, 2.2), 2.4, 4.2, 0.6, 0, SHAPE.soft, SOOT_A, SOOT_B, 0.55);
        }
        if (Math.random() < dt * 9) {
          const th = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * z.radius;
          _a.set(z.center.x + Math.cos(th) * r, z.center.y + 0.15, z.center.z + Math.sin(th) * r);
          _b.set(_a.x + rnd(-2.2, 2.2), _a.y + rnd(0, 0.5), _a.z + rnd(-2.2, 2.2));
          this.beams.add(_a, _b, 'lightning', VOLT_HALO, 0.14, 0.16);
        }
        this.fieldMotes(z.center, z.radius, dt, false);
        break;
      }
      case 'flood': {
        // Standing water: ripples spreading from random points and small splashes.
        if (Math.random() < dt * 5) {
          const th = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * z.radius * 0.85;
          _a.set(z.center.x + Math.cos(th) * r, z.center.y + 0.06, z.center.z + Math.sin(th) * r);
          this.ring(_a, rnd(0.8, 1.8), _c.copy(WATER_A).multiplyScalar(0.35), 0.7);
        }
        const n = Math.round(z.radius * dt * 6 * this.density);
        for (let i = 0; i < n; i++) {
          const th = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * z.radius;
          _p.set(z.center.x + Math.cos(th) * r, z.center.y + 0.1, z.center.z + Math.sin(th) * r);
          this.put(this.glow, _p, 0, rnd(1.5, 3), 0, 0.35, 0.06, 0.02, 1, 0, SHAPE.soft, WATER_A, WATER_B, 0.6);
        }
        break;
      }
      case 'frost_field':
      case 'static_field':
        this.fieldMotes(z.center, z.radius, dt, fx.style === 'frost_field');
        // Raised emitters crackle from their top even with nothing in range.
        if (fx.arcHeight > 0 && Math.random() < dt * 7) {
          _a.set(z.center.x, z.center.y + fx.arcHeight, z.center.z);
          _b.copy(this.randDir(0)).multiplyScalar(rnd(0.8, 1.8)).add(_a);
          this.beams.add(_a, _b, 'lightning', VOLT_HALO, 0.12, 0.14);
        }
        break;
      default:
        break;
    }
  }

  /** Ground-level motes inside a field zone: rising sparks, or low mist for frost. */
  private fieldMotes(center: THREE.Vector3, radius: number, dt: number, frost: boolean): void {
    const n = Math.round(radius * dt * 18 * this.density);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      _p.set(center.x + Math.cos(th) * r, center.y + 0.15, center.z + Math.sin(th) * r);
      if (frost) this.put(this.smoke, _p, 0, 0.2, 0, 1.2, 0.4, 1.4, 1, 0, SHAPE.soft, MIST_A, MIST_B, 0.35);
      else this.put(this.glow, _p, 0, rnd(2, 5), 0, 0.2, 0.05, 0.02, 1, 0, SHAPE.streak, VOLT_A, VOLT_B);
    }
  }

  /** Aim preview for aim_release powers (null hides it). */
  setAim(shape: 'circle' | 'wall' | null, at: THREE.Vector3, radius: number, yaw: number, color: string, dt: number): void {
    if (!shape) {
      this.aimMesh.visible = false;
      return;
    }
    this.aimMesh.visible = true;
    this.aimTime.value += dt;
    this.aimShape.value = shape === 'circle' ? 0 : 1;
    this.aimColor.value.set(color);
    this.aimMesh.position.set(at.x, at.y + 0.06, at.z);
    this.aimMesh.rotation.set(0, yaw, 0);
    if (shape === 'circle') this.aimMesh.scale.set(radius, 1, radius);
    else this.aimMesh.scale.set(2.5, 1, 0.45);
  }

  /** Charge orb at the hand; `charge` < 0 hides it. */
  /** Particles to emit this frame for a continuous rate (stochastic remainder). */
  private emitCount(rate: number, dt: number): number {
    const x = rate * dt;
    return Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0);
  }

  /**
   * Charge-up at the hand, in each element's own shape language. Lightning keeps the
   * crackling orb; fire gathers licking flames and embers; frost pulls in shards and
   * mist; gravity spirals motes into a dark core; kinetic draws dust and a pressure shell.
   */
  setCharge(charge: number, hand: THREE.Vector3, body: THREE.Vector3, dt: number, colorHex?: string, element = 'lightning'): void {
    if (charge < 0) {
      this.chargeOrb.visible = false;
      return;
    }
    this.chargeT += dt;
    const orb = element === 'lightning';
    this.chargeOrb.visible = orb;
    if (orb) {
      if (colorHex) this.chargeMat.color.set(colorHex);
      this.chargeOrb.position.copy(hand);
      const s = 0.08 + charge * 0.28 + Math.sin(this.chargeT * 40) * 0.015 * (1 + charge);
      this.chargeOrb.scale.setScalar(s);
      if (Math.random() < 0.6 + charge) {
        const d = this.randDir(0);
        const r = 0.8 + charge * 0.6;
        _p.copy(hand).addScaledVector(d, r);
        this.put(this.glow, _p, -d.x * r * 5, -d.y * r * 5, -d.z * r * 5, 0.2, 0.06 + charge * 0.05, 0.02, 0, 0, SHAPE.soft, this.chargeMat.color, this.chargeMat.color);
      }
      return;
    }
    switch (element) {
      case 'fire': {
        // Flame tongues licking up off the palm, growing with charge.
        for (let i = this.emitCount(28 + 90 * charge, dt); i > 0; i--) {
          const d = this.randDir(0.2);
          _p.copy(hand).addScaledVector(d, 0.04 + charge * 0.08);
          const sz = (0.07 + charge * 0.16) * rnd(0.8, 1.2);
          this.put(this.glow, _p, d.x * 0.5, rnd(0.8, 1.6) + charge, d.z * 0.5, rnd(0.16, 0.3), sz, sz * 0.25, 2.5, -2, SHAPE.flame, FIRE_A, FIRE_B, 0.75);
        }
        // Embers drawn in toward the hand.
        for (let i = this.emitCount(10 + 30 * charge, dt); i > 0; i--) {
          const d = this.randDir(0);
          const r = rnd(0.6, 1.1);
          _p.copy(hand).addScaledVector(d, r);
          this.put(this.glow, _p, -d.x * r * 4, -d.y * r * 4 + 0.5, -d.z * r * 4, 0.24, 0.03, 0.012, 0, 0, SHAPE.streak, EMBER_A, EMBER_B);
        }
        // Heat ring licking around the feet once the charge is serious.
        if (charge > 0.35) {
          for (let i = this.emitCount(40 * charge, dt); i > 0; i--) {
            const a = Math.random() * Math.PI * 2;
            const r = 0.7 + charge * 0.5;
            _p.set(body.x + Math.cos(a) * r, body.y - 0.85, body.z + Math.sin(a) * r);
            this.put(this.glow, _p, -Math.sin(a) * 1.5, rnd(1, 2), Math.cos(a) * 1.5, rnd(0.2, 0.35), rnd(0.12, 0.2), 0.04, 2, -1, SHAPE.flame, FIRE_A, FIRE_B, 0.6);
          }
        }
        break;
      }
      case 'frost': {
        for (let i = this.emitCount(18 + 50 * charge, dt); i > 0; i--) {
          const d = this.randDir(0);
          const r = rnd(0.5, 0.9);
          _p.copy(hand).addScaledVector(d, r);
          this.put(this.glow, _p, -d.x * r * 3.5, -d.y * r * 3.5, -d.z * r * 3.5, 0.26, 0.05 + charge * 0.04, 0.015, 0, 0, SHAPE.diamond, ICE_A, ICE_B);
        }
        for (let i = this.emitCount(6 + 10 * charge, dt); i > 0; i--) {
          this.put(this.smoke, hand, rnd(-0.3, 0.3), rnd(-0.6, -0.2), rnd(-0.3, 0.3), rnd(0.6, 1), 0.15, 0.5 + charge * 0.4, 1.5, 0.3, SHAPE.soft, MIST_A, MIST_B, 0.22);
        }
        break;
      }
      case 'earth': {
        // Grit and pebbles drawn up off the ground into the fist.
        for (let i = this.emitCount(10 + 24 * charge, dt); i > 0; i--) {
          _p.set(hand.x + rnd(-0.9, 0.9), hand.y - rnd(0.6, 1.2), hand.z + rnd(-0.9, 0.9));
          this.put(this.smoke, _p, (hand.x - _p.x) * 2.5, (hand.y - _p.y) * 2.5, (hand.z - _p.z) * 2.5, rnd(0.3, 0.45), 0.06, 0.12, 0, 0, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.8);
        }
        break;
      }
      case 'water': {
        // A sphere of water condensing around the palm.
        for (let i = this.emitCount(16 + 30 * charge, dt); i > 0; i--) {
          const d = this.randDir(0);
          const r = rnd(0.25, 0.5) * (1 + charge * 0.5);
          _p.copy(hand).addScaledVector(d, r);
          this.put(this.glow, _p, -d.z * 2.5, d.y * 0.5, d.x * 2.5, 0.22, 0.06, 0.03, 0, 0, SHAPE.soft, WATER_A, WATER_B, 0.7);
        }
        break;
      }
      case 'air': {
        // A small vortex spinning around the hand.
        for (let i = this.emitCount(16 + 34 * charge, dt); i > 0; i--) {
          const a = Math.random() * Math.PI * 2;
          const r = rnd(0.35, 0.7);
          _p.set(hand.x + Math.cos(a) * r, hand.y + rnd(-0.3, 0.3), hand.z + Math.sin(a) * r);
          this.put(this.glow, _p, -Math.sin(a) * 6, rnd(0.5, 1.5), Math.cos(a) * 6, 0.2, 0.04, 0.02, 0, 0, SHAPE.streak, AIR_A, AIR_B, 0.6);
        }
        break;
      }
      case 'shadow': {
        // Darkness gathers: ink wisps drift in and a violet ember pulses in the palm.
        for (let i = this.emitCount(14 + 30 * charge, dt); i > 0; i--) {
          const d = this.randDir(0);
          const r = rnd(0.6, 1.1);
          _p.copy(hand).addScaledVector(d, r);
          this.put(this.smoke, _p, -d.x * r * 2.4, -d.y * r * 2.4, -d.z * r * 2.4, rnd(0.35, 0.5), 0.2, 0.05, 0, 0, SHAPE.soft, INK_A, INK_B, 0.7);
        }
        if (Math.random() < dt * 30) this.put(this.glow, hand, 0, 0, 0, 0.12, 0.08 + charge * 0.2, 0.04, 0, 0, SHAPE.soft, SHADOW_A, SHADOW_B, 0.8);
        break;
      }
      case 'gravity': {
        // Motes spiral in on a tilted disc; a dark core swells at the centre.
        for (let i = this.emitCount(24 + 60 * charge, dt); i > 0; i--) {
          const a = Math.random() * Math.PI * 2;
          const r = rnd(0.5, 1) * (1 + charge * 0.4);
          _p.set(hand.x + Math.cos(a) * r, hand.y + Math.sin(a) * r * 0.35, hand.z + Math.sin(a) * r);
          const sp = 3.2;
          this.put(this.glow, _p, (-Math.sin(a) * 1.4 - Math.cos(a)) * sp, -Math.sin(a) * 0.35 * sp, (Math.cos(a) * 1.4 - Math.sin(a)) * sp, 0.25, 0.05, 0.01, 0, 0, SHAPE.streak, GRAV_A, GRAV_B);
        }
        if (Math.random() < dt * 30) this.put(this.smoke, hand, 0, 0, 0, 0.12, 0.08 + charge * 0.22, 0.04, 0, 0, SHAPE.soft, VOID_A, VOID_B, 0.9);
        break;
      }
      default: {
        // Kinetic: air and dust pulled into the fist, with a faint pressure shell.
        for (let i = this.emitCount(16 + 40 * charge, dt); i > 0; i--) {
          const d = this.randDir(0);
          const r = rnd(0.6, 1.1);
          _p.copy(hand).addScaledVector(d, r);
          this.put(this.glow, _p, -d.x * r * 4, -d.y * r * 4, -d.z * r * 4, 0.24, 0.04, 0.01, 0, 0, SHAPE.streak, FORCE_A, FORCE_B, 0.7);
        }
        if (Math.random() < dt * 12) this.put(this.glow, hand, 0, 0, 0, 0.18, 0.05, 0.3 + charge * 0.4, 0, 0, SHAPE.soft, FORCE_B, FORCE_B, 0.25);
        break;
      }
    }
  }

  /**
   * Idle element aura on the hero for the equipped category: always subtle and cheap
   * (a few dozen particles a second), and off while a charge is building.
   */
  aura(element: string, body: THREE.Vector3, hand: THREE.Vector3, dt: number, strength: number): void {
    if (strength <= 0.01) return;
    const k = strength;
    switch (element) {
      case 'fire':
        for (let i = this.emitCount(26 * k, dt); i > 0; i--) {
          _p.copy(hand);
          _p.x += rnd(-0.05, 0.05);
          _p.z += rnd(-0.05, 0.05);
          this.put(this.glow, _p, rnd(-0.2, 0.2), rnd(0.7, 1.2), rnd(-0.2, 0.2), rnd(0.22, 0.36), rnd(0.16, 0.26), 0.04, 2, -1, SHAPE.flame, FIRE_A, FIRE_B, 0.75);
        }
        for (let i = this.emitCount(10 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.3, 0.3), body.y + rnd(-0.5, 0.6), body.z + rnd(-0.3, 0.3));
          this.put(this.glow, _p, rnd(-0.3, 0.3), rnd(0.8, 1.6), rnd(-0.3, 0.3), rnd(0.6, 1.1), 0.025, 0.01, 0.5, -0.4, SHAPE.streak, EMBER_A, EMBER_B);
        }
        break;
      case 'lightning':
        // Brief crawling sparks: short, fast, bright.
        for (let i = this.emitCount(30 * k, dt); i > 0; i--) {
          const d = this.randDir(0);
          _p.set(body.x + d.x * 0.3, body.y + rnd(-0.6, 0.7), body.z + d.z * 0.3);
          this.put(this.glow, _p, d.x * 7, d.y * 7, d.z * 7, rnd(0.07, 0.14), 0.045, 0.02, 0, 0, SHAPE.streak, VOLT_A, VOLT_B);
        }
        // Little jagged arcs crawling over the body.
        for (let i = this.emitCount(22 * k, dt); i > 0; i--) {
          const d = this.randDir(0);
          _a.set(body.x + d.x * 0.28, body.y + rnd(-0.5, 0.6), body.z + d.z * 0.28);
          _b.copy(_a).addScaledVector(this.randDir(0), rnd(0.35, 0.65));
          this.beams.add(_a, _b, 'lightning', VOLT_HALO, 0.12, 0.16);
        }
        // Charged hands: a soft blue glow that flickers.
        for (let i = this.emitCount(10 * k, dt); i > 0; i--) {
          this.put(this.glow, hand, 0, 0, 0, rnd(0.12, 0.22), rnd(0.14, 0.22), 0.05, 0, 0, SHAPE.soft, VOLT_A, VOLT_B, 0.45);
        }
        if (Math.random() < dt * 4 * k) {
          for (let j = 0; j < 4; j++) {
            const d = this.randDir(0);
            this.put(this.glow, hand, d.x * 5, d.y * 5, d.z * 5, 0.06, 0.03, 0.015, 0, 0, SHAPE.streak, VOLT_A, WHITE);
          }
        }
        break;
      case 'frost':
        // Cold air rolling down off the body, with the odd glint.
        for (let i = this.emitCount(9 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.3, 0.3), body.y + rnd(-0.2, 0.6), body.z + rnd(-0.3, 0.3));
          this.put(this.smoke, _p, rnd(-0.15, 0.15), rnd(-0.5, -0.25), rnd(-0.15, 0.15), rnd(0.8, 1.3), 0.12, 0.45, 1, 0.2, SHAPE.soft, MIST_A, MIST_B, 0.26);
        }
        for (let i = this.emitCount(9 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.4, 0.4), body.y + rnd(-0.6, 0.7), body.z + rnd(-0.4, 0.4));
          this.put(this.glow, _p, 0, -0.1, 0, rnd(0.35, 0.6), 0.065, 0.015, 0, 0, SHAPE.diamond, ICE_A, ICE_B);
        }
        break;
      case 'earth':
        // Grit trickling off the body and a little dust at the feet.
        for (let i = this.emitCount(6 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.35, 0.35), body.y + rnd(-0.4, 0.6), body.z + rnd(-0.35, 0.35));
          this.put(this.smoke, _p, 0, -0.6, 0, rnd(0.5, 0.8), 0.04, 0.08, 0, 2, SHAPE.soft, EARTH_DUST_A, EARTH_DUST_B, 0.7);
        }
        break;
      case 'water':
        // Droplets running off the body.
        for (let i = this.emitCount(8 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.35, 0.35), body.y + rnd(-0.4, 0.7), body.z + rnd(-0.35, 0.35));
          this.put(this.glow, _p, 0, -0.4, 0, rnd(0.4, 0.7), 0.035, 0.02, 0, 6, SHAPE.streak, WATER_A, WATER_B, 0.7);
        }
        break;
      case 'air':
        // Wind circling the body.
        for (let i = this.emitCount(10 * k, dt); i > 0; i--) {
          const a = Math.random() * Math.PI * 2;
          const r = rnd(0.6, 0.85);
          _p.set(body.x + Math.cos(a) * r, body.y + rnd(-0.7, 0.5), body.z + Math.sin(a) * r);
          this.put(this.glow, _p, -Math.sin(a) * 4, rnd(0.3, 0.8), Math.cos(a) * 4, rnd(0.25, 0.4), 0.03, 0.015, 0, 0, SHAPE.streak, AIR_A, AIR_B, 0.45);
        }
        break;
      case 'shadow':
        // Smoke bleeding off the body and rising, like the hero is burning dark.
        for (let i = this.emitCount(12 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.35, 0.35), body.y + rnd(-0.8, 0.6), body.z + rnd(-0.35, 0.35));
          this.put(this.smoke, _p, rnd(-0.1, 0.1), rnd(0.3, 0.7), rnd(-0.1, 0.1), rnd(0.7, 1.1), 0.12, 0.5, 1, -0.3, SHAPE.soft, INK_A, INK_B, 0.45);
        }
        break;
      case 'gravity':
        // A few motes in slow orbit around the waist.
        for (let i = this.emitCount(22 * k, dt); i > 0; i--) {
          const a = Math.random() * Math.PI * 2;
          const r = rnd(0.55, 0.8);
          _p.set(body.x + Math.cos(a) * r, body.y + rnd(-0.3, 0.3), body.z + Math.sin(a) * r);
          this.put(this.glow, _p, -Math.sin(a) * 1.6, rnd(0.1, 0.3), Math.cos(a) * 1.6, rnd(0.5, 0.8), 0.08, 0.02, 0, -0.2, SHAPE.soft, GRAV_A, GRAV_B, 0.9);
        }
        break;
      default:
        // Kinetic: dust kicked off the feet, a faint shimmer at the fist.
        for (let i = this.emitCount(6 * k, dt); i > 0; i--) {
          _p.set(body.x + rnd(-0.4, 0.4), body.y - 0.85, body.z + rnd(-0.4, 0.4));
          this.put(this.smoke, _p, rnd(-0.3, 0.3), rnd(0.2, 0.5), rnd(-0.3, 0.3), rnd(0.6, 1), 0.1, 0.35, 1.5, 0, SHAPE.soft, DUST_A, DUST_B, 0.18);
        }
        for (let i = this.emitCount(3 * k, dt); i > 0; i--) {
          const d = this.randDir(0);
          this.put(this.glow, hand, d.x * 0.6, d.y * 0.6, d.z * 0.6, 0.35, 0.03, 0.01, 0, 0, SHAPE.soft, FORCE_A, FORCE_B, 0.6);
        }
        break;
    }
  }

  clear(): void {
    this.decals.clear();
    this.spikes.clear();
    this.rocks.clear();
    this.claws.clear();
  }

  update(simDt: number, realDt: number, camera: THREE.Camera, velocity: THREE.Vector3): void {
    const camPos = camera.position;
    this.glow.update(simDt, camera);
    this.smoke.update(simDt, camera);
    this.debris.update(simDt);
    this.beams.update(simDt, camPos);
    this.decals.update(simDt);
    this.spikes.update(simDt);
    this.rocks.update(simDt);
    this.claws.update(simDt);
    this.shapes.commit();
    shapeTime.value += simDt;
    this.voids.update(simDt);
    for (const r of this.rings) {
      if (r.t >= r.dur) continue;
      r.t += simDt;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(Math.max(0.01, r.radius * e));
      // Big rings get dimmer: seen nearly edge-on they would otherwise read as a hard stripe.
      r.mat.opacity = (1 - k) * Math.min(1, 2.4 / Math.sqrt(Math.max(1, r.radius)));
      if (k >= 1) r.mesh.visible = false;
    }
    for (let i = 0; i < this.lightBudget; i++) {
      const l = this.lights[i]!;
      if (l.t >= l.dur) {
        l.light.intensity = 0;
        continue;
      }
      l.t += simDt;
      const k = Math.min(1, l.t / l.dur);
      l.light.intensity = l.intensity * (1 - k) * (1 - k);
    }
    // Wind lines stream past the camera opposite to travel direction (dashes).
    const speed = velocity.length();
    const target = Math.min(1, Math.max(0, (speed - 14) / 30)) * this.windStrength;
    this.windMat.opacity += (target * 0.8 - this.windMat.opacity) * Math.min(1, 6 * realDt);
    this.wind.visible = this.windMat.opacity > 0.01;
    if (!this.wind.visible) return;
    _dir.copy(velocity).normalize();
    _a.crossVectors(_dir, Math.abs(_dir.y) > 0.9 ? Z : _b.set(0, 1, 0)).normalize();
    _b.crossVectors(_dir, _a);
    _q.setFromUnitVectors(Z, _dir);
    const n = this.windPhase.length;
    for (let i = 0; i < n; i++) {
      let ph = this.windPhase[i]! - speed * realDt * 1.4;
      if (ph < -6) ph += 30;
      this.windPhase[i] = ph;
      const ang = this.windSeed[i * 2]!;
      const rad = this.windSeed[i * 2 + 1]!;
      _p.copy(camPos)
        .addScaledVector(_dir, ph)
        .addScaledVector(_a, Math.cos(ang) * rad)
        .addScaledVector(_b, Math.sin(ang) * rad);
      _s.set(1, 1, 0.6 + Math.min(2, speed / 30));
      _m.compose(_p, _q, _s);
      this.wind.setMatrixAt(i, _m);
    }
    this.wind.instanceMatrix.needsUpdate = true;
  }
}
