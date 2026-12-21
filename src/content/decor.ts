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
  // Scanned models (Poly Haven, CC0): instanced, one draw call per material and kind.
  { id: 'utility', model: 'utilityBox', parts: [{ geometry: 'box', size: [1.1, 1.34, 0.5], material: 'decorMetal', offset: [0, 0.67, 0] }], collider: { shape: 'box', size: [1.1, 1.34, 0.5], offset: [0, 0.67, 0] } },
  { id: 'hydrant', model: 'hydrant', parts: [{ geometry: 'cylinder', size: [0.16, 0.88, 0], material: 'accentRed', offset: [0, 0.44, 0] }], collider: { shape: 'cylinder', size: [0.16, 0.88, 0], offset: [0, 0.44, 0] } },
  { id: 'aircon', model: 'aircon', parts: [{ geometry: 'box', size: [1.36, 1.5, 0.64], material: 'decorLight', offset: [0, 0.75, 0] }], collider: { shape: 'box', size: [1.36, 1.5, 0.64], offset: [0, 0.75, 0] } },
  { id: 'shutter', model: 'shutter', castShadow: false },
  { id: 'shutter_tag', model: 'shutterGraffiti', castShadow: false },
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
