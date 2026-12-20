import type { EnemyDef } from '../content/enemies';
import * as THREE from 'three/webgpu';
import { ComponentStore, EntityRegistry, type Entity } from '../core/ecs';
import type { RigidBody, Collider } from '../physics/physics';
import type { InstancePool } from '../render/instancing';
import type { PropArchetype } from '../content/schema';
import type { PowerInstance } from '../powers/runtime';
import type { StatusSet } from '../status/statusMath';
import type { InteractionRule } from '../status/schema';

/** Interpolated transform: prev/cur are fixed-step states; render lerps by clock.alpha. */
export interface Transform {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  prevPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
}

export interface Body {
  body: RigidBody;
  collider: Collider;
  mass: number;
}

export interface VisualPart {
  pool: InstancePool;
  slot: number;
  local: THREE.Matrix4;
}

export interface Visual {
  parts: VisualPart[];
  /** Set once rendered while asleep, so sleeping props skip matrix uploads. */
  settled: boolean;
  /** A status tint is applied (reset to white once it ends). */
  tinted?: boolean;
}

export interface Prop {
  archetype: PropArchetype;
  homePos: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  fromLevel: boolean;
}

export interface Dummy {
  hp: number;
  maxHp: number;
  stun: number;
  flash: number;
  /** Element of the last hit: picks the flash colour and the tremble style. */
  flashEl: string;
  /** Seconds of element tremble left (lightning buzzes, kinetic rattles, frost shudders). */
  jolt: number;
  /** Seconds spent displaced from home (triggers auto-reset). */
  displaced: number;
}

/** Arena enemy brain (body, hp and statuses come from the dummy/status components). */
export interface Enemy {
  def: EnemyDef;
  state: 'chase' | 'windup' | 'recover';
  /** Seconds left in the current state. */
  t: number;
  cooldown: number;
  /** Bolt attacks: where the strike will land (set at wind-up start; owned per enemy). */
  aim: THREE.Vector3;
  /** Set once dead so the death is handled exactly once. */
  dead: boolean;
}

/** Status effects + material tags. Every prop has one (props can burn, freeze, get wet). */
export interface StatusComp {
  set: StatusSet;
  /** Material tags from the archetype (flammable, metal, wet, explosive…). */
  tags: ReadonlySet<string>;
  /** Physics currently locked by `immobilize` (frozen). */
  locked: boolean;
  /** Gravity scale currently applied to the body by statuses (weightless). */
  gravity: number;
  /** Seconds during which velocity spikes don't count as a shattering impact. */
  grace: number;
  prevSpeed: number;
  /** VFX cadence accumulator (embers, sparks, frost mist). */
  fxAcc: number;
  /** Pending detonation (burning explosive barrels). */
  detonation: NonNullable<InteractionRule['effects']['detonate']> | null;
  detonateIn: number;
}

export interface Breakable {
  hp: number;
  maxHp: number;
  broken: boolean;
}

/** Temporary props (ice walls): removed when ttl runs out. */
export interface Summon {
  ttl: number;
}

export interface Thrown {
  inst: PowerInstance;
  ttl: number;
  prevSpeed: number;
}

export function makeTransform(pos?: THREE.Vector3, quat?: THREE.Quaternion): Transform {
  const p = pos ? pos.clone() : new THREE.Vector3();
  const q = quat ? quat.clone() : new THREE.Quaternion();
  return { pos: p, quat: q, prevPos: p.clone(), prevQuat: q.clone() };
}

/** All component stores. Systems receive this and iterate stores directly. */
export class GameWorld {
  readonly entities = new EntityRegistry();
  readonly transform = this.entities.register(new ComponentStore<Transform>());
  readonly body = this.entities.register(new ComponentStore<Body>());
  readonly visual = this.entities.register(new ComponentStore<Visual>());
  readonly prop = this.entities.register(new ComponentStore<Prop>());
  readonly dummy = this.entities.register(new ComponentStore<Dummy>());
  readonly thrown = this.entities.register(new ComponentStore<Thrown>());
  readonly status = this.entities.register(new ComponentStore<StatusComp>());
  readonly breakable = this.entities.register(new ComponentStore<Breakable>());
  readonly summon = this.entities.register(new ComponentStore<Summon>());
  readonly enemy = this.entities.register(new ComponentStore<Enemy>());
  /** Entity currently held by grab_throw (at most one). */
  held: Entity | -1 = -1;
}
