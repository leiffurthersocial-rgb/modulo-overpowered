import type { z } from 'zod';
import type { PowerDefSchema } from '../../powers/schema';

/** Hold to charge, release to fire. Charge scales speed, size, blast radius and force. */
export const energyBlast: z.input<typeof PowerDefSchema> = {
  id: 'energy_blast',
  name: 'Energy Blast',
  description: 'Hold to charge, release to fire a bolt that explodes with area knockback.',
  kind: 'active',
  color: '#3df5ff',
  icon: 'blast',
  energyCost: 8,
  energyCostCharged: 14,
  cooldown: 0.3,
  activation: { mode: 'hold_charge', chargeTime: 1.1, minCharge: 0.1 },
  stages: [
    { on: 'charge_start', feedback: { vfx: { id: 'charge', at: 'hand', color: '#3df5ff' }, sfx: 'charge' } },
    {
      on: 'activate',
      effects: [
        { type: 'projectile', speed: 48, chargeScale: 1.5, radius: 0.22, radiusChargeScale: 2.4, lifetime: 3, color: '#7ff9ff' },
      ],
      feedback: { shake: 0.12, fovKick: -2, vfx: { id: 'muzzle', at: 'hand', color: '#7ff9ff' }, sfx: 'blast' },
    },
    {
      on: 'impact',
      effects: [
        { type: 'area_effect', origin: 'impact', radius: 3.5, radiusChargeScale: 2, force: 10, chargeScale: 2.2, upward: 4, damage: 25 },
      ],
      feedback: { shake: 0.35, hitStop: 0.04, vfx: { id: 'burst', at: 'impact', color: '#5ff7ff', scale: 1.4 }, sfx: 'explode' },
    },
  ],
  endOn: ['impact'],
  maxDuration: 4,
};
