import { PowerDefSchema, type PowerDef } from '../../powers/schema';
import { flight } from './flight';
import { superStrength } from './superStrength';
import { energyBlast } from './energyBlast';
import { groundSlam } from './groundSlam';
import { speedDash } from './speedDash';

/** Every power definition, validated at startup. Order = order in the sandbox menu. */
export const RAW_POWERS = [energyBlast, superStrength, groundSlam, speedDash, flight];

export const POWERS: ReadonlyMap<string, PowerDef> = new Map(
  RAW_POWERS.map((raw) => {
    const p = PowerDefSchema.parse(raw);
    return [p.id, p] as const;
  }),
);

export const DEFAULT_LOADOUT = {
  slots: ['energy_blast', 'super_strength', 'ground_slam', 'speed_dash'] as (string | null)[],
  movement: 'flight' as string | null,
};
