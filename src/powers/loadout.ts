import type { PowerDef } from './schema';

export const ACTIVE_SLOTS = 4;

export type DenyReason = 'empty' | 'cooldown' | 'energy' | null;

export interface EnergyConfig {
  max: number;
  /** Energy per second. */
  regen: number;
  /** Seconds after spending before regen resumes. */
  regenDelay: number;
}

export const DEFAULT_ENERGY: EnergyConfig = { max: 100, regen: 22, regenDelay: 0.7 };

/**
 * Loadout: 4 active slots + 1 movement slot, energy meter and per-power cooldowns.
 * Pure logic (no engine deps) so it is unit-testable and reusable by UI.
 */
export class Loadout {
  readonly slots: (PowerDef | null)[] = new Array<PowerDef | null>(ACTIVE_SLOTS).fill(null);
  movement: PowerDef | null = null;
  energy: number;
  infiniteEnergy = false;
  private regenWait = 0;
  private readonly cooldowns = new Map<string, number>();
  /** Bumped on any slot change so UI can re-render lazily. */
  version = 0;

  constructor(readonly config: EnergyConfig = DEFAULT_ENERGY) {
    this.energy = config.max;
  }

  setSlot(index: number, def: PowerDef | null): void {
    if (index < 0 || index >= ACTIVE_SLOTS) throw new RangeError(`slot ${index}`);
    if (def && def.kind !== 'active') throw new Error(`${def.id} is not an active power`);
    // A power lives in one slot at a time: assigning it elsewhere swaps.
    if (def) {
      const existing = this.slots.findIndex((s) => s?.id === def.id);
      if (existing >= 0 && existing !== index) this.slots[existing] = this.slots[index] ?? null;
    }
    this.slots[index] = def;
    this.version++;
  }

  setMovement(def: PowerDef | null): void {
    if (def && def.kind !== 'movement') throw new Error(`${def.id} is not a movement power`);
    this.movement = def;
    this.version++;
  }

  cost(def: PowerDef, charge = 0): number {
    return def.energyCost + def.energyCostCharged * Math.min(1, Math.max(0, charge));
  }

  cooldownRemaining(id: string): number {
    return this.cooldowns.get(id) ?? 0;
  }

  /** 0..1 fraction of cooldown remaining, for HUD. */
  cooldownFraction(def: PowerDef): number {
    if (def.cooldown <= 0) return 0;
    return Math.min(1, this.cooldownRemaining(def.id) / def.cooldown);
  }

  canActivate(def: PowerDef | null, charge = 0): DenyReason {
    if (!def) return 'empty';
    if (this.cooldownRemaining(def.id) > 0) return 'cooldown';
    if (!this.infiniteEnergy && this.energy < this.cost(def, charge)) return 'energy';
    return null;
  }

  /** Spend energy and start cooldown. Returns false (no side effects) if denied. */
  commit(def: PowerDef, charge = 0): boolean {
    if (this.canActivate(def, charge) !== null) return false;
    this.spend(this.cost(def, charge));
    if (def.cooldown > 0) this.cooldowns.set(def.id, def.cooldown);
    return true;
  }

  /** Continuous drain (e.g. flight boost). Returns false when out of energy. */
  drain(amount: number): boolean {
    if (this.infiniteEnergy) return true;
    if (this.energy <= 0) return false;
    this.spend(amount);
    return true;
  }

  private spend(amount: number): void {
    if (this.infiniteEnergy || amount <= 0) return;
    this.energy = Math.max(0, this.energy - amount);
    this.regenWait = this.config.regenDelay;
  }

  tick(dt: number): void {
    for (const [id, t] of this.cooldowns) {
      const next = t - dt;
      if (next <= 0) this.cooldowns.delete(id);
      else this.cooldowns.set(id, next);
    }
    if (this.infiniteEnergy) {
      this.energy = this.config.max;
      return;
    }
    if (this.regenWait > 0) {
      this.regenWait -= dt;
      return;
    }
    this.energy = Math.min(this.config.max, this.energy + this.config.regen * dt);
  }
}
