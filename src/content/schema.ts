import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** Surface materials. Textured ones are filled in from /assets/manifest.json when streamed. */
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
});
export type MaterialDef = z.infer<typeof MaterialDefSchema>;

export const PartSchema = z.object({
  geometry: z.enum(['box', 'cylinder', 'sphere', 'capsule']),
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
  breakable: z.object({ hp: z.number().positive(), debris: z.enum(['wood', 'metal', 'ice']).default('wood') }).optional(),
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

export const LevelSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.tuple([z.number(), z.number()]),
  spawn: z.object({ pos: vec3, yaw: z.number() }),
  hdri: z.string(),
  /** Sun direction (towards the sun), normalized at load. */
  sun: z.object({ dir: vec3, intensity: z.number(), color: z.string() }),
  blocks: z.array(BlockSchema),
  stairs: z.array(StairsSchema).default([]),
  props: z.array(PropPlacementSchema).default([]),
  stacks: z.array(StackSchema).default([]),
  killY: z.number().default(-50),
});
export type LevelDef = z.infer<typeof LevelSchema>;
export type BlockDef = z.infer<typeof BlockSchema>;
export type StairsDef = z.infer<typeof StairsSchema>;
