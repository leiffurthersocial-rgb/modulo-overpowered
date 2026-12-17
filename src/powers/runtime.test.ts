import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ActionState, InputSource } from '../input/actions';
import { CATEGORY_LIST } from '../content/powers';
import { Loadout, type PowerLibrary } from './loadout';
import { PowerRuntime } from './runtime';
import { PowerDefSchema, type Feedback, type PowerDef, type PowerInput } from './schema';
import type { AbilityServices } from './primitives';

/** Feedback-only powers: the runtime reports each stage through onFeedback(sfx = stage label). */
const fb = (sfx: string) => ({ sfx });
const base = { category: 'fire', description: '', energyCost: 10, cooldown: 1, presentation: { icon: 'fireball' } };
const RAW: PowerInput[] = [
  { ...base, id: 't_tap', name: 'Tap', order: 1, input: 'tap', castTime: 0.1, recovery: 0.1, stages: [{ on: 'windup', feedback: fb('windup') }, { on: 'activate', feedback: fb('tap') }] },
  {
    ...base,
    id: 't_charge',
    name: 'Charge',
    order: 2,
    input: 'hold_charge',
    charge: { time: 1, min: 0.25 },
    stages: [{ on: 'charge_start', feedback: fb('charge') }, { on: 'activate', feedback: fb('release') }],
  },
  {
    ...base,
    id: 't_channel',
    name: 'Channel',
    order: 3,
    input: 'hold_channel',
    energyCost: 0,
    drainPerSecond: 20,
    channel: { tickInterval: 0.1, maxDuration: 4 },
    stages: [{ on: 'tick', feedback: fb('tick') }, { on: 'activate', feedback: fb('ch') }, { on: 'release', feedback: fb('ch_end') }],
  },
  { ...base, id: 't_move', name: 'Move', role: 'movement', order: 1, input: 'tap', stages: [{ on: 'activate', feedback: fb('move') }] },
  {
    ...base,
    id: 't_basic',
    name: 'Basic',
    role: 'basic',
    order: 1,
    input: 'tap',
    energyCost: 0,
    cooldown: 0,
    recovery: 0.1,
    combo: { steps: 3, window: 0.5 },
    stages: [0, 1, 2].map((step) => ({ on: 'activate' as const, step, feedback: fb(`combo${step}`) })),
  },
];
const DEFS: PowerDef[] = RAW.map((r) => PowerDefSchema.parse(r));
const LIB: PowerLibrary = {
  categories: CATEGORY_LIST.filter((c) => c.id === 'fire'),
  powersOf: (id) => (id === 'fire' ? DEFS : []),
  power: (id) => DEFS.find((d) => d.id === id),
};

function setup() {
  const loadout = new Loadout(LIB, { primary: 'fire' });
  loadout.tick(10); // fill energy
  const log: string[] = [];
  const player = { aimFacing: 0, pos: new THREE.Vector3(), viewYaw: 0, viewPitch: 0, grounded: true, hasStatus: () => false, events: { landed: 0, apex: false } };
  const svc = { player, aim: { dir: new THREE.Vector3(0, 0, -1), point: new THREE.Vector3() } } as unknown as AbilityServices;
  const rt = new PowerRuntime(loadout, svc, { onFeedback: (f: Feedback) => log.push(f.sfx ?? '?') }, () => ({ element: 'fire', color: '#ff0000' }));
  const input = new ActionState();
  const step = (seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      rt.fixedUpdate(1 / 60, input);
      loadout.tick(1 / 60);
      input.consumeEdges();
    }
  };
  const press = (a: Parameters<ActionState['setButton']>[0], down: boolean) => input.setButton(a, InputSource.Script, down);
  return { loadout, rt, log, step, press };
}

describe('PowerRuntime', () => {
  it('tap: windup, then activate after the cast time; cooldown and energy are charged', () => {
    const { rt, log, step, press, loadout } = setup();
    const e0 = loadout.energy;
    press('power1', true);
    step(1 / 60);
    expect(log).toEqual(['windup']);
    step(0.12);
    expect(log).toEqual(['windup', 'tap']);
    expect(loadout.energy).toBeLessThan(e0);
    press('power1', false);
    expect(rt.busy).toBe(true); // recovery
    step(0.2);
    expect(rt.busy).toBe(false);
    press('power1', true);
    step(1 / 60);
    expect(log.filter((l) => l === 'windup')).toHaveLength(1); // still cooling down
  });

  it('hold_charge activates on release', () => {
    const { log, step, press } = setup();
    press('power2', true);
    step(0.5);
    expect(log).toEqual(['charge']);
    press('power2', false);
    step(1 / 30);
    expect(log).toEqual(['charge', 'release']);
  });

  it('hold_charge with a delay: a quick tap casts at charge 0, a long hold builds charge', () => {
    const def = PowerDefSchema.parse({
      ...base,
      id: 't_delay',
      name: 'Delay',
      order: 2,
      input: 'hold_charge',
      charge: { time: 1, min: 0, delay: 0.2 },
      stages: [{ on: 'activate', feedback: fb('go') }],
    });
    const lib: PowerLibrary = { ...LIB, powersOf: (id) => (id === 'fire' ? [DEFS[0]!, def, DEFS[2]!, DEFS[3]!, DEFS[4]!] : []), power: (id) => (id === 't_delay' ? def : LIB.power(id)) };
    const charges: number[] = [];
    const loadout = new Loadout(lib, { primary: 'fire' });
    loadout.tick(10);
    const player = { aimFacing: 0, pos: new THREE.Vector3(), viewYaw: 0, viewPitch: 0, grounded: true, hasStatus: () => false, events: { landed: 0, apex: false } };
    const svc = { player, aim: { dir: new THREE.Vector3(0, 0, -1), point: new THREE.Vector3() } } as unknown as AbilityServices;
    const rt = new PowerRuntime(loadout, svc, { onFeedback: (_f: Feedback, inst) => charges.push(inst.charge) }, () => ({ element: 'fire', color: '#ff0000' }));
    const input = new ActionState();
    const run = (s: number) => {
      for (let t = 0; t < s - 1e-9; t += 1 / 60) {
        rt.fixedUpdate(1 / 60, input);
        loadout.tick(1 / 60);
        input.consumeEdges();
      }
    };
    input.setButton('power2', InputSource.Script, true);
    run(0.15);
    input.setButton('power2', InputSource.Script, false);
    run(0.1);
    expect(charges).toEqual([0]);
    run(2); // cooldown
    input.setButton('power2', InputSource.Script, true);
    run(0.7);
    input.setButton('power2', InputSource.Script, false);
    run(0.1);
    expect(charges).toHaveLength(2);
    expect(charges[1]!).toBeGreaterThan(0.45);
    expect(charges[1]!).toBeLessThan(0.55);
  });

  it('aim.snapToSelf snaps close aims under the caster, leaves far ones alone', () => {
    const def = PowerDefSchema.parse({
      ...base,
      id: 't_aim',
      name: 'Aim',
      order: 2,
      input: 'aim_release',
      aim: { range: 20, snapToSelf: 4 },
      stages: [{ on: 'activate', feedback: fb('go') }],
    });
    const lib: PowerLibrary = { ...LIB, powersOf: (id) => (id === 'fire' ? [DEFS[0]!, def, DEFS[2]!, DEFS[3]!, DEFS[4]!] : []), power: (id) => (id === 't_aim' ? def : LIB.power(id)) };
    const loadout = new Loadout(lib, { primary: 'fire' });
    loadout.tick(10);
    const ground = new THREE.Vector3(2, 0, 1);
    const player = { aimFacing: 0, pos: new THREE.Vector3(0, 0.9, 0), viewYaw: 0, viewPitch: 0, grounded: true, hasStatus: () => false, events: { landed: 0, apex: false } };
    const svc = {
      player,
      aim: { dir: new THREE.Vector3(0, 0, -1), point: new THREE.Vector3() },
      groundTarget: (_r: number, out: THREE.Vector3) => out.copy(ground),
    } as unknown as AbilityServices;
    const targets: THREE.Vector3[] = [];
    const rt = new PowerRuntime(loadout, svc, { onFeedback: (_f: Feedback, inst) => targets.push(inst.targetPoint.clone()) }, () => ({ element: 'fire', color: '#ff0000' }));
    const input = new ActionState();
    const run = (sec: number) => {
      for (let t = 0; t < sec - 1e-9; t += 1 / 60) {
        rt.fixedUpdate(1 / 60, input);
        loadout.tick(1 / 60);
        input.consumeEdges();
      }
    };
    const cast = () => {
      input.setButton('power2', InputSource.Script, true);
      run(0.2);
      input.setButton('power2', InputSource.Script, false);
      run(0.1);
    };
    cast();
    expect(targets[0]!.x).toBe(0);
    expect(targets[0]!.z).toBe(0);
    run(2);
    ground.set(9, 0, 0);
    cast();
    expect(targets[1]!.x).toBe(9);
  });

  it('hold_channel ticks while held and drains energy', () => {
    const { log, step, press, loadout } = setup();
    const e0 = loadout.energy;
    press('power3', true);
    step(0.5);
    press('power3', false);
    step(1 / 30);
    const ticks = log.filter((l) => l === 'tick').length;
    expect(ticks).toBeGreaterThanOrEqual(4);
    expect(log.at(-1)).toBe('ch_end');
    expect(loadout.energy).toBeLessThan(e0);
  });

  it('basic attack advances its combo within the window and resets after it', () => {
    const { log, step, press } = setup();
    for (let i = 0; i < 4; i++) {
      press('attack', true);
      step(1 / 60);
      press('attack', false);
      step(0.2);
    }
    expect(log.filter((l) => l.startsWith('combo'))).toEqual(['combo0', 'combo1', 'combo2', 'combo0']);
    step(1);
    press('attack', true);
    step(1 / 60);
    expect(log.at(-1)).toBe('combo0');
  });

  it('movement has its own button', () => {
    const { log, step, press } = setup();
    press('movement', true);
    step(1 / 60);
    expect(log).toEqual(['move']);
  });
});
