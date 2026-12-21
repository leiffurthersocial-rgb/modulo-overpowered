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
  // Neutral-cool on purpose: the warm key light and the yellow hero carry the colour.
  { key: 'ground', color: '#8f9296', roughness: 1, metalness: 0, textureSet: 'concrete', style: { type: 'scan', grime: 0.2, wet: 0.08, bump: 0.35 } },
  { key: 'paving', color: '#e4e6ea', roughness: 1, metalness: 0, textureSet: 'paving', style: { type: 'scan', gain: 1.75, grime: 0.14, wet: 0.13, bump: 0.8 } },
  { key: 'pavingDark', color: '#7c838d', roughness: 0.9, metalness: 0, textureSet: 'paving', style: { type: 'scan', grime: 0.12, wet: 0.13 } },
  { key: 'asphalt', color: '#c9ccd2', roughness: 1, metalness: 0, textureSet: 'asphalt', style: { type: 'scan', grime: 0.22, wet: 0.17 } },
  { key: 'roofing', color: '#74787e', roughness: 1, metalness: 0, textureSet: 'concrete', style: { type: 'scan', grime: 0.24, wet: 0.1, bump: 0.35 } },
  { key: 'slabWall', color: '#d3d7dc', roughness: 1, metalness: 0, textureSet: 'slabWall', contactAO: 2.5, style: { type: 'scan', grime: 0.12 } },
  {
    key: 'curb',
    color: '#a9abad',
    roughness: 0.9,
    metalness: 0,
    textureSet: 'concrete',
    style: { type: 'slabs', cell: [1.5, 1.5], joint: 0.02, jointColor: '#6b6d70', variation: 0.04, grime: 0.08 },
  },
  {
    key: 'concrete',
    color: '#b4b6b8',
    roughness: 0.84,
    metalness: 0,
    textureSet: 'concrete',
    contactAO: 2.2,
    style: { type: 'slabs', cell: [3, 1.5], joint: 0.016, jointColor: '#7f8285', variation: 0.035, grime: 0.12 },
  },
  {
    key: 'concreteDark',
    color: '#73767a',
    roughness: 0.82,
    metalness: 0,
    textureSet: 'concrete',
    contactAO: 2.2,
    style: { type: 'slabs', cell: [3, 1.5], joint: 0.016, jointColor: '#45484b', variation: 0.04, grime: 0.12 },
  },
  { key: 'wallPanel', color: '#8d949c', roughness: 1, metalness: 0, textureSet: 'slabWall', contactAO: 3, style: { type: 'scan', grime: 0.14 } },
  { key: 'facade', color: '#e3e9f2', roughness: 1, metalness: 0, textureSet: 'plaster', contactAO: 4, style: { type: 'facade', scan: true, gain: 1.45, floor: 3.6, bay: 2.8, roof: '#7d8186' } },
  {
    key: 'facadeWarm',
    color: '#ffffff',
    roughness: 1,
    metalness: 0,
    textureSet: 'brick',
    contactAO: 4,
    style: { type: 'facade', scan: true, gain: 1.15, floor: 3.8, bay: 2.4, glass: '#18202a', roof: '#6e6862', litChance: 0.08 },
  },
  {
    key: 'facadeSlate',
    color: '#ffffff',
    roughness: 0.8,
    metalness: 0.1,
    textureSet: 'facadeTile',
    contactAO: 4,
    style: { type: 'facade', scan: true, gain: 1.6, floor: 4, bay: 3.4, base: 6, glass: '#223142', roof: '#565b62', litChance: 0.1 },
  },
  // Freight containers: corrugated steel (tight vertical slabs) in saturated enamel.
  ...(
    [
      ['containerRed', '#a63a2b', '#5f1d16'],
      ['containerBlue', '#2a628f', '#153650'],
      ['containerTeal', '#2c7f77', '#154540'],
      ['containerYellow', '#cf9626', '#7a560f'],
    ] as const
  ).map(([key, color, jointColor]) => ({
    key,
    color,
    roughness: 0.52,
    metalness: 0.25,
    contactAO: 1.2,
    style: { type: 'slabs' as const, cell: [0.3, 2.6] as [number, number], joint: 0.1, jointColor, variation: 0.03, grime: 0.2 },
  })),
  { key: 'steelBeam', color: '#b4532a', roughness: 0.55, metalness: 0.35, contactAO: 0 },
  { key: 'craneYellow', color: '#e0a51c', roughness: 0.48, metalness: 0.3 },
  { key: 'poolWater', color: '#12323c', roughness: 0.03, metalness: 0 },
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
  { key: 'foliage', color: '#5a7541', roughness: 0.85, metalness: 0, style: { type: 'slabs', cell: [0.6, 0.6], joint: 0, variation: 0.12, grime: 0.25 } },
  { key: 'foliageDark', color: '#46602f', roughness: 0.85, metalness: 0, style: { type: 'slabs', cell: [0.6, 0.6], joint: 0, variation: 0.12, grime: 0.25 } },
  { key: 'trunk', color: '#5b4a3c', roughness: 0.9, metalness: 0 },
  { key: 'accentRed', color: '#c4482f', roughness: 0.55, metalness: 0.2 },
  { key: 'accentBlue', color: '#2f6fb3', roughness: 0.5, metalness: 0.2 },
  { key: 'paintedMetal', color: '#3d7bd9', roughness: 0.5, metalness: 0.6, textureSet: 'paintedMetal' },
  // Barrels: flat enamel + the scan's normal micro detail (its colour blotches read as huge stains at barrel scale).
  { key: 'barrelRed', color: '#b93a28', roughness: 0.42, metalness: 0.35, textureSet: 'paintedMetal', detailOnly: true },
  { key: 'wood', color: '#ffffff', roughness: 0.8, metalness: 0, textureSet: 'wood' },
  { key: 'carPaintBlue', color: '#4a6478', roughness: 0.48, metalness: 0.55 },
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
