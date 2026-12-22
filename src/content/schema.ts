import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** Surface materials. Textured ones are filled in from /assets/manifest.json when streamed. */
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const MaterialDefSchema = z.object({
  key: z.string(),
  /** Base tint (multiplied with texture if present). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  roughness: z.number().min(0).max(1),
  metalness: z.number().min(0).max(1),
  /** ambientCG texture set key from the asset manifest, if any. */
  textureSet: z.string().optional(),
  /** Procedural TSL grid overlay (prototype look). */
  grid: z
    .object({ lineColor: z.string(), cell: z.number().positive(), major: z.number().int().positive() })
    .optional(),
  emissive: z.string().optional(),
  emissiveIntensity: z.number().optional(),
  /**
   * Procedural "premium greybox" surface (src/render/surfaces.ts), in world space so
   * nothing stretches. The texture set, if any, then only adds normal-map micro detail.
   */
  style: z
    .discriminatedUnion('type', [
      z.object({
        /** Tiles / slabs / wall panels with anti-aliased joints and per-tile tone variation. */
        type: z.literal('slabs'),
        /** Tile size (m) along the surface's two axes. */
        cell: z.tuple([z.number().positive(), z.number().positive()]),
        joint: z.number().nonnegative().default(0.02),
        jointColor: hexColor.default('#2a2b2e'),
        /** ±tone variation per tile (0..0.3). */
        variation: z.number().min(0).max(0.5).default(0.06),
        /** Every Nth-ish tile uses this accent tone (random, `accentChance`). */
        accent: hexColor.optional(),
        accentChance: z.number().min(0).max(1).default(0.15),
        /** Rows offset by half a tile (brick / running bond). */
        stagger: z.boolean().default(false),
        /** Large-scale grime noise amount. */
        grime: z.number().min(0).max(0.5).default(0.08),
        /** Share of up-facing area covered by glossy rain puddles (0 = dry). */
        wet: z.number().min(0).max(0.6).default(0),
      }),
      z.object({
        /** Building facade: floor bands and a window grid on vertical faces, plain roof on top. */
        type: z.literal('facade'),
        floor: z.number().positive().default(3.6),
        bay: z.number().positive().default(2.8),
        /** Height of the plain ground-floor band (m). */
        base: z.number().nonnegative().default(4.4),
        glass: hexColor.default('#1c2733'),
        lit: hexColor.default('#ffb46b'),
        litChance: z.number().min(0).max(1).default(0.07),
        litIntensity: z.number().nonnegative().default(0.55),
        roof: hexColor.optional(),
        grime: z.number().min(0).max(0.5).default(0.1),
        /** Ground floor reads as a shopfront: big glazing, a fascia band, warm interiors. */
        shops: z.boolean().default(true),
        /** Wall areas use the scanned texture set (albedo, roughness, normal) instead of a flat colour. */
        scan: z.boolean().default(false),
        /** Brightness multiplier on the scanned albedo (scans are often darker than wanted). */
        gain: z.number().positive().default(1),
      }),
      z.object({
        /** Scanned PBR set in world scale, with macro drift, grime and puddles to hide the tiling. */
        type: z.literal('scan'),
        gain: z.number().positive().default(1),
        /** Normal map strength. */
        bump: z.number().nonnegative().default(1),
        grime: z.number().min(0).max(0.5).default(0.12),
        wet: z.number().min(0).max(0.6).default(0),
      }),
    ])
    .optional(),
  /** Darkens vertical faces toward the ground over this height (m): cheap contact AO. */
  contactAO: z.number().nonnegative().default(0),
  /** < 1 makes the material translucent (ice); depth still written, so keep it to solid shapes. */
  opacity: z.number().min(0.1).max(1).default(1),
  /** Use the texture set only for normal micro detail (flat paint colour + def roughness). */
  detailOnly: z.boolean().default(false),
  /** Fresnel rim glow (ice, glass): emissive added at grazing angles. */
  rim: z.object({ color: hexColor, power: z.number().positive().default(2.5), intensity: z.number().nonnegative().default(1) }).optional(),
});
export type MaterialDef = z.infer<typeof MaterialDefSchema>;

export const PartSchema = z.object({
  geometry: z.enum(['box', 'cylinder', 'sphere', 'capsule', 'cone', 'ico']),
  /** box: [w,h,d]; cylinder/capsule: [r, h, 0]; sphere: [r,0,0]. */
  size: vec3,
  material: z.string(),
  offset: vec3.default([0, 0, 0]),
  /** Euler degrees. */
  rotation: vec3.default([0, 0, 0]),
});
export type PartDef = z.infer<typeof PartSchema>;

export const PropArchetypeSchema = z.object({
  id: z.string(),
  label: z.string(),
  collider: z.object({ shape: z.enum(['box', 'cylinder', 'ball', 'capsule']), size: z.array(z.number()).min(1).max(3) }),
  mass: z.number().positive(),
  parts: z.array(PartSchema).min(1),
  /** Scanned model from the asset manifest, centred on the collider; `parts` is the fallback. */
  model: z.string().optional(),
  grabbable: z.boolean().default(true),
  /** Training dummies get health, stun and auto-reset. */
  dummy: z.boolean().default(false),
  /** Max instances pre-allocated for rendering. */
  capacity: z.number().int().positive().default(64),
  friction: z.number().optional(),
  restitution: z.number().optional(),
  /**
   * Material tags read by statuses and the interaction table
   * (src/content/interactions.ts): flammable, metal, wet, explosive, frozen…
   */
  tags: z.array(z.string()).default([]),
  /** Breakable props take damage and break (shatter / splinter) at 0 hp. */
  breakable: z.object({ hp: z.number().positive(), debris: z.enum(['wood', 'metal', 'ice', 'concrete']).default('wood') }).optional(),
  /** 'fixed' bodies never move (summoned ice walls). */
  body: z.enum(['dynamic', 'fixed']).default('dynamic'),
  /** Listed in the sandbox spawn menu. */
  spawnable: z.boolean().default(true),
});
export type PropArchetype = z.infer<typeof PropArchetypeSchema>;

const BlockSchema = z.object({
  /** Center position (m). */
  pos: vec3,
  size: vec3,
  /** Euler degrees. */
  rot: vec3.default([0, 0, 0]),
  material: z.string(),
  tag: z.string().optional(),
  /** Decals (road paint) skip physics and shadow casting. */
  collider: z.boolean().default(true),
  castShadow: z.boolean().default(true),
});

const StairsSchema = z.object({
  /** Position of the bottom step's front-center at ground level. */
  pos: vec3,
  /** Yaw in degrees; 0 = climbing toward -Z. */
  yaw: z.number().default(0),
  steps: z.number().int().positive(),
  width: z.number().positive(),
  rise: z.number().positive(),
  run: z.number().positive(),
  material: z.string(),
});

const PropPlacementSchema = z.object({
  archetype: z.string(),
  pos: vec3,
  yaw: z.number().default(0),
});

const StackSchema = z.object({
  archetype: z.string(),
  /** Base center position. */
  pos: vec3,
  /** Columns × layers × rows. */
  count: vec3,
  spacing: z.number().positive(),
  yaw: z.number().default(0),
});

/** Static set dressing: parts merged into the level's static meshes (one draw call per material). */
export const DecorKindSchema = z.object({
  id: z.string(),
  parts: z.array(PartSchema).default([]),
  /** Scanned model from the asset manifest (instanced), standing on the placement point. */
  model: z.string().optional(),
  /** Off for flat things on a wall: their shadow is invisible but costs a redraw per cascade. */
  castShadow: z.boolean().default(true),
  /** Optional static collider (local to the item). */
  collider: z.object({ shape: z.enum(['box', 'cylinder']), size: vec3, offset: vec3.default([0, 0, 0]) }).optional(),
});
export type DecorKind = z.infer<typeof DecorKindSchema>;

const DecorPlacementSchema = z.object({ kind: z.string(), pos: vec3, yaw: z.number().default(0) });

export const LevelSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.tuple([z.number(), z.number()]),
  spawn: z.object({ pos: vec3, yaw: z.number() }),
  hdri: z.string(),
  /** Rotation of the sky/IBL about Y (degrees), to line its sun up with `sun.dir`. */
  hdriRotation: z.number().default(0),
  /** Sun direction (towards the sun), normalized at load. */
  sun: z.object({ dir: vec3, intensity: z.number(), color: z.string() }),
  /** Look of the time of day: haze, exposure and how strongly the HDRI lights the scene. */
  atmosphere: z
    .object({
      fogColor: z.string().default('#c9b9a8'),
      fogDensity: z.number().nonnegative().default(0.003),
      /** Ground fog below heightFogTop (m) that thickens with distance (0 = off). */
      heightFogDensity: z.number().nonnegative().default(0),
      heightFogTop: z.number().default(10),
      exposure: z.number().positive().default(1),
      envIntensity: z.number().nonnegative().default(0.8),
      skyIntensity: z.number().nonnegative().default(1),
      /** HDRI luminance cap (removes the sun hotspot from diffuse IBL). */
      skyClamp: z.number().positive().default(8),
    })
    .default({ fogColor: '#c9b9a8', fogDensity: 0.003, heightFogDensity: 0, heightFogTop: 10, exposure: 1, envIntensity: 0.8, skyIntensity: 1, skyClamp: 8 }),
  blocks: z.array(BlockSchema),
  stairs: z.array(StairsSchema).default([]),
  props: z.array(PropPlacementSchema).default([]),
  stacks: z.array(StackSchema).default([]),
  decor: z.array(DecorPlacementSchema).default([]),
  /** Timed movement lines: rings to pass in order; `par` seconds earns gold. */
  routes: z.array(z.object({ id: z.string(), name: z.string(), par: z.number().positive(), points: z.array(vec3).min(2) })).default([]),
  killY: z.number().default(-50),
});
export type LevelDef = z.infer<typeof LevelSchema>;
export type BlockDef = z.infer<typeof BlockSchema>;
export type StairsDef = z.infer<typeof StairsSchema>;
