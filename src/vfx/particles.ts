import * as THREE from 'three/webgpu';
import { attribute, uniform, positionGeometry, uv, float, vec2, vec3, vec4, exp, mix, smoothstep, length, cross, normalize, select, abs, max, min, sin, pow, Fn, If, step, varying } from 'three/tsl';

/** Particle shapes (fragment masks): element visual language comes from shape, not just color. */
export const SHAPE = {
  /** Soft round glow (energy, mist, dust). */
  soft: 0,
  /** Hard-edged diamond (frost crystals). */
  diamond: 1,
  /** Velocity-aligned streak (sparks, lightning, embers). */
  streak: 2,
  /** Flickering flame puff (fire). */
  flame: 3,
} as const;

export interface EmitParams {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  size0: number;
  size1: number;
  /** Exponential velocity damping (1/s). */
  drag: number;
  /** Downward acceleration (negative = buoyant, e.g. flames). */
  gravity: number;
  shape: number;
  /** Start / end color (linear, HDR allowed for additive pools). */
  a: THREE.Color;
  b: THREE.Color;
  alpha: number;
}

/**
 * GPU-animated particle pool (ADR-014). The CPU only writes a particle's spawn
 * state into a ring buffer when it is emitted (one small buffer-range upload per
 * frame); the vertex shader integrates position, drag, gravity, size and color
 * from the emit time. One code path for WebGPU and WebGL2, no per-frame CPU loop,
 * and the whole pool is one draw call.
 */
export class GpuParticles {
  readonly mesh: THREE.Mesh;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly p0: THREE.InstancedBufferAttribute;
  private readonly v0: THREE.InstancedBufferAttribute;
  private readonly par: THREE.InstancedBufferAttribute;
  private readonly ca: THREE.InstancedBufferAttribute;
  private readonly cb: THREE.InstancedBufferAttribute;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private cursor = 0;
  /** Dirty instance range written this frame (may wrap). */
  private dirtyStart = -1;
  private dirtyCount = 0;
  limit: number;
  private time = 0;
  private lastDeath = 0;
  private readonly uTime = uniform(0);
  private readonly uRight = uniform(new THREE.Vector3(1, 0, 0));
  private readonly uUp = uniform(new THREE.Vector3(0, 1, 0));
  private readonly uCam = uniform(new THREE.Vector3());

  constructor(
    readonly capacity: number,
    additive: boolean,
    name: string,
  ) {
    this.limit = capacity;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const mk = (n: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, a);
      return a;
    };
    this.p0 = mk('pP0');
    this.v0 = mk('pV0');
    this.par = mk('pPar');
    this.ca = mk('pCA');
    this.cb = mk('pCB');
    this.attrs = [this.p0, this.v0, this.par, this.ca, this.cb];
    // Born far in the past = dead.
    for (let i = 0; i < capacity; i++) this.p0.array[i * 4 + 3] = -1e6;
    geo.instanceCount = capacity;
    this.geo = geo;

    const P0 = attribute<'vec4'>('pP0', 'vec4');
    const V0 = attribute<'vec4'>('pV0', 'vec4');
    const PAR = attribute<'vec4'>('pPar', 'vec4');
    const CA = attribute<'vec4'>('pCA', 'vec4');
    const CB = attribute<'vec4'>('pCB', 'vec4');
    const age = this.uTime.sub(P0.w);
    const life = V0.w;
    const t = age.div(life).clamp(0, 1);
    const alive = select(age.greaterThanEqual(0).and(age.lessThan(life)), float(1), float(0));
    const drag = max(PAR.z, 0.001);
    const k = float(1).sub(exp(drag.negate().mul(age))).div(drag);
    const grav = PAR.w;
    const pos = P0.xyz.add(V0.xyz.mul(k)).add(vec3(0, grav.mul(-0.5).mul(age).mul(age), 0));
    const vel = V0.xyz.mul(exp(drag.negate().mul(age))).add(vec3(0, grav.negate().mul(age), 0));
    const fullSize = mix(PAR.x, PAR.y, t);
    // Fade particles right in front of the lens, and those so big for their distance that they
    // would paint over the whole view (standing inside your own Supernova). Once invisible they
    // shrink to nothing, so the most expensive ones aren't drawn at all.
    const camDist = length(pos.sub(this.uCam));
    const camFade = varying(smoothstep(float(0.6), float(2.6), camDist).mul(smoothstep(float(0.5), float(1.6), camDist.div(max(fullSize, 0.01)))));
    const size = fullSize.mul(alive).mul(step(0.01, camFade));
    const shape = CA.w;
    const isStreak = shape.greaterThan(1.5).and(shape.lessThan(2.5));
    // Streaks align with their screen-projected velocity; everything else faces the camera.
    const view = normalize(pos.sub(this.uCam));
    const vdir = normalize(vel.add(vec3(0, 1e-4, 0)));
    const sUp = normalize(vdir.sub(view.mul(vdir.dot(view))).add(vec3(1e-5, 0, 0)));
    const sRight = normalize(cross(sUp, view));
    const right = select(isStreak, sRight, this.uRight);
    const up = select(isStreak, sUp, this.uUp);
    const stretch = select(isStreak, min(float(1).add(length(vel).mul(0.12)), float(6)), float(1));
    const q = positionGeometry;
    const world = pos.add(right.mul(q.x.mul(size))).add(up.mul(q.y.mul(size).mul(stretch)));

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.CustomBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
    });
    if (additive) {
      // Premultiplied "additive with partial occlusion": emissive colour is added, and the
      // alpha channel dims what is behind a little (flames most), so fire stays saturated
      // over bright paving instead of summing to a pale peach.
      mat.blendEquation = THREE.AddEquation;
      mat.blendSrc = THREE.OneFactor;
      mat.blendDst = THREE.OneMinusSrcAlphaFactor;
      mat.blendSrcAlpha = THREE.OneFactor;
      mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
    }
    mat.toneMapped = !additive;
    mat.fog = !additive;
    mat.positionNode = world;
    mat.colorNode = Fn(() => {
      const c = uv().sub(0.5);
      const mask = float(0).toVar();
      // Real branches: big overlapping particles are what fights spend their GPU time on, and
      // evaluating all four shapes for every pixel cost several times the one that is used.
      If(shape.lessThan(0.5), () => {
        const r = length(c).mul(2);
        mask.assign(pow(smoothstep(float(1), float(0), r), float(1.6)));
      })
        .ElseIf(shape.lessThan(1.5), () => {
          const d = abs(c.x).add(abs(c.y)).mul(2);
          mask.assign(float(1).sub(smoothstep(float(0.86), float(1), d)).mul(float(1.25).sub(d.mul(0.6))));
        })
        .ElseIf(shape.lessThan(2.5), () => {
          mask.assign(float(1).sub(smoothstep(float(0), float(0.5), abs(c.x))).mul(float(1).sub(smoothstep(float(0.25), float(0.5), abs(c.y)))));
        })
        .Else(() => {
          // Flames flicker: a fast per-particle wobble breaks up the round silhouette.
          const seed = P0.x.add(P0.z).mul(13.1);
          const wob = sin(c.x.mul(9).add(this.uTime.mul(23)).add(seed)).mul(0.18).add(sin(c.y.mul(7).sub(this.uTime.mul(17)).add(seed)).mul(0.12));
          // Flame: a teardrop (wide base, licking tip) with flicker; hot core, cooler rim.
          const fy = c.y.add(0.12);
          const tear = length(vec2(c.x.mul(float(1).add(fy.mul(1.6)).max(0.35)), fy.mul(0.78))).mul(2);
          const flameBody = pow(smoothstep(float(1), float(0.08), tear.add(wob)), float(1.35));
          // Erosion: scrolling two-octave noise eats the flame from the rim as it ages,
          // so tongues break into wisps instead of shrinking as clean teardrops.
          const nx = c.x.mul(7.3).add(seed);
          const ny = c.y.mul(6.1).sub(this.uTime.mul(6.5));
          const n1 = sin(nx.add(sin(ny.mul(1.7)).mul(1.3))).mul(sin(ny.add(seed.mul(0.7)))).mul(0.5).add(0.5);
          const n2 = sin(nx.mul(2.3).sub(ny.mul(1.9)).add(seed)).mul(sin(ny.mul(2.7).add(nx))).mul(0.5).add(0.5);
          const noise = n1.mul(0.65).add(n2.mul(0.35));
          const erode = t.mul(0.75).add(0.05);
          mask.assign(flameBody.mul(smoothstep(erode, erode.add(0.28), noise.mul(0.55).add(flameBody.mul(0.6)))));
        });
      const fade = smoothstep(float(0), float(0.08), t).mul(float(1).sub(t));
      const isFlame = shape.greaterThan(2.5);
      const heat = select(isFlame, mask.mul(mask).mul(float(1).sub(t.mul(0.7))), float(1).sub(t));
      const col = select(isFlame, mix(CB.xyz, CA.xyz, heat), mix(CA.xyz, CB.xyz, t));
      const a = mask.mul(fade).mul(CB.w).mul(camFade);
      if (!additive) return vec4(col, a);
      const occlusion = select(isFlame, float(0.78), select(shape.lessThan(0.5), float(0.12), float(0)));
      return vec4(col.mul(a), a.mul(occlusion));
    })();
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.name = name;
    this.mesh.renderOrder = additive ? 3 : 2;
    this.mesh.visible = false;
    void vec2;
  }

  emit(p: EmitParams): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.limit;
    const o = i * 4;
    const P = this.p0.array as Float32Array;
    const V = this.v0.array as Float32Array;
    const R = this.par.array as Float32Array;
    const A = this.ca.array as Float32Array;
    const B = this.cb.array as Float32Array;
    P[o] = p.x;
    P[o + 1] = p.y;
    P[o + 2] = p.z;
    P[o + 3] = this.time;
    V[o] = p.vx;
    V[o + 1] = p.vy;
    V[o + 2] = p.vz;
    V[o + 3] = p.life;
    R[o] = p.size0;
    R[o + 1] = p.size1;
    R[o + 2] = p.drag;
    R[o + 3] = p.gravity;
    A[o] = p.a.r;
    A[o + 1] = p.a.g;
    A[o + 2] = p.a.b;
    A[o + 3] = p.shape;
    B[o] = p.b.r;
    B[o + 1] = p.b.g;
    B[o + 2] = p.b.b;
    B[o + 3] = p.alpha;
    if (this.dirtyStart < 0) this.dirtyStart = i;
    this.dirtyCount = Math.min(this.limit, this.dirtyCount + 1);
    this.lastDeath = Math.max(this.lastDeath, this.time + p.life);
  }

  /** Advance simulation time (sim dt: slow-mo and hit-stop freeze particles too) and upload new spawns. */
  update(simDt: number, camera: THREE.Camera): void {
    this.time += simDt;
    this.uTime.value = this.time;
    camera.matrixWorld.extractBasis(this.uRight.value, this.uUp.value, _tmpZ);
    this.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    if (this.dirtyCount > 0) {
      const start = this.dirtyStart;
      const end = start + this.dirtyCount;
      for (const a of this.attrs) {
        a.clearUpdateRanges();
        if (end <= this.limit) a.addUpdateRange(start * 4, this.dirtyCount * 4);
        else {
          a.addUpdateRange(start * 4, (this.limit - start) * 4);
          a.addUpdateRange(0, (end - this.limit) * 4);
        }
        a.needsUpdate = true;
      }
      this.dirtyStart = -1;
      this.dirtyCount = 0;
    }
    this.mesh.visible = this.time < this.lastDeath;
  }

  /** Live particle count (stats only; scans the spawn times). */
  get alive(): number {
    const P = this.p0.array as Float32Array;
    const V = this.v0.array as Float32Array;
    let n = 0;
    for (let i = 0; i < this.limit; i++) {
      const age = this.time - P[i * 4 + 3]!;
      if (age >= 0 && age < V[i * 4 + 3]!) n++;
    }
    return n;
  }

  setLimit(n: number): void {
    this.limit = Math.max(16, Math.min(this.capacity, n));
    this.cursor %= this.limit;
    this.dirtyStart = -1;
    this.dirtyCount = 0;
    this.geo.instanceCount = this.limit;
  }
}

const _tmpZ = new THREE.Vector3();
