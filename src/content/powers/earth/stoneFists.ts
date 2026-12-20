import { meleeCombo } from '../melee';

/** Basic attack: rock-hard fists; the last blow roots the target in stone. */
export default meleeCombo({
  id: 'stone_fists',
  name: 'Stone Fists',
  description: 'Three-hit combo with fists of rock. The last blow locks the target’s feet in stone.',
  category: 'earth',
  icon: 'fist_kinetic',
  hitVfx: 'dust',
  finisherVfx: 'earth_burst',
  finisherSfx: 'impact_heavy',
  finisherApplies: { status: 'rooted', magnitude: 1, duration: 1.2 },
  finisherDamage: 16,
});
