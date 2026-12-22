import type { PowerInput } from '../../../powers/schema';
import { meleeCombo } from '../melee';

/**
 * Basic attack: rock-hard fists. The finisher punches the ground and a stone pillar erupts
 * under whatever is in front of you, launching it (the pillar stays a few seconds as cover).
 */
const base = meleeCombo({
  id: 'stone_fists',
  name: 'Stone Fists',
  description: 'Three heavy stone punches. The last one punches the ground and a pillar erupts under the target, launching it.',
  category: 'earth',
  icon: 'fist_kinetic',
  hitVfx: 'dust',
  finisherVfx: 'earth_burst',
  finisherSfx: 'impact_heavy',
  finisherApplies: { status: 'rooted', magnitude: 1, duration: 1.2 },
  finisherDamage: 16,
});

export default {
  ...base,
  name: 'Rock Gauntlets',
  stages: [
    ...base.stages,
    {
      on: 'activate',
      step: 2,
      delay: 0.16,
      effects: [
        { type: 'summon_prop', archetype: 'stone_pillar', origin: 'self', along: 3.4, lifetime: 4, orient: 'face_player' },
        { type: 'area_effect', origin: 'impact', radius: 2.2, force: 3, upward: 15, damage: 10, falloff: 'none', applies: { status: 'staggered', magnitude: 1, duration: 1 } },
      ],
      feedback: { anim: 'stomp', shake: 0.25, vfx: { id: 'earth_burst', at: 'impact', scale: 1 }, decal: { id: 'crack', at: 'impact', radius: 2, life: 6 }, sfx: 'slam' },
    },
  ],
} satisfies PowerInput;
