import { describe, it, expect } from 'vitest';
import { Loadout } from './loadout';
import { POWERS } from '../content/powers';

const blast = POWERS.get('energy_blast')!;
const slam = POWERS.get('ground_slam')!;
const flight = POWERS.get('flight')!;

describe('Loadout', () => {
  it('spends energy and starts cooldown on commit', () => {
    const l = new Loadout();
    l.setSlot(0, slam);
    expect(l.commit(slam)).toBe(true);
    expect(l.energy).toBe(100 - slam.energyCost);
    expect(l.canActivate(slam)).toBe('cooldown');
    l.tick(slam.cooldown + 0.01);
    expect(l.canActivate(slam)).toBe(null);
  });

  it('scales charged cost', () => {
    const l = new Loadout();
    expect(l.cost(blast, 1)).toBe(blast.energyCost + blast.energyCostCharged);
    expect(l.cost(blast, 0.5)).toBeCloseTo(blast.energyCost + blast.energyCostCharged / 2);
  });

  it('denies when out of energy, regenerates after delay', () => {
    const l = new Loadout({ max: 30, regen: 10, regenDelay: 1 });
    expect(l.commit(slam)).toBe(true); // 25
    l.tick(slam.cooldown + 0.1); // regen delay consumed partially
    expect(l.canActivate(slam)).toBe('energy');
    for (let i = 0; i < 40; i++) l.tick(0.1);
    expect(l.energy).toBe(30);
    expect(l.canActivate(slam)).toBe(null);
  });

  it('infinite energy never denies on energy', () => {
    const l = new Loadout({ max: 10, regen: 0, regenDelay: 0 });
    l.infiniteEnergy = true;
    expect(l.commit(slam)).toBe(true);
    expect(l.energy).toBe(10);
  });

  it('assigning a power to another slot swaps instead of duplicating', () => {
    const l = new Loadout();
    l.setSlot(0, blast);
    l.setSlot(1, slam);
    l.setSlot(1, blast);
    expect(l.slots[1]?.id).toBe('energy_blast');
    expect(l.slots[0]?.id).toBe('ground_slam');
  });

  it('rejects movement powers in active slots and vice versa', () => {
    const l = new Loadout();
    expect(() => l.setSlot(0, flight)).toThrow();
    expect(() => l.setMovement(blast)).toThrow();
    l.setMovement(flight);
    expect(l.movement?.id).toBe('flight');
  });

  it('drain stops at zero', () => {
    const l = new Loadout({ max: 5, regen: 0, regenDelay: 0 });
    expect(l.drain(3)).toBe(true);
    expect(l.drain(3)).toBe(true);
    expect(l.energy).toBe(0);
    expect(l.drain(1)).toBe(false);
  });
});
