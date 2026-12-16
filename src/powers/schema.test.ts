import { describe, expect, it } from 'vitest';
import { CATEGORY_LIST, POWERS, powersOf } from '../content/powers';
import { STATUS_DEFS } from '../content/statuses';
import { PROP_ARCHETYPES } from '../content/props';

describe('power library', () => {
  it('loads 4 categories with 3 powers each', () => {
    expect(CATEGORY_LIST.map((c) => c.id).sort()).toEqual(['fire', 'frost', 'kinetic', 'lightning']);
    for (const c of CATEGORY_LIST) expect(powersOf(c.id)).toHaveLength(3);
    expect(POWERS.size).toBe(12);
  });

  it('uses no movement_mode effect (flight is out this milestone)', () => {
    for (const p of POWERS.values()) for (const s of p.stages) for (const fx of s.effects) expect(fx.type).not.toBe('movement_mode');
  });

  it('references only known statuses and prop archetypes', () => {
    for (const p of POWERS.values()) {
      for (const s of p.stages) {
        for (const fx of s.effects) {
          const applies = (fx as { applies?: { status: string } }).applies;
          if (applies) expect(STATUS_DEFS.has(applies.status), `${p.id} → ${applies.status}`).toBe(true);
          if (fx.type === 'status_effect' && fx.target !== 'self') expect(STATUS_DEFS.has(fx.status)).toBe(true);
          if (fx.type === 'summon_prop') expect(PROP_ARCHETYPES.has(fx.archetype)).toBe(true);
        }
      }
    }
  });
});
