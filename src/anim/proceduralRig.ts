import * as THREE from 'three/webgpu';
import { ActionState, LOCO_STATES, type LocoState, type Overlay } from './stateMachine';
import type { MaterialLibrary } from '../render/materials';
import type { CharacterView } from './character';

/**
 * Fallback character: a blocky humanoid built from primitives, animated by
 * procedural poses blended with the same weights a glTF AnimationMixer would use.
 * Replaced by the Quaternius character when its GLB is present (see characterLoader).
 */
const J = {
  pelvis: 0,
  spine: 1,
  head: 2,
  shoulderL: 3,
  elbowL: 4,
  shoulderR: 5,
  elbowR: 6,
  hipL: 7,
  kneeL: 8,
  hipR: 9,
  kneeR: 10,
} as const;
const JOINTS = 11;
/** Extra channels after joints: rootY, rootPitch, rootRoll. */
const ROOT = JOINTS * 3;
const CH = ROOT + 3;

type Pose = Float32Array;
const tmpPose = new Float32Array(CH);
const accum = new Float32Array(CH);
const overlayPose = new Float32Array(CH);

function set(p: Pose, j: number, x: number, y = 0, z = 0): void {
  p[j * 3] = x;
  p[j * 3 + 1] = y;
  p[j * 3 + 2] = z;
}

/** Writes the pose for `state` into `p`. `t` = state time, `ph` = stride phase. */
function poseFor(state: LocoState, t: number, ph: number, p: Pose): void {
  p.fill(0);
  const s = Math.sin(ph);
  const c = Math.cos(ph);
  switch (state) {
    case 'idle': {
      const b = Math.sin(t * 2.2);
      set(p, J.spine, 0.03 * b);
      set(p, J.shoulderL, 0.05, 0, -0.12);
      set(p, J.shoulderR, 0.05, 0, 0.12);
      set(p, J.elbowL, 0.25);
      set(p, J.elbowR, 0.25);
      set(p, J.hipL, 0.04, 0, -0.04);
      set(p, J.hipR, 0.04, 0, 0.04);
      p[ROOT] = 0.008 * b;
      break;
    }
    case 'walk':
      set(p, J.spine, -0.06, 0.08 * s);
      set(p, J.shoulderL, -0.45 * s, 0, -0.08);
      set(p, J.shoulderR, 0.45 * s, 0, 0.08);
      set(p, J.elbowL, 0.3 + 0.2 * Math.max(0, -s));
      set(p, J.elbowR, 0.3 + 0.2 * Math.max(0, s));
      set(p, J.hipL, 0.55 * s);
      set(p, J.hipR, -0.55 * s);
      set(p, J.kneeL, -0.9 * Math.max(0, -c));
      set(p, J.kneeR, -0.9 * Math.max(0, c));
      p[ROOT] = -0.02 + 0.035 * Math.abs(c);
      break;
    case 'run':
      set(p, J.spine, -0.28, 0.14 * s);
      set(p, J.head, 0.15);
      set(p, J.shoulderL, -1.0 * s, 0, -0.1);
      set(p, J.shoulderR, 1.0 * s, 0, 0.1);
      set(p, J.elbowL, 1.3);
      set(p, J.elbowR, 1.3);
      set(p, J.hipL, 0.95 * s + 0.15);
      set(p, J.hipR, -0.95 * s + 0.15);
      set(p, J.kneeL, -0.2 - 1.4 * Math.max(0, -c));
      set(p, J.kneeR, -0.2 - 1.4 * Math.max(0, c));
      p[ROOT] = -0.05 + 0.08 * Math.abs(c);
      break;
    case 'jump':
      set(p, J.spine, -0.12);
      set(p, J.shoulderL, 0.9, 0, -0.5);
      set(p, J.shoulderR, 2.4, 0, 0.3);
      set(p, J.elbowL, 0.6);
      set(p, J.elbowR, 0.4);
      set(p, J.hipL, 1.1);
      set(p, J.kneeL, -1.5);
      set(p, J.hipR, -0.15);
      set(p, J.kneeR, -0.3);
      break;
    case 'fall': {
      const f = Math.sin(t * 9) * 0.08;
      set(p, J.spine, 0.1);
      set(p, J.shoulderL, 0.3 + f, 0, -1.3);
      set(p, J.shoulderR, 0.3 - f, 0, 1.3);
      set(p, J.elbowL, 0.4);
      set(p, J.elbowR, 0.4);
      set(p, J.hipL, 0.5 + f);
      set(p, J.kneeL, -0.8);
      set(p, J.hipR, 0.2 - f);
      set(p, J.kneeR, -0.4);
      break;
    }
    case 'land':
      set(p, J.spine, -0.5);
      set(p, J.head, 0.3);
      set(p, J.shoulderL, 0.6, 0, -0.5);
      set(p, J.shoulderR, 0.6, 0, 0.5);
      set(p, J.elbowL, 0.9);
      set(p, J.elbowR, 0.9);
      set(p, J.hipL, 1.2, 0, -0.15);
      set(p, J.hipR, 1.2, 0, 0.15);
      set(p, J.kneeL, -1.9);
      set(p, J.kneeR, -1.9);
      p[ROOT] = -0.38;
      break;
    case 'fly_hover': {
      const b = Math.sin(t * 2);
      set(p, J.spine, 0.05);
      set(p, J.shoulderL, 0.15, 0, -0.45 - 0.05 * b);
      set(p, J.shoulderR, 0.15, 0, 0.45 + 0.05 * b);
      set(p, J.elbowL, 0.35);
      set(p, J.elbowR, 0.35);
      set(p, J.hipL, 0.25 + 0.05 * b);
      set(p, J.kneeL, -0.5);
      set(p, J.hipR, 0.05 - 0.05 * b);
      set(p, J.kneeR, -0.25);
      p[ROOT] = 0.06 * b;
      break;
    }
    case 'fly_forward': {
      const f = Math.sin(t * 6) * 0.04;
      set(p, J.head, -0.9);
      set(p, J.shoulderR, 2.95, 0, 0.05);
      set(p, J.elbowR, 0.05);
      set(p, J.shoulderL, -0.3, 0, -0.15);
      set(p, J.elbowL, 0.2);
      set(p, J.hipL, -0.05 + f);
      set(p, J.kneeL, -0.15);
      set(p, J.hipR, 0.0 - f);
      set(p, J.kneeR, -0.35);
      p[ROOT + 1] = -1.25;
      break;
    }
    case 'dash':
      set(p, J.spine, -0.55);
      set(p, J.head, 0.4);
      set(p, J.shoulderL, -1.1, 0, -0.2);
      set(p, J.shoulderR, -1.1, 0, 0.2);
      set(p, J.elbowL, 0.3);
      set(p, J.elbowR, 0.3);
      set(p, J.hipL, 0.9);
      set(p, J.kneeL, -1.3);
      set(p, J.hipR, -0.5);
      set(p, J.kneeR, -0.4);
      p[ROOT + 1] = -0.25;
      break;
    case 'slam':
      set(p, J.spine, -0.35);
      set(p, J.shoulderL, 2.7, 0, -0.25);
      set(p, J.shoulderR, 2.7, 0, 0.25);
      set(p, J.elbowL, 0.5);
      set(p, J.elbowR, 0.5);
      set(p, J.hipL, 1.3);
      set(p, J.kneeL, -2.0);
      set(p, J.hipR, 1.3);
      set(p, J.kneeR, -2.0);
      break;
    case 'slide':
      set(p, J.spine, -0.7);
      set(p, J.shoulderL, -0.8, 0, -0.5);
      set(p, J.shoulderR, 0.6, 0, 0.4);
      set(p, J.hipL, 1.5);
      set(p, J.hipR, 1.1);
      set(p, J.kneeR, -1.6);
      break;
  }
}

function overlayFor(o: Overlay, t: number, aimPitch: number, p: Pose): void {
  p.fill(0);
  switch (o) {
    case 'charge':
      set(p, J.spine, 0, -0.35);
      set(p, J.shoulderR, 1.55 + aimPitch, 0, 0.0);
      set(p, J.elbowR, 0.05);
      set(p, J.shoulderL, 0.9, 0, -0.2);
      set(p, J.elbowL, 1.4);
      break;
    case 'hold':
      set(p, J.spine, 0.1);
      set(p, J.shoulderL, 2.9, 0, -0.25);
      set(p, J.shoulderR, 2.9, 0, 0.25);
      set(p, J.elbowL, 0.3);
      set(p, J.elbowR, 0.3);
      break;
    case 'throw': {
      const k = Math.min(1, t / 0.15);
      set(p, J.spine, -0.3 * k, -0.4 * k);
      set(p, J.shoulderL, 2.9 - 1.6 * k, 0, -0.25);
      set(p, J.shoulderR, 2.9 - 1.4 * k, 0, 0.25);
      break;
    }
    case 'punch': {
      const k = Math.min(1, t / 0.08);
      set(p, J.spine, 0, -0.45 * k);
      set(p, J.shoulderR, 1.6 * k, 0, 0);
      set(p, J.elbowR, 1.2 * (1 - k));
      set(p, J.shoulderL, 0.6, 0, -0.3);
      set(p, J.elbowL, 1.6);
      break;
    }
    case 'none':
      break;
  }
}

const UPPER = [J.spine, J.shoulderL, J.elbowL, J.shoulderR, J.elbowR];

export class ProceduralRig implements CharacterView {
  readonly root = new THREE.Group();
  /** Procedural rig has no action clips; the state still advances so callers can read it. */
  readonly action = new ActionState();
  /** Pitches/rolls the whole body (flight pose) around the capsule center. */
  private readonly body = new THREE.Group();
  readonly joints: THREE.Object3D[] = [];
  private readonly hand = new THREE.Object3D();
  readonly meshes: THREE.Mesh[] = [];
  private phase = 0;
  private readonly stateTimes = new Float32Array(LOCO_STATES.length);

  constructor(materials: MaterialLibrary) {
    const suit = materials.get('player');
    const accent = materials.get('playerAccent');
    const skin = materials.get('playerSkin');
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      this.meshes.push(m);
      return m;
    };
    const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      parent.add(o);
      this.joints.push(o);
      return o;
    };
    this.root.add(this.body);
    const pelvis = joint(this.body, 0, 0.02, 0);
    add(pelvis, box(0.36, 0.2, 0.22), suit, 0, 0, 0);
    add(pelvis, box(0.38, 0.07, 0.24), accent, 0, 0.08, 0);
    const spine = joint(pelvis, 0, 0.1, 0);
    add(spine, box(0.46, 0.5, 0.26), suit, 0, 0.27, 0);
    add(spine, box(0.16, 0.16, 0.04), accent, 0, 0.36, -0.13);
    const head = joint(spine, 0, 0.56, 0);
    add(head, new THREE.SphereGeometry(0.135, 14, 10), skin, 0, 0.15, 0);
    add(head, box(0.2, 0.07, 0.05), suit, 0, 0.17, -0.11);
    const shoulderL = joint(spine, -0.3, 0.48, 0);
    add(shoulderL, cap(0.065, 0.22), suit, 0, -0.15, 0);
    const elbowL = joint(shoulderL, 0, -0.31, 0);
    add(elbowL, cap(0.055, 0.2), suit, 0, -0.13, 0);
    add(elbowL, new THREE.SphereGeometry(0.065, 8, 6), skin, 0, -0.29, 0);
    const shoulderR = joint(spine, 0.3, 0.48, 0);
    add(shoulderR, cap(0.065, 0.22), suit, 0, -0.15, 0);
    const elbowR = joint(shoulderR, 0, -0.31, 0);
    add(elbowR, cap(0.055, 0.2), suit, 0, -0.13, 0);
    add(elbowR, new THREE.SphereGeometry(0.065, 8, 6), skin, 0, -0.29, 0);
    elbowR.add(this.hand);
    this.hand.position.set(0, -0.32, 0);
    const hipL = joint(pelvis, -0.11, -0.06, 0);
    add(hipL, cap(0.08, 0.28), suit, 0, -0.22, 0);
    const kneeL = joint(hipL, 0, -0.44, 0);
    add(kneeL, cap(0.07, 0.28), suit, 0, -0.21, 0);
    add(kneeL, box(0.12, 0.08, 0.24), accent, 0, -0.42, -0.05);
    const hipR = joint(pelvis, 0.11, -0.06, 0);
    add(hipR, cap(0.08, 0.28), suit, 0, -0.22, 0);
    const kneeR = joint(hipR, 0, -0.44, 0);
    add(kneeR, cap(0.07, 0.28), suit, 0, -0.21, 0);
    add(kneeR, box(0.12, 0.08, 0.24), accent, 0, -0.42, -0.05);
  }

  setReach(): void {}

  setGrip(): void {
    // The capsule rig has no arm chain to solve.
  }

  playAction(name: string, duration = 0.4): void {
    this.action.play(name, duration);
  }

  handWorld(out: THREE.Vector3): THREE.Vector3 {
    return this.hand.getWorldPosition(out);
  }

  /**
   * Blends all weighted states + upper-body overlay into joint rotations.
   * `speed` advances the stride phase so feet roughly match ground speed.
   */
  apply(weights: Float32Array, stateTime: number, current: LocoState, overlay: Overlay, overlayWeight: number, overlayTime: number, speed: number, aimPitch: number, dt: number): void {
    this.action.update(dt);
    this.phase += dt * (speed < 9 ? 1.6 + speed * 0.75 : 2.2 + speed * 0.55);
    accum.fill(0);
    for (let i = 0; i < LOCO_STATES.length; i++) {
      const w = weights[i]!;
      const st = LOCO_STATES[i]!;
      this.stateTimes[i] = st === current ? stateTime : this.stateTimes[i]! + dt;
      if (w <= 0) continue;
      poseFor(st, this.stateTimes[i]!, this.phase, tmpPose);
      for (let k = 0; k < CH; k++) accum[k]! += tmpPose[k]! * w;
    }
    if (overlayWeight > 0) {
      overlayFor(overlay, overlayTime, aimPitch, overlayPose);
      for (const j of UPPER) {
        for (let a = 0; a < 3; a++) {
          const k = j * 3 + a;
          accum[k] = accum[k]! + (overlayPose[k]! - accum[k]!) * overlayWeight;
        }
      }
    }
    for (let j = 0; j < JOINTS; j++) this.joints[j]!.rotation.set(accum[j * 3]!, accum[j * 3 + 1]!, accum[j * 3 + 2]!);
    this.body.position.y = accum[ROOT]!;
    this.body.rotation.set(accum[ROOT + 1]!, 0, accum[ROOT + 2]!);
  }
}
