import type { z } from 'zod';
import { MaterialDefSchema, type MaterialDef } from './schema';

/**
 * Greybox material palette. `textureSet` names an entry in the built asset
 * manifest; until the textures stream in (or if they're missing) the flat
 * color + optional TSL grid is used, so the game is playable immediately.
 */
const RAW: z.input<typeof MaterialDefSchema>[] = [
  // ---- World (ADR-016 "premium greybox"): procedural, world-space, warm neutral greys.
  // Scanned texture sets only add normal-map micro detail to styled materials.
  {
    key: 'ground',
    color: '#a39d95',
    roughness: 0.94,
    metalness: 0,
    textureSet: 'concrete',
    style: { type: 'slabs', cell: [3, 3], joint: 0.03, jointColor: '#625d57', variation: 0.05, grime: 0.16, wet: 0.1 },
  },
  {
    key: 'paving',
    // Kept below the sunlit-white band so additive VFX have headroom on it.
    color: '#bdb3a5',
    roughness: 0.88,
    metalness: 0,
    textureSet: 'concrete',
    style: { type: 'slabs', cell: [1.5, 0.75], joint: 0.014, jointColor: '#69635b', variation: 0.06, accent: '#a99f92', accentChance: 0.12, stagger: true, grime: 0.14, wet: 0.14 },
  },
  {
    key: 'asphalt',
    color: '#403e3c',
    roughness: 0.95,
    metalness: 0,
    textureSet: 'asphalt',
    style: { type: 'slabs', cell: [8, 8], joint: 0, variation: 0.03, grime: 0.2, wet: 0.15 },
  },
  {
    key: 'curb',
    color: '#bab4aa',
    roughness: 0.9,
    metalness: 0,
    textureSet: 'concrete',
    style: { type: 'slabs', cell: [1.5, 1.5], joint: 0.02, jointColor: '#77716a', variation: 0.04, grime: 0.08 },
  },
  {
    key: 'concrete',
    color: '#c2bcb3',
    roughness: 0.84,
    metalness: 0,
    textureSet: 'concrete',
    contactAO: 2.2,
    style: { type: 'slabs', cell: [3, 1.5], joint: 0.016, jointColor: '#8a847c', variation: 0.035, grime: 0.1 },
  },
  {
    key: 'concreteDark',
    color: '#7f7a74',
    roughness: 0.82,
    metalness: 0,
    textureSet: 'concrete',
    contactAO: 2.2,
    style: { type: 'slabs', cell: [3, 1.5], joint: 0.016, jointColor: '#4d4945', variation: 0.04, grime: 0.1 },
  },
  {
    key: 'wallPanel',
    color: '#5d6066',
    roughness: 0.78,
    metalness: 0.05,
    textureSet: 'concrete',
    contactAO: 3,
    style: { type: 'slabs', cell: [4, 2], joint: 0.035, jointColor: '#2c2e32', variation: 0.04, grime: 0.08 },
  },
  { key: 'facade', color: '#d8d1c6', roughness: 0.82, metalness: 0, textureSet: 'concrete', contactAO: 4, style: { type: 'facade', floor: 3.6, bay: 2.8, roof: '#a39c92' } },
  {
    key: 'facadeWarm',
    color: '#c79c78',
    roughness: 0.85,
    metalness: 0,
    textureSet: 'concrete',
    contactAO: 4,
    style: { type: 'facade', floor: 3.8, bay: 2.2, glass: '#18202a', roof: '#8f7a68', litChance: 0.05 },
  },
  {
    key: 'facadeSlate',
    color: '#6c727b',
    roughness: 0.6,
    metalness: 0.2,
    textureSet: 'concrete',
    contactAO: 4,
    style: { type: 'facade', floor: 4, bay: 3.4, base: 6, glass: '#223142', roof: '#565b62', litChance: 0.04 },
  },
  // Training area: the one place that keeps the prototype grid, as a readable "test zone".
  { key: 'gridDark', color: '#3b3f46', roughness: 0.75, metalness: 0.05, grid: { lineColor: '#d99a1e', cell: 1, major: 4 } },
  { key: 'gridOrange', color: '#e0782a', roughness: 0.6, metalness: 0, grid: { lineColor: '#7a3510', cell: 0.5, major: 4 } },
  {
    key: 'metal',
    color: '#59626c',
    roughness: 0.42,
    metalness: 0.8,
    textureSet: 'metal',
    style: { type: 'slabs', cell: [2, 1], joint: 0.012, jointColor: '#2b3036', variation: 0.04, grime: 0.06 },
  },
  // Road paint (no collider, no shadow casting).
  { key: 'paint', color: '#e9e5dc', roughness: 0.62, metalness: 0 },
  { key: 'paintYellow', color: '#e7b425', roughness: 0.62, metalness: 0 },
  // Moving props use UV-mapped (not world-space) materials so patterns stick to them.
  { key: 'propMetal', color: '#ffffff', roughness: 0.5, metalness: 1, textureSet: 'metal' },
  { key: 'rubble', color: '#a9a39a', roughness: 0.92, metalness: 0, textureSet: 'concrete', detailOnly: true },
  // ---- Set dressing (static, merged per material)
  { key: 'decorMetal', color: '#3b4046', roughness: 0.45, metalness: 0.6 },
  { key: 'decorLight', color: '#d9d4cb', roughness: 0.5, metalness: 0.1 },
  { key: 'lampGlow', color: '#ffe2b8', roughness: 0.4, metalness: 0, emissive: '#ffc985', emissiveIntensity: 1.6 },
  { key: 'foliage', color: '#8b9a6c', roughness: 0.85, metalness: 0, style: { type: 'slabs', cell: [0.6, 0.6], joint: 0, variation: 0.12, grime: 0.25 } },
  { key: 'foliageDark', color: '#6c7c55', roughness: 0.85, metalness: 0, style: { type: 'slabs', cell: [0.6, 0.6], joint: 0, variation: 0.12, grime: 0.25 } },
  { key: 'trunk', color: '#5b4a3c', roughness: 0.9, metalness: 0 },
  { key: 'accentRed', color: '#c4482f', roughness: 0.55, metalness: 0.2 },
  { key: 'accentBlue', color: '#2f6fb3', roughness: 0.5, metalness: 0.2 },
  { key: 'paintedMetal', color: '#3d7bd9', roughness: 0.5, metalness: 0.6, textureSet: 'paintedMetal' },
  // Barrels: flat enamel + the scan's normal micro detail (its colour blotches read as huge stains at barrel scale).
  { key: 'barrelRed', color: '#b93a28', roughness: 0.42, metalness: 0.35, textureSet: 'paintedMetal', detailOnly: true },
  { key: 'wood', color: '#ffffff', roughness: 0.8, metalness: 0, textureSet: 'wood' },
  { key: 'carPaintBlue', color: '#3b6f9e', roughness: 0.48, metalness: 0.55 },
  { key: 'carPaintYellow', color: '#e3a823', roughness: 0.5, metalness: 0.5 },
  { key: 'glass', color: '#1a2633', roughness: 0.1, metalness: 0.2 },
  { key: 'rubber', color: '#1b1b1d', roughness: 0.9, metalness: 0 },
  // Training dummies are cool grey so the yellow hero always reads as "the player".
  { key: 'dummy', color: '#a7b0bc', roughness: 0.7, metalness: 0, grid: { lineColor: '#3b4350', cell: 0.25, major: 4 } },
  { key: 'dummyWet', color: '#5f8fc4', roughness: 0.15, metalness: 0, grid: { lineColor: '#21384f', cell: 0.25, major: 4 } },
  { key: 'dummyMetal', color: '#9aa1aa', roughness: 0.35, metalness: 0.9 },
  { key: 'barrelExplosive', color: '#a8241b', roughness: 0.38, metalness: 0.35, textureSet: 'paintedMetal', detailOnly: true },
  { key: 'hazardStripe', color: '#ffc21a', roughness: 0.5, metalness: 0.3, emissive: '#ff9d00', emissiveIntensity: 0.15 },
  { key: 'waterTank', color: '#3f7fb8', roughness: 0.4, metalness: 0.6, textureSet: 'paintedMetal' },
  // Ice: pale cyan body, faint cold glow, bright fresnel rim so walls/spires read as glassy, not plastic.
  { key: 'ice', color: '#a9e2ff', roughness: 0.06, metalness: 0.05, emissive: '#2a8fd0', emissiveIntensity: 0.22, rim: { color: '#bfeaff', power: 2.2, intensity: 1.8 }, opacity: 0.72 },
  { key: 'dummyBase', color: '#2a2d33', roughness: 0.6, metalness: 0.3 },
  // Arena enemies: dark armour shells with a glowing visor in the threat colour.
  { key: 'enemyShell', color: '#5a6270', roughness: 0.32, metalness: 0.7 },
  { key: 'enemyHeavy', color: '#6a4a4e', roughness: 0.38, metalness: 0.7 },
  { key: 'enemyArcer', color: '#4a5a6e', roughness: 0.3, metalness: 0.75 },
  { key: 'enemyCinder', color: '#6b4a3a', roughness: 0.55, metalness: 0.35, emissive: '#ff6a1a', emissiveIntensity: 0.12 },
  { key: 'enemyGlacier', color: '#9fc4d6', roughness: 0.2, metalness: 0.1, emissive: '#5fd0ff', emissiveIntensity: 0.1 },
  { key: 'visorRed', color: '#ff3b2f', roughness: 0.3, metalness: 0, emissive: '#ff2a1a', emissiveIntensity: 2.2 },
  { key: 'visorOrange', color: '#ff9a2f', roughness: 0.3, metalness: 0, emissive: '#ff7a10', emissiveIntensity: 2.2 },
  { key: 'teslaGlow', color: '#bfe8ff', roughness: 0.2, metalness: 0, emissive: '#59c8ff', emissiveIntensity: 3.2 },
  { key: 'visorCyan', color: '#7fe6ff', roughness: 0.3, metalness: 0, emissive: '#3fd2ff', emissiveIntensity: 2.2 },
  // Quaternius UAL mannequin's own colors (yellow body, purple joints), kept as the placeholder hero look.
  { key: 'player', color: '#e8a63a', roughness: 0.5, metalness: 0.05 },
  { key: 'playerAccent', color: '#8a4fd6', roughness: 0.4, metalness: 0.1, emissive: '#8a4fd6', emissiveIntensity: 0.25 },
  { key: 'playerSkin', color: '#d9a27c', roughness: 0.7, metalness: 0 },
];

export const MATERIAL_DEFS: ReadonlyMap<string, MaterialDef> = new Map(
  RAW.map((m) => [m.key, MaterialDefSchema.parse(m)] as const),
);
