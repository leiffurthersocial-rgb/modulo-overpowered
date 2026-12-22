import * as THREE from 'three/webgpu';
import { cameraPosition, clamp, densityFogFactor, dot, exponentialHeightFogFactor, float, fog, max, mix, normalView, positionViewDirection, positionWorld, pow, uniform, vec3 } from 'three/tsl';
import { PostFX } from '../render/post';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { FixedStepClock, FIXED_DT } from '../core/clock';
import { EventBus } from '../core/events';
import { ActionState, InputSource } from '../input/actions';
import { GamepadDevice, KeyboardMouseDevice, type LookSettings } from '../input/devices';
import { Physics } from '../physics/physics';
import { createRenderer, type Backend } from '../render/renderer';
import { MaterialLibrary, type AssetManifest } from '../render/materials';
import { ModelLibrary } from '../render/models';
import { loadTrialRecords, saveTrialRecords, TimeTrial, TrialRings, type TrialEvents } from './timeTrial';
import { FrameLimiter } from '../core/frameLimiter';
import { QualityGovernor, RefreshRate, targetFps } from '../render/qualityGovernor';
import { TIERS, adjustTierForBenchmark, detectTier, percentile, type TierConfig } from '../render/quality';
import { GameWorld } from './world';
import { LevelBuilder } from './level';
import { Player, PLAYER_HEIGHT, PLAYER_RADIUS } from './player';
import { OverShoulderCamera } from './camera';
import { TEST_BLOCK } from '../content/levels/testBlock';
import { ELEMENT_LOOPS, type LoopId } from '../content/audio';
import { CATEGORIES, DEFAULT_LOADOUT, LIBRARY, powerColor, powerElement } from '../content/powers';
import { STATUS_DEFS } from '../content/statuses';
import { INTERACTIONS } from '../content/interactions';
import { Loadout, type DenyReason } from '../powers/loadout';
import type { CategoryDef } from '../powers/schema';
import { CombatSystem } from '../combat/combat';
import { ZoneSystem } from '../systems/zones';
import { EnemySystem } from '../systems/enemies';
import { PROP_ARCHETYPES } from '../content/props';
import { SCENARIOS } from '../content/scenarios';
import { Arena, type ArenaStatus } from './arena';
import { ENEMY_DEFS, type EnemyDef } from '../content/enemies';
import { GROUPS, type RayHit } from '../physics/physics';
import type { InteractionRule } from '../status/schema';
import { PowerRuntime, type PowerInstance } from '../powers/runtime';
import type { AbilityServices } from '../powers/primitives';
import type { Feedback, PowerDef } from '../powers/schema';
import { ProjectileSystem } from '../systems/projectiles';
import { GrabSystem } from '../systems/grab';
import { renderBodies, resetToHome, syncBodies, updateDummies } from '../systems/bodies';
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
  powerDenied: { def: PowerDef; reason: Exclude<DenyReason, null> };
  loadoutChanged: void;
  /** Primary category swapped (quick-swap, wheel or Powers screen). */
  categoryChanged: CategoryDef;
  /** Damage dealt to a world entity (Power Lab readout, hit markers). */
  damage: { entity: Entity; amount: number; element: string; at: THREE.Vector3 };
  /** An elemental interaction fired (HUD callout + Lab log). */
  interaction: { rule: InteractionRule; entity: Entity };
  /** Status applied / expired on an entity (Lab log). */
  status: { entity: Entity; text: string };
  /** Screen-space flash: strength 0..1, CSS color. */
  flash: { strength: number; color: string };
  playerHit: number;
  qualityChanged: QualityTier;
  toast: string;
  /** Arena mode state (phase, wave, score); emitted on every change. */
  arena: ArenaStatus;
  /** A timed movement line was completed. */
  /** Ring passed, with the gap to the best run. */
  trialRing: { delta: number | null };
  trialFinished: NonNullable<TrialEvents['finish']>;
}

const _renderPos = new THREE.Vector3();
const _v = new THREE.Vector3();
const _sunOffset = new THREE.Vector3();
const _g = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _fbAt = new THREE.Vector3();
/** Hit light colour per element: the category's primary colour. */
const ELEMENT_LIGHT = new Map<string, string>([...CATEGORIES.values()].map((c) => [c.element, c.palette.primary]));
const _trailN = new THREE.Vector3();
const _tint = new THREE.Color();
const _fbTo = new THREE.Vector3();
const _summonAt = new THREE.Vector3();
const _ray: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
/** Seconds between status ambience bursts per entity. */
const STATUS_FX_INTERVAL = 0.07;
/** Afterimage tint: the element color of the power that started the dash. */
const _c2 = new THREE.Color();
const _ghostColor = new THREE.Color('#c56bff');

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
  loadout!: Loadout;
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
  combat!: CombatSystem;
  zones!: ZoneSystem;
  enemies!: EnemySystem;
  arena!: Arena;
  /** Active character (procedural fallback until the glTF hero streams in). */
  rig!: CharacterView;
  characterSource: 'procedural' | 'gltf' = 'procedural';
  afterimages!: Afterimages;
  readonly sfx = new Sfx();
  keyboard!: KeyboardMouseDevice;
  gamepad!: GamepadDevice;
  sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  post!: PostFX;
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
  /** The warm-up quality check has run. */
  benchDone = false;
  private spawned: Entity[] = [];
  private lastSinceHurt = 0;
  private wallLean = 0;
  private flightPitch = 0;
  private flightRoll = 0;
  /** An air jump was used since leaving the ground: land on the feet, no roll. */
  private airJumped = false;
  private seenAirJumps = 0;
  private seenModeChanges = 0;
  private readonly torn: Entity[] = [];
  private wasBoosting = false;
  private seenWallJumps = 0;
  private seenMantles = 0;
  private hdriLoaded = false;
  /** Sandbox toggles. */
  readonly sandbox = { infiniteEnergy: false, noCooldowns: false, slowMo: false, gravityScale: 1 };
  /** Radial blur strength requested by feedback (post pipeline reads + decays it). */
  blurAmount = 0;
  /** Active world grade (ultimates). */
  private csm: CSMShadowNode | null = null;
  /** Adjusts resolution and quality level to the FPS goal. */
  readonly governor = new QualityGovernor();
  private readonly refresh = new RefreshRate();
  private readonly limiter = new FrameLimiter();
  readonly trial = new TimeTrial(TEST_BLOCK.routes, loadTrialRecords());
  private trialRings!: TrialRings;
  private seenSlides = 0;
  private trialKnockouts = 0;
  /** Last route started: what Retry goes back to. */
  lastTrial: string | null = null;
  /** Sun in-scatter strength in the fog (dimmed by ultimate grades). */
  private readonly fogGlow = uniform(1);
  /** Last hit-reaction time per entity (real seconds). */
  private readonly lastReact = new Map<number, number>();
  private readonly grade = { t: 0, dur: 0, fadeIn: 0.35, fadeOut: 1, dark: 0, desat: 0, tint: new THREE.Color(), active: false };
  private readonly gradeBase = { sun: 0, env: 1, sky: 1, hemi: 0, fog: new THREE.Color() };
  /** Broken spawned/summoned props, destroyed after the fixed steps. */
  private readonly pendingDestroy: Entity[] = [];
  /** Seconds the wheel action has been held (UI: tap = Powers screen, hold = wheel). */
  wheelHeld = 0;
  ready = false;
  lastRenderMs = 0;
  /** Merged static city meshes. */
  cityMeshes: THREE.Mesh[] = [];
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

    const models = new ModelLibrary();
    if (manifest?.models) await models.load(manifest.models, this.opts.baseUrl, 6000);
    this.level = new LevelBuilder(this.scene, physics, this.materials, this.world, models);
    this.cityMeshes = this.level.buildStatic(TEST_BLOCK);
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
    this.post = new PostFX(this.renderer, this.scene, this.camera, this.vfx.soft);
    this.trialRings = new TrialRings(this.scene, this.trial);
    this.vfx.groundAt = (x, y, z) => (physics.raycast(x, y + 0.5, z, 0, -1, 0, 30, GROUPS.queryStatic, _ray) ? _ray.y : y - 30);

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
      this.sfx.setSamples(this.opts.baseUrl, manifest.audio);
      const hero = manifest.characters?.[HERO.key];
      if (hero && !this.opts.proceduralCharacter) void this.loadCharacter(this.opts.baseUrl + hero.url);
    }
    this.ready = true;
  }

  private setupLights(): void {
    const s = TEST_BLOCK.sun;
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#3d4350', 1.0);
    this.scene.add(this.hemi);
    const atm = TEST_BLOCK.atmosphere;
    const fogExp = new THREE.FogExp2(atm.fogColor, atm.fogDensity);
    this.scene.fog = fogExp;
    // Atmosphere (TSL fog node, both backends): distance haze + a ground-hugging height fog
    // that settles in the streets, tinted toward the sun colour when looking into the light
    // (cheap in-scattering). scene.fog stays as the colour holder the grade code animates.
    const sunDir = new THREE.Vector3(...s.dir).normalize();
    const fogCol = uniform(fogExp.color);
    // Scaled by the ultimate grade so the haze toward the sun darkens with everything else.
    const glow = vec3(...new THREE.Color(s.color).multiplyScalar(1.35).toArray()).mul(this.fogGlow);
    const viewDir = positionWorld.sub(cameraPosition).normalize();
    const scatter = pow(max(dot(viewDir, vec3(sunDir.x, sunDir.y, sunDir.z)), 0), 5).mul(0.7);
    const dist = densityFogFactor(float(atm.fogDensity)) as unknown as THREE.Node<'float'>;
    const height = exponentialHeightFogFactor(float(atm.heightFogDensity), float(atm.heightFogTop)) as unknown as THREE.Node<'float'>;
    const f = float(1).sub(float(1).sub(dist).mul(float(1).sub(height)));
    this.scene.fogNode = fog(mix(fogCol, glow, scatter), f);
    this.renderer.toneMappingExposure = atm.exposure;
    _sunOffset.set(...s.dir).normalize().multiplyScalar(120);
    this.makeSun(false);
  }

  /**
   * (Re)creates the key light. CSM is wired into a light's shader once (three caches the
   * light's shadow node and the lights cache key ignores it), so turning cascades on or off
   * swaps in a fresh light: its new id rebuilds the lighting for every material.
   */
  private makeSun(csm: boolean): void {
    const s = TEST_BLOCK.sun;
    const old = this.sun as THREE.DirectionalLight | undefined;
    const sun = new THREE.DirectionalLight(s.color, old ? old.intensity : s.intensity);
    sun.castShadow = old ? old.castShadow : true;
    const sc = sun.shadow.camera;
    const ext = this.tierConfig?.shadowExtent ?? 45;
    sc.left = -ext;
    sc.right = ext;
    sc.top = ext;
    sc.bottom = -ext;
    sc.near = 1;
    sc.far = 320;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    if (this.tierConfig) {
      sun.shadow.mapSize.set(this.tierConfig.shadowMapSize, this.tierConfig.shadowMapSize);
      sun.shadow.radius = this.tierConfig.shadowRadius;
    }
    if (old) {
      sun.position.copy(old.position);
      sun.target.position.copy(old.target.position);
      this.scene.remove(old, old.target);
      old.shadow.map?.dispose();
      old.dispose();
    }
    if (this.csm) {
      // CSMShadowNode.dispose forgets the shadow map of each cascade.
      const parts = this.csm as unknown as { _shadowNodes?: { dispose(): void }[] };
      for (const n of parts._shadowNodes ?? []) n.dispose();
      this.csm.dispose();
    }
    this.csm = null;
    if (csm) {
      this.csm = new CSMShadowNode(sun, { cascades: 3, maxFar: 260, mode: 'practical', lightMargin: 140 });
      this.csm.fade = true;
      sun.shadow.shadowNode = this.csm;
    }
    this.sun = sun;
    this.scene.add(sun, sun.target);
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
      const loader = new HDRLoader();
      loader.setDataType(THREE.FloatType);
      const tex = await loader.loadAsync(url);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      // Clamp the sun hotspot so the diffuse IBL stays soft: the directional key light
      // provides the sun (and its shadows); the sky provides fill and reflections.
      const atm = TEST_BLOCK.atmosphere;
      const data = tex.image.data as Float32Array;
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
        if (l > atm.skyClamp) {
          const k = atm.skyClamp / l;
          data[i]! *= k;
          data[i + 1]! *= k;
          data[i + 2]! *= k;
        }
      }
      tex.needsUpdate = true;
      this.scene.environment = tex;
      this.scene.background = tex;
      const rot = (TEST_BLOCK.hdriRotation * Math.PI) / 180;
      this.scene.backgroundRotation.set(0, rot, 0);
      this.scene.environmentRotation.set(0, rot, 0);
      this.scene.environmentIntensity = atm.envIntensity;
      this.scene.backgroundIntensity = atm.skyIntensity;
      // Keep a little cool sky fill on top of the IBL: shadowed sides pick up blue against
      // the warm golden-hour sun, the classic warm-key / cool-fill read.
      this.hemi.color.set('#9fc2ff');
      this.hemi.groundColor.set('#3d4350');
      this.hemi.intensity = 0.28;
      this.hdriLoaded = true;
    } catch (err) {
      console.warn('HDRI failed to load; keeping hemisphere light', err);
    }
  }

  private setupPowers(): void {
    this.loadout = new Loadout(LIBRARY, this.settings.loadout ?? DEFAULT_LOADOUT);
    this.tintHero(this.loadout.primary);
    // Everything the player hurts fills the ultimate meter.
    this.events.on('damage', ({ amount }) => this.loadout.addUltimateCharge(amount));
    // Per-element hit reaction particles, throttled per target so zone ticks don't spray.
    this.events.on('damage', ({ entity, amount, element, at }) => {
      const now = this.clock.realTime;
      if (now - (this.lastReact.get(entity) ?? -1) < 0.12 && amount < 15) return;
      if (this.lastReact.size > 256) this.lastReact.clear();
      this.lastReact.set(entity, now);
      _fbAt.set(at.x, at.y + 0.3, at.z);
      const k = Math.min(1, amount / 30);
      this.vfx.hitReact(element, _fbAt, k);
      // The ground and the target pick up the element colour for a beat.
      const lc = ELEMENT_LIGHT.get(element);
      if (lc && amount >= 6) this.vfx.light(_fbAt, lc, 8 + 18 * k, 4, 0.14);
    });
    const aim = { dir: new THREE.Vector3(0, 0, -1), point: new THREE.Vector3() };
    this.grab = new GrabSystem(this.physics, this.world, this.player, aim, () => this.cam.aimEntity, () => this.loadout.passive, (a, at) => this.tearOut(a, at));
    this.combat = new CombatSystem(this.world, this.physics, this.player, STATUS_DEFS, INTERACTIONS, () => this.loadout.passive, {
      onDamage: (entity, amount, element, at) => this.events.emit('damage', { entity, amount, element, at }),
      onInteraction: (rule, entity, at) => {
        const v = rule.effects.vfx;
        if (v?.id === 'steam') this.vfx.steam(at, v.radius, v.duration);
        else if (v) this.vfx.play(v.id as never, at, undefined, v.radius / 2);
        // Every combo payoff lands with a beat: hit-stop and shake scaled by the rule's impact.
        const k = rule.effects.impact;
        if (k > 0) {
          this.cam.addTrauma(0.35 * k * this.settings.cameraShake);
          this.clock.addHitStop(0.07 * k);
        }
        if (v?.id === 'shatter') this.soundAt('shatter', at);
        else if (v?.id === 'steam') this.soundAt('steam', at);
        else if (k >= 0.5) this.soundAt('impact_heavy', at);
        this.events.emit('interaction', { rule, entity });
      },
      onStatus: (entity, ev) => {
        if (ev.type === 'applied') this.events.emit('status', { entity, text: `+${ev.status}` });
        else if (ev.type === 'expired') this.events.emit('status', { entity, text: `-${ev.status}` });
        else if (ev.type === 'transformed') this.events.emit('status', { entity, text: `${ev.from} → ${ev.to}` });
      },
      onArc: (from, to) => this.vfx.beam(from, to, 'lightning', '#bfe6ff', 0.08),
      onBreak: (entity, at, debris) => {
        this.vfx.breakApart(at, debris);
        this.soundAt(debris === 'ice' ? 'shatter' : debris === 'metal' ? 'break_metal' : debris === 'concrete' ? 'break_stone' : 'break_wood', at);
        if (this.world.summon.has(entity) || this.spawned.includes(entity)) this.pendingDestroy.push(entity);
      },
      onExplode: (at, radius) => {
        this.vfx.explosion(at, radius);
        this.vfx.light(at, '#ff9a3c', 60, radius * 2.5, 0.5);
        this.vfx.decal('scorch', at, radius * 0.6, 10);
        const d = at.distanceTo(this.player.pos);
        this.cam.addTrauma(0.6 * Math.max(0.2, 1 - d / 40) * this.settings.cameraShake);
        this.clock.addHitStop(0.06);
        this.blurAmount = Math.max(this.blurAmount, 0.5);
        this.soundAt('explosion', at);
        this.gamepad.rumble(0.8, 0.6, 0.3);
      },
      onPlayerHit: (amount) => {
        this.cam.addTrauma(0.3 * this.settings.cameraShake);
        this.events.emit('playerHit', amount);
      },
    });
    this.zones = new ZoneSystem(this.physics, this.world, this.combat);
    this.zones.followPos = this.player.pos;
    this.zones.followVel = this.player.velocity;
    this.enemies = new EnemySystem(this.world, this.player, {
      onWindup: (_e, at, def, target) => {
        // Telegraph: a ring growing to the strike radius over the wind-up (on the marked
        // spot for bolts, so the player can see where to step out of).
        if (def.attack.kind === 'bolt') _fbAt.set(target.x, target.y - 0.85, target.z);
        else _fbAt.set(at.x, at.y - 0.85, at.z);
        this.vfx.ring(_fbAt, def.attack.radius, _tint.set(def.color).multiplyScalar(2.2), def.windup);
        this.soundAt('force_windup', at);
      },
      onAttack: (_e, at, def, hit, target) => {
        if (def.attack.kind === 'bolt') {
          _fbAt.set(at.x, at.y + 0.7, at.z);
          _fbTo.set(target.x, target.y - 0.85, target.z);
          this.vfx.beam(_fbAt, _fbTo, 'lightning', def.color, 0.08);
          this.vfx.play('spark_burst', _fbTo, def.color, 0.8);
          this.soundAt('lightning_impact', target);
        } else {
          _fbAt.set(at.x, at.y - 0.8, at.z);
          this.vfx.play('shockwave', _fbAt, def.color, def.attack.radius / 4);
          this.soundAt('impact_heavy', at);
        }
        if (hit) this.clock.addHitStop(0.05);
      },
      onDeath: (e, at, def) => {
        this.vfx.play('burst', at, def.color, 1.3);
        this.vfx.play('sparks', at, def.color, 1);
        this.vfx.light(at, def.color, 30, 8, 0.3);
        this.soundAt('shatter', at);
        this.clock.addHitStop(0.04);
        this.arena.onKill(def);
        this.pendingDestroy.push(e);
      },
      hitPlayer: (amount, origin, force, upward) => this.combat.hitPlayer(amount, origin, force, upward),
      hasLineOfSight: (from, to) => {
        // Chest to chest; static geometry only (props and dummies don't block a bolt).
        const dx = to.x - from.x;
        const dy = to.y + 0.6 - (from.y + 0.6);
        const dz = to.z - from.z;
        const len = Math.hypot(dx, dy, dz);
        if (len < 0.5) return true;
        return !this.physics.raycast(from.x, from.y + 0.6, from.z, dx / len, dy / len, dz / len, len - 0.5, GROUPS.queryStatic, _ray);
      },
    });
    this.arena = new Arena(
      this.player,
      (def, at) => this.spawnEnemy(def, at),
      () => this.enemies.alive,
      (s) => this.events.emit('arena', s),
    );

    const svc: AbilityServices = {
      physics: this.physics,
      world: this.world,
      player: this.player,
      clock: this.clock,
      combat: this.combat,
      aim,
      handPosition: (out) => this.rig.handWorld(out),
      groundTarget: (range, out) => this.groundTarget(range, out),
      spawnProjectile: (inst, fx, origin, dir) => this.projectiles.spawn(inst, fx, origin, dir),
      grab: (inst, fx, rt) => this.grab.execute(inst, fx, rt),
      spawnZone: (inst, fx, center) => this.zones.spawn(inst, fx, center, aim.dir),
      summon: (_inst, fx, at, yaw) => {
        // `at` is a ground point: stand the prop on it rather than burying half of it.
        const arch = PROP_ARCHETYPES.get(fx.archetype);
        const c = arch?.collider;
        const half = !c ? 0 : c.shape === 'ball' ? c.size[0]! : (c.size[1] ?? 0) / 2;
        _summonAt.set(at.x, at.y + half, at.z);
        const e = this.level.spawnProp(fx.archetype, _summonAt, (yaw * 180) / Math.PI, false);
        if (e !== -1) {
          this.world.summon.add(e, { ttl: fx.lifetime });
          if (c) this.liftOffSummon(at, yaw, c, half * 2);
        }
        return e;
      },
      beam: (from, to, style, color, width) => this.vfx.beam(from, to, style, color, width),
      input: { moveDir: (out) => this.player.moveDirection(this.input, out) },
    };
    this.runtime = new PowerRuntime(
      this.loadout,
      svc,
      {
        onFeedback: (fb, inst, at) => this.feedback(fb, inst, at),
        onActivate: (inst) => {
          _ghostColor.set(inst.color);
          // Default body language per cast style; a stage's feedback.anim (same step) overrides it.
          const a = inst.def.presentation.anim;
          if (a === 'throw' && !this.grab.holding) this.rig.playAction('throw');
          else if (a === 'push') this.rig.playAction('shove');
          else if (a === 'cast') this.rig.playAction('cast');
          else if (a === 'charge') this.rig.playAction('cast');
          this.events.emit('powerActivated', inst);
        },
        onDenied: (def, reason) => {
          this.sfx.play('deny');
          this.events.emit('powerDenied', { def, reason });
        },
      },
      (def) => ({ element: powerElement(def), color: powerColor(def) }),
    );
    this.projectiles = new ProjectileSystem(this.scene, this.physics, this.player, {
      onImpact: (inst) => this.runtime.trigger(inst, 'impact'),
      onExpire: (inst) => this.runtime.end(inst),
      onTrail: (pos, vel, color, radius, shape) => this.vfx.trail(pos, vel, color, radius, shape),
      seek: (pos, dir, out) => this.seekTarget(pos, dir, out),
    });
    this.aimRef = aim;
  }

  /** Nearest dummy or enemy within 26 m and ~55° of a homing projectile's heading. */
  private seekTarget(pos: THREE.Vector3, dir: THREE.Vector3, out: THREE.Vector3): boolean {
    let best = 26;
    let found = false;
    for (const e of this.world.dummy.entities) {
      const t = this.world.transform.get(e);
      if (!t) continue;
      const dx = t.pos.x - pos.x;
      const dy = t.pos.y - pos.y;
      const dz = t.pos.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d >= best || d < 0.01 || (dx * dir.x + dy * dir.y + dz * dir.z) / d < 0.57) continue;
      best = d;
      out.copy(t.pos);
      found = true;
    }
    return found;
  }

  private aimRef!: { dir: THREE.Vector3; point: THREE.Vector3 };

  /**
   * Ground point under the crosshair for aim-and-release powers: the aim ray's
   * hit, clamped to `range` horizontally (min 3 m), then dropped onto the ground.
   */
  private groundTarget(range: number, out: THREE.Vector3): THREE.Vector3 {
    const p = this.player.pos;
    const c = this.camera.position;
    const d = this.aimRef.dir;
    if (this.physics.raycast(c.x, c.y, c.z, d.x, d.y, d.z, range + 30, GROUPS.queryStatic, _ray)) out.set(_ray.x, _ray.y, _ray.z);
    else out.copy(c).addScaledVector(d, range);
    _g.set(out.x - p.x, 0, out.z - p.z);
    const h = _g.length();
    if (h < 1e-3) _g.set(-Math.sin(this.player.viewYaw), 0, -Math.cos(this.player.viewYaw));
    else _g.divideScalar(h);
    const dist = Math.min(range, Math.max(3, h));
    out.set(p.x + _g.x * dist, Math.max(out.y, p.y - 0.9) + 0.5, p.z + _g.z * dist);
    if (this.physics.raycast(out.x, out.y + 4, out.z, 0, -1, 0, 40, GROUPS.queryStatic, _ray)) out.y = _ray.y;
    else out.y = p.y - 0.9;
    return out;
  }

  private startGrade(g: NonNullable<Feedback['grade']>): void {
    const G = this.grade;
    if (!G.active) {
      const B = this.gradeBase;
      B.sun = this.sun.intensity;
      B.env = this.scene.environmentIntensity;
      B.sky = this.scene.backgroundIntensity;
      B.hemi = this.hemi.intensity;
      if (this.scene.fog) B.fog.copy(this.scene.fog.color);
    }
    G.active = true;
    G.t = 0;
    G.dur = g.duration;
    G.fadeIn = g.fadeIn;
    G.fadeOut = g.fadeOut;
    G.dark = g.dark;
    G.desat = g.desat;
    G.tint.set(g.tint);
  }

  /** Grade envelope: post tint plus a darker sun/sky/env, so it also reads on the low tier. */
  private updateGrade(dt: number): void {
    const G = this.grade;
    if (!G.active) return;
    G.t += dt;
    const w = G.t < G.fadeIn ? G.t / G.fadeIn : G.t < G.dur ? 1 : Math.max(0, 1 - (G.t - G.dur) / G.fadeOut);
    const B = this.gradeBase;
    const k = 1 - G.dark * w;
    this.sun.intensity = B.sun * k;
    this.fogGlow.value = k;
    this.scene.environmentIntensity = B.env * (1 - G.dark * 0.8 * w);
    this.scene.backgroundIntensity = B.sky * k;
    this.hemi.intensity = B.hemi * k;
    if (this.scene.fog) this.scene.fog.color.copy(B.fog).lerp(_c2.copy(G.tint).multiplyScalar(0.25), w * G.dark);
    this.post.gradeMix.value = w;
    this.post.gradeTint.value.copy(G.tint);
    this.post.gradeDesat.value = G.desat;
    if (G.t >= G.dur + G.fadeOut) {
      G.active = false;
      this.post.gradeMix.value = 0;
    }
  }

  private feedback(fb: Feedback, inst: PowerInstance, at: THREE.Vector3): void {
    const dist = at.distanceTo(this.player.pos);
    const falloff = Math.max(0, 1 - dist / 60);
    const grow = 1 + inst.charge * fb.chargeGrow;
    if (fb.shake) this.cam.addTrauma(fb.shake * grow * (0.35 + 0.65 * falloff) * this.settings.cameraShake);
    if (fb.hitStop) this.clock.addHitStop(fb.hitStop);
    if (fb.fovKick) this.cam.kickFov(fb.fovKick);
    if (fb.anim) this.rig.playAction(fb.anim, fb.animDuration);
    if (fb.vfx) {
      const id = fb.vfx.id;
      let dir: THREE.Vector3 | undefined;
      if (id === 'dash_burst' || id === 'static_trail') dir = _v.copy(this.player.override.vel).normalize();
      else if (id === 'flame_cone' || id === 'wind_gust' || id === 'wind_slash' || id === 'wind_dismantle' || id === 'force_wave' || id === 'fire_muzzle' || id === 'ice_muzzle' || id === 'muzzle') dir = _v.copy(this.aimRef.dir);
      this.vfx.play(id, at, fb.vfx.color ?? inst.color, fb.vfx.scale * grow, dir);
    }
    if (fb.decal) this.vfx.decal(fb.decal.id, this.runtime.atFor(fb.decal.at, inst, _fbAt), fb.decal.radius * grow, fb.decal.life);
    if (fb.light) {
      this.runtime.atFor(fb.light.at, inst, _fbAt);
      // Self-centred lights sit just above the feet: lighting the ground ring reads as the
      // effect's glow, while a light inside the body blew the hero out to white.
      if (fb.light.at === 'self') _fbAt.y = this.player.pos.y - PLAYER_HEIGHT / 2 + 0.25;
      this.vfx.light(_fbAt, inst.color, fb.light.intensity * grow, fb.light.radius * grow, fb.light.duration);
    }
    if (fb.flash) this.events.emit('flash', { strength: fb.flash * (0.4 + 0.6 * falloff), color: inst.color });
    if (fb.grade) this.startGrade(fb.grade);
    if (fb.blur && this.settings.motionBlur) this.blurAmount = Math.max(this.blurAmount, fb.blur);
    if (fb.rumble) this.gamepad.rumble(fb.rumble.strong, fb.rumble.weak, fb.rumble.duration);
    if (fb.sfx) this.sfx.play(fb.sfx, dist, this.panOf(at), CATEGORIES.get(inst.def.category)?.sfxBank);
  }

  private readonly camRight = new THREE.Vector3();

  /** Where a sound sits between the speakers: -1 left, 1 right of the camera. */
  private panOf(at: THREE.Vector3): number {
    const c = this.camera;
    this.camRight.setFromMatrixColumn(c.matrixWorld, 0);
    const dx = at.x - c.position.x;
    const dz = at.z - c.position.z;
    // Close to the camera direction means nothing; ease in over a few metres.
    return ((dx * this.camRight.x + dz * this.camRight.z) / Math.max(5, Math.hypot(dx, dz))) * 0.8;
  }

  private soundAt(id: string, at: THREE.Vector3): void {
    this.sfx.play(id, at.distanceTo(this.player.pos), this.panOf(at));
  }

  private strideLeft = 0;
  private ultWasReady = false;
  private readonly zoneLevel = new Map<LoopId, number>();

  /** Continuous sounds: footsteps, wind, sliding, beams, lingering areas, city and music. */
  private updateAudio(dt: number): void {
    const a = this.sfx;
    const p = this.player;
    const v = p.velocity;
    const still = this.paused;
    const speed = v.length();
    const flat = Math.hypot(v.x, v.z);
    // Slow motion sounds like it: the world goes dull while the UI stays crisp.
    a.setMuffle(still ? 0.75 : Math.max(0, Math.min(0.8, (1 - this.clock.timeScale) * 1.1)));
    a.loop('city', 1);
    a.loop('park', 1);
    a.loop('wind', still ? 0 : Math.min(1, Math.max(0, (speed - 10) / 26)), 0.8 + Math.min(0.7, speed / 60));
    a.loop('scrape', p.sliding && !still ? Math.min(1, flat / 12) : 0, 0.8 + flat / 40);

    const zl = this.zoneLevel;
    zl.clear();
    if (!still) {
      const held = this.runtime.held;
      if (held?.phase === 'channeling') for (const id of ELEMENT_LOOPS[powerElement(held.def)]?.beam ?? []) zl.set(id, 1);
      for (const z of this.zones.zones) {
        if (!z.active || !z.inst) continue;
        const id = ELEMENT_LOOPS[z.inst.element]?.zone;
        if (!id) continue;
        const edge = Math.max(0, z.center.distanceTo(p.pos) - z.current);
        zl.set(id, Math.max(zl.get(id) ?? 0, 0.7 / (1 + edge * 0.12)));
      }
      if (this.grab.holding && this.grab.carry === 'telekinesis') zl.set('hum', 0.8);
      if (p.mode === 'flight') zl.set('hum', Math.max(zl.get('hum') ?? 0, 0.35));
    }
    for (const id of ['fire', 'jet', 'water', 'frost', 'hum'] as const) a.loop(id, zl.get(id) ?? 0);

    // Footsteps by distance, so they always match the stride; wall runs step faster.
    const onFoot = (p.grounded || p.wall.mode === 'run' || p.wall.mode === 'climb') && !p.sliding && !p.override.active && p.mode !== 'flight';
    if (onFoot && speed > 1.2 && !still) {
      this.strideLeft -= speed * dt * this.clock.timeScale;
      if (this.strideLeft <= 0) {
        this.strideLeft = speed > 6 ? 2.7 : 1.5;
        a.play('step', speed > 6 ? 0 : 14, 0, undefined, p.wall.mode === 'none' ? 1 : 1.15);
      }
    } else this.strideLeft = 0.4;

    const ready = this.loadout.ultimateReady && this.loadout.ultimate !== null;
    if (ready && !this.ultWasReady) a.play('ult_ready');
    this.ultWasReady = ready;
    a.music(this.trial.active ? 'rush' : 'explore');
  }

  /** Quick-swap the primary category (Q / wheel / bumpers / swipe). */
  swapCategory(dir: 1 | -1): void {
    if (this.grab.holding) return;
    this.runtime.cancelHeld();
    const c = this.loadout.cycle(dir);
    this.onCategoryChanged(c);
  }

  /** Set the primary category directly (wheel, Powers screen). */
  setCategory(id: string): void {
    const c = CATEGORIES.get(id);
    if (!c || c.id === this.loadout.primary.id) return;
    // Swapping element sets down whatever is being carried rather than ignoring the swap.
    if (this.grab.holding) this.grab.release();
    this.runtime.cancelHeld();
    this.loadout.setPrimary(id);
    this.onCategoryChanged(c);
  }

  /** The hero wears the active element: joint bands and a faint rim light take its colour. */
  private readonly heroRim = uniform(new THREE.Color('#8a4fd6'));
  private heroRimApplied = false;
  private heroPhased = false;
  private tintHero(c: CategoryDef): void {
    const accent = this.materials.get('playerAccent');
    accent.color.set(c.palette.primary);
    accent.emissive.set(c.palette.primary);
    accent.emissiveIntensity = 0.45;
    (this.heroRim.value as THREE.Color).set(c.palette.primary);
    if (!this.heroRimApplied) {
      this.heroRimApplied = true;
      const body = this.materials.get('player');
      const fres = pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), float(3));
      body.emissiveNode = this.heroRim.mul(fres.mul(0.55));
      body.needsUpdate = true;
    }
  }

  private onCategoryChanged(c: CategoryDef): void {
    this.sfx.play('swap');
    this.tintHero(c);
    // Flight belongs to its category's power: swapping away lands you (gently: you keep your momentum).
    if (this.player.mode === 'flight') this.player.setMovementMode('ground', null);
    if (this.grab.holding) this.grab.release();
    this.player.speedMul = this.loadout.passive.moveSpeed ?? 1;
    this.saveLoadout();
    this.events.emit('categoryChanged', c);
  }

  // ---------------------------------------------------------------- settings
  /** `override` tweaks single settings on top of the tier (performance test). */
  setQuality(tier: QualityTier, override?: Partial<TierConfig>): void {
    this.governor.reset(tier, this.autoTier);
    this.applyTier(tier, override);
  }

  private applyTier(tier: QualityTier, override?: Partial<TierConfig>): void {
    this.tier = tier;
    const c = (this.tierConfig = override ? { ...TIERS[tier], ...override } : TIERS[tier]);
    this.sun.castShadow = c.shadows;
    this.renderer.shadowMap.enabled = c.shadows;
    // Cascaded shadows (high/ultra): the whole visible block casts shadows, not just the
    // follow frustum around the player. Cascades clone the light's shadow settings when
    // built, so a new map size also needs a fresh light.
    const wantCsm = c.csm && c.shadows;
    if (wantCsm !== !!this.csm || (wantCsm && this.sun.shadow.mapSize.x !== c.shadowMapSize)) this.makeSun(wantCsm);
    if (this.sun.shadow.mapSize.x !== c.shadowMapSize) {
      this.sun.shadow.mapSize.set(c.shadowMapSize, c.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.sun.shadow.radius = c.shadowRadius;
    this.vfx.setBudget(c.particlesGlow, c.particlesDust, c.vfxLights, c.vfxDensity);
    this.vfx.windStrength = c.windLines ? 1 : 0;
    this.materials.anisotropy = c.anisotropy;
    this.post.configure(c, { motionBlur: this.settings.motionBlur });
    const ext = c.shadowExtent;
    const sc = this.sun.shadow.camera;
    if (sc.right !== ext) {
      sc.left = -ext;
      sc.right = ext;
      sc.top = ext;
      sc.bottom = -ext;
      sc.updateProjectionMatrix();
    }
    this.resize();
    this.events.emit('qualityChanged', tier);
  }

  applySettings(): void {
    if (!this.settings.dynamicResolution && this.governor.scale !== 1) {
      this.governor.reset(this.tier, this.autoTier);
      this.resize();
    }
    this.post.configure(this.tierConfig, { motionBlur: this.settings.motionBlur });
    this.look.sensitivity = 0.0022 * this.settings.sensitivity;
    this.look.invertY = this.settings.invertY;
    this.cam.baseFov = this.settings.fov;
    this.sfx.setVolumes(this.settings.volume);
    saveSettings(this.settings);
  }

  /**
   * A prop summoned around the player would trap them inside its collider: stand them on
   * top instead with a small hop (aiming an ice spire at your feet becomes a launch pad).
   */
  private liftOffSummon(at: THREE.Vector3, yaw: number, c: { shape: string; size: number[] }, height: number): void {
    const p = this.player.pos;
    const dx = p.x - at.x;
    const dz = p.z - at.z;
    const feet = p.y - PLAYER_HEIGHT / 2;
    if (feet > at.y + height || p.y < at.y - PLAYER_HEIGHT) return;
    const m = PLAYER_RADIUS + 0.05;
    let inside: boolean;
    if (c.shape === 'box') {
      // Player offset in the prop's local frame (yaw about +Y).
      const cs = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const lx = dx * cs - dz * sn;
      const lz = dx * sn + dz * cs;
      inside = Math.abs(lx) < (c.size[0] ?? 0) / 2 + m && Math.abs(lz) < (c.size[2] ?? 0) / 2 + m;
    } else {
      inside = Math.hypot(dx, dz) < (c.size[0] ?? 0) + m;
    }
    if (!inside) return;
    // Don't lift into a ceiling (bridge, overhang): leave the player where they are instead.
    // (Cast from just above the new prop: the player is inside it.)
    const top = at.y + height + 0.05;
    if (this.physics.raycast(p.x, top, p.z, 0, 1, 0, PLAYER_HEIGHT + 0.1, GROUPS.queryStatic, _ray)) return;
    _summonAt.set(p.x, at.y + height + PLAYER_HEIGHT / 2 + 0.05, p.z);
    this.player.teleport(_summonAt, this.player.yaw);
    this.player.knock(0, 7, 0);
  }

  saveLoadout(): void {
    this.settings.loadout = this.loadout.toSaved();
    saveSettings(this.settings);
    this.events.emit('loadoutChanged', undefined);
  }

  resize(): void {
    if (!this.renderer) return;
    const vv = window.visualViewport;
    const w = Math.round(vv?.width ?? window.innerWidth);
    const h = Math.round(vv?.height ?? window.innerHeight);
    const c = this.tierConfig;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, c.pixelRatio) * c.renderScale * this.governor.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.csm?.camera) this.csm.updateFrustums();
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

  /**
   * Telekinesis with nothing in reach rips a slab out of the ground: crack decal, dust burst,
   * and the slab rises into the pull. Only the newest few slabs stay in the world.
   */
  private tearOut(archetype: string, at: THREE.Vector3): Entity | -1 {
    _fbAt.copy(at).setY(at.y + 0.3);
    const e = this.level.spawnProp(archetype, _fbAt, (this.player.viewYaw * 180) / Math.PI, false);
    if (e === -1) return -1;
    this.spawned.push(e);
    this.torn.push(e);
    if (this.torn.length > 6) {
      const old = this.torn.shift()!;
      if (old !== this.world.held) this.pendingDestroy.push(old);
    }
    _fbAt.copy(at).setY(at.y + 0.05);
    this.vfx.decal('crack', _fbAt, 1.6, 10);
    this.vfx.play('dust', _fbAt, '#c9c2b6', 1.1);
    this.vfx.breakApart(_fbAt, 'concrete');
    this.cam.addTrauma(0.18 * this.settings.cameraShake);
    this.sfx.play('impact_heavy', 0);
    return e;
  }

  /** Debug / Power Lab: an arena enemy `distance` m ahead (works outside the arena too). */
  spawnEnemyInFront(id: string, distance = 12): boolean {
    const def = ENEMY_DEFS.get(id);
    if (!def) return false;
    const yaw = this.player.viewYaw;
    // y is the standing height above the ground under that point (spawnEnemy raycasts down).
    const at = new THREE.Vector3(this.player.pos.x - Math.sin(yaw) * distance, 1, this.player.pos.z - Math.cos(yaw) * distance);
    return this.spawnEnemy(def, at);
  }

  /** Combo playground: spawns a scenario (src/content/scenarios.ts) in front of the player. */
  spawnScenario(id: string): boolean {
    const sc = SCENARIOS.find((s) => s.id === id);
    if (!sc) return false;
    const yaw = this.player.viewYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const feet = this.player.pos.y - 0.9;
    for (const it of sc.items) {
      const arch = PROP_ARCHETYPES.get(it.prop);
      if (!arch) continue;
      const [x, y, z] = it.at;
      const pos = new THREE.Vector3(this.player.pos.x + fx * z - fz * x, feet + y + arch.collider.size[1]! / 2 + 0.12, this.player.pos.z + fz * z + fx * x);
      const e = this.level.spawnProp(it.prop, pos, ((yaw * 180) / Math.PI + it.yaw) % 360, false);
      if (e === -1) {
        this.events.emit('toast', 'Spawn limit reached');
        return false;
      }
      this.spawned.push(e);
    }
    this.events.emit('toast', sc.hint);
    return true;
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

  /** Entities spawned by the Power Lab, in lane order (readout panel). */
  labTargets: Entity[] = [];

  /**
   * Power Lab: resets the level and lines up one target of each kind on the
   * south cross-street, with the player facing them. Dev/testing scene; the
   * readout lives in src/ui/powerLab.ts.
   */
  openLab(): void {
    this.resetLevel();
    const lane = ['dummy', 'dummy_wet', 'dummy_metal', 'dummy', 'crate', 'barrel_explosive', 'water_tank', 'barrel'];
    this.labTargets = [];
    const z = 66;
    lane.forEach((id, i) => {
      const x = (i - (lane.length - 1) / 2) * 3.4;
      const e = this.level.spawnProp(id, new THREE.Vector3(x, id.startsWith('dummy') ? 1.11 : 1.2, z), 0, false);
      if (e === -1) return;
      this.spawned.push(e);
      this.labTargets.push(e);
    });
    _v.set(0, 1.2, 80);
    this.player.teleport(_v, 0);
    this.cam.snapBehind(0);
    this.events.emit('toast', 'Power Lab');
  }

  /** Starts (or restarts) Arena mode: a clean level, then waves around the plaza. */
  startArena(): void {
    this.resetLevel(true);
    this.arena.start();
  }

  stopArena(): void {
    if (!this.arena.active) return;
    this.arena.stop();
    this.resetLevel(true);
  }

  private spawnEnemy(def: EnemyDef, at: THREE.Vector3): boolean {
    // Stand it on real ground: reject points inside or on top of buildings.
    if (!this.physics.raycast(at.x, 40, at.z, 0, -1, 0, 60, GROUPS.queryStatic, _ray) || _ray.ny < 0.7 || _ray.y > 2) return false;
    const half = at.y; // `at.y` is the archetype's standing height above ground
    at.y = _ray.y + half;
    if (this.physics.raycast(at.x, _ray.y + 0.2, at.z, 0, 1, 0, half * 2, GROUPS.queryStatic, _ray)) return false;
    const yaw = Math.atan2(-(this.player.pos.x - at.x), -(this.player.pos.z - at.z));
    const e = this.level.spawnProp(def.archetype, at, (yaw * 180) / Math.PI, false);
    if (e === -1) return false;
    this.spawned.push(e);
    const d = this.world.dummy.get(e);
    if (d) {
      d.hp = def.hp;
      d.maxHp = def.hp;
    }
    this.world.enemy.add(e, { def, state: 'chase', t: 0, cooldown: 1, aim: new THREE.Vector3(), dead: false });
    _fbAt.set(at.x, at.y - 1, at.z);
    this.vfx.ring(_fbAt, 2, _tint.set(def.color).multiplyScalar(2), 0.5);
    this.vfx.play('dust', _fbAt, '#9a948a', 0.8);
    return true;
  }

  resetLevel(quiet = false): void {
    this.trial.cancel();
    this.lastReact.clear();
    if (!quiet && this.arena.active) this.arena.stop();
    this.labTargets = [];
    this.grab.release();
    this.runtime.cancelAll();
    this.projectiles.clear();
    this.zones.clear();
    this.vfx.clear();
    this.player.setMovementMode('ground', null);
    for (const e of this.spawned) this.destroyProp(e);
    this.torn.length = 0;
    for (const e of [...this.world.summon.entities]) this.destroyProp(e);
    this.spawned = [];
    this.pendingDestroy.length = 0;
    this.world.entities.flush();
    for (const e of this.world.prop.entities) {
      this.combat.restore(e);
      resetToHome(this.world, e);
    }
    for (const e of this.world.status.entities) this.combat.restore(e);
    this.player.hp = this.player.maxHp;
    for (const d of this.world.dummy.data) {
      d.hp = d.maxHp;
      d.stun = 0;
      d.displaced = 0;
    }
    for (const v of this.world.visual.data) v.settled = false;
    this.player.teleport(this.player.spawn, this.player.spawnYaw);
    this.cam.snapBehind(this.player.spawnYaw);
    if (!quiet) this.events.emit('toast', 'Level reset');
  }

  private destroyProp(e: Entity): void {
    const b = this.world.body.get(e);
    if (b) this.physics.removeBody(b.body);
    const v = this.world.visual.get(e);
    if (v) for (const p of v.parts) p.pool.release(p.slot);
    this.world.thrown.remove(e);
    if (this.world.held === e) this.world.held = -1;
    const i = this.spawned.indexOf(e);
    if (i >= 0) this.spawned.splice(i, 1);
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

  setNoCooldowns(on: boolean): void {
    this.sandbox.noCooldowns = on;
    this.loadout.noCooldowns = on;
    if (on) this.loadout.clearCooldowns();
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

  /**
   * One frame. An exception here repeats every frame and leaves a frozen picture, so the first
   * one is kept for the performance report (iPads have no console to look at).
   */
  private frame(now: number): void {
    if (this.held) {
      this.lastTime = now;
      return;
    }
    this.refresh.tick(now);
    if (!this.limiter.ready(now, this.settings.fpsGoal)) return;
    try {
      this.runFrame(now);
      this.framesDone++;
    } catch (err) {
      this.frameErrors++;
      if (!this.frameError) this.frameError = err instanceof Error ? `${err.name}: ${err.message}\n${(err.stack ?? '').split('\n').slice(0, 6).join('\n')}` : String(err);
      throw err;
    }
  }

  /**
   * Draws the last frame once more, complete with shadow and post passes (performance test).
   * three.js renders those once per frame id, so each repeat needs a new one.
   */
  drawAgain(): void {
    (this.renderer as unknown as { _nodes: { nodeFrame: { update(): void } } })._nodes.nodeFrame.update();
    this.renderer.info.reset();
    if (!this.post.render()) this.renderer.render(this.scene, this.camera);
  }

  configFor(tier: QualityTier): TierConfig {
    return TIERS[tier];
  }

  private runFrame(now: number): void {
    const frameStart = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    const realDt = Math.min(0.1, Math.max(0, rawDt));
    this.lastTime = now;
    this.stats.push(realDt * 1000);
    // With a limit below 60 fps, long frames are intended: judge them against the limit.
    const budget = this.settings.fpsGoal > 0 ? Math.min(1, this.settings.fpsGoal / 60) : 1;
    this.benchmark(realDt * budget);
    // Only once the tier is settled; a tier forced by URL (tests, captures) keeps its resolution.
    if (this.benchDone && this.settings.dynamicResolution && !this.opts.quality && this.governor.update(rawDt, targetFps(this.settings.fpsGoal, this.refresh.hz))) {
      if (this.governor.tier !== this.tier) this.applyTier(this.governor.tier);
      else this.resize();
    }
    this.input.now = now / 1000;

    // 1. input
    this.keyboard.enabled = !this.uiCapture && !this.paused;
    this.gamepad.enabled = this.keyboard.enabled;
    this.keyboard.update();
    this.gamepad.update(realDt);
    this.input.resolveMove();
    this.onFrame?.(realDt);
    if (!this.paused || this.photo) this.cam.look(this.input.lookX, this.input.lookY);
    this.input.consumeLook();

    // 2. fixed-step simulation: abilities → player/physics → post-physics systems
    const steps = this.paused ? 0 : this.clock.advance(realDt);
    for (let i = 0; i < steps; i++) {
      if (this.input.wasPressed('swap_next')) this.swapCategory(1);
      if (this.input.wasPressed('swap_prev')) this.swapCategory(-1);
      this.runtime.fixedUpdate(FIXED_DT, this.input);
      this.player.speedMul = this.loadout.passive.moveSpeed ?? 1;
      this.player.fixedUpdate(FIXED_DT, this.input, this.loadout);
      this.projectiles.fixedUpdate(FIXED_DT);
      this.physics.step();
      syncBodies(this.world, TEST_BLOCK.killY);
      this.grab.fixedUpdate(FIXED_DT, this.runtime);
      this.combat.fixedUpdate(FIXED_DT);
      this.zones.fixedUpdate(FIXED_DT);
      updateDummies(this.world, FIXED_DT);
      this.enemies.aggressive = this.arena.status.phase !== 'over';
      this.enemies.fixedUpdate(FIXED_DT);
      this.arena.fixedUpdate(FIXED_DT);
      this.tickSummons(FIXED_DT);
      this.loadout.tick(FIXED_DT);
      if (!this.arena.active && this.labTargets.length === 0) this.updateTrial(FIXED_DT);
      if (this.player.events.landed > 0) this.onLanded(this.player.events.landed);
      if (this.player.pos.y < TEST_BLOCK.killY) {
        this.trial.cancel();
        this.player.teleport(this.player.spawn, this.player.spawnYaw);
      }
      this.input.consumeEdges();
    }
    while (this.pendingDestroy.length > 0) this.destroyProp(this.pendingDestroy.pop()!);
    this.world.entities.flush();
    const simDt = this.paused ? 0 : steps > 0 ? steps * FIXED_DT : 0;

    // 3. animation
    const alpha = this.clock.alpha;
    _renderPos.lerpVectors(this.player.prevPos, this.player.pos, alpha);
    // Animation follows slow-mo and nearly freezes during hit-stop so impacts read.
    this.animate(realDt * (this.paused ? 0 : this.clock.timeScale) * (this.clock.hitStop > 0 ? 0.1 : 1), simDt);

    // 4. camera
    this.cam.carrying = this.grab.holding;
    this.cam.update(realDt, this.player, _renderPos);
    this.aimRef.dir.copy(this.cam.aimDir);
    this.aimRef.point.copy(this.cam.aimPoint);

    // 5. render
    renderBodies(this.world, alpha, simDt, Math.min(0.09, this.clock.hitStop * 1.4), realDt);
    this.level.instances.flush();
    this.projectiles.render(alpha);
    this.zones.render(this.vfx, simDt);
    this.statusFx(simDt);
    this.updateAimPreview(realDt);
    this.vfx.update(simDt, realDt, this.camera, this.player.velocity);
    this.blurAmount = Math.max(0, this.blurAmount - realDt * 3);
    this.afterimages.update(simDt);
    this.followShadow(_renderPos);
    const t0 = performance.now();
    this.post.blur.value = this.blurAmount;
    this.updateGrade(realDt);
    this.updateAudio(realDt);
    if (!this.post.render()) this.renderer.render(this.scene, this.camera);
    this.lastRenderMs = performance.now() - t0;
    this.lastDrawCalls = this.renderer.info.render.drawCalls;
    this.lastTriangles = this.renderer.info.render.triangles;
    this.lastFrameMs = performance.now() - frameStart;
    if (this.afterRender) {
      const probe = this.afterRender;
      this.afterRender = null;
      probe();
    }
  }

  private tickSummons(dt: number): void {
    for (const e of this.world.summon.entities) {
      const s = this.world.summon.get(e)!;
      s.ttl -= dt;
      if (s.ttl <= 0 && !this.pendingDestroy.includes(e)) {
        const t = this.world.transform.get(e);
        if (t) this.vfx.breakApart(t.pos, 'ice');
        this.pendingDestroy.push(e);
      }
    }
  }

  /** Ambient particles on burning / shocked / frozen / wet entities (sim time, so hit-stop freezes them). */
  private statusFx(simDt: number): void {
    // Bubbles are drawn every frame (they are shapes, not particles), at the rendered position.
    for (const e of this.world.status.entities) {
      if (!this.world.status.get(e)!.set.has('bubbled')) continue;
      const t = this.world.transform.get(e);
      if (!t || this.world.breakable.get(e)?.broken) continue;
      const w = Math.sin(performance.now() * 0.005 + e) * 0.05;
      const r = this.world.dummy.has(e) ? 1.3 : 1.15;
      this.vfx.shapes.bubble.place(t.pos, 0, r * (1 + w), r * (1 - w), r * (1 + w));
    }
    if (simDt <= 0) return;
    for (const e of this.world.status.entities) {
      const sc = this.world.status.get(e)!;
      if (sc.set.size === 0 && !sc.tags.has('wet')) continue;
      sc.fxAcc -= simDt;
      if (sc.fxAcc > 0) continue;
      sc.fxAcc += STATUS_FX_INTERVAL;
      const t = this.world.transform.get(e);
      if (!t || this.world.breakable.get(e)?.broken) continue;
      for (const st of sc.set.values()) this.vfx.statusFx(st.id, t.pos, st.magnitude);
      if (sc.tags.has('wet') && !sc.set.has('wet') && this.world.dummy.has(e)) this.vfx.statusFx('wet', t.pos, 0.5);
    }
  }

  /** Ground / wall preview while an aim-and-release power is held. */
  private updateAimPreview(dt: number): void {
    const h = this.runtime.held;
    if (h && h.phase === 'aiming') this.vfx.setAim(h.def.aim.shape, h.targetPoint, h.def.aim.radius, h.targetYaw, h.color, dt);
    else this.vfx.setAim(null, _v, 0, 0, '#ffffff', dt);
  }

  private updateTrial(dt: number): void {
    const t = this.trial;
    if (this.player.knockouts !== this.trialKnockouts) {
      this.trialKnockouts = this.player.knockouts;
      t.cancel();
    }
    if (this.input.wasPressed('retry') && this.lastTrial) this.gotoTrial(this.lastTrial);
    t.fixedUpdate(dt, this.player.prevPos, this.player.pos);
    const ev = t.events;
    if (ev.start) {
      this.lastTrial = ev.start.id;
      this.sfx.play('trial_start');
    }
    if (ev.ring > 0) {
      _v.fromArray((t.active ?? ev.finish!.route).points[ev.ring]!);
      _v2.copy(this.player.velocity).setY(0).normalize();
      this.vfx.ring(_v, 4.2, _c2.set('#5ff0ff').multiplyScalar(2), 0.4, _v2);
      this.cam.kickFov(4);
      if (!ev.finish) this.sfx.play('trial_ring', 0, 0, undefined, 2 ** (Math.min(12, ev.ring * 2) / 12));
      this.events.emit('trialRing', { delta: ev.delta });
    }
    if (ev.finish) {
      saveTrialRecords(t.best);
      this.sfx.play('trial_finish');
      this.events.emit('trialFinished', ev.finish);
    }
  }

  /** Puts the player in a route's first ring, facing the second. */
  gotoTrial(id: string): void {
    const r = this.trial.routes.find((x) => x.id === id);
    if (!r) return;
    this.trial.cancel();
    const [a, b] = [r.points[0]!, r.points[1]!];
    const yaw = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
    _v.fromArray(a);
    this.player.teleport(_v, yaw);
    this.cam.snapBehind(yaw);
  }

  private onLanded(speed: number): void {
    this.sinceLanded = 0;
    this.landImpact = speed;
    this.cam.land(speed);
    // Hard landing at speed after a big fall: roll through it instead of stopping dead.
    const rolls = !this.airJumped;
    this.airJumped = false;
    if (rolls && speed > 15 && !this.player.sliding && Math.hypot(this.player.velocity.x, this.player.velocity.z) > 5 && !this.player.hasStatus('slamming')) this.rig.playAction('roll');
    if (speed > 4) this.sfx.play(speed > 11 ? 'land' : 'step');
    if (speed > 12) {
      this.cam.addTrauma(Math.min(0.5, (speed - 12) * 0.025) * this.settings.cameraShake);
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
      // Wall-running reads as running (the lean below sells the wall).
      grounded: p.grounded || p.wall.mode === 'run' || p.wall.mode === 'climb',
      flying: p.mode === 'flight',
      dashing: p.override.active && p.hasStatus('afterimage'),
      slamming: p.hasStatus('slamming'),
      sliding: p.sliding,
      sinceLanded: this.sinceLanded,
      landImpact: this.landImpact,
      airTime: p.airTime,
    };
    if (params.flying) params.speed = v.length();
    this.blend.update(selectState(params), dt);
    let overlay: Overlay = 'none';
    const held = this.runtime.held;
    const charging = held !== null && (held.phase === 'charging' || held.phase === 'aiming' || held.phase === 'channeling');
    if (held?.phase === 'channeling') overlay = 'channel';
    else if (held?.phase === 'aiming') overlay = 'aim';
    else if (charging) overlay = 'charge';
    else if (this.grab.holding) overlay = this.grab.carry === 'telekinesis' ? 'charge' : 'hold';
    else if (p.aimFacing > 0.3 && this.rig.action.weight < 0.5) overlay = 'punch';
    if (p.sinceHurt < this.lastSinceHurt) this.rig.playAction(p.hp < p.maxHp * 0.5 ? 'knockback' : 'hurt');
    this.lastSinceHurt = p.sinceHurt;
    this.overlay.update(overlay, dt);
    this.rig.root.position.copy(_renderPos);
    const yaw = p.prevYaw + (p.yaw - p.prevYaw) * this.clock.alpha;
    // Lean away from the wall while running on it, back a little while climbing.
    const leanTarget = p.wall.mode === 'run' ? p.wall.side * 0.42 : 0;
    this.wallLean += (leanTarget - this.wallLean) * Math.min(1, dt * 12);
    // Flight: the body follows the flight path (upright hover, horizontal cruise, head-first
    // dive) and banks into turns. Air jumps: a quick front flip around the hips.
    let pitchTarget = 0;
    let rollTarget = 0;
    if (p.mode === 'flight') {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const fwd = v.x * fx + v.z * fz;
      const lat = v.x * -fz + v.z * fx;
      const sp = v.length();
      if (sp > 2.5) {
        const elev = Math.atan2(v.y, Math.max(0, fwd) + 0.5);
        pitchTarget = Math.max(-2.5, -(Math.PI / 2 - elev) * Math.min(1, sp / 14) * 0.92);
      }
      rollTarget = Math.max(-0.6, Math.min(0.6, -lat / 22));
    }
    this.flightPitch += (pitchTarget - this.flightPitch) * Math.min(1, dt * 6);
    this.flightRoll += (rollTarget - this.flightRoll) * Math.min(1, dt * 5);
    if (p.airJumpCount !== this.seenAirJumps) {
      this.seenAirJumps = p.airJumpCount;
      this.airJumped = true;
      this.rig.playAction('leap');
      _fbAt.set(_renderPos.x, _renderPos.y - 0.9, _renderPos.z);
      this.vfx.play('impact_ripple', _fbAt, this.loadout.primary.palette.primary, 0.3);
      this.vfx.play('dust', _fbAt, '#cfc6b8', 0.4);
      this.sfx.play('air_jump');
    }
    if (p.modeChanges !== this.seenModeChanges) {
      this.seenModeChanges = p.modeChanges;
      _fbAt.set(_renderPos.x, _renderPos.y - 0.9, _renderPos.z);
      this.vfx.play(p.mode === 'flight' ? 'impact_ripple' : 'dust', _fbAt, this.loadout.primary.palette.primary, p.mode === 'flight' ? 0.8 : 0.6);
      this.cam.addTrauma(0.12 * this.settings.cameraShake);
      this.sfx.play(p.mode === 'flight' ? 'leap' : 'land', 0);
    }
    this.rig.root.rotation.set(this.flightPitch, yaw, this.wallLean + this.flightRoll, 'YXZ');
    // Flight: arms reach ahead when cruising or boosting; a wake follows you; boosting
    // punches a shock ring through the air.
    const flySpeed = p.mode === 'flight' ? v.length() : 0;
    this.rig.setReach(p.mode === 'flight' && !this.grab.holding && (p.boosting || Math.hypot(v.x, v.z) > 9) ? 1 : 0);
    const accent = this.loadout.primary.palette.primary;
    if (flySpeed > 8) this.vfx.trail(_renderPos, v, _tint.set(accent).multiplyScalar(1.6), 0.28 + Math.min(0.3, flySpeed * 0.008), 'force');
    // Real speed reads: a light zoom blur past 25 m/s, and skimming low kicks up a dust wake.
    if (flySpeed > 25 && this.settings.motionBlur) this.blurAmount = Math.max(this.blurAmount, Math.min(0.35, (flySpeed - 25) / 70));
    if (flySpeed > 16 && Math.random() < dt * 20) {
      const gy = this.vfx.groundAt(_renderPos.x, _renderPos.y, _renderPos.z);
      if (_renderPos.y - gy < 5) {
        _fbAt.set(_renderPos.x - v.x * 0.04, gy + 0.1, _renderPos.z - v.z * 0.04);
        this.vfx.play('dust', _fbAt, '#d8cfc2', 0.5);
      }
    }
    const boosting = p.mode === 'flight' && p.boosting;
    if (boosting && !this.wasBoosting) {
      _trailN.copy(v);
      if (_trailN.lengthSq() < 1) _trailN.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      _trailN.normalize();
      _fbAt.copy(_renderPos).addScaledVector(_trailN, -0.6);
      this.vfx.ring(_fbAt, 2.6, _tint.set(accent).multiplyScalar(2.4), 0.35, _trailN);
      this.vfx.play('dust', _fbAt, '#d8d2c8', 0.5);
      this.cam.kickFov(9);
      this.cam.addTrauma(0.12 * this.settings.cameraShake);
      this.sfx.play('boost');
    }
    this.wasBoosting = boosting;
    // Telekinesis: the held object sits in a psionic shimmer with motes drifting off it.
    if (this.grab.holding && this.grab.carry === 'telekinesis') {
      const ht = this.world.transform.get(this.world.held);
      if (ht) {
        _trailN.set(0, 0, 0);
        for (let i = 0; i < 2; i++) {
          _fbAt.set(ht.pos.x + (Math.random() - 0.5) * 1.6, ht.pos.y + (Math.random() - 0.5) * 1.0, ht.pos.z + (Math.random() - 0.5) * 1.6);
          this.vfx.trail(_fbAt, _trailN, _tint.set(accent).multiplyScalar(2.6), 0.5, 'force');
        }
      }
    }
    // Movement and dash powers carry their element's trail while active.
    for (const inst of this.runtime.instances) {
      const tr = inst.def.presentation.trail;
      if (!tr || inst.ended || inst.phase !== 'active') continue;
      this.vfx.trail(_renderPos, v, _tint.set(inst.color).multiplyScalar(1.8), tr.radius, tr.shape);
    }
    if (p.wall.mode === 'run' && Math.random() < dt * 14) {
      _fbAt.set(_renderPos.x - p.wall.nx * 0.4, _renderPos.y - 0.6, _renderPos.z - p.wall.nz * 0.4);
      this.vfx.play('dust', _fbAt, '#bfb6a8', 0.35);
    }
    if (p.wallJumps !== this.seenWallJumps) {
      this.seenWallJumps = p.wallJumps;
      _fbAt.set(_renderPos.x - p.wall.lastNx * 0.4, _renderPos.y - 0.3, _renderPos.z - p.wall.lastNz * 0.4);
      this.vfx.play('dust', _fbAt, '#bfb6a8', 0.8);
      this.sfx.play('wall_kick');
    }
    if (p.mantles !== this.seenMantles) {
      this.seenMantles = p.mantles;
      _fbAt.set(p.wall.ledgeX, p.wall.ledgeY + 0.05, p.wall.ledgeZ);
      this.vfx.play('dust', _fbAt, '#bfb6a8', 0.5);
      this.sfx.play('mantle');
    }
    if (p.sliding) {
      _fbAt.set(_renderPos.x, _renderPos.y - 0.85, _renderPos.z);
      if (Math.random() < dt * 26) this.vfx.play('dust', _fbAt, '#c9c4bb', 0.45);
    }
    if (p.slides !== this.seenSlides) {
      this.seenSlides = p.slides;
      this.cam.kickFov(5);
      this.sfx.play('slide_start');
    }
    this.trialRings.update(dt, !this.arena.active && this.labTargets.length === 0);
    const gi = this.grab.gripInfo;
    this.rig.setGrip(this.grab.holding, gi.y - PLAYER_HEIGHT / 2, gi.z, gi.halfWidth);
    this.rig.apply(this.blend.weights, this.blend.time, this.blend.current, this.overlay.current, this.overlay.weight, this.overlay.time, params.speed, this.cam.pitch, dt);
    this.rig.root.updateMatrixWorld(true);

    // Charge orb on the hand.
    this.rig.handWorld(_v);
    const chargeLevel = held !== null && held.phase === 'charging' ? held.charge : -1;
    const chargingNow = chargeLevel >= 0;
    this.vfx.setCharge(chargeLevel, _v, _renderPos, dt, held?.color, held?.element);
    // Idle element aura for the equipped category (quieter while moving fast, off while charging).
    const auraK = chargingNow || this.paused ? 0 : 1 - Math.min(0.6, params.speed / 20);
    this.vfx.aura(this.loadout.primary.vfxTheme, _renderPos, _v, dt * this.clock.timeScale, auraK);

    // Shadow Form: the hero turns to a translucent silhouette trailing smoke.
    const phased = p.hasStatus('phased');
    if (phased !== this.heroPhased) {
      this.heroPhased = phased;
      for (const key of ['player', 'playerAccent']) {
        const m = this.materials.get(key);
        m.transparent = phased;
        m.opacity = phased ? 0.28 : 1;
        m.depthWrite = !phased;
        m.needsUpdate = true;
      }
    }
    if (phased) {
      _v.set(0, 0.6, 0);
      this.vfx.trail(_renderPos, _v, _c2.set(this.loadout.primary.palette.primary), 0.55, 'force');
      this.vfx.aura('shadow', _renderPos, _v, dt, 2);
    }

    // Afterimages while the status is active.
    if (p.hasStatus('afterimage')) {
      this.ghostTimer -= simDt;
      if (this.ghostTimer <= 0) {
        this.afterimages.spawn(_ghostColor);
        this.ghostTimer = 0.035;
      }
    }
  }

  private followShadow(center: THREE.Vector3): void {
    if (!this.sun.castShadow) return;
    // Snap to shadow texels to avoid shimmering as the player moves.
    const texel = (2 * this.tierConfig.shadowExtent) / this.tierConfig.shadowMapSize;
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

  get propMeshes(): THREE.Mesh[] {
    return this.level.instances.meshes;
  }

  get hdriReady(): boolean {
    return this.hdriLoaded;
  }

  /** Captured right after render (renderer.info resets at the start of each frame). */
  lastDrawCalls = 0;
  /** Main-thread time of the last frame (simulation + render submission). */
  lastFrameMs = 0;
  lastTriangles = 0;
  /** Photo mode: the world stands still but the camera can look around. */
  photo = false;
  /** Neither simulate nor draw: the performance test draws by itself meanwhile. */
  held = false;
  /** One-shot hook after the next frame was submitted (photo mode). */
  afterRender: (() => void) | null = null;
  /** Frames that ran to the end, frames that threw, and the first exception. */
  framesDone = 0;
  frameErrors = 0;
  frameError = '';

  get drawCalls(): number {
    return this.lastDrawCalls;
  }

  get triangles(): number {
    return this.lastTriangles;
  }
}
