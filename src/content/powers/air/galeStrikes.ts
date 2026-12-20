import { meleeCombo } from '../melee';

/** Basic attack: fast strikes riding the wind; the finisher blows the target away. */
export default meleeCombo({
  id: 'gale_strikes',
  name: 'Gale Strikes',
  description: 'Three fast strikes riding the wind. The last one blasts the target away.',
  category: 'air',
  icon: 'fist_kinetic',
  hitVfx: 'wind_gust',
  finisherVfx: 'wind_gust',
  finisherSfx: 'force_push',
  finisherApplies: { status: 'staggered', magnitude: 1, duration: 1 },
  finisherForce: 22,
  finisherDamage: 12,
});
