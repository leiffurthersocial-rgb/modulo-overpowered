import { meleeCombo } from '../melee';

/** Basic attack: dense punches; the finisher leaves the target weightless. */
export default meleeCombo({
  id: 'graviton_strikes',
  name: 'Psi Strikes',
  description: 'Three-hit combo of telekinetic shoves. The last one leaves the target floating.',
  category: 'telekinesis',
  icon: 'fist_gravity',
  hitVfx: 'impact_ripple',
  finisherVfx: 'gravity_pulse',
  finisherSfx: 'uplift',
  finisherApplies: { status: 'weightless', magnitude: 1, duration: 2.5 },
  finisherForce: 8,
  finisherDamage: 16,
});
