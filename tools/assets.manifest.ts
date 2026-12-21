/**
 * Source-of-truth list of third-party assets. `npm run assets:fetch` downloads
 * these into /assets-src, `npm run assets:build` optimizes them into /public/assets.
 * All sources are CC0. Add an entry here, then record it in /assets/CREDITS.md.
 */
export type Resolution = '1K' | '2K';

export interface MaterialSource {
  /** Key used by the game (src/content/materials.ts). */
  key: string;
  /** Exactly one source: an ambientCG id or a Poly Haven texture id. */
  ambientCgId?: string;
  polyHavenId?: string;
  resolution: Resolution;
  /** World-space size (m) one texture tile covers. */
  tileSize: number;
}

export interface HdriSource {
  key: string;
  polyHavenId: string;
  resolution: '1k' | '2k';
}

export const MATERIALS: MaterialSource[] = [
  { key: 'concrete', ambientCgId: 'Concrete034', resolution: '1K', tileSize: 4 },
  { key: 'asphalt', polyHavenId: 'asphalt_02', resolution: '1K', tileSize: 5 },
  { key: 'paving', polyHavenId: 'large_floor_tiles_02', resolution: '1K', tileSize: 4 },
  { key: 'brick', polyHavenId: 'brick_wall_09', resolution: '1K', tileSize: 3 },
  { key: 'plaster', polyHavenId: 'white_plaster_02', resolution: '1K', tileSize: 4 },
  { key: 'facadeTile', polyHavenId: 'concrete_tile_facade', resolution: '1K', tileSize: 3 },
  { key: 'slabWall', polyHavenId: 'concrete_slab_wall_02', resolution: '1K', tileSize: 3 },
  { key: 'metal', ambientCgId: 'MetalPlates006', resolution: '1K', tileSize: 2 },
  { key: 'paintedMetal', ambientCgId: 'PaintedMetal004', resolution: '1K', tileSize: 2 },
  { key: 'wood', ambientCgId: 'Planks037A', resolution: '1K', tileSize: 1.5 },
];

/** A scanned Poly Haven model, baked down to one small mesh + one 512 px texture set. */
export interface ModelSource {
  /** Key used by the game (`model` on prop archetypes and decor kinds). */
  key: string;
  polyHavenId: string;
  /** Only nodes whose name matches (packs ship several variants side by side). */
  nodes?: RegExp;
  /** Triangle budget after simplification. */
  tris: number;
  /**
   * Final size in metres: a uniform scale, or an exact bounding box [x, y, z] when the
   * model must match a prop collider. The baked mesh is centred on the origin.
   */
  fit: number | [number, number, number];
}

export const MODELS: ModelSource[] = [
  // Props: boxes match the colliders in src/content/props.ts.
  { key: 'car', polyHavenId: 'covered_car', tris: 3200, fit: [1.9, 1.5, 4.5] },
  { key: 'barrier', polyHavenId: 'concrete_road_barrier', tris: 900, fit: [1.6, 0.85, 0.6] },
  { key: 'barrelRed', polyHavenId: 'Barrel_01', tris: 900, fit: [0.84, 1.2, 0.84] },
  { key: 'barrelBlue', polyHavenId: 'barrel_03', tris: 900, fit: [0.84, 1.2, 0.84] },
  { key: 'trashCan', polyHavenId: 'metal_trash_can', nodes: /^metal_trash_can(_handle_(left|right))?$/, tris: 1200, fit: [0.66, 0.95, 0.6] },
  // Set dressing.
  { key: 'utilityBox', polyHavenId: 'utility_box_02', tris: 700, fit: 1.2 },
  { key: 'aircon', polyHavenId: 'exterior_aircon_unit', nodes: /^exterior_aircon_unit$/, tris: 1200, fit: 1.7 },
  { key: 'hydrant', polyHavenId: 'fire_hydrant', nodes: /^fire_hydrant(_cap_0\d)?$/, tris: 1200, fit: 1.1 },
  { key: 'shutter', polyHavenId: 'rollershutter_door', nodes: /^rollershutter_door$/, tris: 600, fit: 1.4 },
  { key: 'shutterGraffiti', polyHavenId: 'rollershutter_door', nodes: /^rollershutter_door_graffiti$/, tris: 600, fit: 1.4 },
];

export const HDRIS: HdriSource[] = [
  { key: 'golden', polyHavenId: 'kloppenheim_06_puresky', resolution: '1k' },
];

/** Poly Haven texture map types we download (API key → our map name). */
export const POLYHAVEN_MAPS: Record<string, string> = {
  Diffuse: 'color',
  nor_gl: 'normal',
  Rough: 'roughness',
  AO: 'ao',
};

/** Where a material's raw maps live under /assets-src. */
export function materialSrcDir(m: MaterialSource): string {
  if (m.polyHavenId) return `polyhaven-tex/${m.polyHavenId}`;
  if (m.ambientCgId) return `ambientcg/${m.ambientCgId}`;
  throw new Error(`material ${m.key} has no source id`);
}

/** Texture maps we keep from an ambientCG archive (suffix → our map name). */
export const AMBIENTCG_MAPS: Record<string, string> = {
  Color: 'color',
  NormalGL: 'normal',
  Roughness: 'roughness',
  Metalness: 'metalness',
  AmbientOcclusion: 'ao',
};

/**
 * Player character: the UAL1 mannequin + clips from UAL1 and UAL2 (same 65-bone
 * skeleton). Raw GLBs live in assets-src/quaternius/ (see docs/ASSETS.md for where
 * to get them); clips not listed here are pruned from the build.
 */
export const CHARACTER = {
  key: 'hero',
  base: 'quaternius/ual1/UAL1_Standard.glb',
  extraAnimationSources: ['quaternius/ual2/UAL2_Standard.glb'],
  clips: [
    'Idle_Loop',
    'Walk_Loop',
    'Jog_Fwd_Loop',
    'Sprint_Loop',
    'Jump_Start',
    'Jump_Loop',
    'Jump_Land',
    'Punch_Cross',
    'Punch_Jab',
    'Spell_Simple_Idle_Loop',
    'Spell_Simple_Shoot',
    'Swim_Idle_Loop',
    'Swim_Fwd_Loop',
    'Roll',
    'Hit_Chest',
    // UAL2
    'OverhandThrow',
    'Walk_Carry_Loop',
    'NinjaJump_Start',
    'NinjaJump_Idle_Loop',
    'NinjaJump_Land',
    'Hit_Knockback',
    'Slide_Loop',
    'Shield_Dash',
    // Milestone 2 action layer
    'Melee_Hook',
    'Slide_Start',
    'Slide_Exit',
    'Sword_Dash',
    'Shield_OneShot',
    'Push_Loop',
    'Pistol_Aim_Neutral',
    'Spell_Simple_Enter',
    'Crouch_Idle_Loop',
  ],
};
