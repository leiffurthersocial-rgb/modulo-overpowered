import * as THREE from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { FixedStepClock, FIXED_DT } from '../core/clock';
import { EventBus } from '../core/events';
import { ActionState, InputSource } from '../input/actions';
import { GamepadDevice, KeyboardMouseDevice, type LookSettings } from '../input/devices';
import { Physics } from '../physics/physics';
import { createRenderer, type Backend } from '../render/renderer';
import { MaterialLibrary, type AssetManifest } from '../render/materials';
import { TIERS, adjustTierForBenchmark, detectTier, percentile, type TierConfig } from '../render/quality';
import { GameWorld } from './world';
import { LevelBuilder } from './level';
import { Player } from './player';
import { OverShoulderCamera } from './camera';
import { TEST_BLOCK } from '../content/levels/testBlock';
import { POWERS, DEFAULT_LOADOUT } from '../content/powers';
import { Loadout } from '../powers/loadout';
import { PowerRuntime, type PowerInstance } from '../powers/runtime';
import type { AbilityServices } from '../powers/primitives';
import type { Feedback, PowerDef } from '../powers/schema';
import { ProjectileSystem } from '../systems/projectiles';
import { GrabSystem } from '../systems/grab';
import { damageDummy, renderBodies, resetToHome, syncBodies, updateDummies } from '../systems/bodies';
import { VfxSystem } from '../vfx/vfx';
import { ProceduralRig } from '../anim/proceduralRig';
import { Afterimages, GltfCharacter, type CharacterView } from '../anim/character';
import { HERO } from '../content/characters';
import { BlendState, OverlayState, selectState, type AnimParams, type Overlay } from '../anim/stateMachine';
import { Sfx } from '../audio/sfx';
import { loadSettings, saveSettings, type QualityTier, type Settings } from '../settings/settings';
import type { Entity } from '../core/ecs';

export interface GameOptions {
  forceWebGL: boolean;
  quality?: QualityTier;
  baseUrl: string;
  /** Skip the glTF hero (tests / low-end fallback). */
  proceduralCharacter?: boolean;
}

export interface GameEvents {
  powerActivated: PowerInstance;
  powerDenied: { def: PowerDef; reason: string };
  loadoutChanged: void;
  qualityChanged: QualityTier;
  toast: string;
}

const _renderPos = new THREE.Vector3();
const _v = new THREE.Vector3();
const _sunOffset = new THREE.Vector3();
const AFTERIMAGE_COLOR = new THREE.Color('#c56bff');

/** Frame-time samples kept for the debug graph and perf logs. */
export class FrameStats {
  readonly samples = new Float32Array(240);
  index = 0;
  fps = 0;
  private acc = 0;
  private frames = 0;
  push(ms: number): void {
    this.samples[this.index] = ms;
    this.index = (this.index + 1) % this.samples.length;
    this.acc += ms;
    this.frames++;
    if (this.acc >= 500) {
      this.fps = (this.frames * 1000) / this.acc;
      this.acc = 0;
      this.frames = 0;
    }
  }
}

export class Game {
  readonly events = new EventBus<GameEvents>();
  readonly clock = new FixedStepClock();
  readonly input = new ActionState();
  readonly world = new GameWorld();
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1200);
  readonly stats = new FrameStats();
  readonly loadout = new Loadout();
  readonly settings: Settings;
  readonly look: LookSettings;
  renderer!: THREE.WebGPURenderer;
  backend: Backend = 'webgl2';
  physics!: Physics;
  materials!: MaterialLibrary;
  level!: LevelBuilder;
  player!: Player;
  cam!: OverShoulderCamera;
  runtime!: PowerRuntime;
  vfx!: VfxSystem;
  projectiles!: ProjectileSystem;
  grab!: GrabSystem;
  /** Active character (procedural fallback until the glTF hero streams in). */
  rig!: CharacterView;
  characterSource: 'procedural' | 'gltf' = 'procedural';
  afterimages!: Afterimages;
  readonly sfx = new Sfx();
  keyboard!: KeyboardMouseDevice;
  gamepad!: GamepadDevice;
  sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private pipeline: THREE.RenderPipeline | null = null;
  tier: QualityTier = 'medium';
  tierConfig: TierConfig = TIERS.medium;
  autoTier = true;
  paused = false;
  /** UI-owned flag: menus open → gameplay input disabled. */
  uiCapture = false;
  private readonly blend = new BlendState();
  private readonly overlay = new OverlayState();
  private sinceLanded = 10;
  private landImpact = 0;
  private ghostTimer = 0;
  private lastTime = 0;
  private benchSamples: number[] = [];
  private benchDone = false;
  private spawned: Entity[] = [];
  private throwOverlay = 0;
  private hdriLoaded = false;
  /** Sandbox toggles. */
  readonly sandbox = { infiniteEnergy: false, slowMo: false, gravityScale: 1 };
  ready = false;
  lastRenderMs = 0;
  /** UI hook, called each frame after input is sampled. */
  onFrame: ((dt: number) => void) | null = null;

  constructor(private readonly opts: GameOptions) {
    this.settings = loadSettings();
    this.look = { sensitivity: 0.0022 * this.settings.sensitivity, invertY: this.settings.invertY };
  }

  async init(canvas: HTMLCanvasElement, onProgress: (p: number, label: string) => void): Promise<void> {
    onProgress(0.05, 'Starting renderer');
    const [{ renderer, backend }, physics, manifest] = await Promise.all([
      createRenderer(canvas, this.opts.forceWebGL),
      Physics.create(),
      fetch(`${this.opts.baseUrl}assets/manifest.json`)
        .then((r) => (r.ok ? (r.json() as Promise<AssetManifest>) : null))
        .catch(() => null),
    ]);
    this.renderer = renderer;
    this.backend = backend;
    this.physics = physics;
    onProgress(0.4, 'Building level');

    this.materials = new MaterialLibrary();
    if (manifest) this.materials.applyManifestMeta(manifest);
    this.scene.background = new THREE.Color('#a9c4dd');
    this.scene.fog = new THREE.Fog('#b8cde0', 160, 520);
    this.setupLights();

    this.level = new LevelBuilder(this.scene, physics, this.materials, this.world);
    this.level.buildStatic(TEST_BLOCK);
    this.level.spawnLevelProps(TEST_BLOCK);

    this.player = new Player(physics);
    this.player.spawn.set(...TEST_BLOCK.spawn.pos);
    this.player.spawnYaw = (TEST_BLOCK.spawn.yaw * Math.PI) / 180;
    this.player.teleport(this.player.spawn, this.player.spawnYaw);
    this.cam = new OverShoulderCamera(this.camera, physics);
    this.cam.snapBehind(this.player.spawnYaw);
    this.cam.baseFov = this.settings.fov;

    this.rig = new ProceduralRig(this.materials);
    this.scene.add(this.rig.root);
    this.afterimages = new Afterimages(this.scene, this.rig.root);
    this.vfx = new VfxSystem(this.scene);

    onProgress(0.6, 'Loading powers');
    this.setupPowers();

    this.keyboard = new KeyboardMouseDevice(this.input, canvas, this.look);
    this.gamepad = new GamepadDevice(this.input, this.look);

    // Quality: explicit (URL/settings) or auto-detected then refined by warmup benchmark.
    const forced = this.opts.quality ?? (this.settings.quality !== 'auto' ? this.settings.quality : undefined);
    this.autoTier = !forced;
    const nav = navigator as Navigator & { deviceMemory?: number };
    this.setQuality(
      forced ??
        detectTier({
          backend,
          deviceMemory: nav.deviceMemory,
          cores: navigator.hardwareConcurrency,
          touch: matchMedia('(pointer: coarse)').matches,
        }),
    );

    onProgress(0.8, 'Compiling shaders');
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    // Pre-compile pipelines so the first frames don't hitch.
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
    } catch (err) {
      console.warn('compileAsync failed', err);
    }
    onProgress(1, 'Ready');

    // Stream textures + HDRI after the game is playable (keeps initial download small).
    if (manifest) {
      void this.materials.streamTextures(manifest, this.opts.baseUrl);
      const hdri = manifest.hdris[TEST_BLOCK.hdri];
      if (hdri) void this.loadHdri(this.opts.baseUrl + hdri);
      const hero = manifest.characters?.[HERO.key];
      if (hero && !this.opts.proceduralCharacter) void this.loadCharacter(this.opts.baseUrl + hero.url);
    }
    this.ready = true;
  }

  private setupLights(): void {
    const s = TEST_BLOCK.sun;
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#6b6256', 1.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(s.color, s.intensity);
    _sunOffset.set(...s.dir).normalize().multiplyScalar(120);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -45;
    sc.right = 45;
    sc.top = 45;
    sc.bottom = -45;
    sc.near = 1;
    sc.far = 320;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
  }

  private async loadCharacter(url: string): Promise<void> {
    try {
      const c = await GltfCharacter.load(url, HERO, this.materials);
      c.root.position.copy(this.rig.root.position);
      c.root.rotation.copy(this.rig.root.rotation);
      this.scene.remove(this.rig.root);
      this.scene.add(c.root);
      this.rig = c;
      this.characterSource = 'gltf';
      this.afterimages.rebuild(c.root);
    } catch (err) {
      console.warn('character GLB failed; keeping procedural rig', err);
    }
  }

  private async loadHdri(url: string): Promise<void> {
    try {
      const tex = await new HDRLoader().loadAsync(url);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      this.scene.environment = tex;
      this.scene.background = tex;
      // The pure-sky HDRI contains the sun disc, so its diffuse IBL is very bright;
      // keep it low so the directional key light (and its shadows) reads clearly.
      this.scene.environmentIntensity = 0.3;
      this.scene.backgroundIntensity = 1.0;
      this.hemi.intensity = 0.25;
      this.hdriLoaded = true;
    } catch (err) {
      console.warn('HDRI failed to load; keeping hemisphere light', err);
    }
  }

  private setupPowers(): void {
    const saved = this.settings.loadout ?? DEFAULT_LOADOUT;
    saved.slots.forEach((id, i) => {
      const def = id ? POWERS.get(id) : undefined;
      if (def && def.kind === 'active') this.loadout.setSlot(i, def);
    });
    const mv = saved.movement ? POWERS.get(saved.movement) : undefined;
    this.loadout.setMovement(mv && mv.kind === 'movement' ? mv : null);

    const aim = { dir: new THREE.Vector3(0, 0, -1), point: new THREE.Vector3() };
    this.grab = new GrabSystem(this.physics, this.world, this.player, aim, () => this.cam.aimEntity);
    const svc: AbilityServices = {
      physics: this.physics,
      world: this.world,
      player: this.player,
      clock: this.clock,
      aim,
      handPosition: (out) => this.rig.handWorld(out),
      spawnProjectile: (inst, fx, origin, dir) => this.projectiles.spawn(inst, fx, origin, dir),
      grab: (inst, fx, rt) => this.grab.execute(inst, fx, rt),
      damage: (e, amount, stun) => damageDummy(this.world, e, amount, stun),
      input: { moveDir: (out) => this.player.moveDirection(this.input, out) },
    };
    this.runtime = new PowerRuntime(this.loadout, svc, {
      onFeedback: (fb, inst, at) => this.feedback(fb, inst, at),
      onActivate: (inst) => {
        if (inst.def.icon === 'strength' && !this.grab.holding) this.throwOverlay = 0.35;
        this.events.emit('powerActivated', inst);
      },
      onDenied: (def, reason) => {
        this.sfx.play('deny');
        this.events.emit('powerDenied', { def, reason });
      },
    });
    this.projectiles = new ProjectileSystem(this.scene, this.physics, this.player, {
      onImpact: (inst) => this.runtime.trigger(inst, 'impact'),
      onExpire: (inst) => this.runtime.end(inst),
      onTrail: (pos, color, radius) => this.vfx.trail(pos, color, radius),
    });
    this.aimRef = aim;
  }

  private aimRef!: { dir: THREE.Vector3; point: THREE.Vector3 };

  private feedback(fb: Feedback, _inst: PowerInstance, at: THREE.Vector3): void {
    const dist = at.distanceTo(this.player.pos);
    const falloff = Math.max(0, 1 - dist / 60);
    if (fb.shake) this.cam.addTrauma(fb.shake * (0.35 + 0.65 * falloff));
    if (fb.hitStop) this.clock.addHitStop(fb.hitStop);
    if (fb.fovKick) this.cam.kickFov(fb.fovKick);
    if (fb.vfx) {
      if (fb.vfx.id === 'dash_burst') _v.copy(this.player.override.vel).normalize();
      this.vfx.play(fb.vfx.id, at, fb.vfx.color, fb.vfx.scale, fb.vfx.id === 'dash_burst' ? _v : undefined);
    }
    if (fb.sfx) this.sfx.play(fb.sfx, dist);
  }

  // ---------------------------------------------------------------- settings
  setQuality(tier: QualityTier): void {
    this.tier = tier;
    const c = (this.tierConfig = TIERS[tier]);
    this.sun.castShadow = c.shadows;
    this.renderer.shadowMap.enabled = c.shadows;
    if (this.sun.shadow.mapSize.x !== c.shadowMapSize) {
      this.sun.shadow.mapSize.set(c.shadowMapSize, c.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.shadow.radius = c.shadowRadius;
    this.vfx.setBudget(c.particlesGlow, c.particlesDust);
    this.vfx.windStrength = c.windLines ? 1 : 0;
    this.materials.anisotropy = c.anisotropy;
    if (c.bloom && !this.pipeline) {
      const pipeline = new THREE.RenderPipeline(this.renderer);
      const scenePass = pass(this.scene, this.camera);
      const color = scenePass.getTextureNode('output');
      pipeline.outputNode = color.add(bloom(color, 0.55, 0.35, 0.85));
      this.pipeline = pipeline;
    } else if (!c.bloom && this.pipeline) {
      this.pipeline.dispose();
      this.pipeline = null;
    }
    this.resize();
    this.events.emit('qualityChanged', tier);
  }

  applySettings(): void {
    this.look.sensitivity = 0.0022 * this.settings.sensitivity;
    this.look.invertY = this.settings.invertY;
    this.cam.baseFov = this.settings.fov;
    saveSettings(this.settings);
  }

  saveLoadout(): void {
    this.settings.loadout = {
      slots: this.loadout.slots.map((s) => s?.id ?? null),
      movement: this.loadout.movement?.id ?? null,
    };
    saveSettings(this.settings);
    this.events.emit('loadoutChanged', undefined);
  }

  resize(): void {
    if (!this.renderer) return;
    const vv = window.visualViewport;
    const w = Math.round(vv?.width ?? window.innerWidth);
    const h = Math.round(vv?.height ?? window.innerHeight);
    const c = this.tierConfig;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, c.pixelRatio) * c.renderScale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- sandbox
  spawnInFront(archetype: string, count = 1): void {
    const yaw = this.player.viewYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    for (let i = 0; i < count; i++) {
      const pos = new THREE.Vector3(this.player.pos.x + fx * 5, this.player.pos.y + 1.5 + i * 1.1, this.player.pos.z + fz * 5);
      const e = this.level.spawnProp(archetype, pos, (yaw * 180) / Math.PI, false);
      if (e === -1) {
        this.events.emit('toast', 'Spawn limit reached');
        return;
      }
      this.spawned.push(e);
    }
  }

  spawnCrateStack(): void {
    const yaw = this.player.viewYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = -fz;
    const rz = fx;
    const baseY = this.player.pos.y - 0.9;
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4 - y; x++) {
        const off = (x - (3 - y) / 2) * 1.02;
        const pos = new THREE.Vector3(this.player.pos.x + fx * 7 + rx * off, baseY + 0.5 + y * 1.01, this.player.pos.z + fz * 7 + rz * off);
        const e = this.level.spawnProp('crate', pos, (yaw * 180) / Math.PI, false);
        if (e === -1) {
          this.events.emit('toast', 'Spawn limit reached');
          return;
        }
        this.spawned.push(e);
      }
    }
  }

  resetLevel(): void {
    this.grab.release();
    this.runtime.cancelAll();
    this.player.setMovementMode('ground', null);
    for (const e of this.spawned) this.destroyProp(e);
    this.spawned = [];
    this.world.entities.flush();
    for (const e of this.world.prop.entities) resetToHome(this.world, e);
    for (const d of this.world.dummy.data) {
      d.hp = d.maxHp;
      d.stun = 0;
      d.displaced = 0;
    }
    for (const v of this.world.visual.data) v.settled = false;
    this.player.teleport(this.player.spawn, this.player.spawnYaw);
    this.cam.snapBehind(this.player.spawnYaw);
    this.events.emit('toast', 'Level reset');
  }

  private destroyProp(e: Entity): void {
    const b = this.world.body.get(e);
    if (b) this.physics.removeBody(b.body);
    const v = this.world.visual.get(e);
    if (v) for (const p of v.parts) p.pool.release(p.slot);
    this.world.thrown.remove(e);
    if (this.world.held === e) this.world.held = -1;
    this.world.entities.destroy(e);
  }

  setSlowMo(on: boolean): void {
    this.sandbox.slowMo = on;
    this.clock.baseScale = on ? 0.3 : 1;
  }

  setGravityScale(s: number): void {
    this.sandbox.gravityScale = s;
    this.physics.setGravityScale(s);
    this.player.gravityScale = s;
  }

  setInfiniteEnergy(on: boolean): void {
    this.sandbox.infiniteEnergy = on;
    this.loadout.infiniteEnergy = on;
  }

  /** Scripted input for automated tests. */
  scriptButton(action: Parameters<ActionState['setButton']>[0], down: boolean): void {
    this.input.setButton(action, InputSource.Script, down);
  }

  // ---------------------------------------------------------------- frame
  start(): void {
    this.lastTime = performance.now();
    void this.renderer.setAnimationLoop((t: number) => this.frame(t));
  }

  private frame(now: number): void {
    const realDt = Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.stats.push(realDt * 1000);
    this.benchmark(realDt);
    this.input.now = now / 1000;

    // 1. input
    this.keyboard.enabled = !this.uiCapture && !this.paused;
    this.gamepad.enabled = this.keyboard.enabled;
    this.keyboard.update();
    this.gamepad.update(realDt);
    this.input.resolveMove();
    this.onFrame?.(realDt);
    if (!this.paused) this.cam.look(this.input.lookX, this.input.lookY);
    this.input.consumeLook();

    // 2. fixed-step simulation: abilities → player/physics → post-physics systems
    const steps = this.paused ? 0 : this.clock.advance(realDt);
    for (let i = 0; i < steps; i++) {
      this.runtime.fixedUpdate(FIXED_DT, this.input);
      this.player.fixedUpdate(FIXED_DT, this.input, this.loadout);
      this.projectiles.fixedUpdate(FIXED_DT);
      this.physics.step();
      syncBodies(this.world, TEST_BLOCK.killY);
      this.grab.fixedUpdate(FIXED_DT, this.runtime);
      updateDummies(this.world, FIXED_DT);
      this.loadout.tick(FIXED_DT);
      if (this.player.events.landed > 0) this.onLanded(this.player.events.landed);
      if (this.player.pos.y < TEST_BLOCK.killY) this.player.teleport(this.player.spawn, this.player.spawnYaw);
      this.input.consumeEdges();
    }
    this.world.entities.flush();
    const simDt = this.paused ? 0 : steps > 0 ? steps * FIXED_DT : 0;

    // 3. animation
    const alpha = this.clock.alpha;
    _renderPos.lerpVectors(this.player.prevPos, this.player.pos, alpha);
    this.animate(realDt * (this.paused ? 0 : this.clock.timeScale), simDt);

    // 4. camera
    this.cam.update(realDt, this.player, _renderPos);
    this.aimRef.dir.copy(this.cam.aimDir);
    this.aimRef.point.copy(this.cam.aimPoint);

    // 5. render
    renderBodies(this.world, alpha);
    this.level.instances.flush();
    this.projectiles.render(alpha);
    this.vfx.update(simDt, realDt, this.camera.position, this.player.velocity);
    this.afterimages.update(simDt);
    this.followShadow(_renderPos);
    const t0 = performance.now();
    if (this.pipeline) this.pipeline.render();
    else this.renderer.render(this.scene, this.camera);
    this.lastRenderMs = performance.now() - t0;
    this.lastDrawCalls = this.renderer.info.render.drawCalls;
    this.lastTriangles = this.renderer.info.render.triangles;
  }

  private onLanded(speed: number): void {
    this.sinceLanded = 0;
    this.landImpact = speed;
    if (speed > 12) {
      this.cam.addTrauma(Math.min(0.5, (speed - 12) * 0.025));
      _v.copy(this.player.pos).setY(this.player.pos.y - 0.85);
      this.vfx.play('dust', _v, undefined, Math.min(2, speed / 14));
    }
  }

  private animate(dt: number, simDt: number): void {
    const p = this.player;
    const v = p.velocity;
    this.sinceLanded += dt;
    const params: AnimParams = {
      speed: Math.hypot(v.x, v.z),
      verticalSpeed: v.y,
      grounded: p.grounded,
      flying: p.mode === 'flight',
      dashing: p.override.active && p.hasStatus('afterimage'),
      slamming: p.hasStatus('slamming'),
      sinceLanded: this.sinceLanded,
      landImpact: this.landImpact,
      airTime: p.airTime,
    };
    if (params.flying) params.speed = v.length();
    this.blend.update(selectState(params), dt);
    let overlay: Overlay = 'none';
    const charging = this.runtime.charging.some((c) => c !== null);
    this.throwOverlay = Math.max(0, this.throwOverlay - dt);
    if (charging) overlay = 'charge';
    else if (this.grab.holding) overlay = 'hold';
    else if (this.throwOverlay > 0) overlay = 'throw';
    else if (p.aimFacing > 0.3) overlay = 'punch';
    this.overlay.update(overlay, dt);
    this.rig.root.position.copy(_renderPos);
    const yaw = p.prevYaw + (p.yaw - p.prevYaw) * this.clock.alpha;
    this.rig.root.rotation.set(0, yaw, 0);
    this.rig.apply(this.blend.weights, this.blend.time, this.blend.current, this.overlay.current, this.overlay.weight, this.overlay.time, params.speed, this.cam.pitch, dt);
    this.rig.root.updateMatrixWorld(true);

    // Charge orb on the hand.
    const ch = this.runtime.charging.find((c) => c !== null);
    this.rig.handWorld(_v);
    this.vfx.setCharge(ch ? ch.charge : -1, _v, dt);

    // Afterimages while the status is active.
    if (p.hasStatus('afterimage')) {
      this.ghostTimer -= simDt;
      if (this.ghostTimer <= 0) {
        this.afterimages.spawn(AFTERIMAGE_COLOR);
        this.ghostTimer = 0.035;
      }
    }
  }

  private followShadow(center: THREE.Vector3): void {
    if (!this.sun.castShadow) return;
    // Snap to shadow texels to avoid shimmering as the player moves.
    const texel = 90 / this.tierConfig.shadowMapSize;
    const x = Math.round(center.x / texel) * texel;
    const z = Math.round(center.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + _sunOffset.x, _sunOffset.y, z + _sunOffset.z);
  }

  private benchmark(dt: number): void {
    if (this.benchDone || !this.ready) return;
    // Ignore the first second (shader warmup / texture streaming), sample the next 3 s.
    if (this.clock.realTime < 1) return;
    this.benchSamples.push(dt * 1000);
    if (this.clock.realTime < 4) return;
    this.benchDone = true;
    const p75 = percentile(this.benchSamples, 75);
    if (this.autoTier) {
      const next = adjustTierForBenchmark(this.tier, p75);
      if (next !== this.tier) {
        this.setQuality(next);
        this.events.emit('toast', `Quality auto-set to ${next}`);
      }
    }
  }

  get hdriReady(): boolean {
    return this.hdriLoaded;
  }

  /** Captured right after render (renderer.info resets at the start of each frame). */
  lastDrawCalls = 0;
  lastTriangles = 0;

  get drawCalls(): number {
    return this.lastDrawCalls;
  }

  get triangles(): number {
    return this.lastTriangles;
  }
}
