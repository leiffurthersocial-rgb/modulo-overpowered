import { MaterialDefSchema, type MaterialDef } from './schema';

/**
 * Greybox material palette. `textureSet` names an entry in the built asset
 * manifest; until the textures stream in (or if they're missing) the flat
 * color + optional TSL grid is used, so the game is playable immediately.
 */
const RAW: MaterialDef[] = [
  { key: 'grid', color: '#8c9096', roughness: 0.85, metalness: 0, grid: { lineColor: '#2b2f36', cell: 1, major: 4 } },
  { key: 'gridDark', color: '#4a4f57', roughness: 0.8, metalness: 0, grid: { lineColor: '#ff9f1c', cell: 2, major: 5 } },
  { key: 'gridOrange', color: '#e0782a', roughness: 0.6, metalness: 0, grid: { lineColor: '#7a3510', cell: 0.5, major: 4 } },
  { key: 'concrete', color: '#c9c6c0', roughness: 0.9, metalness: 0, textureSet: 'concrete' },
  { key: 'concreteDark', color: '#7d7a76', roughness: 0.9, metalness: 0, textureSet: 'concrete' },
  { key: 'asphalt', color: '#ffffff', roughness: 0.95, metalness: 0, textureSet: 'asphalt' },
  { key: 'paving', color: '#ffffff', roughness: 0.9, metalness: 0, textureSet: 'paving' },
  { key: 'metal', color: '#ffffff', roughness: 0.5, metalness: 1, textureSet: 'metal' },
  { key: 'paintedMetal', color: '#3d7bd9', roughness: 0.5, metalness: 0.6, textureSet: 'paintedMetal' },
  { key: 'barrelRed', color: '#d1452f', roughness: 0.5, metalness: 0.5, textureSet: 'paintedMetal' },
  { key: 'wood', color: '#ffffff', roughness: 0.8, metalness: 0, textureSet: 'wood' },
  { key: 'carPaintBlue', color: '#2667ff', roughness: 0.35, metalness: 0.4 },
  { key: 'carPaintYellow', color: '#ffc21a', roughness: 0.35, metalness: 0.4 },
  { key: 'glass', color: '#1a2633', roughness: 0.1, metalness: 0.2 },
  { key: 'rubber', color: '#1b1b1d', roughness: 0.9, metalness: 0 },
  // Training dummies are cool grey so the yellow hero always reads as "the player".
  { key: 'dummy', color: '#a7b0bc', roughness: 0.7, metalness: 0, grid: { lineColor: '#3b4350', cell: 0.25, major: 4 } },
  { key: 'dummyWet', color: '#5f8fc4', roughness: 0.15, metalness: 0, grid: { lineColor: '#21384f', cell: 0.25, major: 4 } },
  { key: 'dummyMetal', color: '#9aa1aa', roughness: 0.35, metalness: 0.9 },
  { key: 'barrelExplosive', color: '#c22a1f', roughness: 0.45, metalness: 0.5, textureSet: 'paintedMetal' },
  { key: 'hazardStripe', color: '#ffc21a', roughness: 0.5, metalness: 0.3, emissive: '#ff9d00', emissiveIntensity: 0.15 },
  { key: 'waterTank', color: '#3f7fb8', roughness: 0.4, metalness: 0.6, textureSet: 'paintedMetal' },
  { key: 'ice', color: '#bfeaff', roughness: 0.08, metalness: 0.1, emissive: '#5fd0ff', emissiveIntensity: 0.35 },
  { key: 'dummyBase', color: '#2a2d33', roughness: 0.6, metalness: 0.3 },
  // Quaternius UAL mannequin's own colors (yellow body, purple joints), kept as the placeholder hero look.
  { key: 'player', color: '#e8a63a', roughness: 0.5, metalness: 0.05 },
  { key: 'playerAccent', color: '#8a4fd6', roughness: 0.4, metalness: 0.1, emissive: '#8a4fd6', emissiveIntensity: 0.25 },
  { key: 'playerSkin', color: '#d9a27c', roughness: 0.7, metalness: 0 },
];

export const MATERIAL_DEFS: ReadonlyMap<string, MaterialDef> = new Map(
  RAW.map((m) => [m.key, MaterialDefSchema.parse(m)] as const),
);
