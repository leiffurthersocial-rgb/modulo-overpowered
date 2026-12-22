import type { PowerInput } from '../../../powers/schema';
import { meleeCombo } from '../melee';

/** Basic attack: heavy punches; the finisher launches targets. */
const base = meleeCombo({
  id: 'titan_strikes',
  name: 'Titan Strikes',
  description: 'Three heavy punches. The last one staggers the target and sends a shockwave 9 m past your fist.',
  category: 'kinetic',
  icon: 'fist_kinetic',
  hitVfx: 'impact_ripple',
  finisherVfx: 'impact_ripple',
  finisherSfx: 'impact_heavy',
  finisherApplies: { status: 'staggered', magnitude: 1, duration: 1.5 },
  finisherForce: 30,
  finisherDamage: 20,
});

export default {
  ...base,
  stages: [
    ...base.stages,
    {
      // The finisher hits so hard that the air in front of it does the rest.
      on: 'activate',
      step: 2,
      delay: 0.16,
      effects: [{ type: 'area_effect', origin: 'self', shape: 'cone', coneDeg: 45, radius: 9, force: 16, upward: 4, spin: 6, damage: 8, pushFrom: 'caster' }],
      feedback: { shake: 0.2, vfx: { id: 'force_wave', at: 'hand', scale: 0.8 }, sfx: 'force_push' },
    },
  ],
} satisfies PowerInput;
