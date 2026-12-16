import { meleeCombo } from '../melee';

/** Basic attack: dense punches; the finisher leaves the target weightless. */
export default meleeCombo({
  id: 'graviton_strikes',
  name: 'Graviton Strikes',
  description: 'Three-hit combo. The last blow cuts gravity and leaves the target floating.',
  category: 'gravity',
  icon: 'fist_gravity',
  hitVfx: 'impact_ripple',
  finisherVfx: 'gravity_pulse',
  finisherSfx: 'uplift',
  finisherApplies: { status: 'weightless', magnitude: 1, duration: 2.5 },
  finisherForce: 8,
  finisherDamage: 16,
});
