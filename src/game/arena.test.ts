import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { Arena, type ArenaStatus } from './arena';
import { ARENA, ENEMY_DEFS, type EnemyDef } from '../content/enemies';
import { PROP_ARCHETYPES } from '../content/props';
import type { Player } from './player';

function setup() {
  const player = { pos: new THREE.Vector3(), knockouts: 0 } as unknown as Player;
  const spawned: EnemyDef[] = [];
  let alive = 0;
  let failNext = 0;
  const events: ArenaStatus['phase'][] = [];
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const arena = new Arena(
    player,
    (def) => {
      if (failNext > 0) {
        failNext--;
        return false;
      }
      spawned.push(def);
      alive++;
      return true;
    },
    () => alive,
    (s) => events.push(s.phase),
    rng,
  );
  const step = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) arena.fixedUpdate(1 / 60);
  };
  const killAll = () => {
    for (const d of spawned.splice(0)) {
      arena.onKill(d);
      alive--;
    }
  };
  return { arena, player, spawned, step, killAll, events, setAlive: (n: number) => (alive = n), failSpawns: (n: number) => (failNext = n) };
}

describe('enemy content', () => {
  it('every enemy uses a dummy archetype and every wave references known enemies', () => {
    for (const def of ENEMY_DEFS.values()) {
      const a = PROP_ARCHETYPES.get(def.archetype);
      expect(a, def.id).toBeDefined();
      expect(a!.dummy).toBe(true);
    }
    for (const w of ARENA.waves) for (const g of w.enemies) expect(ENEMY_DEFS.has(g.id)).toBe(true);
  });
});

describe('Arena', () => {
  it('counts down, then spawns the first wave over time', () => {
    const { arena, spawned, step } = setup();
    arena.start();
    expect(arena.status.phase).toBe('countdown');
    step(3.1);
    expect(arena.status.phase).toBe('fighting');
    expect(arena.status.wave).toBe(1);
    const total = arena.status.remaining;
    expect(total).toBeGreaterThan(0);
    step(10);
    expect(spawned.length).toBe(Math.min(total, ARENA.maxAlive));
  });

  it('clears a wave, scores kills and moves to the next wave after the intermission', () => {
    const { arena, step, killAll } = setup();
    arena.start();
    step(3.1);
    for (let i = 0; i < 20 && arena.status.phase === 'fighting'; i++) {
      step(6);
      killAll();
      step(0.05);
    }
    expect(arena.status.phase).toBe('intermission');
    expect(arena.status.score).toBeGreaterThan(0);
    expect(arena.status.remaining).toBe(0);
    step(ARENA.intermission + 0.1);
    expect(arena.status.phase).toBe('fighting');
    expect(arena.status.wave).toBe(2);
  });

  it('ends the run when the player is knocked out and keeps the best score', () => {
    const { arena, player, step, killAll } = setup();
    arena.start();
    step(3.1);
    step(2);
    killAll();
    const score = arena.status.score;
    (player as unknown as { knockouts: number }).knockouts++;
    step(0.05);
    expect(arena.status.phase).toBe('over');
    expect(arena.status.best).toBe(score);
    arena.stop();
    expect(arena.active).toBe(false);
  });

  it('retries a rejected spawn point instead of losing the enemy', () => {
    const { arena, spawned, step, killAll, failSpawns } = setup();
    arena.start();
    failSpawns(3);
    step(3.1);
    const total = arena.status.remaining;
    for (let i = 0; i < 40 && arena.status.phase === 'fighting'; i++) {
      step(1);
      killAll();
    }
    step(0.1);
    expect(arena.status.kills).toBe(total);
    expect(spawned.length).toBe(0);
    expect(arena.status.phase).toBe('intermission');
  });
});
