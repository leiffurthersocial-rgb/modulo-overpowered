import { meleeCombo } from '../melee';

/** Basic attack: crackling jabs; the third hit shocks. */
export default meleeCombo({
  id: 'volt_strikes',
  name: 'Volt Strikes',
  description: 'Three-hit combo of fast jabs. The last blow discharges and shocks the target.',
  category: 'lightning',
  icon: 'fist_lightning',
  hitVfx: 'sparks',
  finisherVfx: 'spark_burst',
  finisherSfx: 'lightning_impact',
  finisherApplies: { status: 'shocked', magnitude: 1, duration: 1 },
  finisherDamage: 14,
});
