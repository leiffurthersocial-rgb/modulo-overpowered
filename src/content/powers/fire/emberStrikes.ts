import { meleeCombo } from '../melee';

/** Basic attack: flaming punches; the third hit bursts into flame. */
export default meleeCombo({
  id: 'ember_strikes',
  name: 'Ember Strikes',
  description: 'Three-hit combo. The last blow bursts into flame and sets targets on fire.',
  category: 'fire',
  icon: 'fist_fire',
  hitVfx: 'fire_muzzle',
  finisherVfx: 'fire_burst',
  finisherSfx: 'fire_impact',
  finisherApplies: { status: 'burning', magnitude: 0.6, duration: 3 },
});
