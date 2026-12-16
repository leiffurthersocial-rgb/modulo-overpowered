import * as THREE from 'three/webgpu';
import type { Entity } from '../core/ecs';
import type { FixedStepClock } from '../core/clock';
import { GROUPS, type Physics } from '../physics/physics';
import type { GameWorld } from '../game/world';
import type { Player } from '../game/player';
import type { Effect, EffectOf, EffectType } from './schema';
import type { PowerInstance, PowerRuntime } from './runtime';

/**
 * The engine surface primitives may touch. Keeping this narrow is what lets
 * powers stay data: a new power composes these, a new *kind* of behaviour adds
 * one primitive here.
 */
export interface AbilityServices {
  physics: Physics;
  world: GameWorld;
  player: Player;
  clock: FixedStepClock;
  /** Aim ray from the camera (crosshair). */
  aim: { dir: THREE.Vector3; point: THREE.Vector3 };
  handPosition(out: THREE.Vector3): THREE.Vector3;
  spawnProjectile(inst: PowerInstance, fx: EffectOf<'projectile'>, origin: THREE.Vector3, dir: THREE.Vector3): void;
  grab(inst: PowerInstance, fx: EffectOf<'grab_throw'>, runtime: PowerRuntime): void;
  damage(e: Entity, amount: number, stun: number): void;
  input: { moveDir(out: THREE.Vector3): THREE.Vector3 };
}

type Executor<T extends EffectType> = (fx: EffectOf<T>, inst: PowerInstance, svc: AbilityServices, rt: PowerRuntime) => void;

const _v = new THREE.Vector3();
const _o = new THREE.Vector3();
const _w = new THREE.Vector3();
const _hits: Entity[] = [];

export function lerpCharge(charge: number, scale: number): number {
  return 1 + (scale - 1) * charge;
}

/** Resolves a schema direction into a world-space unit vector. */
export function resolveDirection(dir: EffectOf<'impulse'>['direction'], svc: AbilityServices, out: THREE.Vector3): THREE.Vector3 {
  const yaw = svc.player.viewYaw;
  if (dir === 'up') return out.set(0, 1, 0);
  if (dir === 'down') return out.set(0, -1, 0);
  if (dir === 'aim') return out.copy(svc.aim.dir).normalize();
  if (dir === 'move') {
    svc.input.moveDir(out);
    // In flight, dash along the camera pitch too.
    if (svc.player.mode === 'flight') {
      const p = svc.player.viewPitch;
      if (out.dot(_w.set(-Math.sin(yaw), 0, -Math.cos(yaw))) > 0.7) out.set(_w.x * Math.cos(p), Math.sin(p), _w.z * Math.cos(p));
    }
    return out.normalize();
  }
  if (dir === 'forward') return out.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  // Vector in aim-yaw frame: x right, y up, z forward.
  const [x, y, z] = dir;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  return out.set(fx * z + -fz * x, y, fz * z + fx * x).normalize();
}

const impulse: Executor<'impulse'> = (fx, inst, svc) => {
  const p = svc.player;
  resolveDirection(fx.direction, svc, _v).multiplyScalar(fx.strength * lerpCharge(inst.charge, fx.chargeScale));
  if (fx.sustain > 0) {
    p.override.active = true;
    p.override.remaining = fx.sustain;
    p.override.gravity = fx.gravity;
    p.override.vel.copy(_v);
    inst.contactRadius = fx.contactRadius;
  } else if (fx.mode === 'set') {
    p.velocity.copy(_v);
    p.grounded = false;
  } else {
    p.velocity.add(_v);
    p.grounded = false;
  }
};

const projectile: Executor<'projectile'> = (fx, inst, svc) => {
  svc.handPosition(_o);
  // Aim from the hand at whatever the crosshair hits.
  _v.copy(svc.aim.point).sub(_o);
  if (_v.lengthSq() < 4) _v.copy(svc.aim.dir);
  _v.normalize();
  inst.pending++;
  svc.spawnProjectile(inst, fx, _o, _v);
};

const areaEffect: Executor<'area_effect'> = (fx, inst, svc) => {
  if (fx.origin === 'impact') _o.copy(inst.impactPoint);
  else if (fx.origin === 'contact') _o.copy(inst.contactPoint);
  else _o.copy(svc.player.pos).setY(svc.player.pos.y - 0.8);
  const radius = fx.radius * lerpCharge(inst.charge, fx.radiusChargeScale);
  const force = fx.force * lerpCharge(inst.charge, fx.chargeScale);
  const n = svc.physics.overlapSphere(_o.x, _o.y, _o.z, radius, GROUPS.queryBodies, _hits);
  inst.areaHits.length = 0;
  for (let i = 0; i < n; i++) {
    const e = _hits[i]!;
    if (e === inst.source || e === svc.world.held) continue;
    const b = svc.world.body.get(e);
    const t = svc.world.transform.get(e);
    if (!b || !t) continue;
    _v.copy(t.pos).sub(_o);
    const d = _v.length();
    const fall = fx.falloff === 'linear' ? Math.max(0, 1 - d / radius) : 1;
    if (fall <= 0) continue;
    if (d > 1e-3) _v.divideScalar(d);
    else _v.set(0, 1, 0);
    // Velocity-change semantics: light and heavy props both visibly react,
    // heavy ones less (sqrt mass damping keeps cars from flying like crates).
    const massFactor = Math.min(1, Math.sqrt(150 / b.mass));
    const dv = force * fall * massFactor;
    const up = fx.upward * fall * massFactor;
    b.body.applyImpulse({ x: _v.x * dv * b.mass, y: (_v.y * dv + up) * b.mass, z: _v.z * dv * b.mass }, true);
    if (fx.spin > 0) {
      const s = fx.spin * fall * b.mass * 0.3;
      b.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s, z: (Math.random() - 0.5) * s }, true);
    }
    if (fx.damage > 0) svc.damage(e, fx.damage * fall, 0.6);
    inst.areaHits.push(e);
  }
};

const movementMode: Executor<'movement_mode'> = (fx, _inst, svc) => {
  svc.player.setMovementMode(fx.mode, fx);
};

const grabThrow: Executor<'grab_throw'> = (fx, inst, svc, rt) => {
  svc.grab(inst, fx, rt);
};

const timeScale: Executor<'time_scale'> = (fx, _inst, svc) => {
  svc.clock.pushTimeScale(fx.scale, fx.duration);
};

const statusEffect: Executor<'status_effect'> = (fx, inst, svc) => {
  if (fx.target === 'self') {
    svc.player.addStatus(fx.status, fx.duration);
    return;
  }
  const targets = fx.target === 'area' ? inst.areaHits : [...inst.contactHits];
  for (const e of targets) {
    if (fx.status === 'stun') svc.damage(e, 0, fx.duration);
  }
};

const EXECUTORS: { [T in EffectType]: Executor<T> } = {
  impulse,
  projectile,
  area_effect: areaEffect,
  movement_mode: movementMode,
  grab_throw: grabThrow,
  time_scale: timeScale,
  status_effect: statusEffect,
};

export function executeEffect(fx: Effect, inst: PowerInstance, svc: AbilityServices, rt: PowerRuntime): void {
  (EXECUTORS[fx.type] as Executor<typeof fx.type>)(fx as never, inst, svc, rt);
}
