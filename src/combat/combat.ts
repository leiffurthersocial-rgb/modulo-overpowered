import * as THREE from 'three/webgpu';
import type { Entity } from '../core/ecs';
import { GROUPS, type Physics } from '../physics/physics';
import type { GameWorld, StatusComp } from '../game/world';
import type { Player } from '../game/player';
import type { PowerInstance } from '../powers/runtime';
import type { PassiveSchema } from '../powers/schema';
import type { z } from 'zod';
import type { InteractionRule, StatusApplication, StatusDef } from '../status/schema';
import { applyStatus, gravityMultiplier, removeStatus, tickStatuses, isImmobilized, isStunned, knockbackMultiplier, type StatusEvent } from '../status/statusMath';
import { emptyOutcome, finalDamage, resolveInteractions, type InteractionOutcome, type TargetView } from './interactions';
import { damageDummy } from '../systems/bodies';

type PassiveModifiers = z.infer<typeof PassiveSchema>['modifiers'];
type Detonation = NonNullable<InteractionRule['effects']['detonate']>;
type Propagation = NonNullable<InteractionRule['effects']['propagate']>;
interface PendingWave {
  active: boolean;
  timer: number;
  at: THREE.Vector3;
  source: Entity;
  p: Propagation | null;
}
const MAX_WAVES = 32;

/** Everything a hit carries. */
export interface HitSpec {
  damage: number;
  /** Extra stun seconds (dummies stop righting themselves). */
  stun: number;
  applies?: StatusApplication;
  element: string;
  /** Physical impact (kinetic powers, thrown objects, hard collisions). */
  kinetic: boolean;
  /** The power that caused it; null for the environment (spread, detonations). */
  inst: PowerInstance | null;
}

/** Engine-side reactions (VFX, sound, UI). Combat itself stays rendering-free. */
export interface CombatEvents {
  onDamage(e: Entity, amount: number, element: string, at: THREE.Vector3): void;
  onInteraction(rule: InteractionRule, e: Entity, at: THREE.Vector3): void;
  onStatus(e: Entity, ev: StatusEvent): void;
  onArc(from: THREE.Vector3, to: THREE.Vector3): void;
  onBreak(e: Entity, at: THREE.Vector3, debris: 'wood' | 'metal' | 'ice' | 'concrete'): void;
  onExplode(at: THREE.Vector3, radius: number, element: string): void;
  onPlayerHit(amount: number): void;
}

const _hits: Entity[] = [];
const _arc: Entity[] = [];
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _events: StatusEvent[] = [];
const _tickEvents: StatusEvent[] = [];
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
/** Speed spike (m/s) on a frozen body that counts as a shattering impact. */
const SHATTER_SPEED = 3.5;

/** Read-only view of an entity's statuses + material tags for the interaction table. */
class EntityView implements TargetView {
  sc: StatusComp | null = null;
  has(x: string): boolean {
    return !!this.sc && (this.sc.set.has(x) || this.sc.tags.has(x));
  }
}

/**
 * Damage, statuses and elemental interactions for world entities. Every power
 * hit, zone tick, spread, arc and explosion goes through `hit()` /
 * `applyStatus()`, so the interaction table applies everywhere.
 */
export class CombatSystem {
  /** Outcomes reused per recursion depth (no allocation per hit). */
  private readonly outcomes: InteractionOutcome[] = [emptyOutcome(), emptyOutcome(), emptyOutcome(), emptyOutcome()];
  private depth = 0;
  private readonly view = new EntityView();
  /** Queued chain-reaction waves (pool; no allocation per combo). */
  private readonly waves: PendingWave[] = Array.from({ length: MAX_WAVES }, () => ({ active: false, timer: 0, at: new THREE.Vector3(), source: -1, p: null }));
  rng: () => number = Math.random;

  constructor(
    private readonly world: GameWorld,
    private readonly physics: Physics,
    private readonly player: Player,
    private readonly defs: ReadonlyMap<string, StatusDef>,
    private readonly rules: readonly InteractionRule[],
    private readonly passive: () => PassiveModifiers,
    private readonly events: CombatEvents,
  ) {}

  private outcome(): InteractionOutcome {
    const o = this.outcomes[Math.min(this.depth, this.outcomes.length - 1)]!;
    o.fired.length = 0;
    o.damageMul = 1;
    o.bonusDamage = 0;
    o.cancelIncomingStatus = false;
    o.remove.length = 0;
    o.add.length = 0;
    o.chainRadiusMul = 1;
    o.vfx.length = 0;
    o.detonate = null;
    return o;
  }

  private posOf(e: Entity, out: THREE.Vector3): THREE.Vector3 {
    const t = this.world.transform.get(e);
    return t ? out.copy(t.pos) : out.set(0, 0, 0);
  }

  /** Lightning-style reach multiplier for chains/arcs from or to this entity (conduct rule). */
  chainRadiusMul(e: Entity, element: string): number {
    const sc = this.world.status.get(e);
    if (!sc) return 1;
    this.view.sc = sc;
    this.depth++;
    const o = resolveInteractions({ element, kinetic: false }, this.view, this.rules, this.outcome());
    this.depth--;
    return o.chainRadiusMul;
  }

  /** A power, zone, thrown object or explosion hits an entity. Returns the merged interaction outcome. */
  hit(e: Entity, spec: HitSpec): InteractionOutcome | null {
    const sc = this.world.status.get(e);
    if (!sc || this.world.breakable.get(e)?.broken) return null;
    this.depth++;
    try {
      this.view.sc = sc;
      const o = resolveInteractions({ element: spec.element, kinetic: spec.kinetic, status: spec.applies?.status }, this.view, this.rules, this.outcome());
      this.applyOutcome(e, sc, o);
      // Enemy resistances / weaknesses per element (data on the enemy def).
      const resist = this.world.enemy.get(e)?.def.resist[spec.element] ?? 1;
      const base = spec.damage * (spec.inst?.damageMul ?? 1) * resist;
      const dmg = finalDamage(base, o);
      if (dmg > 0 || spec.stun > 0) this.damage(e, dmg, spec.element, spec.stun);
      if (spec.applies && !o.cancelIncomingStatus) this.rawApply(e, sc, spec.applies.status, spec.applies.magnitude, spec.applies.duration);
      // Fire passive (Kindling): any of your hits may ignite.
      const p = spec.inst ? this.passive().onHitStatus : undefined;
      if (p && this.rng() < p.chance) {
        const def = this.defs.get(p.status);
        this.applyStatus(e, p, def?.element ?? spec.element);
      }
      // Non-physical hits shove frozen bodies too; don't count that as a shattering impact.
      if (!spec.kinetic) sc.grace = 0.3;
      return o;
    } finally {
      this.depth--;
    }
  }

  /** Applies a status through the interaction table (spread, passives, arcs). */
  applyStatus(e: Entity, app: StatusApplication, element: string): void {
    const sc = this.world.status.get(e);
    if (!sc || this.world.breakable.get(e)?.broken) return;
    this.depth++;
    try {
      this.view.sc = sc;
      const o = resolveInteractions({ element, kinetic: false, status: app.status }, this.view, this.rules, this.outcome());
      this.applyOutcome(e, sc, o);
      if (!o.cancelIncomingStatus) this.rawApply(e, sc, app.status, app.magnitude, app.duration);
    } finally {
      this.depth--;
    }
  }

  private applyOutcome(e: Entity, sc: StatusComp, o: InteractionOutcome): void {
    if (o.fired.length === 0) return;
    for (const id of o.remove) removeStatus(sc.set, id);
    for (const a of o.add) this.rawApply(e, sc, a.status, a.magnitude, a.duration);
    if (o.detonate && !sc.detonation) {
      sc.detonation = o.detonate;
      sc.detonateIn = o.detonate.delay;
    }
    this.posOf(e, _a);
    for (const rule of o.fired) {
      this.events.onInteraction(rule, e, _a);
      const p = rule.effects.propagate;
      if (p) this.queueWave(e, _a, p);
    }
  }

  private queueWave(source: Entity, at: THREE.Vector3, p: Propagation): void {
    const w = this.waves.find((x) => !x.active);
    if (!w) return;
    w.active = true;
    w.timer = p.delay;
    w.at.copy(at);
    w.source = source;
    w.p = p;
  }

  private runWaves(dt: number): void {
    for (const w of this.waves) {
      if (!w.active) continue;
      w.timer -= dt;
      if (w.timer > 0) continue;
      w.active = false;
      const p = w.p!;
      const n = this.physics.overlapSphere(w.at.x, w.at.y, w.at.z, p.radius, GROUPS.queryBodies, _hits);
      // Copy: each hit can fire rules that queue (but never run) more waves.
      const targets = _hits.slice(0, n);
      _c.copy(w.at);
      for (const e of targets) {
        if (e === w.source) continue;
        const fall = Math.max(0.35, 1 - this.posOf(e, _a).distanceTo(_c) / p.radius);
        this.hit(e, { damage: p.damage * fall, stun: 0.4, applies: p.applies, element: p.element, kinetic: p.kinetic, inst: null });
        if (p.force > 0) this.push(e, _c, p.force, p.upward, fall, 6);
      }
    }
  }

  private rawApply(e: Entity, sc: StatusComp, id: string, magnitude: number, duration: number): void {
    const start = _events.length;
    applyStatus(sc.set, this.defs, id, magnitude, duration, _events);
    for (let i = start; i < _events.length; i++) {
      const ev = _events[i]!;
      this.events.onStatus(e, ev);
      // Arcs only from direct applications, so shocks can't ping-pong forever.
      if (ev.type === 'arc' && this.depth <= 1) this.arcFrom(e, ev.status);
    }
    _events.length = start;
  }

  private arcFrom(e: Entity, statusId: string): void {
    const def = this.defs.get(statusId);
    const arc = def?.arc;
    if (!def || !arc) return;
    this.posOf(e, _b);
    const radius = arc.radius * this.chainRadiusMul(e, def.element);
    const n = this.physics.overlapSphere(_b.x, _b.y, _b.z, radius, GROUPS.queryBodies, _arc);
    let jumps = 0;
    for (let i = 0; i < n && jumps < arc.jumps; i++) {
      const o = _arc[i]!;
      if (o === e) continue;
      const osc = this.world.status.get(o);
      if (!osc || osc.set.has(statusId)) continue;
      this.view.sc = osc;
      if (!arc.toTags.some((t) => this.view.has(t))) continue;
      jumps++;
      this.posOf(o, _v);
      this.events.onArc(_b, _v);
      this.damage(o, arc.damage, def.element, 0);
      this.depth++;
      this.rawApply(o, osc, statusId, 1, arc.duration);
      this.depth--;
    }
  }

  damage(e: Entity, amount: number, element: string, stun: number): void {
    if (amount > 0) this.events.onDamage(e, amount, element, this.posOf(e, _a));
    if (this.world.dummy.has(e)) {
      damageDummy(this.world, e, amount, stun, element);
      return;
    }
    const br = this.world.breakable.get(e);
    if (br && !br.broken && amount > 0) {
      br.hp -= amount;
      if (br.hp <= 0) this.breakEntity(e);
    }
  }

  /** Breaks a prop: disables its body and hides it until the level resets (or it is destroyed). */
  breakEntity(e: Entity): void {
    const br = this.world.breakable.get(e);
    if (!br || br.broken) return;
    br.broken = true;
    br.hp = 0;
    const b = this.world.body.get(e);
    const prop = this.world.prop.get(e);
    if (this.world.held === e) this.world.held = -1;
    this.world.thrown.remove(e);
    const sc = this.world.status.get(e);
    if (sc) {
      sc.set.clear();
      if (sc.detonation && sc.detonateIn > 0) {
        // Breaking a fused barrel sets it off immediately.
        const det = sc.detonation;
        sc.detonation = null;
        this.explode(this.posOf(e, _b), det, e);
      }
      sc.detonation = null;
    }
    b?.body.setEnabled(false);
    const v = this.world.visual.get(e);
    if (v) {
      for (const p of v.parts) p.pool.set(p.slot, ZERO);
      v.settled = true;
    }
    this.events.onBreak(e, this.posOf(e, _a), prop?.archetype.breakable?.debris ?? 'wood');
  }

  /** Visual lightning arc between two points (tesla zones). */
  arc(from: THREE.Vector3, to: THREE.Vector3): void {
    this.events.onArc(from, to);
  }

  /** True when the entity currently carries the status (or material tag). */
  hasStatus(e: Entity, id: string): boolean {
    const sc = this.world.status.get(e);
    return !!sc && sc.set.has(id);
  }

  /** Ends a status early (detonators that consume it). */
  clearStatus(e: Entity, id: string): void {
    const sc = this.world.status.get(e);
    if (sc) removeStatus(sc.set, id);
  }

  /** Radial velocity change on a body, damped by mass and the target's knockback statuses. */
  push(e: Entity, origin: THREE.Vector3, force: number, upward: number, fall: number, spin: number): void {
    const b = this.world.body.get(e);
    const t = this.world.transform.get(e);
    if (!b || !t || Math.abs(force) + Math.abs(upward) <= 0) return;
    const sc = this.world.status.get(e);
    const kb = sc ? knockbackMultiplier(sc.set, this.defs) : 1;
    _v.copy(t.pos).sub(origin);
    const d = _v.length();
    if (d > 1e-3) _v.divideScalar(d);
    else _v.set(0, 1, 0);
    // A blast from above throws things outward, never into the ground (the floor would eat it).
    if (force > 0 && _v.y < 0) {
      _v.y = 0;
      if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0);
      else _v.normalize();
    }
    // Velocity-change semantics: light and heavy props both visibly react,
    // heavy ones less (sqrt mass damping keeps cars from flying like crates).
    const massFactor = Math.min(1, Math.sqrt(150 / b.mass)) * kb;
    const dv = force * fall * massFactor;
    const up = upward * fall * massFactor;
    b.body.applyImpulse({ x: _v.x * dv * b.mass, y: (_v.y * dv + up) * b.mass, z: _v.z * dv * b.mass }, true);
    if (spin > 0) {
      const s = spin * fall * b.mass * 0.3 * kb;
      const r = this.rng;
      b.body.applyTorqueImpulse({ x: (r() - 0.5) * s, y: (r() - 0.5) * s, z: (r() - 0.5) * s }, true);
    }
  }

  /**
   * Steers a body into an orbit of `radius` around a center that itself moves at (`cx`, `cz`) m/s.
   * With a `height` it is also carried up there, each body on its own level.
   * Unlike push() it never adds up: a caught body keeps circling instead of being flung out.
   */
  orbit(e: Entity, center: THREE.Vector3, radius: number, speed: number, cx: number, cz: number, height?: number): void {
    const b = this.world.body.get(e);
    const t = this.world.transform.get(e);
    if (!b || !t) return;
    const dx = t.pos.x - center.x;
    const dz = t.pos.z - center.z;
    const d = Math.max(0.3, Math.hypot(dx, dz));
    const inward = Math.max(-speed, Math.min(speed, (radius - d) * 2.5));
    const v = b.body.linvel();
    const k = 0.35 * Math.min(1, Math.sqrt(150 / b.mass)) * b.mass;
    b.body.applyImpulse(
      { x: ((dx * inward + dz * speed) / d + cx - v.x) * k, y: height === undefined ? 0 : (Math.max(-5, Math.min(5, (center.y + height * (0.6 + (e % 5) * 0.2) - t.pos.y) * 2)) - v.y) * k, z: ((dz * inward - dx * speed) / d + cz - v.z) * k },
      true,
    );
  }

  /** Damages / knocks back the player (explosions, own Thunder Strike). */
  hitPlayer(amount: number, origin: THREE.Vector3, force: number, upward: number): void {
    const p = this.player;
    if (p.hasStatus('invulnerable')) return;
    const kb = this.passive().knockbackTaken ?? 1;
    _v.copy(p.pos).sub(origin).setY(0);
    const d = _v.length();
    if (d > 1e-3) _v.divideScalar(d);
    p.knock(_v.x * force * kb, upward * kb, _v.z * force * kb);
    if (amount > 0) {
      p.damage(amount);
      this.events.onPlayerHit(amount);
    }
  }

  explode(at: THREE.Vector3, det: Detonation, source: Entity | -1): void {
    // Own copy: explosions can chain (a broken fused barrel explodes inside this one).
    const center = at.clone();
    this.events.onExplode(center, det.radius, det.element);
    const n = this.physics.overlapSphere(center.x, center.y, center.z, det.radius, GROUPS.queryBodies, _hits);
    // Copy: nested hits can run more overlap queries.
    const targets = _hits.slice(0, n);
    for (const e of targets) {
      if (e === source) continue;
      const fall = Math.max(0, 1 - this.posOf(e, _a).distanceTo(center) / det.radius);
      if (fall <= 0) continue;
      this.hit(e, { damage: det.damage * fall, stun: 0.5, applies: det.applies, element: det.element, kinetic: false, inst: null });
      this.push(e, center, det.force, det.upward, fall, 6);
    }
    const pd = this.player.pos.distanceTo(center);
    if (pd < det.radius) {
      const fall = 1 - pd / det.radius;
      this.hitPlayer(det.damage * 0.5 * fall, center, det.force * 0.6 * fall, det.upward * fall);
    }
  }

  /**
   * Per fixed step: status timers (damage over time, spread, decay), frozen
   * physics locks, stun, shatter-on-impact and detonation fuses.
   */
  fixedUpdate(dt: number): void {
    this.runWaves(dt);
    const ss = this.world.status;
    for (let i = 0; i < ss.size; i++) {
      const e = ss.entities[i]!;
      const sc = ss.data[i]!;
      if (sc.set.size === 0 && !sc.locked && !sc.detonation && sc.gravity === 1) continue;
      if (sc.set.size > 0) {
        tickStatuses(sc.set, this.defs, dt, this.rng, _tickEvents);
        for (const ev of _tickEvents) {
          if (ev.type === 'dot') this.damage(e, ev.damage, this.defs.get(ev.status)?.element ?? '', 0);
          else if (ev.type === 'spread') this.spreadFrom(e, ev.status);
          else if (ev.type === 'expired') this.events.onStatus(e, ev);
        }
        _tickEvents.length = 0;
      }
      const b = this.world.body.get(e);
      if (b && this.world.prop.get(e)?.archetype.body !== 'fixed') {
        const grav = gravityMultiplier(sc.set, this.defs);
        if (grav !== sc.gravity) {
          sc.gravity = grav;
          b.body.setGravityScale(grav, true);
          // Weightless bodies drift instead of skidding to a stop.
          b.body.setLinearDamping(grav < 1 ? 0.6 : 0.05);
        }
        const lock = isImmobilized(sc.set, this.defs);
        if (lock !== sc.locked) {
          sc.locked = lock;
          b.body.setLinearDamping(lock ? 7 : 0.05);
          b.body.setAngularDamping(lock ? 12 : this.world.dummy.has(e) ? 1.5 : 0.3);
          b.body.lockRotations(lock, true);
          if (lock) {
            b.body.setLinvel({ x: 0, y: Math.min(0, b.body.linvel().y), z: 0 }, true);
            b.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
            sc.grace = 0.3;
          }
        }
        if (sc.locked) {
          const lv = b.body.linvel();
          const speed = Math.hypot(lv.x, lv.y, lv.z);
          sc.grace = Math.max(0, sc.grace - dt);
          if (sc.grace <= 0 && speed > SHATTER_SPEED && speed > sc.prevSpeed + 2) {
            // Something hit the frozen body hard: a kinetic impact (shatter rule).
            this.hit(e, { damage: 10, stun: 0, element: 'kinetic', kinetic: true, inst: null });
          }
          sc.prevSpeed = speed;
        }
      }
      const d = this.world.dummy.get(e);
      if (d && sc.set.size > 0 && isStunned(sc.set, this.defs)) d.stun = Math.max(d.stun, 0.1);
      if (sc.detonation) {
        sc.detonateIn -= dt;
        if (sc.detonateIn <= 0) {
          const det = sc.detonation;
          sc.detonation = null;
          this.explode(this.posOf(e, _b), det, e);
          this.breakEntity(e);
        }
      }
    }
  }

  private spreadFrom(e: Entity, statusId: string): void {
    const def = this.defs.get(statusId);
    const sp = def?.spread;
    if (!def || !sp) return;
    this.posOf(e, _b);
    const n = this.physics.overlapSphere(_b.x, _b.y, _b.z, sp.radius, GROUPS.queryBodies, _arc);
    for (let i = 0; i < n; i++) {
      const o = _arc[i]!;
      if (o === e) continue;
      const osc = this.world.status.get(o);
      if (!osc || osc.set.has(statusId)) continue;
      this.view.sc = osc;
      if (!sp.toTags.some((t) => this.view.has(t))) continue;
      this.applyStatus(o, { status: statusId, magnitude: sp.magnitude, duration: sp.duration }, def.element);
      return; // one target per spread tick keeps fire creeping, not exploding outward
    }
  }

  /** Restores a broken level prop (level reset). */
  restore(e: Entity): void {
    const br = this.world.breakable.get(e);
    const sc = this.world.status.get(e);
    if (sc) {
      sc.set.clear();
      sc.detonation = null;
      sc.detonateIn = 0;
      if (sc.locked) {
        const b = this.world.body.get(e);
        b?.body.lockRotations(false, true);
        b?.body.setLinearDamping(0.05);
        b?.body.setAngularDamping(this.world.dummy.has(e) ? 1.5 : 0.3);
        sc.locked = false;
      }
    }
    if (!br) return;
    br.hp = br.maxHp;
    if (br.broken) {
      br.broken = false;
      this.world.body.get(e)?.body.setEnabled(true);
      const v = this.world.visual.get(e);
      if (v) v.settled = false;
    }
  }
}
