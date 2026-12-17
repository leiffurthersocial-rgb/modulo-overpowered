import type { CategoryDef, PowerDef } from './schema';

/** Slots 1–3 hold the primary category's powers, slot 4 one power from a secondary category. */
/** Slots: 0–2 category powers, 3 secondary, 4 movement power, 5 basic attack. */
export const SLOT_COUNT = 6;
export const PRIMARY_SLOTS = 3;
export const SECONDARY_SLOT = 3;
export const MOVEMENT_SLOT = 4;
export const BASIC_SLOT = 5;
/** Seconds after a category swap during which no power can start. */
export const SWAP_TIME = 0.3;

export type DenyReason = 'empty' | 'cooldown' | 'energy' | 'swapping' | 'busy' | null;

export interface EnergyConfig {
  max: number;
  /** Energy per second. */
  regen: number;
  /** Seconds after spending before regen resumes. */
  regenDelay: number;
}

export const DEFAULT_ENERGY: EnergyConfig = { max: 100, regen: 22, regenDelay: 0.7 };

/** What the loadout needs from the content library (kept as an interface so tests can stub it). */
export interface PowerLibrary {
  readonly categories: readonly CategoryDef[];
  powersOf(categoryId: string): PowerDef[];
  power(id: string): PowerDef | undefined;
}

export interface SavedLoadout {
  primary: string;
  secondary: string;
  secondaryPower: string;
  /** Per category: the power ids the player put in slots 1–3 (categories can have more than 3). */
  picks?: Record<string, string[]>;
}

/**
 * Loadout: primary category (slots 1–3) + one secondary power (slot 4), energy
 * meter, per-power cooldowns and the category-swap lock. Pure logic (no engine
 * deps) so it is unit-testable and shared by the HUD, wheel and Powers screen.
 */
export class Loadout {
  readonly slots: (PowerDef | null)[] = new Array<PowerDef | null>(SLOT_COUNT).fill(null);
  primary: CategoryDef;
  energy: number;
  infiniteEnergy = false;
  noCooldowns = false;
  /** Seconds left in the swap transition (powers locked). */
  swapLock = 0;
  private regenWait = 0;
  private readonly cooldowns = new Map<string, number>();
  /** Per category: chosen slot 1–3 power ids. */
  private readonly picks = new Map<string, string[]>();
  /** Bumped on any slot change so UI can re-render lazily. */
  version = 0;

  constructor(
    readonly library: PowerLibrary,
    saved?: Partial<SavedLoadout> | null,
    readonly config: EnergyConfig = DEFAULT_ENERGY,
  ) {
    const first = library.categories[0];
    if (!first) throw new Error('power library has no categories');
    this.primary = first;
    this.energy = config.max;
    if (saved?.picks) for (const [cat, ids] of Object.entries(saved.picks)) if (Array.isArray(ids)) this.picks.set(cat, ids.slice(0, PRIMARY_SLOTS));
    this.setPrimary(saved?.primary ?? first.id, false);
    const sec = saved?.secondaryPower ? library.power(saved.secondaryPower) : undefined;
    if (sec && sec.category !== this.primary.id) this.setSecondary(sec.id);
    else this.ensureSecondary(saved?.secondary);
  }

  get secondary(): PowerDef | null {
    return this.slots[SECONDARY_SLOT] ?? null;
  }

  get movement(): PowerDef | null {
    return this.slots[MOVEMENT_SLOT] ?? null;
  }

  get basic(): PowerDef | null {
    return this.slots[BASIC_SLOT] ?? null;
  }

  /** Slotted (active-role) powers of a category, in order. */
  private actives(categoryId: string): PowerDef[] {
    return this.library.powersOf(categoryId).filter((p) => p.role === 'active');
  }

  /** Passive modifiers of the primary category. */
  get passive(): CategoryDef['passive']['modifiers'] {
    return this.primary.passive.modifiers;
  }

  /** Equips a category in slots 1–3. `animate` starts the swap lock. */
  setPrimary(categoryId: string, animate = true): boolean {
    const cat = this.library.categories.find((c) => c.id === categoryId);
    if (!cat) return false;
    const prev = this.primary;
    this.primary = cat;
    const all = this.library.powersOf(cat.id);
    this.fillPrimary(cat.id);
    this.slots[MOVEMENT_SLOT] = all.find((p) => p.role === 'movement') ?? null;
    this.slots[BASIC_SLOT] = all.find((p) => p.role === 'basic') ?? null;
    // Slot 4 must come from another category: if it now duplicates the primary,
    // hand it the category we just left (keeps both elements one swap away).
    const sec = this.slots[SECONDARY_SLOT];
    if (!sec || sec.category === cat.id) this.ensureSecondary(prev.id !== cat.id ? prev.id : undefined);
    if (animate && prev.id !== cat.id) this.swapLock = SWAP_TIME;
    this.version++;
    return true;
  }

  /** Slots 1–3: the player's picks for the category first, then its remaining powers in order. */
  private fillPrimary(categoryId: string): void {
    const actives = this.actives(categoryId);
    const chosen: PowerDef[] = [];
    for (const id of this.picks.get(categoryId) ?? []) {
      const p = actives.find((a) => a.id === id);
      if (p && !chosen.includes(p)) chosen.push(p);
    }
    for (const p of actives) if (chosen.length < PRIMARY_SLOTS && !chosen.includes(p)) chosen.push(p);
    for (let i = 0; i < PRIMARY_SLOTS; i++) this.slots[i] = chosen[i] ?? null;
  }

  /**
   * Puts a power of its category into slot `slot` (0–2), switching the primary category
   * to it if needed. If the power already sits in another primary slot, the two swap.
   */
  equipPrimary(slot: number, powerId: string): boolean {
    const p = this.library.power(powerId);
    if (!p || p.role !== 'active' || slot < 0 || slot >= PRIMARY_SLOTS) return false;
    if (p.category !== this.primary.id) this.setPrimary(p.category);
    const ids = this.slots.slice(0, PRIMARY_SLOTS).map((s) => s?.id ?? '');
    const from = ids.indexOf(p.id);
    if (from >= 0) ids[from] = ids[slot] ?? '';
    ids[slot] = p.id;
    this.picks.set(p.category, ids.filter((id) => id !== ''));
    this.fillPrimary(p.category);
    this.version++;
    return true;
  }

  /** Equips any power from a non-primary category in slot 4. */
  setSecondary(powerId: string): boolean {
    const p = this.library.power(powerId);
    if (!p || p.category === this.primary.id || p.role !== 'active') return false;
    this.slots[SECONDARY_SLOT] = p;
    this.version++;
    return true;
  }

  private ensureSecondary(preferCategory?: string): void {
    const cats = this.library.categories;
    const pick =
      (preferCategory && preferCategory !== this.primary.id ? cats.find((c) => c.id === preferCategory) : undefined) ??
      cats.find((c) => c.id !== this.primary.id);
    this.slots[SECONDARY_SLOT] = pick ? (this.actives(pick.id)[0] ?? null) : null;
  }

  /** Next/previous category in library order (quick-swap). */
  cycle(dir: 1 | -1): CategoryDef {
    const cats = this.library.categories;
    const i = cats.findIndex((c) => c.id === this.primary.id);
    const next = cats[(i + dir + cats.length) % cats.length]!;
    this.setPrimary(next.id);
    return next;
  }

  toSaved(): SavedLoadout {
    const sec = this.secondary;
    const picks: Record<string, string[]> = {};
    for (const [cat, ids] of this.picks) picks[cat] = ids.slice();
    return { primary: this.primary.id, secondary: sec?.category ?? '', secondaryPower: sec?.id ?? '', picks };
  }

  slotOf(def: PowerDef): number {
    return this.slots.findIndex((s) => s?.id === def.id);
  }

  cost(def: PowerDef, charge = 0): number {
    return def.energyCost + def.energyCostCharged * Math.min(1, Math.max(0, charge));
  }

  /** Highest charge (0..1) the current energy can pay for. */
  affordableCharge(def: PowerDef): number {
    if (this.infiniteEnergy || def.energyCostCharged <= 0) return 1;
    return Math.min(1, Math.max(0, (this.energy - def.energyCost) / def.energyCostCharged));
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
    if (this.swapLock > 0) return 'swapping';
    if (this.cooldownRemaining(def.id) > 0) return 'cooldown';
    if (!this.infiniteEnergy && this.energy < this.cost(def, charge)) return 'energy';
    return null;
  }

  /** Spend energy and start cooldown. Returns false (no side effects) if denied. */
  commit(def: PowerDef, charge = 0): boolean {
    if (this.canActivate(def, charge) !== null) return false;
    this.spend(this.cost(def, charge));
    if (def.cooldown > 0 && !this.noCooldowns) this.cooldowns.set(def.id, def.cooldown);
    return true;
  }

  /** Continuous drain (channels). Returns false when it can't be paid. */
  drain(amount: number): boolean {
    if (this.infiniteEnergy || amount <= 0) return true;
    if (this.energy < amount) {
      this.energy = 0;
      this.regenWait = this.config.regenDelay;
      return false;
    }
    this.spend(amount);
    return true;
  }

  clearCooldowns(): void {
    this.cooldowns.clear();
  }

  private spend(amount: number): void {
    if (this.infiniteEnergy || amount <= 0) return;
    this.energy = Math.max(0, this.energy - amount);
    this.regenWait = this.config.regenDelay;
  }

  tick(dt: number): void {
    if (this.swapLock > 0) this.swapLock = Math.max(0, this.swapLock - dt);
    if (this.noCooldowns) this.cooldowns.clear();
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
