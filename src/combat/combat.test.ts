import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { INTERACTIONS } from '../content/interactions';
import { STATUS_DEFS } from '../content/statuses';
import { GameWorld, makeTransform } from '../game/world';
import type { Physics } from '../physics/physics';
import type { Player } from '../game/player';
import { CombatSystem } from './combat';

/**
 * CombatSystem with real status defs and interaction rules, a body-less world and a
 * physics stub whose overlap query returns every entity within the radius.
 */
function setup(positions: [number, number, number][]) {
  const world = new GameWorld();
  const ents = positions.map((p) => {
    const e = world.entities.create();
    world.transform.add(e, makeTransform(new THREE.Vector3(...p)));
    world.status.add(e, { set: new Map(), tags: new Set(), locked: false, gravity: 1, grace: 0, prevSpeed: 0, fxAcc: 0, detonation: null, detonateIn: 0 });
    return e;
  });
  const physics = {
    overlapSphere: (x: number, y: number, z: number, r: number, _g: number, out: number[]) => {
      let n = 0;
      for (const e of ents) if (world.transform.get(e)!.pos.distanceTo(new THREE.Vector3(x, y, z)) <= r) out[n++] = e;
      return n;
    },
  } as unknown as Physics;
  const player = { pos: new THREE.Vector3(0, 0, 100) } as unknown as Player;
  const fired: string[] = [];
  const damage = new Map<number, number>();
  const combat = new CombatSystem(world, physics, player, STATUS_DEFS, INTERACTIONS, () => ({}), {
    onDamage: (e: number, amount: number) => damage.set(e, (damage.get(e) ?? 0) + amount),
    onInteraction: (rule: { id: string }) => fired.push(rule.id),
    onStatus: () => {},
    onArc: () => {},
    onBreak: () => {},
    onExplode: () => {},
    onPlayerHit: () => {},
  } as unknown as ConstructorParameters<typeof CombatSystem>[6]);
  return { world, combat, ents, fired, damage };
}

const freeze = (combat: CombatSystem, e: number) => combat.applyStatus(e, { status: 'frozen', magnitude: 1, duration: 5 }, 'frost');
const step = (combat: CombatSystem, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) combat.fixedUpdate(1 / 60);
};

describe('interaction propagation', () => {
  it('a shatter cracks the frozen neighbours, which shatter in turn (chain reaction)', () => {
    // A line of frozen dummies 3 m apart: each is only in reach of its neighbours.
    const { combat, ents, fired, damage } = setup([
      [0, 0, 0],
      [3, 0, 0],
      [6, 0, 0],
      [9, 0, 0],
    ]);
    for (const e of ents) freeze(combat, e);
    combat.hit(ents[0]!, { damage: 10, stun: 0, element: 'kinetic', kinetic: true, inst: null });
    expect(fired.filter((id) => id === 'shatter')).toHaveLength(1);
    step(combat, 1);
    expect(fired.filter((id) => id === 'shatter')).toHaveLength(4);
    for (const e of ents) expect(damage.get(e) ?? 0).toBeGreaterThan(20);
  });

  it('waves are staggered, not instant', () => {
    const { combat, ents, fired } = setup([
      [0, 0, 0],
      [3, 0, 0],
    ]);
    for (const e of ents) freeze(combat, e);
    combat.hit(ents[0]!, { damage: 10, stun: 0, element: 'kinetic', kinetic: true, inst: null });
    step(combat, 0.05);
    expect(fired.filter((id) => id === 'shatter')).toHaveLength(1);
    step(combat, 0.2);
    expect(fired.filter((id) => id === 'shatter')).toHaveLength(2);
  });

  it('a lone shatter with nothing frozen nearby stops after one wave', () => {
    const { combat, ents, fired } = setup([
      [0, 0, 0],
      [3, 0, 0],
    ]);
    freeze(combat, ents[0]!);
    combat.hit(ents[0]!, { damage: 10, stun: 0, element: 'kinetic', kinetic: true, inst: null });
    step(combat, 1);
    expect(fired.filter((id) => id === 'shatter')).toHaveLength(1);
  });
});
