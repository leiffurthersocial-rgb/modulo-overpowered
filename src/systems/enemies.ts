import * as THREE from 'three/webgpu';
import type { GameWorld } from '../game/world';
import type { Player } from '../game/player';
import type { Entity } from '../core/ecs';
import type { EnemyDef } from '../content/enemies';

/** Engine-side reactions (telegraph VFX, hit feedback, kill feed). */
export interface EnemyEvents {
  /** An attack started winding up: show the telegraph (`target` = bolt strike point). */
  onWindup(e: Entity, at: THREE.Vector3, def: EnemyDef, target: THREE.Vector3): void;
  /** The attack landed (hitPlayer = the player was inside its radius). */
  onAttack(e: Entity, at: THREE.Vector3, def: EnemyDef, hitPlayer: boolean, target: THREE.Vector3): void;
  onDeath(e: Entity, at: THREE.Vector3, def: EnemyDef): void;
  /** True when nothing static blocks the straight line (ranged attacks need a clear shot). */
  hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean;
  /** Damage the player from `origin` (goes through combat so passives/invulnerability apply). */
  hitPlayer(amount: number, origin: THREE.Vector3, force: number, upward: number): void;
}

const _up = new THREE.Vector3();
const _to = new THREE.Vector3();
/** Reused setter argument (Rapier copies it). */
const _vel = { x: 0, y: 0, z: 0 };

/**
 * Arena enemy brains: chase the player, stop and telegraph, hit, recover.
 * Runs in the fixed step after the dummy system (bodies are dummy bodies, so they
 * self-right, flash and take statuses like any dummy). Control is lost while
 * stunned, frozen, weightless, knocked over or airborne, so every power reads.
 */
export class EnemySystem {
  constructor(
    private readonly world: GameWorld,
    private readonly player: Player,
    private readonly events: EnemyEvents,
  ) {}

  /** When false, enemies stand idle (e.g. on the arena's game-over card). */
  aggressive = true;

  get alive(): number {
    let n = 0;
    const es = this.world.enemy;
    for (let i = 0; i < es.size; i++) if (!es.data[i]!.dead) n++;
    return n;
  }

  fixedUpdate(dt: number): void {
    const es = this.world.enemy;
    if (!this.aggressive) return;
    const p = this.player.pos;
    for (let i = 0; i < es.size; i++) {
      const e = es.entities[i]!;
      const en = es.data[i]!;
      if (en.dead) continue;
      const d = this.world.dummy.get(e);
      const b = this.world.body.get(e);
      const t = this.world.transform.get(e);
      if (!d || !b || !t) continue;
      if (d.hp <= 0) {
        en.dead = true;
        this.events.onDeath(e, t.pos, en.def);
        continue;
      }
      en.cooldown = Math.max(0, en.cooldown - dt);
      en.t -= dt;
      _up.set(0, 1, 0).applyQuaternion(t.quat);
      const sc = this.world.status.get(e);
      const lv = b.body.linvel();
      const disabled =
        d.stun > 0 || this.world.held === e || !!sc?.locked || (sc ? sc.gravity < 0.9 : false) || _up.y < 0.75 || Math.abs(lv.y) > 3;
      if (disabled) {
        // Interrupted: a wind-up never lands once the enemy is staggered or knocked over.
        if (en.state === 'windup') {
          en.state = 'recover';
          en.t = 0.3;
        }
        continue;
      }
      _to.set(p.x - t.pos.x, 0, p.z - t.pos.z);
      const dist = _to.length();
      if (dist > 1e-3) _to.divideScalar(dist);
      const def = en.def;
      let speed = 0;
      if (en.state === 'chase') {
        const bolt = def.attack.kind === 'bolt';
        const canStrike = bolt ? this.events.hasLineOfSight(t.pos, p) : Math.abs(p.y - t.pos.y) < 2.5;
        if (dist < def.attackRange && en.cooldown <= 0 && canStrike) {
          en.state = 'windup';
          en.t = def.windup;
          en.aim.copy(p);
          this.events.onWindup(e, t.pos, def, en.aim);
        } else if (dist < def.minRange) speed = -def.speed * 0.7;
        else speed = dist > def.attackRange * 0.8 ? def.speed : 0;
      } else if (en.state === 'windup') {
        if (en.t <= 0) {
          let hit: boolean;
          if (def.attack.kind === 'bolt') {
            // Strike the marked spot: the player dodges by leaving the telegraph ring.
            hit = Math.hypot(p.x - en.aim.x, p.y - en.aim.y, p.z - en.aim.z) < def.attack.radius;
            if (hit) this.events.hitPlayer(def.attack.damage, en.aim, def.attack.force, def.attack.upward);
          } else {
            // Lunge into the strike so it reads physically, then resolve the hit.
            _vel.x = _to.x * 6;
            _vel.y = 2.5;
            _vel.z = _to.z * 6;
            b.body.setLinvel(_vel, true);
            hit = Math.hypot(p.x - t.pos.x, p.y - t.pos.y, p.z - t.pos.z) < def.attack.radius;
            if (hit) this.events.hitPlayer(def.attack.damage, t.pos, def.attack.force, def.attack.upward);
          }
          this.events.onAttack(e, t.pos, def, hit, en.aim);
          en.state = 'recover';
          en.t = def.recover;
          en.cooldown = def.cooldown;
          continue;
        }
      } else if (en.t <= 0) en.state = 'chase';
      // Steer the horizontal velocity toward the chase velocity; keep gravity's y.
      const k = Math.min(1, def.accel * dt);
      const tx = _to.x * speed;
      const tz = _to.z * speed;
      const lvx = lv.x;
      const lvz = lv.z;
      _vel.x = lvx + (tx - lvx) * k;
      _vel.y = lv.y;
      _vel.z = lvz + (tz - lvz) * k;
      b.body.setLinvel(_vel, true);
      // Face the player (yaw only) so the visor reads. The synced transform already holds
      // the body's rotation, so no extra Rapier read (each one allocates).
      const yaw = Math.atan2(-(p.x - t.pos.x), -(p.z - t.pos.z));
      const r = t.quat;
      const cur = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
      let dy = yaw - cur;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      // Upright enemies (checked above) have ~no pitch/roll spin worth keeping.
      _vel.x = 0;
      _vel.y = dy * 8;
      _vel.z = 0;
      b.body.setAngvel(_vel, true);
    }
  }
}
