import * as THREE from 'three/webgpu';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _dir = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

/** CPU-simulated particle pool drawn as one instanced mesh (zero allocations per frame). */
class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly drag: Float32Array;
  private readonly grav: Float32Array;
  private readonly col: Float32Array;
  cursor = 0;
  limit: number;
  alive = 0;

  constructor(
    readonly capacity: number,
    material: THREE.Material,
    geometry: THREE.BufferGeometry,
    /** Per-particle color + fade via instance color (additive pools only). */
    private readonly useColor = true,
  ) {
    this.limit = capacity;
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pos = new Float32Array(capacity * 3);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.col = new Float32Array(capacity * 3);
    this.mesh.count = 0;
    if (useColor) this.mesh.setColorAt(0, _c.setRGB(1, 1, 1)); // allocates instanceColor
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    color: THREE.Color,
    drag = 2,
    gravity = 0,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.limit;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.size[i] = size;
    this.drag[i] = drag;
    this.grav[i] = gravity;
    this.col[i3] = color.r;
    this.col[i3 + 1] = color.g;
    this.col[i3 + 2] = color.b;
  }

  update(dt: number): void {
    let alive = 0;
    const n = this.limit;
    for (let i = 0; i < n; i++) {
      if (this.life[i]! <= 0) continue;
      const i3 = i * 3;
      this.life[i]! -= dt;
      if (this.life[i]! <= 0) continue;
      const d = Math.exp(-this.drag[i]! * dt);
      this.vel[i3]! *= d;
      this.vel[i3 + 1] = this.vel[i3 + 1]! * d - this.grav[i]! * dt;
      this.vel[i3 + 2]! *= d;
      this.pos[i3]! += this.vel[i3]! * dt;
      this.pos[i3 + 1]! += this.vel[i3 + 1]! * dt;
      this.pos[i3 + 2]! += this.vel[i3 + 2]! * dt;
      const t = this.life[i]! / this.maxLife[i]!;
      const s = this.size[i]! * (0.3 + 0.7 * t);
      _p.set(this.pos[i3]!, this.pos[i3 + 1]!, this.pos[i3 + 2]!);
      _s.setScalar(s);
      _m.compose(_p, _q, _s);
      // Live particles are packed into the first `alive` instances so only those are drawn.
      this.mesh.setMatrixAt(alive, _m);
      if (this.useColor) {
        _c.setRGB(this.col[i3]! * t, this.col[i3 + 1]! * t, this.col[i3 + 2]! * t);
        this.mesh.setColorAt(alive, _c);
      }
      alive++;
    }
    this.alive = alive;
    this.mesh.count = alive;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = alive > 0;
  }
}

interface Ring {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicNodeMaterial;
  t: number;
  dur: number;
  radius: number;
}

export class VfxSystem {
  readonly glow: ParticlePool;
  readonly dust: ParticlePool;
  private readonly rings: Ring[] = [];
  private readonly wind: THREE.InstancedMesh;
  private readonly windMat: THREE.MeshBasicNodeMaterial;
  private readonly windSeed: Float32Array;
  private readonly windPhase: Float32Array;
  readonly chargeOrb: THREE.Mesh;
  private readonly chargeMat: THREE.MeshBasicNodeMaterial;
  private chargeT = 0;
  windStrength = 0;

  constructor(scene: THREE.Scene) {
    const glowMat = new THREE.MeshBasicNodeMaterial({
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    glowMat.toneMapped = false;
    this.glow = new ParticlePool(2048, glowMat, new THREE.IcosahedronGeometry(1, 0));
    this.glow.mesh.name = 'vfx:glow';
    // Dust: constant soft color, alpha-blended; fades by shrinking (no per-instance color).
    const dustMat = new THREE.MeshStandardNodeMaterial({ color: 0xb9b2a6, roughness: 1, transparent: true, opacity: 0.42, depthWrite: false });
    this.dust = new ParticlePool(1024, dustMat, new THREE.IcosahedronGeometry(1, 1), false);
    this.dust.mesh.castShadow = false;
    this.dust.mesh.name = 'vfx:dust';
    scene.add(this.glow.mesh, this.dust.mesh);

    const ringGeo = new THREE.RingGeometry(0.82, 1, 72).rotateX(-Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      mat.toneMapped = false;
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.name = 'vfx:ring';
      scene.add(mesh);
      this.rings.push({ mesh, mat, t: 1, dur: 1, radius: 1 });
    }

    const WIND = 48;
    this.windMat = new THREE.MeshBasicNodeMaterial({
      color: 0xe8f6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.wind = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.018, 2.2), this.windMat, WIND);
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
  }

  /** Quality tier particle budget. */
  setBudget(glow: number, dust: number): void {
    this.glow.limit = Math.min(this.glow.capacity, glow);
    this.dust.limit = Math.min(this.dust.capacity, dust);
    this.glow.cursor %= this.glow.limit;
    this.dust.cursor %= this.dust.limit;
  }

  get particleCount(): number {
    return this.glow.alive + this.dust.alive;
  }

  private sphereBurst(pool: ParticlePool, at: THREE.Vector3, n: number, speed: number, size: number, life: number, color: THREE.Color, drag: number, gravity: number, upBias = 0): void {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const sp = speed * (0.4 + Math.random() * 0.6);
      pool.emit(at.x, at.y, at.z, r * Math.cos(th) * sp, (u + upBias) * sp, r * Math.sin(th) * sp, size * (0.5 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), color, drag, gravity);
    }
  }

  ring(at: THREE.Vector3, radius: number, color: THREE.Color, dur = 0.45): void {
    const r = this.rings.find((x) => x.t >= x.dur) ?? this.rings[0]!;
    r.t = 0;
    r.dur = dur;
    r.radius = radius;
    r.mat.color.copy(color).multiplyScalar(2);
    r.mesh.position.set(at.x, at.y + 0.15, at.z);
    r.mesh.visible = true;
  }

  play(id: string, at: THREE.Vector3, colorHex: string | undefined, scale: number, dir?: THREE.Vector3): void {
    _c.set(colorHex ?? '#ffffff');
    switch (id) {
      case 'burst': {
        const hot = _c.clone().multiplyScalar(3);
        this.sphereBurst(this.glow, at, Math.round(60 * scale), 16 * scale, 0.12 * scale, 0.5, hot, 3, 6);
        this.sphereBurst(this.glow, at, 8, 2, 0.6 * scale, 0.18, hot, 1, 0);
        this.sphereBurst(this.dust, at, Math.round(12 * scale), 3 * scale, 0.22 * scale, 1.0, _c, 3, -0.4, 0.4);
        this.ring(at, 4 * scale, hot, 0.35);
        break;
      }
      case 'shockwave': {
        const hot = _c.clone().multiplyScalar(2.5);
        this.ring(at, scale, hot, 0.55);
        this.ring(at, scale * 0.6, hot, 0.35);
        // Ring of dust that rolls outward along the ground, starting just outside the player.
        for (let i = 0; i < 64; i++) {
          const th = (i / 64) * Math.PI * 2 + Math.random() * 0.1;
          const c = Math.cos(th);
          const sn = Math.sin(th);
          const sp = scale * (0.7 + Math.random() * 0.5);
          this.dust.emit(at.x + c * 1.5, at.y + 0.25, at.z + sn * 1.5, c * sp, 0.5 + Math.random() * 1.5, sn * sp, 0.3 + Math.random() * 0.35, 1.1, _c, 2.6, -0.3);
        }
        this.sphereBurst(this.glow, at, 50, 18, 0.12, 0.6, hot, 2.5, 14, 0.8);
        break;
      }
      case 'muzzle': {
        const hot = _c.clone().multiplyScalar(3);
        this.sphereBurst(this.glow, at, 14, 6, 0.08, 0.2, hot, 6, 0);
        break;
      }
      case 'dust':
        this.sphereBurst(this.dust, at, Math.round(12 * scale), 2.5 * scale, 0.2 * scale, 0.8, _c, 3, -0.4, 0.5);
        break;
      case 'sparks':
        this.sphereBurst(this.glow, at, 20, 10, 0.06, 0.4, _c.multiplyScalar(3), 2, 12);
        break;
      case 'dash_burst': {
        const hot = _c.clone().multiplyScalar(2.5);
        const back = dir ?? _dir.set(0, 0, 1);
        for (let i = 0; i < 26; i++) {
          this.glow.emit(at.x, at.y + 0.9 + (Math.random() - 0.5), at.z, -back.x * 12 + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, -back.z * 12 + (Math.random() - 0.5) * 4, 0.1, 0.35, hot, 4, 0);
        }
        this.sphereBurst(this.dust, at, 8, 2, 0.2, 0.6, _c, 3, -0.3, 0.3);
        break;
      }
      case 'charge':
        this.chargeMat.color.copy(_c).multiplyScalar(2.5);
        this.chargeT = 0;
        break;
    }
  }

  trail(at: THREE.Vector3, color: THREE.Color, radius: number): void {
    this.glow.emit(at.x + (Math.random() - 0.5) * radius, at.y + (Math.random() - 0.5) * radius, at.z + (Math.random() - 0.5) * radius, 0, 0, 0, radius * 0.7, 0.25, color, 0, 0);
  }

  /** Charge orb at the hand; `charge` < 0 hides it. */
  setCharge(charge: number, hand: THREE.Vector3, dt: number): void {
    if (charge < 0) {
      this.chargeOrb.visible = false;
      return;
    }
    this.chargeT += dt;
    this.chargeOrb.visible = true;
    this.chargeOrb.position.copy(hand);
    const s = 0.08 + charge * 0.28 + Math.sin(this.chargeT * 40) * 0.015 * (1 + charge);
    this.chargeOrb.scale.setScalar(s);
    // Particles sucked into the orb.
    if (Math.random() < 0.6 + charge) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const d = 0.8 + charge * 0.6;
      const x = r * Math.cos(th) * d;
      const y = u * d;
      const z = r * Math.sin(th) * d;
      this.glow.emit(hand.x + x, hand.y + y, hand.z + z, -x * 5, -y * 5, -z * 5, 0.04 + charge * 0.03, 0.2, this.chargeMat.color, 0, 0);
    }
  }

  update(simDt: number, realDt: number, camPos: THREE.Vector3, velocity: THREE.Vector3): void {
    this.glow.update(simDt);
    this.dust.update(simDt);
    for (const r of this.rings) {
      if (r.t >= r.dur) continue;
      r.t += simDt;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(Math.max(0.01, r.radius * e));
      r.mat.opacity = 1 - k;
      if (k >= 1) r.mesh.visible = false;
    }
    // Wind lines stream past the camera opposite to travel direction.
    const speed = velocity.length();
    const target = Math.min(1, Math.max(0, (speed - 14) / 30)) * this.windStrength;
    this.windMat.opacity += (target * 0.55 - this.windMat.opacity) * Math.min(1, 6 * realDt);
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
