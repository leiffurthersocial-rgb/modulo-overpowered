import { describe, expect, it } from 'vitest';
import { LIBRARY } from './powers';
import { Loadout } from '../powers/loadout';

/**
 * Most players only ever try the default four, so they are chosen, not incidental:
 * 1 = cheap signature you can spam, 2 = setup, 3 = payoff, 4 = showpiece or mobility.
 */
const DEFAULTS: Record<string, string[]> = {
  fire: ['fireball', 'flame_stream', 'combustion', 'meteor'],
  lightning: ['arc_bolt', 'volt_lance', 'thunder_strike', 'overdrive'],
  frost: ['ice_shard', 'frost_nova', 'glacial_spire', 'ice_lance'],
  kinetic: ['grab_throw', 'ground_slam', 'skyward_uppercut', 'kinetic_barrage'],
  telekinesis: ['launch', 'singularity', 'crowd_sling', 'crush'],
  shadow: ['shadow_bolt', 'night_snare', 'reaper_wave', 'eclipse'],
  earth: ['boulder_toss', 'stone_prison', 'fissure', 'rampart'],
  water: ['water_jet', 'bubble_prison', 'tidal_wave', 'flood'],
  air: ['air_blast', 'tornado', 'thousand_cuts', 'cyclone_drop'],
};

describe('default loadouts', () => {
  it.each(Object.entries(DEFAULTS))('%s', (category, ids) => {
    const l = new Loadout(LIBRARY, { primary: category });
    const slots = l.slots.slice(0, 4);
    expect(slots.map((p) => p?.id)).toEqual(ids);
    // Slot 1 can be spammed; the four together can be afforded within one energy bar.
    expect(slots[0]!.cooldown).toBeLessThanOrEqual(1);
    expect(slots.reduce((e, p) => e + p!.energyCost, 0)).toBeLessThanOrEqual(100);
  });

  it('covers every category', () => {
    expect(LIBRARY.categories.map((c) => c.id).sort()).toEqual(Object.keys(DEFAULTS).sort());
  });
});
