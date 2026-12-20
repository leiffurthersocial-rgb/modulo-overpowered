import { meleeCombo } from '../melee';

/** Basic attack: quick strikes trailing ink; the third fills the target with dread. */
export default meleeCombo({
  id: 'shadow_strikes',
  name: 'Shadow Strikes',
  description: 'Three-hit combo trailing ink. The last blow fills the target with dread.',
  category: 'shadow',
  icon: 'dread',
  hitVfx: 'impact_ripple',
  finisherVfx: 'shadow_burst',
  finisherSfx: 'implosion',
  finisherApplies: { status: 'dread', magnitude: 1, duration: 3 },
  finisherDamage: 14,
});
