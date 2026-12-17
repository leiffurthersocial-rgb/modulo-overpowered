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
    effects: { chainRadiusMul: 1.8 },
  },
  {
    id: 'shatter',
    name: 'Shatter',
    description: 'A physical hit on a frozen target shatters the ice for double damage.',
    when: { kinetic: true },
    target: ['frozen'],
    effects: { removeStatus: ['frozen', 'chilled'], damageMul: 2, bonusDamage: 20, vfx: { id: 'shatter', radius: 2, duration: 0.6 } },
  },
  {
    id: 'freefall',
    name: 'Freefall',
    description: 'A physical hit on a weightless target launches it for 80% bonus damage.',
    when: { kinetic: true },
    target: ['weightless'],
    effects: { damageMul: 1.8, bonusDamage: 12 },
  },
  {
    id: 'topple',
    name: 'Topple',
    description: 'A physical hit on a staggered target knocks it off balance for bonus damage.',
    when: { kinetic: true },
    target: ['staggered'],
    effects: { bonusDamage: 10 },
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
