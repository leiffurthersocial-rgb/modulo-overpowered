import { describe, expect, it } from 'vitest';
import { PROP_ARCHETYPES } from '../content/props';
import { MATERIAL_DEFS } from '../content/materials';
import { FLAT_MATERIAL, isFlatMaterial, mergeParts, partGeometry } from './geometry';

describe('mergeParts', () => {
  it('bakes every prop into one flat mesh plus one mesh per textured material', () => {
    for (const a of PROP_ARCHETYPES.values()) {
      const merged = mergeParts(a.parts);
      const textured = new Set(a.parts.map((p) => p.material).filter((m) => !isFlatMaterial(MATERIAL_DEFS.get(m)!)));
      const flat = a.parts.some((p) => isFlatMaterial(MATERIAL_DEFS.get(p.material)!));
      expect(merged.length, a.id).toBe(textured.size + (flat ? 1 : 0));
      const verts = merged.reduce((n, m) => n + m.geometry.getAttribute('position').count, 0);
      const expected = a.parts.reduce((n, p) => {
        const g = partGeometry(p);
        return n + (g.index?.count ?? g.getAttribute('position').count);
      }, 0);
      expect(verts, a.id).toBe(expected);
    }
  });

  it('keeps colour, roughness, emissive and metalness per part, and applies the offset', () => {
    const part = { geometry: 'box' as const, size: [1, 1, 1] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] };
    const [m, ...rest] = mergeParts([
      { ...part, material: 'decorMetal', offset: [0, 0, 0] },
      { ...part, material: 'visorRed', offset: [0, 5, 0] },
    ]);
    expect(rest).toHaveLength(0);
    expect(m!.material).toBe(FLAT_MATERIAL);
    const col = m!.geometry.getAttribute('aColRough');
    const em = m!.geometry.getAttribute('aEmMetal');
    const last = col.count - 1;
    expect(col.getW(0)).toBeCloseTo(0.45);
    expect(em.getW(0)).toBeCloseTo(0.6);
    expect(em.getX(0)).toBe(0);
    expect(em.getX(last)).toBeGreaterThan(2);
    expect(m!.geometry.getAttribute('position').getY(last)).toBeGreaterThan(4);
  });
});
