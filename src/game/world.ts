import * as THREE from 'three/webgpu';
import { ComponentStore, EntityRegistry, type Entity } from '../core/ecs';
import type { RigidBody, Collider } from '../physics/physics';
import type { InstancePool } from '../render/instancing';
import type { PropArchetype } from '../content/schema';
import type { PowerInstance } from '../powers/runtime';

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
  /** Seconds spent displaced from home (triggers auto-reset). */
  displaced: number;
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
  /** Entity currently held by grab_throw (at most one). */
  held: Entity | -1 = -1;
}
