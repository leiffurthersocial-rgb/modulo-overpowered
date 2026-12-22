import * as THREE from 'three/webgpu';
import type { Entity } from '../core/ecs';
import type { FixedStepClock } from '../core/clock';
import { GROUPS, type Physics, type RayHit } from '../physics/physics';
import type { GameWorld } from '../game/world';
import type { Player } from '../game/player';
import type { CombatSystem, HitSpec } from '../combat/combat';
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
  combat: CombatSystem;
  /** Aim ray from the camera (crosshair). */
  aim: { dir: THREE.Vector3; point: THREE.Vector3 };
  handPosition(out: THREE.Vector3): THREE.Vector3;
  /** Ground point under the crosshair, clamped to `range` from the player. */
  groundTarget(range: number, out: THREE.Vector3): THREE.Vector3;
  spawnProjectile(inst: PowerInstance, fx: EffectOf<'projectile'>, origin: THREE.Vector3, dir: THREE.Vector3): void;
  grab(inst: PowerInstance, fx: EffectOf<'grab_throw'>, runtime: PowerRuntime): void;
  spawnZone(inst: PowerInstance, fx: EffectOf<'zone'>, center: THREE.Vector3): void;
  summon(inst: PowerInstance, fx: EffectOf<'summon_prop'>, at: THREE.Vector3, yaw: number): Entity | -1;
  /** Visual-only beam / arc segment. */
  beam(from: THREE.Vector3, to: THREE.Vector3, style: EffectOf<'beam'>['style'], color: string, width: number): void;
  input: { moveDir(out: THREE.Vector3): THREE.Vector3 };
}

type Executor<T extends EffectType> = (fx: EffectOf<T>, inst: PowerInstance, svc: AbilityServices, rt: PowerRuntime) => void;

const _v = new THREE.Vector3();
const _o = new THREE.Vector3();
const _w = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _hits: Entity[] = [];
/** Most targets one `explodeEach` activation detonates. */
export const MAX_EXPLODE_EACH = 12;
/** Scratch detonation for `explodeEach` (explode() copies what it keeps). */
const _det: Parameters<CombatSystem['explode']>[1] = { delay: 0, radius: 1, force: 0, upward: 0, damage: 0, element: '', applies: undefined };
const _ray: RayHit = { entity: -1, distance: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };

export function lerpCharge(charge: number, scale: number): number {
  return 1 + (scale - 1) * charge;
}

/** Resolves a schema direction into a world-space unit vector. */
export function resolveDirection(dir: EffectOf<'impulse'>['direction'], svc: AbilityServices, out: THREE.Vector3): THREE.Vector3 {
  const yaw = svc.player.viewYaw;
  if (dir === 'up') return out.set(0, 1, 0);
  if (dir === 'down') return out.set(0, -1, 0);
  if (dir === 'aim') return out.copy(svc.aim.dir).normalize();
  if (dir === 'recoil') return out.copy(svc.aim.dir).normalize().negate();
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

/** Where an effect happens. Feet height for 'self' so areas and zones sit on the ground. */
function originOf(origin: EffectOf<'area_effect'>['origin'], inst: PowerInstance, svc: AbilityServices, out: THREE.Vector3): THREE.Vector3 {
  switch (origin) {
    case 'impact':
      return out.copy(inst.impactPoint);
    case 'contact':
      return out.copy(inst.contactPoint);
    case 'target':
      return out.copy(inst.targetPoint);
    case 'hand':
      return svc.handPosition(out);
    default:
      return out.copy(svc.player.pos).setY(svc.player.pos.y - 0.8);
  }
}

/** Scratch hit description (combat never keeps a reference to it). */
const _spec: HitSpec = { damage: 0, stun: 0, applies: undefined, element: '', kinetic: false, inst: null };
function hitSpec(fx: { damage: number; damageChargeScale?: number; stun: number; applies?: HitSpec['applies'] }, inst: PowerInstance, scale: number): HitSpec {
  _spec.damage = fx.damage * scale * lerpCharge(inst.charge, fx.damageChargeScale ?? 1);
  _spec.stun = fx.stun;
  _spec.applies = fx.applies;
  _spec.element = inst.element;
  _spec.kinetic = inst.element === 'kinetic';
  _spec.inst = inst;
  return _spec;
}

/** Nearest dummy / status-bearing body in front of the player (melee lunge assist), or -1. */
function assistTarget(range: number, coneDeg: number, svc: AbilityServices): Entity | -1 {
  const p = svc.player.pos;
  const yaw = svc.player.viewYaw;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const cosHalf = Math.cos(((coneDeg / 2) * Math.PI) / 180);
  let best: Entity | -1 = -1;
  let bestD = range;
  const consider = (e: Entity): void => {
    const t = svc.world.transform.get(e);
    if (!t || svc.world.breakable.get(e)?.broken || e === svc.world.held) return;
    const dx = t.pos.x - p.x;
    const dz = t.pos.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d >= bestD || Math.abs(t.pos.y - p.y) > 2.5) return;
    if (d > 0.3 && (dx * fx + dz * fz) / d < cosHalf) return;
    best = e;
    bestD = d;
  };
  for (const e of svc.world.dummy.entities) consider(e);
  if (best === -1) for (const e of svc.world.status.entities) if (!svc.world.summon.has(e)) consider(e);
  return best;
}

const impulse: Executor<'impulse'> = (fx, inst, svc) => {
  const p = svc.player;
  if (fx.airOnly && p.grounded) return;
  const target = fx.assist && fx.sustain > 0 ? assistTarget(fx.assist.range, fx.assist.coneDeg, svc) : -1;
  if (target !== -1 && fx.assist) {
    const t = svc.world.transform.get(target)!;
    _v.set(t.pos.x - p.pos.x, 0, t.pos.z - p.pos.z);
    const d = _v.length();
    // Velocity that covers (distance - stop) during the sustain, never slower than the base lunge.
    const speed = Math.min(fx.strength * 4, Math.max(0, (d - fx.assist.stop) / fx.sustain));
    _v.divideScalar(Math.max(d, 1e-4)).multiplyScalar(Math.max(speed, d > fx.assist.stop ? fx.strength : 0));
    // Face the target (body only; the camera keeps the player's view).
    p.yaw = Math.atan2(-_v.x, -_v.z);
    p.aimFacing = 0;
  } else resolveDirection(fx.direction, svc, _v).multiplyScalar(fx.strength * lerpCharge(inst.charge, fx.chargeScale));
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
    if (fx.maxSpeed !== undefined) {
      const len = _v.length();
      const along = len > 1e-4 ? p.velocity.dot(_v) / len : 0;
      if (along >= fx.maxSpeed) return;
      _v.multiplyScalar(Math.min(1, (fx.maxSpeed - along) / Math.max(len, 1e-4)));
    }
    p.velocity.add(_v);
    p.grounded = false;
  }
};

const projectile: Executor<'projectile'> = (fx, inst, svc) => {
  if (fx.launch === 'sky') {
    // Drop onto the target point from high up, offset back toward the caster.
    originOf('target', inst, svc, _p);
    _d.set(_p.x - svc.player.pos.x, 0, _p.z - svc.player.pos.z);
    if (_d.lengthSq() < 1e-4) _d.set(0, 0, 1);
    _d.normalize();
    _o.set(_p.x - _d.x * fx.skyHeight * 0.35, _p.y + fx.skyHeight, _p.z - _d.z * fx.skyHeight * 0.35);
    _d.copy(_p).sub(_o).normalize();
  } else {
    svc.handPosition(_o);
    // Aim from the hand at whatever the crosshair hits.
    _d.copy(svc.aim.point).sub(_o);
    if (_d.lengthSq() < 4) _d.copy(svc.aim.dir);
    _d.normalize();
  }
  const spread = (fx.spreadDeg * Math.PI) / 180;
  for (let i = 0; i < fx.count; i++) {
    // Volleys fan out horizontally around the aim.
    const a = (i - (fx.count - 1) / 2) * spread;
    _v.copy(_d).applyAxisAngle(_up, a);
    inst.pending++;
    svc.spawnProjectile(inst, fx, _o, _v);
  }
};

const areaEffect: Executor<'area_effect'> = (fx, inst, svc, rt) => {
  originOf(fx.origin, inst, svc, _o);
  const radius = fx.radius * lerpCharge(inst.charge, fx.radiusChargeScale);
  const force = fx.force * lerpCharge(inst.charge, fx.chargeScale);
  const cone = fx.shape === 'cone';
  const cosHalf = Math.cos(((fx.coneDeg / 2) * Math.PI) / 180);
  if (cone) _d.copy(svc.aim.dir).normalize();
  let n = 0;
  if (fx.single) {
    if (inst.impactEntity !== -1) _hits[n++] = inst.impactEntity;
  } else n = svc.physics.overlapSphere(_o.x, _o.y, _o.z, radius, GROUPS.queryBodies, _hits);
  // Copy targets first: combat reactions may run their own queries.
  const hits = inst.areaHits;
  hits.length = 0;
  for (let i = 0; i < n; i++) {
    const e = _hits[i]!;
    if (e !== inst.source && e !== svc.world.held) hits.push(e);
  }
  let w = 0;
  for (let i = 0; i < hits.length; i++) {
    const e = hits[i]!;
    const t = svc.world.transform.get(e);
    if (!t) continue;
    _v.copy(t.pos).sub(_o);
    const dist = _v.length();
    if (cone && dist > 0.5 && _v.divideScalar(dist).dot(_d) < cosHalf) continue;
    const fall = fx.falloff === 'linear' ? Math.max(0, 1 - dist / radius) : 1;
    if (fall <= 0) continue;
    if (fx.requiresStatus && !svc.combat.hasStatus(e, fx.requiresStatus)) continue;
    hits[w++] = e;
    if (fx.requiresStatus && fx.consumesStatus) svc.combat.clearStatus(e, fx.requiresStatus);
    svc.combat.hit(e, hitSpec(fx, inst, fall));
    if (fx.pushFrom === 'aim') {
      // Push away from the mirror of the aim point, i.e. straight at the crosshair.
      _p.copy(t.pos).multiplyScalar(2).sub(svc.aim.point);
      svc.combat.push(e, _p, force, fx.upward, fall, fx.spin);
    } else svc.combat.push(e, fx.pushFrom === 'caster' ? svc.player.pos : _o, force, fx.upward, fall, fx.spin);
  }
  hits.length = w;
  if (fx.explodeEach) {
    const x = fx.explodeEach;
    _det.radius = x.radius;
    _det.force = x.force;
    _det.upward = x.upward;
    _det.damage = x.damage;
    _det.applies = x.applies;
    _det.element = inst.element;
    // Capped: every explosion runs its own overlap query (and a burst of them would hitch).
    const n = Math.min(w, MAX_EXPLODE_EACH);
    for (let i = 0; i < n; i++) {
      const t = svc.world.transform.get(hits[i]!);
      if (t) svc.combat.explode(t.pos, _det, -1);
    }
  }
  // Hit-confirm: once per activation, at the first target (melee feedback, finishers).
  if (w > 0 && !inst.hitFired) {
    inst.hitFired = true;
    const t = svc.world.transform.get(hits[0]!);
    if (t) inst.impactPoint.copy(t.pos);
    rt.trigger(inst, 'hit');
  }
  if (fx.affectsPlayer) {
    const pd = svc.player.pos.distanceTo(_o);
    if (pd < radius) {
      const fall = 1 - pd / radius;
      svc.combat.hitPlayer(fx.damage * 0.3 * fall, _o, force * 0.5 * fall, fx.upward * 0.6 * fall);
    }
  }
};

const beam: Executor<'beam'> = (fx, inst, svc, rt) => {
  svc.handPosition(_o);
  _d.copy(svc.aim.point).sub(_o);
  if (_d.lengthSq() < 1) _d.copy(svc.aim.dir);
  _d.normalize();
  const p = svc.player;
  const hit = svc.physics.raycast(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, fx.range, GROUPS.queryAim, _ray, p.body);
  _p.copy(_o).addScaledVector(_d, hit ? _ray.distance : fx.range);
  svc.beam(_o, _p, fx.style, inst.color, fx.width);
  if (!hit) return;
  inst.impactPoint.copy(_p);
  inst.impactEntity = _ray.entity;
  inst.source = _ray.entity;
  if (_ray.entity !== -1) svc.combat.hit(_ray.entity, hitSpec(fx, inst, 1));
  rt.trigger(inst, 'impact');
};

const teleport: Executor<'teleport'> = (fx, inst, svc, rt) => {
  const p = svc.player;
  resolveDirection(fx.direction, svc, _d);
  if (fx.flatten) _d.y = 0;
  if (_d.lengthSq() < 1e-4) _d.set(-Math.sin(p.viewYaw), 0, -Math.cos(p.viewYaw));
  _d.normalize();
  _o.copy(p.pos);
  // Stop short of walls (and of the floor, when blinking downward).
  let dist = fx.distance;
  if (!fx.throughWalls && svc.physics.raycast(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, fx.distance + 0.6, GROUPS.queryStatic, _ray, p.body)) dist = Math.max(0, _ray.distance - 0.6);
  _p.copy(_o).addScaledVector(_d, dist);
  // Everything along the path gets struck once.
  const struck = inst.chainHits;
  struck.length = 0;
  const steps = Math.max(1, Math.ceil(dist / 1.2));
  for (let s = 0; s <= steps && fx.pathRadius > 0; s++) {
    _v.copy(_o).lerp(_p, s / steps);
    const n = svc.physics.overlapSphere(_v.x, _v.y, _v.z, fx.pathRadius, GROUPS.queryBodies, _hits);
    for (let i = 0; i < n; i++) {
      const e = _hits[i]!;
      if (struck.includes(e) || e === svc.world.held || !svc.world.status.has(e)) continue;
      struck.push(e);
      svc.combat.hit(e, hitSpec(fx, inst, 1));
      // Shove away from the line, not along it: the path clears like a parting crowd.
      svc.combat.push(e, _v, fx.force, fx.upward, 1, 5);
      inst.contactPoint.copy(_v);
    }
  }
  // Start the drawn path a little ahead: from the chase camera a ribbon that begins at the
  // hero sits right in front of the lens and fills the screen.
  if (dist > 2) {
    _v.copy(_o).addScaledVector(_d, 1.4);
    svc.beam(_v, _p, fx.style, inst.color, fx.width);
  }
  _p.y = Math.max(_p.y, _o.y - 0.01);
  p.teleport(_p, p.yaw);
  p.velocity.copy(_d).multiplyScalar(fx.exitSpeed);
  p.grounded = false;
  if (fx.throughWalls) p.addStatus('phased', 0.15);
  inst.impactPoint.copy(_p).setY(_p.y - 0.8);
  if (struck.length > 0) rt.trigger(inst, 'hit');
  rt.trigger(inst, 'impact');
};

const chain: Executor<'chain'> = (fx, inst, svc) => {
  const visited = inst.chainHits;
  visited.length = 0;
  let current = inst.impactEntity;
  if (current !== -1) visited.push(current);
  _o.copy(inst.impactPoint);
  let dmg = fx.damage;
  for (let j = 0; j < fx.jumps; j++) {
    const radius = fx.radius * (current !== -1 ? svc.combat.chainRadiusMul(current, inst.element) : 1);
    const n = svc.physics.overlapSphere(_o.x, _o.y, _o.z, radius, GROUPS.queryBodies, _hits);
    let best: Entity | -1 = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const e = _hits[i]!;
      if (visited.includes(e) || e === svc.world.held || !svc.world.status.has(e)) continue;
      const t = svc.world.transform.get(e);
      if (!t) continue;
      // Prefer dummies (living targets) over props at similar distance.
      const d = t.pos.distanceTo(_o) - (svc.world.dummy.has(e) ? 1.5 : 0);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (best === -1) break;
    const t = svc.world.transform.get(best)!;
    svc.beam(_o, t.pos, fx.style, inst.color, 0.08);
    visited.push(best);
    const spec = hitSpec(fx, inst, 1);
    spec.damage = dmg;
    svc.combat.hit(best, spec);
    svc.combat.push(best, _o, 4, 2, 1, 3);
    _o.copy(t.pos);
    current = best;
    dmg *= fx.falloff;
  }
  // The first entry is the beam's own target, not a chain hit.
  if (inst.impactEntity !== -1) visited.shift();
};

const zone: Executor<'zone'> = (fx, inst, svc) => {
  originOf(fx.origin, inst, svc, _o);
  svc.spawnZone(inst, fx, _o);
};

const summonProp: Executor<'summon_prop'> = (fx, inst, svc) => {
  originOf(fx.origin, inst, svc, _o);
  if (fx.along !== 0) {
    _d.copy(svc.aim.dir).setY(0);
    if (_d.lengthSq() > 1e-6) _o.addScaledVector(_d.normalize(), fx.along);
  }
  // Later stages can strike where it rose (origin 'impact').
  inst.impactPoint.copy(_o);
  const p = svc.player.pos;
  const yaw = fx.orient === 'face_player' ? Math.atan2(_o.x - p.x, _o.z - p.z) : Math.random() * Math.PI * 2;
  const e = svc.summon(inst, fx, _o, yaw);
  if (e !== -1) inst.impactEntity = e;
};

const movementMode: Executor<'movement_mode'> = (fx, _inst, svc) => {
  const mode = fx.mode === 'toggle' ? (svc.player.mode === 'flight' ? 'ground' : 'flight') : fx.mode;
  svc.player.setMovementMode(mode, fx);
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
  const app = { status: fx.status, magnitude: fx.magnitude, duration: fx.duration };
  if (fx.target === 'impact') {
    if (inst.impactEntity !== -1) svc.combat.applyStatus(inst.impactEntity, app, inst.element);
    return;
  }
  const list = fx.target === 'area' ? inst.areaHits : fx.target === 'chain' ? inst.chainHits : inst.contactHits;
  for (const e of list) svc.combat.applyStatus(e, app, inst.element);
};

const EXECUTORS: { [T in EffectType]: Executor<T> } = {
  impulse,
  projectile,
  area_effect: areaEffect,
  beam,
  chain,
  teleport,
  zone,
  summon_prop: summonProp,
  movement_mode: movementMode,
  grab_throw: grabThrow,
  time_scale: timeScale,
  status_effect: statusEffect,
};

export function executeEffect(fx: Effect, inst: PowerInstance, svc: AbilityServices, rt: PowerRuntime): void {
  (EXECUTORS[fx.type] as Executor<typeof fx.type>)(fx as never, inst, svc, rt);
}
