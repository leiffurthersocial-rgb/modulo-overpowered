import { describe, it, expect } from 'vitest';
import { PowerDefSchema } from './schema';
import { POWERS, RAW_POWERS } from '../content/powers';
import { TEST_BLOCK } from '../content/levels/testBlock';
import { PROP_ARCHETYPES } from '../content/props';
import { MATERIAL_DEFS } from '../content/materials';

describe('power definitions', () => {
  it('all starter powers validate', () => {
    expect(POWERS.size).toBe(RAW_POWERS.length);
    for (const raw of RAW_POWERS) expect(() => PowerDefSchema.parse(raw)).not.toThrow();
  });

  it('applies defaults', () => {
    const slam = POWERS.get('ground_slam')!;
    expect(slam.stages[0]!.once).toBe(false);
    expect(slam.energyCostCharged).toBe(0);
  });

  it('rejects a power without an activate stage', () => {
    const bad = { ...RAW_POWERS[0]!, stages: [{ on: 'impact', effects: [] }] };
    expect(PowerDefSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects unknown effect primitives', () => {
    const bad = { ...RAW_POWERS[0]!, stages: [{ on: 'activate', effects: [{ type: 'teleport' }] }] };
    expect(PowerDefSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects a movement power that is not a toggle', () => {
    const flight = RAW_POWERS.find((p) => p.id === 'flight')!;
    const bad = { ...flight, activation: { mode: 'press' as const } };
    expect(PowerDefSchema.safeParse(bad).success).toBe(false);
  });

  it('has exactly one movement power and four actives', () => {
    const kinds = [...POWERS.values()].map((p) => p.kind);
    expect(kinds.filter((k) => k === 'movement')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'active')).toHaveLength(4);
  });
});

describe('content references', () => {
  it('level blocks and props reference known materials / archetypes', () => {
    for (const b of TEST_BLOCK.blocks) expect(MATERIAL_DEFS.has(b.material), b.material).toBe(true);
    for (const s of TEST_BLOCK.stairs) expect(MATERIAL_DEFS.has(s.material)).toBe(true);
    for (const p of TEST_BLOCK.props) expect(PROP_ARCHETYPES.has(p.archetype), p.archetype).toBe(true);
    for (const s of TEST_BLOCK.stacks) expect(PROP_ARCHETYPES.has(s.archetype)).toBe(true);
  });

  it('prop parts reference known materials', () => {
    for (const a of PROP_ARCHETYPES.values()) for (const part of a.parts) expect(MATERIAL_DEFS.has(part.material)).toBe(true);
  });

  it('level fits inside its declared size', () => {
    const [w, d] = TEST_BLOCK.size;
    for (const p of TEST_BLOCK.props) {
      expect(Math.abs(p.pos[0])).toBeLessThan(w / 2);
      expect(Math.abs(p.pos[2])).toBeLessThan(d / 2);
    }
  });
});
