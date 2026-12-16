import { meleeCombo } from '../melee';

/** Basic attack: heavy punches; the finisher launches targets. */
export default meleeCombo({
  id: 'titan_strikes',
  name: 'Titan Strikes',
  description: 'Three-hit combo of heavy punches. The last blow staggers and launches the target.',
  category: 'kinetic',
  icon: 'fist_kinetic',
  hitVfx: 'impact_ripple',
  finisherVfx: 'impact_ripple',
  finisherSfx: 'impact_heavy',
  finisherApplies: { status: 'staggered', magnitude: 1, duration: 1.5 },
  finisherForce: 22,
  finisherDamage: 20,
});
