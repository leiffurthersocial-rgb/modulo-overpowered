import { InteractionRuleSchema, type InteractionRule } from '../status/schema';

/**
 * Elemental interactions, evaluated in order for every hit (src/combat/interactions.ts).
 * `target` matches a status OR a material tag (a prop tagged `wet` counts as wet).
 * Keep this table small and readable: each row is one rule a player can learn.
 */
const RAW = [
  {
    id: 'thaw',
    name: 'Thaw',
    description: 'Fire on a frozen target thaws it in a burst of steam that blocks vision for a moment.',
    when: { element: 'fire' },
    target: ['frozen'],
    effects: {
      removeStatus: ['frozen', 'chilled'],
      addStatus: [{ status: 'wet', magnitude: 1, duration: 6 }],
      cancelIncomingStatus: true,
      vfx: { id: 'steam', radius: 4, duration: 2.5, blocksVision: true },
    },
  },
  {
    id: 'conduct',
    name: 'Conduct',
    description: 'Lightning chains much further from and to wet targets.',
    when: { element: 'lightning' },
    target: ['wet'],
    effects: { chainRadiusMul: 1.8, bonusDamage: 10, impact: 0.5, vfx: { id: 'spark_burst', radius: 3, duration: 0.5 } },
  },
  {
    id: 'shatter',
    name: 'Shatter',
    description: 'A physical hit on a frozen target shatters the ice for double damage.',
    when: { kinetic: true },
    target: ['frozen'],
    effects: {
      removeStatus: ['frozen', 'chilled'],
      damageMul: 2,
      bonusDamage: 20,
      impact: 0.9,
      vfx: { id: 'shatter', radius: 2, duration: 0.6 },
      // Ice shrapnel: neighbours take a kinetic hit, so a frozen crowd shatters in a chain.
      propagate: { radius: 4, delay: 0.12, damage: 12, element: 'kinetic', kinetic: true, force: 9, upward: 3, applies: { status: 'chilled', magnitude: 0.6, duration: 3 } },
    },
  },
  {
    id: 'freefall',
    name: 'Freefall',
    description: 'A physical hit on a weightless target launches it for 80% bonus damage.',
    when: { kinetic: true },
    target: ['weightless'],
    effects: { damageMul: 1.8, bonusDamage: 12, impact: 0.6 },
  },
  {
    id: 'topple',
    name: 'Topple',
    description: 'A physical hit on a staggered target knocks it off balance for bonus damage.',
    when: { kinetic: true },
    target: ['staggered'],
    effects: { bonusDamage: 10, impact: 0.3 },
  },
  {
    id: 'skyfire',
    name: 'Skyfire',
    description: 'Fire on a weightless target: it hangs in the air and burns much hotter.',
    when: { element: 'fire' },
    target: ['weightless'],
    effects: { damageMul: 1.5, addStatus: [{ status: 'burning', magnitude: 1, duration: 5 }], impact: 0.5, vfx: { id: 'fire_burst', radius: 2.4, duration: 0.6 } },
  },
  {
    id: 'brittle',
    name: 'Brittle',
    description: 'Lightning through a frozen target cracks the ice from inside for bonus damage.',
    when: { element: 'lightning' },
    target: ['frozen'],
    effects: { removeStatus: ['frozen'], damageMul: 1.6, bonusDamage: 15, impact: 0.7, vfx: { id: 'shatter', radius: 1.6, duration: 0.5 } },
  },
  {
    id: 'overload',
    name: 'Overload',
    description: 'A physical hit on a shocked target discharges the stored charge in a burst.',
    when: { kinetic: true },
    target: ['shocked'],
    effects: {
      removeStatus: ['shocked'],
      bonusDamage: 18,
      impact: 0.6,
      vfx: { id: 'spark_burst', radius: 3, duration: 0.5 },
      // The discharge arcs out and shocks everything nearby (set up the next Overload).
      propagate: { radius: 5, delay: 0.08, damage: 8, element: 'lightning', applies: { status: 'shocked', magnitude: 1, duration: 2 } },
    },
  },
  {
    id: 'mindquake',
    name: 'Mindquake',
    description: 'Telekinesis on a staggered target: the off-balance target is wrenched off its feet.',
    when: { element: 'gravity' },
    target: ['staggered'],
    effects: { bonusDamage: 12, addStatus: [{ status: 'weightless', magnitude: 1, duration: 2 }], impact: 0.5 },
  },
  {
    id: 'melt',
    name: 'Melt',
    description: 'Fire on a chilled target melts the frost into water: it ends up wet.',
    when: { element: 'fire' },
    target: ['chilled'],
    effects: { removeStatus: ['chilled'], addStatus: [{ status: 'wet', magnitude: 1, duration: 5 }], vfx: { id: 'steam', radius: 1.4, duration: 0.8, blocksVision: false } },
  },
  {
    id: 'extinguish',
    name: 'Extinguish',
    description: 'Fire can’t take hold on wet targets: it fizzles out and dries them.',
    when: { status: 'burning' },
    target: ['wet'],
    effects: {
      removeStatus: ['burning', 'wet'],
      cancelIncomingStatus: true,
      vfx: { id: 'steam', radius: 1.6, duration: 1, blocksVision: false },
    },
  },
  {
    id: 'detonate',
    name: 'Detonate',
    description: 'Explosive barrels that catch fire blow up after a short fuse.',
    when: { status: 'burning' },
    target: ['explosive'],
    effects: {
      detonate: {
        delay: 1.2,
        radius: 6,
        force: 20,
        upward: 7,
        damage: 45,
        element: 'fire',
        applies: { status: 'burning', magnitude: 0.8, duration: 4 },
      },
    },
  },
];

export const INTERACTIONS: readonly InteractionRule[] = RAW.map((r) => InteractionRuleSchema.parse(r));
