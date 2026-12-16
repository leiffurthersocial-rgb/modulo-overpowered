import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { ActionState, LOCO_STATES, type LocoState, type Overlay } from './stateMachine';
import type { ActionBinding, CharacterDef, ClipBinding } from '../content/characters';
import type { MaterialLibrary } from '../render/materials';
import type { ProceduralRig } from './proceduralRig';

/** What the game needs from a character, regardless of how it's animated. */
export interface CharacterView {
  readonly root: THREE.Object3D;
  apply(
    weights: Float32Array,
    stateTime: number,
    current: LocoState,
    overlay: Overlay,
    overlayWeight: number,
    overlayTime: number,
    speed: number,
    aimPitch: number,
    dt: number,
  ): void;
  handWorld(out: THREE.Vector3): THREE.Vector3;
  /** Full-body action layer (punches, leaps, slides, hit reactions). */
  readonly action: ActionState;
  /** Play a named action from the character's `actions` map; unknown names are ignored. */
  playAction(name: string, duration?: number): void;
}

interface ActionSlot {
  full: THREE.AnimationAction;
  upper: THREE.AnimationAction | null;
  binding: ActionBinding;
  /** Seconds of full weight by default (clip length / rate). */
  length: number;
}

/** Below this ground speed actions play full-body even when they allow upper-only. */
const MOVING_SPEED = 2;

interface Slot {
  action: THREE.AnimationAction;
  binding: ClipBinding;
}

/**
 * glTF character (Quaternius UAL mannequin) driven by an AnimationMixer.
 * Locomotion weights come straight from BlendState; overlays are upper-body
 * masked clips whose share of the upper body equals the overlay weight.
 */
export class GltfCharacter implements CharacterView {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly states = new Map<LocoState, Slot>();
  private readonly overlays = new Map<Overlay, Slot>();
  private readonly hand: THREE.Object3D;
  private prevState: LocoState | null = null;
  private prevOverlay: Overlay = 'none';
  readonly action = new ActionState();
  private readonly actions = new Map<string, ActionSlot>();
  private actionSerial = 0;
  private activeAction: ActionSlot | null = null;

  private constructor(model: THREE.Object3D, clips: THREE.AnimationClip[], def: CharacterDef) {
    this.model = model;
    // Capsule center is the root origin; the model's origin is at its feet.
    model.position.y = -0.9;
    model.rotation.y = def.yawOffset;
    this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    const byName = new Map(clips.map((c) => [c.name, c] as const));

    const upper = new Set<string>();
    for (const rootName of def.upperBodyRoots) model.getObjectByName(rootName)?.traverse((o) => upper.add(o.name));

    for (const st of LOCO_STATES) {
      const b = def.states[st];
      const clip = byName.get(b.clip);
      if (!clip) {
        console.warn(`character: missing clip ${b.clip} for ${st}`);
        continue;
      }
      this.states.set(st, { action: this.prepare(clip, b), binding: b });
    }
    for (const [ov, b] of Object.entries(def.overlays) as [Overlay, ClipBinding][]) {
      const src = byName.get(b.clip);
      if (!src) continue;
      // Mask to upper-body bones (track names are "<bone>.<property>").
      const clip = new THREE.AnimationClip(
        `${src.name}__upper`,
        src.duration,
        src.tracks.filter((t) => upper.has(t.name.split('.')[0]!)),
      );
      this.overlays.set(ov, { action: this.prepare(clip, b), binding: b });
    }
    for (const [name, b] of Object.entries(def.actions)) {
      const src = byName.get(b.clip);
      if (!src) {
        console.warn(`character: missing clip ${b.clip} for action ${name}`);
        continue;
      }
      const once = !b.loop;
      const full = this.prepare(src.clone(), { ...b, once });
      const upperAction = b.upperWhenMoving
        ? this.prepare(
            new THREE.AnimationClip(`${src.name}__act_upper`, src.duration, src.tracks.filter((t) => upper.has(t.name.split('.')[0]!))),
            { ...b, once },
          )
        : null;
      this.actions.set(name, { full, upper: upperAction, binding: b, length: b.duration ?? src.duration / (b.rate ?? 1) });
    }
    this.hand = model.getObjectByName(def.handBone) ?? model;
  }

  playAction(name: string, duration?: number): void {
    const slot = this.actions.get(name);
    if (!slot) return;
    const b = slot.binding;
    // Fade out a little before the clip ends so the clamped last pose never holds.
    const len = duration ?? slot.length - (b.loop ? 0 : (b.fadeOut ?? 0.15) * 0.5);
    this.action.play(name, Math.max(0.05, len), b.fadeIn, b.fadeOut);
  }

  private prepare(clip: THREE.AnimationClip, b: ClipBinding): THREE.AnimationAction {
    const a = this.mixer.clipAction(clip);
    if (b.once) {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    a.setEffectiveTimeScale(b.rate ?? 1);
    a.setEffectiveWeight(0);
    a.play();
    return a;
  }

  static async load(url: string, def: CharacterDef, materials: MaterialLibrary): Promise<GltfCharacter> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url);
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false; // skinned bounds don't follow animation
      const src = m.material as THREE.Material;
      const key = def.materials[src.name];
      if (key) m.material = materials.get(key);
    });
    return new GltfCharacter(gltf.scene, gltf.animations, def);
  }

  handWorld(out: THREE.Vector3): THREE.Vector3 {
    return this.hand.getWorldPosition(out);
  }

  apply(
    weights: Float32Array,
    _stateTime: number,
    current: LocoState,
    overlay: Overlay,
    overlayWeight: number,
    _overlayTime: number,
    speed: number,
    _aimPitch: number,
    dt: number,
  ): void {
    if (current !== this.prevState) {
      const slot = this.states.get(current);
      if (slot?.binding.once) slot.action.reset().play();
      this.prevState = current;
    }
    for (let i = 0; i < LOCO_STATES.length; i++) {
      const slot = this.states.get(LOCO_STATES[i]!);
      if (!slot) continue;
      slot.action.setEffectiveWeight(weights[i]!);
      if (slot.binding.speedRef) {
        slot.action.setEffectiveTimeScale(Math.min(1.8, Math.max(0.6, speed / slot.binding.speedRef)));
      }
    }
    if (overlay !== this.prevOverlay && overlay !== 'none') {
      const slot = this.overlays.get(overlay);
      if (slot?.binding.once) slot.action.reset().play();
    }
    this.prevOverlay = overlay;
    // Mixer averages weights per property: an overlay weight of w/(1-w) gives it a w share
    // of the upper body on top of locomotion weights that sum to 1.
    // Action layer: a fresh play() restarts its clips; weight follows ActionState.
    const act = this.action;
    act.update(dt);
    if (act.serial !== this.actionSerial) {
      this.actionSerial = act.serial;
      if (this.activeAction) {
        this.activeAction.full.setEffectiveWeight(0);
        this.activeAction.upper?.setEffectiveWeight(0);
      }
      this.activeAction = act.current ? (this.actions.get(act.current) ?? null) : null;
      if (this.activeAction) {
        this.activeAction.full.reset().play();
        this.activeAction.upper?.reset().play();
      }
    }
    let actW = 0;
    if (this.activeAction && act.current) {
      actW = Math.min(0.97, act.weight);
      const actShare = actW / (1 - actW);
      const upperOnly = this.activeAction.upper !== null && speed > MOVING_SPEED;
      this.activeAction.full.setEffectiveWeight(upperOnly ? 0 : actShare);
      this.activeAction.upper?.setEffectiveWeight(upperOnly ? actShare : 0);
    } else if (this.activeAction) {
      this.activeAction.full.setEffectiveWeight(0);
      this.activeAction.upper?.setEffectiveWeight(0);
      this.activeAction = null;
    }
    // Overlays yield to a playing action.
    const w = Math.min(0.97, overlayWeight * (1 - actW));
    const share = w / (1 - w);
    for (const [ov, slot] of this.overlays) slot.action.setEffectiveWeight(ov === overlay ? share : 0);
    this.mixer.update(dt);
  }
}

/** Afterimage ghosts: pooled snapshots of any character (skinned or procedural). */
export class Afterimages {
  private readonly ghosts: { root: THREE.Object3D; src: THREE.Object3D[]; dst: THREE.Object3D[]; mat: THREE.MeshBasicNodeMaterial; life: number }[] = [];
  private next = 0;

  constructor(
    private readonly scene: THREE.Scene,
    source: THREE.Object3D,
    count = 6,
  ) {
    this.rebuild(source, count);
  }

  rebuild(source: THREE.Object3D, count = 6): void {
    for (const g of this.ghosts) this.scene.remove(g.root);
    this.ghosts.length = 0;
    const srcNodes: THREE.Object3D[] = [];
    source.traverse((o) => srcNodes.push(o));
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicNodeMaterial({
        color: 0xc56bff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      mat.toneMapped = false;
      const root = cloneSkinned(source);
      const dst: THREE.Object3D[] = [];
      root.traverse((o) => {
        dst.push(o);
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.material = mat;
          m.castShadow = false;
          m.frustumCulled = false;
        }
      });
      root.visible = false;
      this.scene.add(root);
      this.ghosts.push({ root, src: srcNodes, dst, mat, life: 0 });
    }
  }

  spawn(color: THREE.Color): void {
    const g = this.ghosts[this.next];
    if (!g) return;
    this.next = (this.next + 1) % this.ghosts.length;
    // SkeletonUtils.clone keeps hierarchy order, so traversal lists line up.
    for (let i = 0; i < g.src.length; i++) {
      const s = g.src[i]!;
      const d = g.dst[i];
      if (!d) break;
      d.position.copy(s.position);
      d.quaternion.copy(s.quaternion);
      d.scale.copy(s.scale);
    }
    g.root.visible = true;
    g.root.updateMatrixWorld(true);
    g.mat.color.copy(color).multiplyScalar(1.5);
    g.life = 1;
  }

  update(dt: number): void {
    for (const g of this.ghosts) {
      if (g.life <= 0) continue;
      g.life -= dt * 3.2;
      g.mat.opacity = Math.max(0, g.life) * 0.5;
      if (g.life <= 0) g.root.visible = false;
    }
  }
}

export type { ProceduralRig };
