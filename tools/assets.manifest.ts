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
  { key: 'asphalt', ambientCgId: 'Asphalt031', resolution: '1K', tileSize: 6 },
  { key: 'paving', ambientCgId: 'PavingStones138', resolution: '1K', tileSize: 3 },
  { key: 'metal', ambientCgId: 'MetalPlates006', resolution: '1K', tileSize: 2 },
  { key: 'paintedMetal', ambientCgId: 'PaintedMetal004', resolution: '1K', tileSize: 2 },
  { key: 'wood', ambientCgId: 'Planks037A', resolution: '1K', tileSize: 1.5 },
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
