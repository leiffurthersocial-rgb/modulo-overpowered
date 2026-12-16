import { PropArchetypeSchema, type PropArchetype } from './schema';

/** Physics props. Visual parts are rendered with instancing (one draw per part type). */
const RAW: unknown[] = [
  {
    id: 'crate',
    label: 'Crate',
    collider: { shape: 'box', size: [1, 1, 1] },
    mass: 40,
    parts: [{ geometry: 'box', size: [1, 1, 1], material: 'wood' }],
    capacity: 220,
  },
  {
    id: 'crate_big',
    label: 'Big crate',
    collider: { shape: 'box', size: [2, 2, 2] },
    mass: 260,
    parts: [{ geometry: 'box', size: [2, 2, 2], material: 'wood' }],
    capacity: 40,
  },
  {
    id: 'barrel',
    label: 'Barrel',
    collider: { shape: 'cylinder', size: [0.42, 1.2] },
    mass: 60,
    parts: [{ geometry: 'cylinder', size: [0.42, 1.2, 0], material: 'barrelRed' }],
    capacity: 80,
    restitution: 0.2,
  },
  {
    id: 'car',
    label: 'Car',
    collider: { shape: 'box', size: [1.9, 1.3, 4.3] },
    mass: 1200,
    parts: [
      { geometry: 'box', size: [1.9, 0.75, 4.3], material: 'carPaintBlue', offset: [0, -0.1, 0] },
      { geometry: 'box', size: [1.6, 0.55, 2.1], material: 'glass', offset: [0, 0.55, -0.2] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [0.92, -0.45, 1.35], rotation: [0, 0, 90] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [-0.92, -0.45, 1.35], rotation: [0, 0, 90] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [0.92, -0.45, -1.35], rotation: [0, 0, 90] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [-0.92, -0.45, -1.35], rotation: [0, 0, 90] },
    ],
    capacity: 24,
    friction: 0.9,
  },
  {
    id: 'car_yellow',
    label: 'Taxi',
    collider: { shape: 'box', size: [1.9, 1.3, 4.3] },
    mass: 1200,
    parts: [
      { geometry: 'box', size: [1.9, 0.75, 4.3], material: 'carPaintYellow', offset: [0, -0.1, 0] },
      { geometry: 'box', size: [1.6, 0.55, 2.1], material: 'glass', offset: [0, 0.55, -0.2] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [0.92, -0.45, 1.35], rotation: [0, 0, 90] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [-0.92, -0.45, 1.35], rotation: [0, 0, 90] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [0.92, -0.45, -1.35], rotation: [0, 0, 90] },
      { geometry: 'cylinder', size: [0.36, 0.28, 0], material: 'rubber', offset: [-0.92, -0.45, -1.35], rotation: [0, 0, 90] },
    ],
    capacity: 24,
    friction: 0.9,
  },
  {
    id: 'dummy',
    label: 'Training dummy',
    collider: { shape: 'capsule', size: [0.4, 1.9] },
    mass: 80,
    parts: [
      { geometry: 'capsule', size: [0.4, 1.5, 0], material: 'dummy', offset: [0, -0.2, 0] },
      { geometry: 'sphere', size: [0.27, 0, 0], material: 'dummy', offset: [0, 0.68, 0] },
      { geometry: 'box', size: [0.84, 0.12, 0.84], material: 'dummyBase', offset: [0, 0.1, 0] },
    ],
    dummy: true,
    capacity: 48,
    friction: 0.9,
  },
];

export const PROP_ARCHETYPES: ReadonlyMap<string, PropArchetype> = new Map(
  RAW.map((raw) => {
    const p = PropArchetypeSchema.parse(raw);
    return [p.id, p] as const;
  }),
);
