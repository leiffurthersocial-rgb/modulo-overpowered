import { z } from 'zod';

export const QUALITY_TIERS = ['low', 'medium', 'high', 'ultra'] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export const SETTINGS_VERSION = 2;
const KEY = 'modulo-overpowered:settings';

export const SettingsSchema = z.object({
  version: z.literal(SETTINGS_VERSION),
  quality: z.enum(['auto', ...QUALITY_TIERS]).default('auto'),
  /** Look sensitivity multiplier (1 = default). */
  sensitivity: z.number().min(0.1).max(4).default(1),
  invertY: z.boolean().default(false),
  /** Touch control scale (0.8–1.4). */
  touchScale: z.number().min(0.7).max(1.5).default(1),
  fov: z.number().min(55).max(100).default(70),
  loadout: z
    .object({ slots: z.array(z.string().nullable()).length(4), movement: z.string().nullable() })
    .optional(),
});
export type Settings = z.infer<typeof SettingsSchema>;

export function defaultSettings(): Settings {
  return SettingsSchema.parse({ version: SETTINGS_VERSION });
}

/** Upgrades older saved shapes. Each step handles one version bump. */
export function migrate(raw: unknown): Settings {
  if (!raw || typeof raw !== 'object') return defaultSettings();
  const obj = { ...(raw as Record<string, unknown>) };
  // v1 stored `mouseSensitivity` in radians/pixel and had no version.
  if (obj.version === undefined || obj.version === 1) {
    if (typeof obj.mouseSensitivity === 'number') obj.sensitivity = obj.mouseSensitivity / 0.0022;
    delete obj.mouseSensitivity;
    obj.version = 2;
  }
  const parsed = SettingsSchema.safeParse(obj);
  return parsed.success ? parsed.data : defaultSettings();
}

/** Storage is optional (private mode, quota, sandboxed iframes): never throw. */
export function loadSettings(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Settings {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s: Settings, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): boolean {
  try {
    storage?.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}
