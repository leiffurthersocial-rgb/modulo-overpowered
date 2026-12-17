import * as THREE from 'three/webgpu';
import { ARENA, ENEMY_DEFS, type EnemyDef } from '../content/enemies';
import type { Player } from './player';

export type ArenaPhase = 'off' | 'countdown' | 'fighting' | 'intermission' | 'over';

/** What the HUD shows; mutated in place and re-emitted on change. */
export interface ArenaStatus {
  phase: ArenaPhase;
  wave: number;
  /** Enemies still to defeat this wave (alive + queued). */
  remaining: number;
  score: number;
  kills: number;
  /** Seconds survived. */
  time: number;
  /** Countdown / intermission seconds left. */
  timer: number;
  best: number;
}

const _p = new THREE.Vector3();

/**
 * Arena mode: waves of enemies around the plaza. Owns only pacing and score;
 * spawning and despawning go through callbacks so the game keeps entity ownership.
 * Runs in the fixed step after the enemy system.
 */
export class Arena {
  readonly status: ArenaStatus = { phase: 'off', wave: 0, remaining: 0, score: 0, kills: 0, time: 0, timer: 0, best: 0 };
  private queue: string[] = [];
  private spawnTimer = 0;
  private knockoutsAtStart = 0;
  private dirty = false;

  constructor(
    private readonly player: Player,
    /** Returns false when the point is unusable (inside geometry, on a roof); the enemy is retried. */
    private readonly spawn: (def: EnemyDef, at: THREE.Vector3) => boolean,
    private readonly alive: () => number,
    private readonly changed: (s: ArenaStatus) => void,
    private readonly rng: () => number = Math.random,
  ) {}

  get active(): boolean {
    return this.status.phase !== 'off';
  }

  start(): void {
    const s = this.status;
    s.phase = 'countdown';
    s.wave = 0;
    s.remaining = 0;
    s.score = 0;
    s.kills = 0;
    s.time = 0;
    s.timer = 3;
    this.queue.length = 0;
    this.spawnTimer = 0;
    this.dirty = false;
    this.knockoutsAtStart = this.player.knockouts;
    this.changed(s);
  }

  stop(): void {
    this.status.phase = 'off';
    this.queue.length = 0;
    this.changed(this.status);
  }

  onKill(def: EnemyDef): void {
    const s = this.status;
    if (s.phase !== 'fighting' && s.phase !== 'intermission') return;
    s.kills++;
    s.score += Math.round(def.score * (1 + 0.15 * (s.wave - 1)));
    s.remaining = Math.max(0, s.remaining - 1);
    this.dirty = true;
  }

  fixedUpdate(dt: number): void {
    const s = this.status;
    if (s.phase === 'off' || s.phase === 'over') return;
    if (this.player.knockouts !== this.knockoutsAtStart) {
      s.phase = 'over';
      s.best = Math.max(s.best, s.score);
      this.queue.length = 0;
      this.changed(s);
      return;
    }
    const prevSecond = Math.floor(s.timer);
    if (s.phase !== 'countdown') s.time += dt;
    if (s.phase === 'countdown' || s.phase === 'intermission') {
      s.timer -= dt;
      if (s.timer <= 0) this.beginWave(s.wave);
      else if (Math.floor(s.timer) !== prevSecond) this.dirty = true;
    } else if (s.phase === 'fighting') {
      this.spawnTimer -= dt;
      if (this.queue.length > 0 && this.spawnTimer <= 0 && this.alive() < ARENA.maxAlive) {
        const id = this.queue.pop()!;
        const def = ENEMY_DEFS.get(id);
        if (!def) {
          // Unknown id (validated in tests, but never stall a wave on it).
          s.remaining = Math.max(0, s.remaining - 1);
          this.dirty = true;
        } else if (!this.spawn(def, this.spawnPoint(_p))) {
          this.queue.unshift(id); // try again at another point shortly
        }
        this.spawnTimer = 0.45;
      }
      if (this.queue.length === 0 && this.alive() === 0) {
        s.phase = 'intermission';
        s.timer = ARENA.intermission;
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.dirty = false;
      this.changed(s);
    }
  }

  /** Starts wave `index` (0-based); waves past the list loop with more enemies. */
  private beginWave(index: number): void {
    const s = this.status;
    const waves = ARENA.waves;
    const w = waves[index % waves.length]!;
    const loop = Math.floor(index / waves.length);
    this.queue.length = 0;
    for (const g of w.enemies) {
      const n = Math.round(g.count * (1 + ARENA.loopGrowth * loop));
      for (let i = 0; i < n; i++) this.queue.push(g.id);
    }
    // Shuffle so mixed waves arrive mixed.
    for (let i = this.queue.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [this.queue[i], this.queue[j]] = [this.queue[j]!, this.queue[i]!];
    }
    s.wave = index + 1;
    s.remaining = this.queue.length;
    s.phase = 'fighting';
    s.timer = 0;
    this.spawnTimer = 0.6;
    this.changed(s);
  }

  /** A point on the spawn ring, preferring spots away from the player. */
  private spawnPoint(out: THREE.Vector3): THREE.Vector3 {
    const p = this.player.pos;
    let best = 0;
    for (let i = 0; i < 6; i++) {
      const a = this.rng() * Math.PI * 2;
      const x = Math.cos(a) * ARENA.spawnRadius;
      const z = Math.sin(a) * ARENA.spawnRadius;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > best) {
        best = d;
        out.set(x, 1.3, z);
      }
      if (d > 18) break;
    }
    return out;
  }
}
