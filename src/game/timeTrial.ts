import * as THREE from 'three/webgpu';
import type { LevelDef } from '../content/schema';

export type RouteDef = LevelDef['routes'][number];
export type Medal = 'gold' | 'silver' | 'bronze';

/** Best run on a route: time, time at each ring, and a position track for the ghost. */
export interface TrialRecord {
  time: number;
  splits: number[];
  /** x, y, z triples, one every GHOST_DT. */
  path: number[];
}

export const GHOST_DT = 0.1;

/** Ring radius (m). Generous on purpose: the challenge is the line, not threading needles. */
export const RING_RADIUS = 2.4;
const HIT_RADIUS = RING_RADIUS + 0.4;
/** A run is abandoned after this long (s). */
const GIVE_UP = 90;
/** ...or once the player is this far from the next ring (m). */
const STRAY = 60;

export interface TrialEvents {
  start: RouteDef | null;
  /** Ring index just passed (0 = none this step). */
  ring: number;
  /** Seconds ahead (-) or behind (+) the best run at that ring; null without one. */
  delta: number | null;
  finish: { route: RouteDef; time: number; medal: Medal; record: boolean; previous: number | null } | null;
  abandoned: boolean;
}

export function medalFor(time: number, par: number): Medal {
  return time <= par ? 'gold' : time <= par * 1.3 ? 'silver' : 'bronze';
}

/** Squared distance from point `c` to the segment a→b (fast movers can't skip a ring). */
function segDist2(a: THREE.Vector3, b: THREE.Vector3, c: readonly [number, number, number]): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((c[0] - a.x) * dx + (c[1] - a.y) * dy + (c[2] - a.z) * dz) / l2)) : 0;
  const ex = a.x + dx * t - c[0];
  const ey = a.y + dy * t - c[1];
  const ez = a.z + dz * t - c[2];
  return ex * ex + ey * ey + ez * ez;
}

/**
 * Timed movement lines through the city. A route's first ring arms it and the clock starts on leaving it;
 * the rest must be passed in order. Any power is allowed: finding the fastest one is the game.
 */
export class TimeTrial {
  active: RouteDef | null = null;
  /** Next ring to pass. */
  next = 0;
  time = 0;
  readonly events: TrialEvents = { start: null, ring: 0, delta: null, finish: null, abandoned: false };
  /** The start ring just used can't retrigger until the player has left it. */
  private armed = true;
  private readonly splits: number[] = [];
  private readonly path: number[] = [];

  constructor(
    readonly routes: readonly RouteDef[],
    readonly best: Record<string, TrialRecord> = {},
  ) {}

  fixedUpdate(dt: number, from: THREE.Vector3, to: THREE.Vector3): void {
    const ev = this.events;
    ev.start = null;
    ev.ring = 0;
    ev.delta = null;
    ev.finish = null;
    ev.abandoned = false;
    const hit2 = HIT_RADIUS * HIT_RADIUS;
    let atStart: RouteDef | null = null;
    for (const r of this.routes) if (segDist2(from, to, r.points[0]!) < hit2) atStart = r;
    // Finishing wins over restarting, so a loop may end in its own start ring.
    const last = this.active && this.next === this.active.points.length - 1;
    if (last && segDist2(from, to, this.active!.points[this.next]!) < hit2) atStart = null;
    if (!atStart) this.armed = true;
    else if (this.armed) {
      this.armed = false;
      this.active = ev.start = atStart;
      this.next = 1;
      this.time = 0;
      this.splits.length = this.path.length = 0;
      return;
    }
    const route = this.active;
    if (!route) return;
    if (atStart === route && this.next === 1) return; // lined up in the start ring: clock waits
    this.time += dt;
    if (this.path.length / 3 < this.time / GHOST_DT) this.path.push(round(to.x), round(to.y), round(to.z));
    if (segDist2(from, to, route.points[this.next]!) < hit2) {
      const prev = this.best[route.id];
      const ref = prev?.splits[this.next - 1];
      ev.delta = ref === undefined ? null : this.time - ref;
      this.splits.push(round(this.time));
      ev.ring = this.next++;
      if (this.next >= route.points.length) {
        const record = !prev || this.time < prev.time;
        if (record) this.best[route.id] = { time: this.time, splits: [...this.splits], path: [...this.path] };
        ev.finish = { route, time: this.time, medal: medalFor(this.time, route.par), record, previous: prev?.time ?? null };
        this.active = null;
      }
    } else {
      const n = route.points[this.next]!;
      if (this.time > GIVE_UP || Math.hypot(to.x - n[0], to.z - n[2]) > STRAY) this.cancel();
    }
  }

  cancel(): void {
    this.armed = true;
    if (!this.active) return;
    this.active = null;
    this.events.abandoned = true;
  }
}

const round = (n: number): number => Math.round(n * 100) / 100;

const STORE_KEY = 'mo.trials.v1';

/** Saved bests; anything malformed is dropped. */
export function loadTrialRecords(): Record<string, TrialRecord> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, Partial<TrialRecord> | null>;
    const nums = (a: unknown): a is number[] => Array.isArray(a) && a.every((n) => Number.isFinite(n));
    return Object.fromEntries(
      Object.entries(raw).filter((e): e is [string, TrialRecord] => Number.isFinite(e[1]?.time) && nums(e[1]?.splits) && nums(e[1]?.path)),
    );
  } catch {
    return {};
  }
}

export function saveTrialRecords(best: Record<string, TrialRecord>): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(best));
  } catch {
    /* storage unavailable: bests stay in memory */
  }
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _s = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);
const _c = new THREE.Color();
const START = new THREE.Color('#ffc93c').multiplyScalar(1.6);
const NEXT = new THREE.Color('#5ff0ff').multiplyScalar(2.2);
const AFTER = new THREE.Color('#5ff0ff').multiplyScalar(0.5);

/** Ring visuals: one instanced draw call. Idle shows every start; a run shows the next two rings. */
export class TrialRings {
  private readonly mesh: THREE.InstancedMesh;
  private readonly ghost: THREE.Mesh;
  private t = 0;

  constructor(scene: THREE.Scene, private readonly trial: TimeTrial) {
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.InstancedMesh(new THREE.TorusGeometry(RING_RADIUS, 0.09, 6, 40), mat, Math.max(2, trial.routes.length));
    this.mesh.name = 'trialRings';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.mesh.count; i++) this.mesh.setColorAt(i, START);
    // Ghost: the best run replayed as a glowing silhouette, so the rival is always yourself.
    const gm = new THREE.MeshBasicNodeMaterial({ color: '#5ff0ff', transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
    this.ghost = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 1.05, 4, 12), gm);
    this.ghost.visible = false;
    scene.add(this.mesh, this.ghost);
  }

  private updateGhost(on: boolean): void {
    const r = on ? this.trial.active : null;
    const path = r ? this.trial.best[r.id]?.path : undefined;
    const f = this.trial.time / GHOST_DT;
    const i = Math.floor(f) * 3;
    this.ghost.visible = !!path && i + 5 < path.length;
    if (!path || !this.ghost.visible) return;
    const k = f % 1;
    this.ghost.position.set(
      path[i]! + (path[i + 3]! - path[i]!) * k,
      path[i + 1]! + (path[i + 4]! - path[i + 1]!) * k,
      path[i + 2]! + (path[i + 5]! - path[i + 2]!) * k,
    );
  }

  update(dt: number, visible: boolean): void {
    this.updateGhost(visible);
    this.mesh.visible = visible && this.trial.routes.length > 0;
    if (!this.mesh.visible) return;
    this.t += dt;
    const r = this.trial.active;
    const n = r ? Math.min(2, r.points.length - this.trial.next) : this.trial.routes.length;
    for (let i = 0; i < n; i++) {
      const route = r ?? this.trial.routes[i]!;
      const idx = r ? this.trial.next + i : 0;
      const a = route.points[Math.max(0, idx - 1)]!;
      const b = route.points[Math.min(route.points.length - 1, idx === 0 ? 1 : idx)]!;
      _p.fromArray(route.points[idx]!);
      _dir.set(b[0] - a[0], 0, b[2] - a[2]).normalize();
      if (_dir.lengthSq() < 0.5) _dir.copy(_z);
      _q.setFromUnitVectors(_z, _dir);
      const pulse = 1 + Math.sin(this.t * 4 - i) * 0.04;
      _m.compose(_p, _q, _s.setScalar(i > 0 && r ? pulse * 0.8 : pulse));
      this.mesh.setMatrixAt(i, _m);
      this.mesh.setColorAt(i, _c.copy(r ? (i === 0 ? NEXT : AFTER) : START));
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
