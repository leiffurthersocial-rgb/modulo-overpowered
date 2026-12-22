import { describe, expect, it } from 'vitest';
import { INTERACTIONS } from '../content/interactions';
import { finalDamage, resolveInteractions, type IncomingHit } from './interactions';

const target = (...has: string[]) => ({ has: (s: string) => has.includes(s) });
const hit = (h: Partial<IncomingHit>): IncomingHit => ({ element: 'kinetic', kinetic: false, ...h });
const fired = (h: IncomingHit, ...has: string[]) => resolveInteractions(h, target(...has), INTERACTIONS);

describe('interaction table', () => {
  it('fire on frozen thaws, makes the target wet and releases vision-blocking steam', () => {
    const o = fired(hit({ element: 'fire', status: 'burning' }), 'frozen');
    expect(o.fired.map((r) => r.id)).toContain('thaw');
    expect(o.remove).toEqual(expect.arrayContaining(['frozen', 'chilled']));
    expect(o.add.some((a) => a.status === 'wet')).toBe(true);
    expect(o.cancelIncomingStatus).toBe(true);
    expect(o.vfx.some((v) => v.id === 'steam' && v.blocksVision)).toBe(true);
  });

  it('thaw cancels the incoming burn, so extinguish does not also fire', () => {
    const o = fired(hit({ element: 'fire', status: 'burning' }), 'frozen', 'wet');
    expect(o.fired.map((r) => r.id)).not.toContain('extinguish');
  });

  it('lightning on wet conducts with a bigger chain radius', () => {
    expect(fired(hit({ element: 'lightning' }), 'wet').chainRadiusMul).toBeCloseTo(1.8);
    expect(fired(hit({ element: 'lightning' })).chainRadiusMul).toBe(1);
    expect(fired(hit({ element: 'fire' }), 'wet').chainRadiusMul).toBe(1);
  });

  it('kinetic impact on frozen shatters for bonus damage', () => {
    const o = fired(hit({ kinetic: true }), 'frozen');
    expect(o.fired.map((r) => r.id)).toEqual(['shatter']);
    expect(finalDamage(10, o)).toBe(10 * 2 + 20);
    expect(o.remove).toContain('frozen');
    // Non-kinetic hits don't shatter.
    expect(fired(hit({ element: 'frost' }), 'frozen').fired).toHaveLength(0);
  });

  it('kinetic impact on a weightless target is a freefall for 80% bonus damage + 12', () => {
    const o = fired(hit({ kinetic: true }), 'weightless');
    expect(o.fired.map((r) => r.id)).toEqual(['freefall']);
    expect(finalDamage(20, o)).toBeCloseTo(48);
    expect(fired(hit({ element: 'gravity' }), 'weightless').fired).toHaveLength(0);
  });

  it('kinetic impact on a staggered target topples it for bonus damage', () => {
    const o = fired(hit({ kinetic: true }), 'staggered');
    expect(o.fired.map((r) => r.id)).toEqual(['topple']);
    expect(finalDamage(20, o)).toBe(30);
    expect(fired(hit({ element: 'fire' }), 'staggered').fired).toHaveLength(0);
  });

  it('fire on a chilled target melts it into wet', () => {
    const o = fired(hit({ element: 'fire' }), 'chilled');
    expect(o.fired.map((r) => r.id)).toEqual(['melt']);
    expect(o.remove).toContain('chilled');
    expect(o.add.map((a) => a.status)).toEqual(['wet']);
  });

  it('fire on a wet target is extinguished (status tag or material tag)', () => {
    const o = fired(hit({ element: 'fire', status: 'burning' }), 'wet');
    expect(o.fired.map((r) => r.id)).toEqual(['extinguish']);
    expect(o.cancelIncomingStatus).toBe(true);
    expect(o.remove).toEqual(expect.arrayContaining(['burning', 'wet']));
  });

  it('burning explosive props detonate after a fuse', () => {
    const o = fired(hit({ element: 'fire', status: 'burning' }), 'explosive');
    expect(o.detonate?.delay).toBeGreaterThan(0);
    expect(o.detonate?.damage).toBeGreaterThan(0);
  });

  it('no rule fires on an untagged target', () => {
    const o = fired(hit({ element: 'fire', status: 'burning' }));
    expect(o.fired).toHaveLength(0);
    expect(finalDamage(12, o)).toBe(12);
  });
});
