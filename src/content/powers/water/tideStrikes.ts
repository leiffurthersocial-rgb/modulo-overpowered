import { meleeCombo } from '../melee';

/** Basic attack: water-wrapped strikes; the last one soaks the target. */
export default meleeCombo({
  id: 'tide_strikes',
  name: 'Tide Strikes',
  description: 'Three-hit combo wrapped in water. The last blow drenches the target.',
  category: 'water',
  icon: 'fist_frost',
  hitVfx: 'water_splash',
  finisherVfx: 'water_splash',
  finisherSfx: 'steam',
  finisherApplies: { status: 'wet', magnitude: 1, duration: 6 },
  finisherDamage: 14,
});
