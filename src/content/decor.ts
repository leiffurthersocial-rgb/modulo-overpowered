import { DecorKindSchema, type DecorKind } from './schema';
import type { z } from 'zod';

/**
 * Set-dressing kinds (ADR-016): simple, well-proportioned shapes that read as a
 * believable street at a glance. Static: merged into the level's per-material
 * meshes, so 100 benches cost no extra draw calls.
 * Sizes: box [w,h,d]; cylinder [r,h]; cone [rBottom,h,rTop]; ico [r, detail].
 */
const RAW: z.input<typeof DecorKindSchema>[] = [
  {
    id: 'streetlight',
    parts: [
      { geometry: 'cylinder', size: [0.12, 0.5, 0], material: 'decorMetal', offset: [0, 0.25, 0] },
      { geometry: 'cylinder', size: [0.07, 6.2, 0], material: 'decorMetal', offset: [0, 3.35, 0] },
      { geometry: 'box', size: [0.08, 0.08, 1.4], material: 'decorMetal', offset: [0, 6.4, 0.65] },
      { geometry: 'box', size: [0.34, 0.12, 0.7], material: 'decorMetal', offset: [0, 6.36, 1.3] },
      { geometry: 'box', size: [0.26, 0.03, 0.56], material: 'lampGlow', offset: [0, 6.29, 1.3] },
    ],
    collider: { shape: 'cylinder', size: [0.12, 6.5, 0], offset: [0, 3.25, 0] },
  },
  {
    id: 'bench',
    parts: [
      { geometry: 'box', size: [1.9, 0.06, 0.42], material: 'wood', offset: [0, 0.45, 0] },
      { geometry: 'box', size: [1.9, 0.38, 0.05], material: 'wood', offset: [0, 0.72, 0.22], rotation: [-12, 0, 0] },
      { geometry: 'box', size: [0.06, 0.45, 0.46], material: 'decorMetal', offset: [-0.8, 0.22, 0.02] },
      { geometry: 'box', size: [0.06, 0.45, 0.46], material: 'decorMetal', offset: [0.8, 0.22, 0.02] },
    ],
    collider: { shape: 'box', size: [1.9, 0.9, 0.5], offset: [0, 0.45, 0.05] },
  },
  {
    id: 'bollard',
    parts: [
      { geometry: 'cylinder', size: [0.12, 0.85, 0], material: 'decorMetal', offset: [0, 0.425, 0] },
      { geometry: 'cylinder', size: [0.125, 0.08, 0], material: 'paintYellow', offset: [0, 0.72, 0] },
    ],
    collider: { shape: 'cylinder', size: [0.12, 0.85, 0], offset: [0, 0.425, 0] },
  },
  {
    // Street planter: a concrete box with a clipped box hedge (reads as designed, not as a cheap tree).
    id: 'tree',
    parts: [
      { geometry: 'box', size: [1.7, 0.6, 1.7], material: 'concreteDark', offset: [0, 0.3, 0] },
      { geometry: 'box', size: [1.42, 0.85, 1.42], material: 'foliage', offset: [0, 1.0, 0] },
      { geometry: 'box', size: [1.1, 0.4, 1.1], material: 'foliageDark', offset: [0, 1.6, 0] },
    ],
    collider: { shape: 'box', size: [1.7, 1.4, 1.7], offset: [0, 0.7, 0] },
  },
  {
    // Plaza planter: low wide concrete bed with a hedge and a slim light column.
    id: 'planter_tree',
    parts: [
      { geometry: 'box', size: [2.4, 0.7, 2.4], material: 'concreteDark', offset: [0, 0.35, 0] },
      { geometry: 'box', size: [2.1, 0.7, 2.1], material: 'foliage', offset: [0, 1.0, 0] },
      { geometry: 'box', size: [1.5, 0.35, 1.5], material: 'foliageDark', offset: [0, 1.5, 0] },
      { geometry: 'box', size: [0.16, 2.6, 0.16], material: 'decorMetal', offset: [0.95, 1.3, 0.95] },
      { geometry: 'box', size: [0.24, 0.1, 0.24], material: 'lampGlow', offset: [0.95, 2.65, 0.95] },
    ],
    collider: { shape: 'box', size: [2.4, 1.4, 2.4], offset: [0, 0.7, 0] },
  },
  {
    id: 'barrier',
    parts: [
      { geometry: 'box', size: [2, 0.25, 0.6], material: 'concrete', offset: [0, 0.125, 0] },
      { geometry: 'box', size: [2, 0.6, 0.24], material: 'concrete', offset: [0, 0.55, 0] },
      { geometry: 'box', size: [2.01, 0.1, 0.25], material: 'accentRed', offset: [0, 0.75, 0] },
    ],
    collider: { shape: 'box', size: [2, 0.85, 0.6], offset: [0, 0.425, 0] },
  },
  {
    id: 'bin',
    parts: [
      { geometry: 'cylinder', size: [0.3, 0.9, 0], material: 'decorMetal', offset: [0, 0.45, 0] },
      { geometry: 'cylinder', size: [0.33, 0.06, 0], material: 'decorLight', offset: [0, 0.93, 0] },
    ],
    collider: { shape: 'cylinder', size: [0.3, 0.95, 0], offset: [0, 0.475, 0] },
  },
  {
    id: 'kiosk',
    parts: [
      { geometry: 'box', size: [3, 2.6, 2.2], material: 'decorLight', offset: [0, 1.3, 0] },
      { geometry: 'box', size: [3.6, 0.18, 2.9], material: 'accentBlue', offset: [0, 2.7, 0.2] },
      { geometry: 'box', size: [2.4, 1, 0.04], material: 'glass', offset: [0, 1.5, 1.11] },
      { geometry: 'box', size: [2.6, 0.08, 0.5], material: 'decorMetal', offset: [0, 1.0, 1.3] },
    ],
    collider: { shape: 'box', size: [3, 2.8, 2.4], offset: [0, 1.4, 0] },
  },
  {
    id: 'shelter',
    parts: [
      { geometry: 'box', size: [4, 0.1, 1.8], material: 'decorMetal', offset: [0, 2.6, 0] },
      { geometry: 'box', size: [0.08, 2.6, 0.08], material: 'decorMetal', offset: [-1.9, 1.3, -0.8] },
      { geometry: 'box', size: [0.08, 2.6, 0.08], material: 'decorMetal', offset: [1.9, 1.3, -0.8] },
      { geometry: 'box', size: [3.8, 2.2, 0.04], material: 'glass', offset: [0, 1.3, -0.82] },
      { geometry: 'box', size: [2.6, 0.06, 0.4], material: 'wood', offset: [0, 0.48, -0.55] },
      { geometry: 'box', size: [1.2, 2.2, 0.1], material: 'accentBlue', offset: [-1.3, 1.3, 0.75] },
    ],
    collider: { shape: 'box', size: [4, 2.6, 0.3], offset: [0, 1.3, -0.8] },
  },
];

export const DECOR_KINDS: ReadonlyMap<string, DecorKind> = new Map(RAW.map((d) => [d.id, DecorKindSchema.parse(d)] as const));
