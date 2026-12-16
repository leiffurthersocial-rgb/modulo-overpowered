import { CategoryDefSchema, PowerDefSchema, type CategoryDef, type CategoryInput, type PowerDef, type PowerInput } from '../../powers/schema';
import type { PowerLibrary, SavedLoadout } from '../../powers/loadout';

/**
 * Power library. Every file in src/content/powers/<category>/ and
 * src/content/categories/ is picked up automatically and validated with Zod at
 * startup (and in tests): adding a power = adding one file.
 */
const powerModules = import.meta.glob<{ default: PowerInput }>('./*/*.ts', { eager: true });
const categoryModules = import.meta.glob<{ default: CategoryInput }>('../categories/*.ts', { eager: true });

function parseAll<T>(mods: Record<string, { default: unknown }>, parse: (raw: unknown) => T, label: string): T[] {
  return Object.entries(mods).map(([path, mod]) => {
    try {
      return parse(mod.default);
    } catch (err) {
      throw new Error(`Invalid ${label} in ${path}: ${String(err)}`, { cause: err });
    }
  });
}

export const CATEGORY_LIST: readonly CategoryDef[] = parseAll(categoryModules, (r) => CategoryDefSchema.parse(r), 'category').sort(
  (a, b) => a.order - b.order,
);
export const CATEGORIES: ReadonlyMap<string, CategoryDef> = new Map(CATEGORY_LIST.map((c) => [c.id, c]));

const powerList = parseAll(powerModules, (r) => PowerDefSchema.parse(r), 'power');
export const POWERS: ReadonlyMap<string, PowerDef> = new Map(powerList.map((p) => [p.id, p]));

/** Powers of a category in slot order. */
export function powersOf(categoryId: string): PowerDef[] {
  return powerList.filter((p) => p.category === categoryId).sort((a, b) => a.order - b.order);
}

/** Accent color of a power (override or its category's primary). */
export function powerColor(p: PowerDef): string {
  return p.presentation.color ?? CATEGORIES.get(p.category)?.palette.primary ?? '#ffffff';
}

/** Element of a power (its category's element). */
export function powerElement(p: PowerDef): string {
  return CATEGORIES.get(p.category)?.element ?? p.category;
}

export const LIBRARY: PowerLibrary = {
  categories: CATEGORY_LIST,
  powersOf,
  power: (id) => POWERS.get(id),
};

export const DEFAULT_LOADOUT: SavedLoadout = { primary: 'fire', secondary: 'kinetic', secondaryPower: 'grab_throw' };
