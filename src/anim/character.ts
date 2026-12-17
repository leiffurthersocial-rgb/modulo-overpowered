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
  /**
   * Two-hand grip (carrying a prop overhead). The target is in root-local space:
   * centre of the object's underside `y` up and `z` forward, hands `halfWidth` apart.
   */
  setGrip(active: boolean, y: number, z: number, halfWidth: number): void;
  /** Flight cruise pose: both arms reach along the body's up axis (ahead of you when flying flat), 0..1. */
  setReach(weight: number): void;
}

const _S = new THREE.Vector3();
const _E = new THREE.Vector3();
const _H = new THREE.Vector3();
const _T = new THREE.Vector3();
const _P = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _out = new THREE.Vector3();
const _dq = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _lq = new THREE.Quaternion();

/** Rotates `bone` so its world-space direction `from` turns into `to` (blended by `w`). */
function aimBone(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, w: number): void {
  if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
  _dq.setFromUnitVectors(from.normalize(), to.normalize());
  bone.getWorldQuaternion(_wq);
  _wq.premultiply(_dq);
  if (bone.parent) bone.parent.getWorldQuaternion(_pq);
  else _pq.identity();
  _lq.copy(_pq).invert().multiply(_wq);
  bone.quaternion.slerp(_lq, w);
  bone.updateMatrixWorld(true);
}

interface Arm {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  hand: THREE.Object3D;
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
  private readonly preparedClips = new Set<THREE.AnimationClip>();
  private readonly overlays = new Map<Overlay, Slot>();
  private readonly hand: THREE.Object3D;
  private readonly arms: Arm[] = [];
  private gripW = 0;
  private gripActive = false;
  private reachTarget = 0;
  private reachW = 0;
  private readonly grip = new THREE.Vector3();
  private gripHalf = 0.2;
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
    this.preparedClips.clear();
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
    for (const side of def.armBones ?? []) {
      const upper = model.getObjectByName(side[0]);
      const lower = model.getObjectByName(side[1]);
      const hand = model.getObjectByName(side[2]);
      if (upper && lower && hand) this.arms.push({ upper, lower, hand });
    }
  }

  setGrip(active: boolean, y: number, z: number, halfWidth: number): void {
    this.gripActive = active;
    this.grip.set(0, y, -z);
    this.gripHalf = halfWidth;
  }

  setReach(weight: number): void {
    this.reachTarget = weight;
  }

  /** Arms straight out along the root's up axis, fists slightly together and forward. */
  private solveReach(dt: number): void {
    this.reachW += (this.reachTarget - this.reachW) * Math.min(1, dt * 8);
    if (this.reachW < 0.01 || this.gripW > 0.5 || this.arms.length !== 2) return;
    const root = this.root;
    root.updateMatrixWorld(true);
    this.arms[0]!.upper.getWorldPosition(_a);
    this.arms[1]!.upper.getWorldPosition(_b);
    const outward = _out.copy(_a).sub(_b);
    if (outward.lengthSq() < 1e-6) return;
    outward.normalize();
    _T.set(0, 1, 0).applyQuaternion(root.getWorldQuaternion(_wq)); // body up
    root.getWorldDirection(_P).negate(); // body forward (root +Z points backwards for this rig)
    for (let i = 0; i < 2; i++) {
      const arm = this.arms[i]!;
      const sign = i === 0 ? 1 : -1;
      // Lead arm (right) fully extended; the other a little lower, like a classic flying pose.
      _H.copy(_T).addScaledVector(_P, i === 0 ? 0.12 : 0.35).addScaledVector(outward, -sign * 0.12);
      arm.upper.getWorldPosition(_S);
      arm.lower.getWorldPosition(_E);
      aimBone(arm.upper, _E.sub(_S), _H, this.reachW);
      arm.lower.getWorldPosition(_E);
      arm.hand.getWorldPosition(_b);
      _H.copy(_T).addScaledVector(_P, i === 0 ? 0.12 : 0.35).addScaledVector(outward, -sign * 0.12);
      aimBone(arm.lower, _b.sub(_E), _H, this.reachW);
    }
  }

  /** Analytic two-bone IK: both hands to the underside corners of the carried prop. */
  private solveGrip(dt: number): void {
    this.gripW += ((this.gripActive ? 1 : 0) - this.gripW) * Math.min(1, dt * 10);
    if (this.gripW < 0.01 || this.arms.length !== 2) return;
    const root = this.root;
    root.updateMatrixWorld(true);
    // Outward = from the right shoulder to the left one (per arm sign below).
    this.arms[0]!.upper.getWorldPosition(_a);
    this.arms[1]!.upper.getWorldPosition(_b);
    const outward = _out.copy(_a).sub(_b);
    outward.y = 0;
    if (outward.lengthSq() < 1e-6) return;
    outward.normalize();
    for (let i = 0; i < 2; i++) {
      const arm = this.arms[i]!;
      const sign = i === 0 ? 1 : -1;
      arm.upper.getWorldPosition(_S);
      arm.lower.getWorldPosition(_E);
      arm.hand.getWorldPosition(_H);
      const la = _E.distanceTo(_S);
      const lb = _H.distanceTo(_E);
      _T.copy(this.grip);
      root.localToWorld(_T);
      _T.addScaledVector(outward, sign * this.gripHalf);
      // Reach: clamp the target onto the arm's sphere.
      _a.copy(_T).sub(_S);
      const dist = Math.min(Math.max(_a.length(), Math.abs(la - lb) + 1e-3), la + lb - 1e-3);
      _a.normalize();
      // Elbow position: law of cosines, bent towards the pole (outward and slightly back).
      const x = (la * la - lb * lb + dist * dist) / (2 * dist);
      const h = Math.sqrt(Math.max(0, la * la - x * x));
      _P.copy(outward).multiplyScalar(sign);
      root.getWorldDirection(_b); // root +Z (backwards for this rig)
      _P.addScaledVector(_b, 0.35);
      _P.addScaledVector(_a, -_P.dot(_a)).normalize();
      _b.copy(_S).addScaledVector(_a, x).addScaledVector(_P, h); // desired elbow
      aimBone(arm.upper, _E.sub(_S), _b.sub(_S), this.gripW);
      arm.lower.getWorldPosition(_E);
      arm.hand.getWorldPosition(_H);
      _T.copy(_S).addScaledVector(_a, dist);
      aimBone(arm.lower, _H.sub(_E), _T.sub(_E), this.gripW);
    }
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
    // The mixer caches one action per clip: two states bound to the same clip would share
    // (and fight over) one weight, leaving the bind pose. Give each binding its own copy.
    if (this.preparedClips.has(clip)) clip = clip.clone();
    this.preparedClips.add(clip);
    const a = this.mixer.clipAction(clip);
    if (b.once) {
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
    }
    a.setEffectiveTimeScale(b.pose !== undefined ? 0 : (b.rate ?? 1));
    a.setEffectiveWeight(0);
    a.play();
    if (b.pose !== undefined) a.time = b.pose * clip.duration;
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
    this.solveGrip(dt);
    this.solveReach(dt);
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
      g.mat.opacity = Math.max(0, g.life) * 0.3;
      if (g.life <= 0) g.root.visible = false;
    }
  }
}

export type { ProceduralRig };
