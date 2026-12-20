import { describe, expect, it } from 'vitest';
import { CATEGORY_LIST, POWERS, powersOf } from '../content/powers';
import { STATUS_DEFS } from '../content/statuses';
import { PROP_ARCHETYPES } from '../content/props';
import { HERO } from '../content/characters';

describe('power library', () => {
  it('loads 9 categories, each with 4+ slottable powers, a movement power, a dash and a basic attack', () => {
    expect(CATEGORY_LIST.map((c) => c.id).sort()).toEqual(['air', 'earth', 'fire', 'frost', 'kinetic', 'lightning', 'shadow', 'telekinesis', 'water']);
    for (const c of CATEGORY_LIST) {
      const ps = powersOf(c.id);
      expect(ps.filter((p) => p.role === 'active').length, c.id).toBeGreaterThanOrEqual(4);
      expect(ps.filter((p) => p.role === 'movement'), c.id).toHaveLength(1);
      expect(ps.filter((p) => p.role === 'dash'), c.id).toHaveLength(1);
      expect(ps.filter((p) => p.role === 'basic'), c.id).toHaveLength(1);
    }
    expect(POWERS.size).toBeGreaterThanOrEqual(CATEGORY_LIST.length * 5);
  });

  it('basic attacks are free and every icon exists', async () => {
    const { ICON_IDS } = await import('../ui/icons');
    for (const p of POWERS.values()) {
      if (p.role === 'basic') expect(p.energyCost).toBe(0);
      expect(ICON_IDS.has(p.presentation.icon), p.presentation.icon).toBe(true);
    }
    for (const c of CATEGORY_LIST) expect(ICON_IDS.has(c.icon), c.icon).toBe(true);
  });

  it('animates only with actions the hero has', () => {
    const used: string[] = [];
    for (const p of POWERS.values()) for (const st of p.stages) if (st.feedback?.anim) used.push(st.feedback.anim);
    expect(used.length).toBeGreaterThan(8);
    for (const a of used) expect(Object.keys(HERO.actions)).toContain(a);
  });

  it('flight is a toggle on a movement power, so the same button always lands you', () => {
    for (const p of POWERS.values())
      for (const s of p.stages)
        for (const fx of s.effects)
          if (fx.type === 'movement_mode') {
            expect(fx.mode, p.id).toBe('toggle');
            expect(p.role, p.id).toBe('movement');
          }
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

describe('charge scaling fields', () => {
  it('default to no scaling so existing powers are unchanged', async () => {
    const { PowerDefSchema } = await import('./schema');
    const def = PowerDefSchema.parse({
      id: 'x',
      name: 'X',
      category: 'fire',
      description: '',
      order: 1,
      input: 'tap',
      energyCost: 1,
      cooldown: 1,
      presentation: { icon: 'fireball' },
      stages: [{ on: 'activate', effects: [{ type: 'area_effect', origin: 'self', radius: 2, force: 1, damage: 5 }], feedback: { shake: 0.1 } }],
    });
    const fx = def.stages[0]!.effects[0]!;
    expect(fx.type === 'area_effect' && fx.damageChargeScale).toBe(1);
    expect(def.stages[0]!.feedback?.chargeGrow).toBe(0);
    expect(def.charge.delay).toBe(0);
  });
});

describe('combo playground scenarios', () => {
  it('spawn only known props, with unique ids', async () => {
    const { SCENARIOS } = await import('../content/scenarios');
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    for (const s of SCENARIOS) for (const it of s.items) expect(PROP_ARCHETYPES.has(it.prop), `${s.id} → ${it.prop}`).toBe(true);
  });
});
