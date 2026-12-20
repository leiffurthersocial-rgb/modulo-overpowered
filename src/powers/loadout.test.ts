import { describe, expect, it } from 'vitest';
import { Loadout, SWAP_TIME, ULTIMATE_DAMAGE } from './loadout';
import { LIBRARY, powersOf } from '../content/powers';

describe('Loadout (category model)', () => {
  it('fills slots 1–4, movement and basic from the equipped category', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    expect(l.slots.slice(0, 4).map((p) => p?.id)).toEqual(powersOf('fire').filter((p) => p.role === 'active').slice(0, 4).map((p) => p.id));
    expect(l.movement?.role).toBe('movement');
    expect(l.basic?.role).toBe('basic');
    for (const p of l.slots) expect(p?.category).toBe('fire');
  });

  it('ignores the cross-category fields of older saves', () => {
    const l = new Loadout(LIBRARY, { primary: 'kinetic', secondary: 'fire', secondaryPower: 'fireball' } as never);
    for (const p of l.slots) expect(p?.category).toBe('kinetic');
  });

  it('blocks casting during the swap transition', () => {
    const l = new Loadout(LIBRARY, null);
    l.cycle(1);
    expect(l.canActivate(l.slots[0]!)).toBe('swapping');
    l.tick(SWAP_TIME + 0.01);
    expect(l.canActivate(l.slots[0]!)).toBe(null);
  });

  it('charges energy and cooldowns on commit', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    const fb = l.slots[0]!;
    l.tick(1);
    expect(l.commit(fb)).toBe(true);
    expect(l.energy).toBe(l.config.max - fb.energyCost);
    expect(l.canActivate(fb)).toBe('cooldown');
    l.tick(fb.cooldown + 0.01);
    expect(l.canActivate(fb)).toBe(null);
  });

  it('denies when energy is short, unless infinite energy is on', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' }, { max: 10, regen: 0, regenDelay: 1 });
    l.tick(1);
    const fb = l.slots[0]!;
    expect(fb.energyCost).toBeGreaterThan(10);
    expect(l.canActivate(fb)).toBe('energy');
    l.infiniteEnergy = true;
    expect(l.canActivate(fb)).toBe(null);
  });

  it('no-cooldowns mode skips the cooldown', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    l.tick(1);
    l.noCooldowns = true;
    const fb = l.slots[0]!;
    l.commit(fb);
    expect(l.canActivate(fb)).toBe(null);
  });

  it('falls back to the first category when the saved one no longer exists', () => {
    const l = new Loadout(LIBRARY, { primary: 'removed_category' });
    expect(l.primary.id).toBe(LIBRARY.categories[0]!.id);
    expect(l.slots.every((p) => p !== null)).toBe(true);
  });

  it('keeps picks positional: equipping slot 4 leaves slots 1–3 alone', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    const before = l.slots.slice(0, 3).map((p) => p?.id);
    const extra = powersOf('fire').filter((p) => p.role === 'active')[4]!;
    l.equipPrimary(3, extra.id);
    expect(l.slots[3]?.id).toBe(extra.id);
    expect(l.slots.slice(0, 3).map((p) => p?.id)).toEqual(before);
  });

  it('resetPicks restores the default slots 1–4', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    const defaults = l.slots.slice(0, 4).map((p) => p?.id);
    l.equipPrimary(0, powersOf('fire').filter((p) => p.role === 'active')[4]!.id);
    l.resetPicks();
    expect(l.slots.slice(0, 4).map((p) => p?.id)).toEqual(defaults);
    expect(l.toSaved().picks).toEqual({});
  });

  it('drain fails without enough energy', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' }, { max: 5, regen: 0, regenDelay: 1 });
    expect(l.drain(3)).toBe(true);
    expect(l.drain(3)).toBe(false);
  });

  it('round-trips through toSaved', () => {
    const l = new Loadout(LIBRARY, { primary: 'frost' });
    expect(new Loadout(LIBRARY, l.toSaved()).toSaved()).toEqual(l.toSaved());
  });

  it('lets the player choose which category powers fill slots 1–4, and remembers it', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    const fire = powersOf('fire').filter((p) => p.role === 'active');
    expect(fire.length).toBeGreaterThan(4);
    const extra = fire[4]!;
    expect(l.equipPrimary(1, extra.id)).toBe(true);
    expect(l.slots[1]?.id).toBe(extra.id);
    // Equipping a power already slotted swaps it with the target slot.
    const first = l.slots[0]!.id;
    l.equipPrimary(1, first);
    expect(l.slots[1]?.id).toBe(first);
    expect(l.slots[0]?.id).toBe(extra.id);
    // Picks survive a category round trip and a save/load.
    l.setPrimary('frost', false);
    l.setPrimary('fire', false);
    expect(l.slots[0]?.id).toBe(extra.id);
    const again = new Loadout(LIBRARY, l.toSaved());
    expect(again.slots[0]?.id).toBe(extra.id);
    expect(again.slots[1]?.id).toBe(first);
  });

  it('equipping another category power in slots 1–4 switches the primary category', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    expect(l.equipPrimary(2, 'cryo_beam')).toBe(true);
    expect(l.primary.id).toBe('frost');
    expect(l.slots[2]?.id).toBe('cryo_beam');
    expect(l.equipPrimary(0, 'meteor_does_not_exist')).toBe(false);
  });
});

describe('ultimate', () => {
  it('every category has exactly one ultimate in its ultimate slot', () => {
    for (const c of LIBRARY.categories) {
      expect(powersOf(c.id).filter((p) => p.role === 'ultimate')).toHaveLength(1);
      const l = new Loadout(LIBRARY, { primary: c.id });
      expect(l.ultimate?.category).toBe(c.id);
    }
  });

  it('is locked until the meter is filled by damage, then empties on use', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    const ult = l.ultimate!;
    expect(l.canActivate(ult)).toBe('ultimate');
    l.addUltimateCharge(ULTIMATE_DAMAGE * 0.6);
    expect(l.canActivate(ult)).toBe('ultimate');
    l.addUltimateCharge(ULTIMATE_DAMAGE);
    expect(l.ultCharge).toBe(1);
    expect(l.commit(ult)).toBe(true);
    expect(l.ultCharge).toBe(0);
  });

  it('keeps its charge across category swaps and is free with infinite energy', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' });
    l.addUltimateCharge(ULTIMATE_DAMAGE);
    l.setPrimary('frost', false);
    expect(l.canActivate(l.ultimate)).toBe(null);
    const m = new Loadout(LIBRARY, { primary: 'fire' });
    m.infiniteEnergy = true;
    m.noCooldowns = true;
    expect(m.commit(m.ultimate!)).toBe(true);
    expect(m.canActivate(m.ultimate)).toBe(null);
  });
});
