import { z } from 'zod';

export const QUALITY_TIERS = ['low', 'medium', 'high', 'ultra'] as const;
/** Frame rate goals on offer; 0 = no limit (the graphics then aim for 60). */
export const FPS_GOALS = [30, 60, 120, 0] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export const SETTINGS_VERSION = 8;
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
  /** Equipped category + per-category slot picks (older saves' secondary fields are stripped). */
  loadout: z.object({ primary: z.string(), picks: z.record(z.string(), z.array(z.string())).optional() }).optional(),
  /** Volume sliders (0–1). */
  volume: z
    .object({
      master: z.number().min(0).max(1).default(0.8),
      effects: z.number().min(0).max(1).default(1),
      ambience: z.number().min(0).max(1).default(0.7),
      music: z.number().min(0).max(1).default(0.6),
    })
    .default({ master: 0.8, effects: 1, ambience: 0.7, music: 0.6 }),
  /** Camera shake multiplier (0 = off). */
  cameraShake: z.number().min(0).max(1).default(1),
  /** Radial motion blur on dashes and big impacts. */
  motionBlur: z.boolean().default(true),
  /** Adjusts resolution (and the level, when quality is auto) to reach the FPS goal. */
  dynamicResolution: z.boolean().default(true),
  /** Frame rate goal: also the limit. A lower one saves battery and allows better graphics. */
  fpsGoal: z.union([z.literal(30), z.literal(60), z.literal(120), z.literal(0)]).default(0),
  /** HUD scale multiplier. */
  hudScale: z.number().min(0.8).max(1.4).default(1),
  /** Colorblind-safe element palette (elements also differ by icon shape). */
  colorblind: z.boolean().default(false),
  /** First-launch hints were shown (or dismissed). */
  onboarded: z.boolean().default(false),
  /** Full debug overlay (Pause → Debug). */
  debugOverlay: z.boolean().default(false),
  /** Small FPS readout in a corner. */
  showFps: z.boolean().default(false),
  /** Touch layout overrides per control id: offset (px) and scale. */
  touchLayout: z.record(z.string(), z.object({ dx: z.number(), dy: z.number(), scale: z.number().min(0.6).max(1.8) })).default({}),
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
  // v2 stored 4 free slots + a movement slot (flight). v3 uses categories; the old loadout is dropped.
  if (obj.version === 2) {
    delete obj.loadout;
    obj.version = 3;
  }
  // v4 added debugOverlay + showFps (defaults apply).
  if (obj.version === 3) obj.version = 4;
  // v5: every slot comes from the equipped category; the cross-category slot 4 is gone.
  if (obj.version === 4) {
    const l = obj.loadout as Record<string, unknown> | undefined;
    if (l && typeof l === 'object') obj.loadout = { primary: l.primary, picks: l.picks };
    obj.version = 5;
  }
  // v6 added dynamicResolution (default applies).
  if (obj.version === 5) obj.version = 6;
  // v7 added the volume sliders (defaults apply).
  if (obj.version === 6) obj.version = 7;
  // v8 added fpsGoal (default applies).
  if (obj.version === 7) obj.version = 8;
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
