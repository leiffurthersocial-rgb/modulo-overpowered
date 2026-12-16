import { LevelSchema, type LevelDef } from '../schema';

/**
 * Greybox "test city block", ~300 × 300 m. Pure data: the level builder turns
 * blocks into merged static meshes + colliders and props into physics entities.
 * Coordinates: Y up, -Z is "north". Block `pos` is the box center.
 */
const tall = (x: number, z: number, w: number, h: number, d: number, material = 'concrete') => ({
  pos: [x, h / 2, z] as [number, number, number],
  size: [w, h, d] as [number, number, number],
  material,
  tag: 'building',
});

const raw = {
  id: 'test_block',
  name: 'Test City Block',
  size: [300, 300],
  spawn: { pos: [0, 1.2, 18], yaw: 0 },
  hdri: 'day',
  sun: { dir: [0.55, 0.52, 0.42], intensity: 4.6, color: '#fff0dc' },
  blocks: [
    // Ground + perimeter
    { pos: [0, -0.5, 0], size: [300, 1, 300], material: 'grid', tag: 'ground' },
    { pos: [0, 4, -151], size: [304, 8, 2], material: 'gridDark' },
    { pos: [0, 4, 151], size: [304, 8, 2], material: 'gridDark' },
    { pos: [-151, 4, 0], size: [2, 8, 300], material: 'gridDark' },
    { pos: [151, 4, 0], size: [2, 8, 300], material: 'gridDark' },

    // Ring road (slightly raised strips) and cross streets
    { pos: [0, 0.01, -50], size: [140, 0.02, 14], material: 'asphalt' },
    { pos: [0, 0.01, 50], size: [140, 0.02, 14], material: 'asphalt' },
    { pos: [-56, 0.01, 0], size: [14, 0.02, 86], material: 'asphalt' },
    { pos: [56, 0.01, 0], size: [14, 0.02, 86], material: 'asphalt' },
    { pos: [0, 0.01, -100], size: [14, 0.02, 86], material: 'asphalt' },
    { pos: [0, 0.01, 100], size: [14, 0.02, 86], material: 'asphalt' },

    // Central plaza (paving) with a raised fountain block and planters
    { pos: [0, 0.08, 0], size: [84, 0.16, 84], material: 'paving', tag: 'plaza' },
    { pos: [0, 0.6, 0], size: [8, 1.2, 8], material: 'concrete' },
    { pos: [0, 1.6, 0], size: [2, 2, 2], material: 'concreteDark' },
    { pos: [-30, 0.5, 30], size: [6, 1, 2], material: 'concreteDark' },
    { pos: [30, 0.5, -30], size: [2, 1, 6], material: 'concreteDark' },
    { pos: [12, 0.5, -34], size: [6, 1, 1], material: 'concreteDark' },

    // Columns for vertical play
    { pos: [-36, 6, -36], size: [2, 12, 2], material: 'concrete' },
    { pos: [36, 6, -36], size: [2, 12, 2], material: 'concrete' },
    { pos: [-36, 6, 36], size: [2, 12, 2], material: 'concrete' },
    { pos: [36, 6, 36], size: [2, 12, 2], material: 'concrete' },

    // Ramp up to the east platform (top at y = 5)
    { pos: [30, 2.35, 29.4], size: [8, 0.6, 17.9], rot: [-16.4, 0, 0], material: 'concreteDark', tag: 'ramp' },
    { pos: [30, 2.5, 45], size: [14, 5, 14], material: 'concrete', tag: 'platform' },
    // West platform reached by stairs
    { pos: [-30, 2.5, 45], size: [14, 5, 14], material: 'concrete', tag: 'platform' },
    // Bridge between the platforms, with rails
    { pos: [0, 4.8, 45], size: [46, 0.4, 5], material: 'metal', tag: 'bridge' },
    { pos: [0, 5.5, 42.6], size: [46, 1, 0.12], material: 'metal' },
    { pos: [0, 5.5, 47.4], size: [46, 1, 0.12], material: 'metal' },
    { pos: [-12, 2.3, 45], size: [1, 4.6, 1], material: 'metal' },
    { pos: [12, 2.3, 45], size: [1, 4.6, 1], material: 'metal' },

    // Training area backstop wall
    { pos: [-26, 2, -40], size: [24, 4, 1], material: 'gridDark' },

    // Tall buildings (flyable rooftops)
    tall(-78, -78, 34, 80, 34),
    tall(78, -82, 26, 120, 26),
    tall(-84, 76, 36, 52, 30),
    tall(80, 78, 32, 66, 32, 'concreteDark'),
    tall(0, -128, 60, 40, 24),
    tall(-124, 0, 24, 92, 44, 'concreteDark'),
    tall(124, -10, 24, 32, 64),
    tall(118, 118, 30, 140, 30),
    tall(-120, -122, 34, 24, 34),
    tall(40, 124, 44, 28, 26, 'concreteDark'),
    tall(-40, 126, 30, 70, 22),
    // Rooftop detail
    { pos: [78, 121.5, -82], size: [8, 3, 8], material: 'metal' },
    { pos: [-78, 81.5, -78], size: [12, 3, 6], material: 'metal' },
    // Sidewalk slabs around the ring
    { pos: [0, 0.1, -42], size: [100, 0.2, 2], material: 'concrete' },
    { pos: [0, 0.1, 42.5], size: [100, 0.2, 1], material: 'concrete' },
  ],
  stairs: [{ pos: [-30, 0, 30], yaw: 180, steps: 20, width: 6, rise: 0.25, run: 0.4, material: 'concreteDark' }],
  props: [
    // Training dummies (3 × 3 grid)
    ...[-32, -26, -20].flatMap((x) =>
      [-32, -27, -22].map((z) => ({ archetype: 'dummy', pos: [x, 0.16 + 0.95, z] as [number, number, number], yaw: 0 })),
    ),
    // Parked cars along the ring road
    { archetype: 'car', pos: [-52, 0.75, -20], yaw: 0 },
    { archetype: 'car_yellow', pos: [-52, 0.75, 10], yaw: 0 },
    { archetype: 'car', pos: [52, 0.75, -6], yaw: 180 },
    { archetype: 'car_yellow', pos: [-10, 0.75, -54], yaw: 90 },
    { archetype: 'car', pos: [18, 0.75, 54], yaw: 90 },
    { archetype: 'car_yellow', pos: [60, 0.75, 30], yaw: 180 },
    // Barrels
    { archetype: 'barrel', pos: [14, 0.76, 12], yaw: 0 },
    { archetype: 'barrel', pos: [15, 0.76, 13], yaw: 0 },
    { archetype: 'barrel', pos: [13.6, 0.76, 13.4], yaw: 0 },
    { archetype: 'barrel', pos: [-14, 0.76, -6], yaw: 0 },
    { archetype: 'barrel', pos: [-15, 0.76, -5], yaw: 0 },
    { archetype: 'barrel', pos: [26, 5.6, 46], yaw: 0 },
    { archetype: 'crate_big', pos: [-30, 6, 48], yaw: 20 },
    { archetype: 'crate_big', pos: [10, 1.16, -14], yaw: 10 },
  ],
  stacks: [
    { archetype: 'crate', pos: [18, 0.16, -18], count: [5, 4, 1], spacing: 1.02, yaw: 0 },
    { archetype: 'crate', pos: [-12, 0.16, 16], count: [3, 3, 3], spacing: 1.02, yaw: 30 },
    { archetype: 'barrel', pos: [24, 0.16, 8], count: [3, 1, 3], spacing: 0.9, yaw: 0 },
  ],
};

export const TEST_BLOCK: LevelDef = LevelSchema.parse(raw);
