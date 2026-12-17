import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { EnemySystem, type EnemyEvents } from './enemies';
import { ComponentStore } from '../core/ecs';
import { ENEMY_DEFS } from '../content/enemies';
import type { Enemy, GameWorld } from '../game/world';
import type { Player } from '../game/player';

/** Minimal stand-ins for the components the enemy brain reads (no Rapier needed). */
function setup(id: string, enemyAt: THREE.Vector3) {
  const def = ENEMY_DEFS.get(id)!;
  const vel = { x: 0, y: 0, z: 0 };
  const body = {
    linvel: () => vel,
    setLinvel: (v: { x: number; y: number; z: number }) => Object.assign(vel, v),
    setAngvel: () => {},
  };
  const enemy = new ComponentStore<Enemy>();
  enemy.add(1, { def, state: 'chase', t: 0, cooldown: 0, aim: new THREE.Vector3(), dead: false });
  const world = {
    enemy,
    held: -1,
    dummy: { get: () => dummy },
    body: { get: () => ({ body }) },
    transform: { get: () => ({ pos: enemyAt, quat: new THREE.Quaternion() }) },
    status: { get: () => undefined },
  } as unknown as GameWorld;
  const player = { pos: new THREE.Vector3() } as unknown as Player;
  const hits: number[] = [];
  const windups: THREE.Vector3[] = [];
  const strikes: THREE.Vector3[] = [];
  const dummy = { hp: def.hp, stun: 0 };
  const sight = { clear: true };
  const events: EnemyEvents = {
    onWindup: (_e, _at, _d, target) => windups.push(target.clone()),
    onAttack: (_e, _at, _d, _hit, target) => strikes.push(target.clone()),
    onDeath: () => {},
    hitPlayer: (amount) => hits.push(amount),
    hasLineOfSight: () => sight.clear,
  };
  const sys = new EnemySystem(world, player, events);
  const step = (s: number) => {
    for (let t = 0; t < s; t += 1 / 60) sys.fixedUpdate(1 / 60);
  };
  return { def, player, hits, windups, strikes, dummy, sight, step, vel, en: enemy.data[0]! };
}

describe('EnemySystem: bolt attacks', () => {
  it('marks the player position and hits if they stay', () => {
    const s = setup('arcer', new THREE.Vector3(0, 0, -12));
    s.step(1 / 60);
    expect(s.en.state).toBe('windup');
    expect(s.windups[0]!.toArray()).toEqual([0, 0, 0]);
    s.step(s.def.windup + 0.05);
    expect(s.hits).toEqual([s.def.attack.damage]);
    // The strike lands on the telegraphed point.
    expect(s.strikes[0]!.toArray()).toEqual(s.windups[0]!.toArray());
  });

  it('holds its fire without line of sight', () => {
    const s = setup('arcer', new THREE.Vector3(0, 0, -12));
    s.sight.clear = false;
    s.step(1);
    expect(s.en.state).toBe('chase');
    expect(s.windups).toEqual([]);
  });

  it('a stun during the wind-up cancels the strike', () => {
    const s = setup('arcer', new THREE.Vector3(0, 0, -12));
    s.step(1 / 60);
    s.dummy.stun = 1;
    s.step(s.def.windup + 0.05);
    expect(s.hits).toEqual([]);
    expect(s.en.state).toBe('recover');
  });

  it('stands still between its minimum range and its attack distance', () => {
    const s = setup('arcer', new THREE.Vector3(0, 0, -11));
    s.en.cooldown = 10;
    s.step(1);
    expect(Math.abs(s.vel.z)).toBeLessThan(0.05);
  });

  it('misses when the player leaves the marked ring before it lands', () => {
    const s = setup('arcer', new THREE.Vector3(0, 0, -12));
    s.step(1 / 60);
    s.player.pos.set(s.def.attack.radius + 1, 0, 0);
    s.step(s.def.windup + 0.05);
    expect(s.hits).toEqual([]);
    expect(s.en.state).toBe('recover');
  });

  it('backs off when the player is inside its minimum range', () => {
    const s = setup('arcer', new THREE.Vector3(0, 0, -4));
    s.en.cooldown = 10;
    s.step(0.5);
    // Moving away from the player at the origin = toward -z.
    expect(s.vel.z).toBeLessThan(0);
  });

  it('melee archetypes still hit around themselves', () => {
    const s = setup('brawler', new THREE.Vector3(0, 0, -1.5));
    s.step(1 / 60);
    expect(s.en.state).toBe('windup');
    s.step(s.def.windup + 0.05);
    expect(s.hits).toEqual([s.def.attack.damage]);
  });
});
