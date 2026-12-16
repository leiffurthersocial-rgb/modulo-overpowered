import * as THREE from 'three/webgpu';
import type { GameWorld } from '../game/world';

const _m = new THREE.Matrix4();
const _base = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3();
const _flash = new THREE.Color();
const WHITE = new THREE.Color(1, 1, 1);
const HIT = new THREE.Color(3, 1.2, 0.8);
const STUN = new THREE.Color(1.3, 1.3, 1.6);

/** After each physics step: copy body poses into transforms (prev ← cur first). */
export function syncBodies(world: GameWorld, killY: number): void {
  const bodies = world.body;
  for (let i = 0; i < bodies.size; i++) {
    const e = bodies.entities[i]!;
    const b = bodies.data[i]!;
    const t = world.transform.get(e);
    if (!t) continue;
    t.prevPos.copy(t.pos);
    t.prevQuat.copy(t.quat);
    if (b.body.isSleeping()) continue;
    const p = b.body.translation();
    const r = b.body.rotation();
    t.pos.set(p.x, p.y, p.z);
    t.quat.set(r.x, r.y, r.z, r.w);
    const vis = world.visual.get(e);
    if (vis) vis.settled = false;
    if (p.y < killY) resetToHome(world, e);
  }
}

export function resetToHome(world: GameWorld, e: number): void {
  const b = world.body.get(e);
  const prop = world.prop.get(e);
  const t = world.transform.get(e);
  if (!b || !prop || !t) return;
  if (world.held === e) return;
  b.body.setTranslation({ x: prop.homePos.x, y: prop.homePos.y, z: prop.homePos.z }, true);
  b.body.setRotation({ x: prop.homeQuat.x, y: prop.homeQuat.y, z: prop.homeQuat.z, w: prop.homeQuat.w }, true);
  b.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  t.pos.copy(prop.homePos);
  t.prevPos.copy(prop.homePos);
  t.quat.copy(prop.homeQuat);
  t.prevQuat.copy(prop.homeQuat);
}

/**
 * Training dummies: stun timers, hit flash, a self-righting spring (they wobble
 * back up like punching bags) and auto-reset after being displaced for a while.
 */
export function updateDummies(world: GameWorld, dt: number): void {
  const ds = world.dummy;
  for (let i = 0; i < ds.size; i++) {
    const e = ds.entities[i]!;
    const d = ds.data[i]!;
    const b = world.body.get(e);
    const t = world.transform.get(e);
    const prop = world.prop.get(e);
    if (!b || !t || !prop) continue;
    d.stun = Math.max(0, d.stun - dt);
    d.flash = Math.max(0, d.flash - dt * 4);
    if (world.held === e) continue;
    _up.set(0, 1, 0).applyQuaternion(t.quat);
    if (d.stun <= 0 && _up.y > 0.15 && _up.y < 0.999 && !b.body.isSleeping()) {
      // Righting torque about (up × worldUp), damped by angular velocity.
      // Strong enough to beat gravity's tipping torque (~m·g·h/2).
      const av = b.body.angvel();
      const k = 2400;
      const c = 160;
      b.body.applyTorqueImpulse({ x: (-_up.z * k - av.x * c) * dt, y: -av.y * c * 0.3 * dt, z: (_up.x * k - av.z * c) * dt }, true);
    }
    const displaced = t.pos.distanceToSquared(prop.homePos) > 9 || _up.y < 0.7;
    d.displaced = displaced ? d.displaced + dt : 0;
    if (d.displaced > 7 && d.stun <= 0) {
      resetToHome(world, e);
      d.displaced = 0;
      d.hp = d.maxHp;
    }
  }
}

export function damageDummy(world: GameWorld, e: number, amount: number, stun: number): void {
  const d = world.dummy.get(e);
  if (!d) return;
  if (amount > 0) {
    d.hp = Math.max(0, d.hp - amount);
    d.flash = 1;
  }
  d.stun = Math.max(d.stun, stun + (d.hp <= 0 ? 2 : 0));
  if (d.hp <= 0) d.hp = d.maxHp;
}

/** Per frame: interpolate transforms and upload instance matrices. */
export function renderBodies(world: GameWorld, alpha: number): void {
  const vs = world.visual;
  for (let i = 0; i < vs.size; i++) {
    const e = vs.entities[i]!;
    const v = vs.data[i]!;
    const t = world.transform.get(e);
    if (!t) continue;
    const dummy = world.dummy.get(e);
    if (v.settled && !dummy?.flash) continue;
    const b = world.body.get(e);
    _p.lerpVectors(t.prevPos, t.pos, alpha);
    _q.slerpQuaternions(t.prevQuat, t.quat, alpha);
    _base.compose(_p, _q, _s);
    for (const part of v.parts) {
      _m.multiplyMatrices(_base, part.local);
      part.pool.set(part.slot, _m);
    }
    if (dummy) {
      if (dummy.flash > 0) _flash.copy(WHITE).lerp(HIT, dummy.flash);
      else if (dummy.stun > 0) _flash.copy(STUN);
      else _flash.copy(WHITE);
      for (const part of v.parts) part.pool.setColor(part.slot, _flash);
    }
    if (b && b.body.isSleeping() && world.held !== e) v.settled = true;
  }
}
