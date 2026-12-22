import type { StatusDef } from './schema';

/**
 * Pure status-effect math (no engine dependencies, unit-tested).
 * The engine's StatusSystem stores one StatusSet per entity and turns the
 * returned events into damage, VFX, spreading and physics changes.
 */
export interface StatusInstance {
  id: string;
  magnitude: number;
  /** Seconds left. */
  remaining: number;
  /** Accumulators for dot and spread cadence. */
  dotAcc: number;
  spreadAcc: number;
}

export type StatusSet = Map<string, StatusInstance>;
export type StatusDefs = ReadonlyMap<string, StatusDef>;

export type StatusEvent =
  | { type: 'applied'; status: string; magnitude: number }
  | { type: 'transformed'; from: string; to: string }
  | { type: 'expired'; status: string }
  | { type: 'dot'; status: string; damage: number }
  | { type: 'spread'; status: string }
  | { type: 'arc'; status: string };

/**
 * Applies (or stacks) a status. Returns false if the definition is unknown.
 * Events are appended to `out`.
 */
export function applyStatus(
  set: StatusSet,
  defs: StatusDefs,
  id: string,
  magnitude: number,
  duration: number,
  out: StatusEvent[],
): boolean {
  const def = defs.get(id);
  if (!def) return false;
  let inst = set.get(id);
  if (inst) {
    inst.magnitude =
      def.stacking === 'add' ? Math.min(def.maxMagnitude, inst.magnitude + magnitude) : Math.min(def.maxMagnitude, Math.max(inst.magnitude, magnitude));
    inst.remaining = Math.max(inst.remaining, duration);
  } else {
    inst = { id, magnitude: Math.min(def.maxMagnitude, magnitude), remaining: duration, dotAcc: 0, spreadAcc: 0 };
    set.set(id, inst);
  }
  out.push({ type: 'applied', status: id, magnitude: inst.magnitude });
  if (def.arc) out.push({ type: 'arc', status: id });
  if (def.becomes && inst.magnitude >= def.becomes.at - 1e-6) {
    set.delete(id);
    out.push({ type: 'transformed', from: id, to: def.becomes.status });
    applyStatus(set, defs, def.becomes.status, 1, def.becomes.duration, out);
  }
  return true;
}

export function removeStatus(set: StatusSet, id: string, out?: StatusEvent[]): boolean {
  if (!set.delete(id)) return false;
  out?.push({ type: 'expired', status: id });
  return true;
}

/** Advances timers. `rng` returns [0, 1) (injected so tests are deterministic). */
export function tickStatuses(set: StatusSet, defs: StatusDefs, dt: number, rng: () => number, out: StatusEvent[]): void {
  for (const inst of set.values()) {
    const def = defs.get(inst.id);
    if (!def) {
      set.delete(inst.id);
      continue;
    }
    inst.remaining -= dt;
    if (def.decayPerSecond > 0) inst.magnitude -= def.decayPerSecond * dt;
    if (def.dot) {
      inst.dotAcc += dt;
      while (inst.dotAcc >= def.dot.interval) {
        inst.dotAcc -= def.dot.interval;
        out.push({ type: 'dot', status: inst.id, damage: def.dot.damagePerSecond * def.dot.interval * inst.magnitude });
      }
    }
    if (def.spread) {
      inst.spreadAcc += dt;
      while (inst.spreadAcc >= def.spread.interval) {
        inst.spreadAcc -= def.spread.interval;
        if (rng() < def.spread.chance) out.push({ type: 'spread', status: inst.id });
      }
    }
    if (inst.remaining <= 0 || inst.magnitude <= 0) {
      set.delete(inst.id);
      out.push({ type: 'expired', status: inst.id });
    }
  }
}

/** Combined movement multiplier from slowing statuses (1 = unaffected, 0 = can't move). */
export function moveMultiplier(set: StatusSet, defs: StatusDefs): number {
  let m = 1;
  for (const inst of set.values()) {
    const def = defs.get(inst.id);
    if (!def) continue;
    if (def.immobilize) return 0;
    if (def.slowPerMagnitude > 0) m *= Math.max(0, 1 - def.slowPerMagnitude * inst.magnitude);
  }
  return m;
}

export function knockbackMultiplier(set: StatusSet, defs: StatusDefs): number {
  let m = 1;
  for (const inst of set.values()) m *= defs.get(inst.id)?.knockbackTaken ?? 1;
  return m;
}

/** Gravity multiplier from statuses: the lowest active `gravityScale` (1 = normal). */
export function gravityMultiplier(set: StatusSet, defs: StatusDefs): number {
  let g = 1;
  for (const inst of set.values()) g = Math.min(g, defs.get(inst.id)?.gravityScale ?? 1);
  return g;
}

export function isStunned(set: StatusSet, defs: StatusDefs): boolean {
  for (const inst of set.values()) if (defs.get(inst.id)?.stun) return true;
  return false;
}

export function isImmobilized(set: StatusSet, defs: StatusDefs): boolean {
  for (const inst of set.values()) if (defs.get(inst.id)?.immobilize) return true;
  return false;
}
