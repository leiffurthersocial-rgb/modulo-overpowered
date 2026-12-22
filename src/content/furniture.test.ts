import { describe, expect, it } from 'vitest';
import { TEST_BLOCK } from './levels/testBlock';
import { PROP_ARCHETYPES } from './props';

describe('street furniture placement', () => {
  it('fixed and furniture props sit on the ground (pos is the collider centre)', () => {
    const furniture = new Set(['bench', 'bin', 'bollard', 'barrier', 'planter']);
    const placed = TEST_BLOCK.props.filter((p) => furniture.has(p.archetype));
    expect(placed.length).toBeGreaterThan(20);
    for (const p of placed) {
      const a = PROP_ARCHETYPES.get(p.archetype)!;
      expect(a).toBeDefined();
      const half = a.collider.shape === 'box' ? a.collider.size[1]! / 2 : a.collider.size[1]! / 2;
      const base = p.pos[1] - half;
      // Ground (0) or the raised plaza (0.16).
      expect([0, 0.16].some((g) => Math.abs(base - g) < 1e-6), `${p.archetype} at y=${p.pos[1]}`).toBe(true);
      if (a.body === 'fixed') expect(a.grabbable).toBe(false);
    }
  });
});
