import type { z } from 'zod';
import type { PowerDefSchema } from '../../powers/schema';

/** Grab the prop/dummy in front of you; press again to throw it where you aim. */
export const superStrength: z.input<typeof PowerDefSchema> = {
  id: 'super_strength',
  name: 'Super Strength',
  description: 'Grab props, cars and dummies. Press again to hurl them where you aim.',
  kind: 'active',
  color: '#ff8a1f',
  icon: 'strength',
  energyCost: 6,
  cooldown: 0.25,
  activation: { mode: 'press' },
  stages: [
    {
      on: 'activate',
      effects: [{ type: 'grab_throw', range: 4.5, coneDeg: 70, maxMass: 2000, holdOffset: [0, 2.4, 0.4], throwSpeed: 40 }],
    },
    { on: 'grab', feedback: { shake: 0.2, hitStop: 0.03, vfx: { id: 'dust', at: 'contact', scale: 0.8 }, sfx: 'grab' } },
    { on: 'throw', feedback: { shake: 0.25, fovKick: 4, sfx: 'throw' } },
    {
      on: 'impact',
      once: true,
      effects: [{ type: 'area_effect', origin: 'impact', radius: 3.5, force: 9, upward: 3, damage: 30 }],
      feedback: { shake: 0.45, hitStop: 0.06, vfx: { id: 'burst', at: 'impact', color: '#ffb347', scale: 1.2 }, sfx: 'impact_heavy' },
    },
  ],
  endOn: ['impact'],
  maxDuration: 6,
};
