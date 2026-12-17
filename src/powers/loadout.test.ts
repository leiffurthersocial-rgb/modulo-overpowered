import { describe, expect, it } from 'vitest';
import { Loadout, SWAP_TIME } from './loadout';
import { LIBRARY, powersOf } from '../content/powers';

describe('Loadout (category model)', () => {
  it('fills slots 1–3 from the primary category and slot 4 from another', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire', secondary: 'kinetic', secondaryPower: 'grab_throw' });
    expect(l.slots.slice(0, 3).map((p) => p?.id)).toEqual(powersOf('fire').filter((p) => p.role === 'active').slice(0, 3).map((p) => p.id));
    expect(l.movement?.role).toBe('movement');
    expect(l.basic?.role).toBe('basic');
    expect(l.movement?.category).toBe('fire');
    expect(l.secondary?.id).toBe('grab_throw');
  });

  it('never puts a primary-category power in slot 4', () => {
    const l = new Loadout(LIBRARY, { primary: 'kinetic', secondary: 'kinetic', secondaryPower: 'grab_throw' });
    expect(l.secondary?.category).not.toBe('kinetic');
    l.setPrimary('fire', false);
    expect(l.setSecondary('fireball')).toBe(false);
  });

  it('swapping onto the secondary category hands slot 4 to the category just left', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire', secondary: 'kinetic', secondaryPower: 'grab_throw' });
    l.setPrimary('kinetic');
    expect(l.secondary?.category).toBe('fire');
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

  it('drain fails without enough energy', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire' }, { max: 5, regen: 0, regenDelay: 1 });
    expect(l.drain(3)).toBe(true);
    expect(l.drain(3)).toBe(false);
  });

  it('round-trips through toSaved', () => {
    const l = new Loadout(LIBRARY, { primary: 'frost', secondary: 'lightning', secondaryPower: 'arc_bolt' });
    expect(new Loadout(LIBRARY, l.toSaved()).toSaved()).toEqual(l.toSaved());
  });

  it('lets the player choose which category powers fill slots 1–3, and remembers it', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire', secondary: 'kinetic', secondaryPower: 'grab_throw' });
    const fire = powersOf('fire').filter((p) => p.role === 'active');
    expect(fire.length).toBeGreaterThan(3);
    const extra = fire[3]!;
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

  it('equipping another category power in slots 1–3 switches the primary category', () => {
    const l = new Loadout(LIBRARY, { primary: 'fire', secondary: 'kinetic', secondaryPower: 'grab_throw' });
    expect(l.equipPrimary(2, 'cryo_beam')).toBe(true);
    expect(l.primary.id).toBe('frost');
    expect(l.slots[2]?.id).toBe('cryo_beam');
    expect(l.equipPrimary(0, 'meteor_does_not_exist')).toBe(false);
  });
});
