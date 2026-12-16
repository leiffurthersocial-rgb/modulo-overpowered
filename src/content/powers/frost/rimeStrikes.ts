import { meleeCombo } from '../melee';

/** Basic attack: chilling blows that stack chill. */
export default meleeCombo({
  id: 'rime_strikes',
  name: 'Rime Strikes',
  description: 'Three-hit combo. Every hit chills; enough chill freezes the target solid.',
  category: 'frost',
  icon: 'fist_frost',
  hitVfx: 'ice_muzzle',
  finisherVfx: 'ice_burst',
  finisherSfx: 'frost_impact',
  hitApplies: { status: 'chilled', magnitude: 0.35, duration: 3 },
  finisherApplies: { status: 'chilled', magnitude: 0.8, duration: 4 },
});
