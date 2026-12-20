import { LevelSchema, type LevelDef } from '../schema';

/**
 * Greybox "test city block", ~300 × 300 m. Pure data: the level builder turns
 * blocks into merged static meshes + colliders and props into physics entities.
 * Coordinates: Y up, -Z is "north". Block `pos` is the box center.
 */
type V3 = [number, number, number];

const tall = (x: number, z: number, w: number, h: number, d: number, material = 'facade') => ({
  pos: [x, h / 2, z] as V3,
  size: [w, h, d] as V3,
  material,
  tag: 'building',
});

/** Road paint: thin, no collider, no shadow. */
const paint = (x: number, z: number, w: number, d: number, material = 'paint') => ({
  pos: [x, 0.023, z] as V3,
  size: [w, 0.006, d] as V3,
  material,
  tag: 'decal',
  collider: false,
  castShadow: false,
});

/** Dashed center line along X (z fixed) or Z (x fixed), skipping intersections. */
function dashes(axis: 'x' | 'z', fixed: number, from: number, to: number, skip: number[], material = 'paint') {
  const out = [];
  for (let t = from; t + 3 <= to; t += 6) {
    const c = t + 1.5;
    if (skip.some((k) => Math.abs(c - k) < 9)) continue;
    out.push(axis === 'x' ? paint(c, fixed, 3, 0.16, material) : paint(fixed, c, 0.16, 3, material));
  }
  return out;
}

/** Continuous edge line split around intersections. */
function edgeLine(axis: 'x' | 'z', fixed: number, from: number, to: number, skip: number[]) {
  const cuts = [from, ...skip.flatMap((k) => [k - 7.5, k + 7.5]), to].sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i += 2) {
    const a = Math.max(from, cuts[i]!);
    const b = Math.min(to, cuts[i + 1]!);
    if (b - a < 1) continue;
    out.push(axis === 'x' ? paint((a + b) / 2, fixed, b - a, 0.14) : paint(fixed, (a + b) / 2, 0.14, b - a));
  }
  return out;
}

/** Zebra crossing over an E-W road (bars parallel to traffic). */
function zebraEW(x: number, roadZ: number) {
  const out = [];
  for (let z = roadZ - 5.5; z <= roadZ + 5.5; z += 1.1) out.push(paint(x, z, 4, 0.55));
  return out;
}

/** Zebra crossing over a N-S road. */
function zebraNS(roadX: number, z: number) {
  const out = [];
  for (let x = roadX - 5.5; x <= roadX + 5.5; x += 1.1) out.push(paint(x, z, 0.55, 4));
  return out;
}

const place = (kind: string, x: number, z: number, yaw = 0, y = 0) => ({ kind, pos: [x, y, z] as V3, yaw });
const PLAZA_Y = 0.16;
const prop = (archetype: string, x: number, z: number, yaw = 0, y = 0) => ({ archetype, pos: [x, y, z] as V3, yaw });

const raw = {
  id: 'test_block',
  name: 'Test City Block',
  size: [300, 300],
  spawn: { pos: [0, 1.2, 18], yaw: 0 },
  // Late-afternoon golden light (ADR-016). The key light comes from the east (+x), over
  // the low 20–32 m blocks, at ≈31°: long warm shadows that still leave the plaza in sun.
  // The HDRI is rotated so its sun glow sits behind the key light.
  hdri: 'golden',
  hdriRotation: -30,
  sun: { dir: [0.86, 0.4, 0.18], intensity: 7.4, color: '#ffb878' },
  atmosphere: { fogColor: '#b9c6d6', fogDensity: 0.0013, heightFogDensity: 0.0012, heightFogTop: 8, exposure: 0.92, envIntensity: 0.3, skyIntensity: 1, skyClamp: 6 },
  blocks: [
    // Ground + perimeter
    { pos: [0, -0.5, 0], size: [300, 1, 300], material: 'ground', tag: 'ground' },
    { pos: [0, 4, -151], size: [304, 8, 2], material: 'wallPanel' },
    { pos: [0, 4, 151], size: [304, 8, 2], material: 'wallPanel' },
    { pos: [-151, 4, 0], size: [2, 8, 300], material: 'wallPanel' },
    { pos: [151, 4, 0], size: [2, 8, 300], material: 'wallPanel' },

    // Ring road (slightly raised strips) and cross streets
    { pos: [0, 0.01, -50], size: [140, 0.02, 14], material: 'asphalt' },
    { pos: [0, 0.01, 50], size: [140, 0.02, 14], material: 'asphalt' },
    { pos: [-56, 0.01, 0], size: [14, 0.02, 86], material: 'asphalt' },
    { pos: [56, 0.01, 0], size: [14, 0.02, 86], material: 'asphalt' },
    { pos: [0, 0.01, -100], size: [14, 0.02, 86], material: 'asphalt' },
    { pos: [0, 0.01, 100], size: [14, 0.02, 86], material: 'asphalt' },

    // Central plaza (paving) with a raised fountain block and planters
    { pos: [0, 0.08, 0], size: [84, 0.16, 84], material: 'paving', tag: 'plaza' },
    // Plaza border: a slightly darker curb so its edge reads cleanly against the street
    { pos: [0, 0.09, -42.4], size: [85.6, 0.18, 0.8], material: 'concreteDark' },
    { pos: [0, 0.09, 42.4], size: [85.6, 0.18, 0.8], material: 'concreteDark' },
    { pos: [-42.4, 0.09, 0], size: [0.8, 0.18, 84], material: 'concreteDark' },
    { pos: [42.4, 0.09, 0], size: [0.8, 0.18, 84], material: 'concreteDark' },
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

    // Parkour park (east of the east road): a wall-run corridor, stepped ledges to climb
    // and mantle, and a line of platforms with growing gaps (double jump, then movement powers).
    // Wall-run corridor: 5 m between two 7 m walls, 24 m long.
    { pos: [68, 3.5, -10], size: [1, 7, 24], material: 'gridDark', tag: 'parkour' },
    { pos: [74, 3.5, -10], size: [1, 7, 24], material: 'gridDark', tag: 'parkour' },
    // Stepped ledges, 1.4 m apart (each within mantle reach), ending on a 5.6 m perch.
    { pos: [71, 0.7, 6], size: [6, 1.4, 3], material: 'concreteDark', tag: 'parkour' },
    { pos: [71, 1.4, 9], size: [6, 2.8, 3], material: 'concreteDark', tag: 'parkour' },
    { pos: [71, 2.1, 12], size: [6, 4.2, 3], material: 'concreteDark', tag: 'parkour' },
    { pos: [71, 2.8, 15.5], size: [6, 5.6, 4], material: 'concrete', tag: 'parkour' },
    // Gap line: 8 m (plain sprint jump), 12 m (double jump), 18 m (a dash or a movement power).
    { pos: [81, 1.5, 20], size: [4, 3, 4], material: 'concrete', tag: 'parkour' },
    { pos: [81, 1.5, 8], size: [4, 3, 4], material: 'concrete', tag: 'parkour' },
    { pos: [81, 2, -8], size: [4, 4, 4], material: 'concrete', tag: 'parkour' },
    { pos: [81, 3, -30], size: [4, 6, 4], material: 'concrete', tag: 'parkour' },

    // Training area backstop wall
    { pos: [-26, 2, -40], size: [24, 4, 1], material: 'gridDark' },

    // Buildings (backdrop; no gameplay on rooftops while Flight is out)
    tall(-78, -78, 34, 80, 34),
    tall(78, -82, 26, 120, 26, 'facadeSlate'),
    tall(-84, 76, 36, 52, 30, 'facadeWarm'),
    tall(80, 78, 32, 66, 32, 'facadeSlate'),
    tall(0, -128, 60, 40, 24, 'facadeWarm'),
    tall(-124, 0, 24, 92, 44, 'facadeSlate'),
    tall(124, -10, 24, 32, 64),
    tall(118, 118, 30, 140, 30),
    tall(-120, -122, 34, 24, 34, 'facadeWarm'),
    tall(40, 124, 44, 28, 26, 'facadeWarm'),
    tall(-40, 126, 30, 70, 22, 'facadeSlate'),
    // Mid-rise infill so the block reads as a district
    tall(-96, 26, 22, 18, 26, 'facadeWarm'),
    tall(100, 40, 20, 24, 22),
    tall(-26, -100, 22, 30, 22, 'facadeSlate'),
    tall(28, -96, 18, 14, 18, 'facadeWarm'),
    tall(96, -40, 18, 20, 24),
    // Sidewalk bands along the ring roads (flush, so movement never snags)
    { pos: [0, 0.015, -58.5], size: [140, 0.03, 3], material: 'curb', collider: false },
    { pos: [0, 0.015, 58.5], size: [140, 0.03, 3], material: 'curb', collider: false },
    { pos: [-64.5, 0.015, 0], size: [3, 0.03, 86], material: 'curb', collider: false },
    { pos: [64.5, 0.015, 0], size: [3, 0.03, 86], material: 'curb', collider: false },
    // Road markings
    ...dashes('x', -50, -70, 70, [-56, 0, 56], 'paintYellow'),
    ...dashes('x', 50, -70, 70, [-56, 0, 56], 'paintYellow'),
    ...dashes('z', -56, -43, 43, []),
    ...dashes('z', 56, -43, 43, []),
    ...dashes('z', 0, -143, -57, []),
    ...dashes('z', 0, 57, 143, []),
    ...edgeLine('x', -56.3, -70, 70, [0, 56, -56]),
    ...edgeLine('x', -43.7, -70, 70, []),
    ...edgeLine('x', 43.7, -70, 70, []),
    ...edgeLine('x', 56.3, -70, 70, [0, 56, -56]),
    ...zebraEW(0, -50),
    ...zebraEW(0, 50),
    ...zebraEW(-30, -50),
    ...zebraNS(-56, -30),
    ...zebraNS(56, -30),
  ],
  stairs: [{ pos: [-30, 0, 30], yaw: 180, steps: 20, width: 6, rise: 0.25, run: 0.4, material: 'concreteDark' }],
  props: [
    // Training dummies (3 × 3 grid)
    ...[-32, -26, -20].flatMap((x) =>
      [-32, -27, -22].map((z) => ({ archetype: 'dummy', pos: [x, 0.16 + 0.95, z] as [number, number, number], yaw: 0 })),
    ),
    // Parked cars along the ring road
    { archetype: 'car', pos: [-52, 1.05, -20], yaw: 0 },
    { archetype: 'car_yellow', pos: [-52, 1.05, 10], yaw: 0 },
    { archetype: 'car', pos: [52, 1.05, -6], yaw: 180 },
    { archetype: 'car_yellow', pos: [-10, 1.05, -54], yaw: 90 },
    { archetype: 'car', pos: [18, 1.05, 54], yaw: 90 },
    { archetype: 'car_yellow', pos: [60, 1.05, 30], yaw: 180 },
    // Barrels
    { archetype: 'barrel', pos: [14, 0.76, 12], yaw: 0 },
    { archetype: 'barrel', pos: [15, 0.76, 13], yaw: 0 },
    { archetype: 'barrel', pos: [13.6, 0.76, 13.4], yaw: 0 },
    { archetype: 'barrel', pos: [-14, 0.76, -6], yaw: 0 },
    { archetype: 'barrel', pos: [-15, 0.76, -5], yaw: 0 },
    { archetype: 'barrel', pos: [26, 5.6, 46], yaw: 0 },
    { archetype: 'crate_big', pos: [-30, 6, 48], yaw: 20 },
    { archetype: 'crate_big', pos: [10, 1.16, -14], yaw: 10 },
    // Destructible plaza furniture (props, so powers can smash, throw and burn it)
    ...[-24, -12, 0, 12, 24].flatMap((z) => [prop('planter', -38, z, 0, PLAZA_Y + 0.7), prop('planter', 38, z, 0, PLAZA_Y + 0.7)]),
    prop('planter', 12, -38, 0, PLAZA_Y + 0.7),
    prop('planter', 24, -38, 0, PLAZA_Y + 0.7),
    prop('bench', 0, 9, 0, PLAZA_Y + 0.45),
    prop('bench', 0, -9, 180, PLAZA_Y + 0.45),
    prop('bench', 9, 0, 90, PLAZA_Y + 0.45),
    prop('bench', -9, 0, -90, PLAZA_Y + 0.45),
    prop('bin', 1.8, 9.4, 0, PLAZA_Y + 0.475),
    prop('bin', -9.4, -1.8, 0, PLAZA_Y + 0.475),
    prop('bin', -41.8, 58.4, 0, 0.475),
    ...[-3, -1, 1, 3].flatMap((x) => [prop('bollard', x, -41.2, 0, PLAZA_Y + 0.425), prop('bollard', x, 41.2, 0, PLAZA_Y + 0.425)]),
    // Training area: jersey barriers framing it
    ...[-35, -31, -27, -23].map((z) => prop('barrier', -40, z, 90, 0.425)),
  ],
  decor: [
    // Streetlights on the outer sidewalks, arms over the road
    ...[-63, -45, -27, 27, 45, 63].flatMap((x) => [place('streetlight', x, -58.5, 0), place('streetlight', x, 58.5, 180)]),
    ...[-36, -18, 0, 18, 36].flatMap((z) => [place('streetlight', -64.5, z, 90), place('streetlight', 64.5, z, -90)]),
    ...[-70, -98, -126].flatMap((z) => [place('streetlight', 8, z, -90), place('streetlight', -8, z, 90)]),
    ...[70, 98, 126].flatMap((z) => [place('streetlight', 8, z, -90), place('streetlight', -8, z, 90)]),
    place('kiosk', 32, -14, -90, PLAZA_Y),
    // Bus stop on the south ring road
    place('shelter', -45, 59.2, 180),
    // Street trees along the north/south avenues
    ...[-78, -92, -106, -120, -134].flatMap((z) => [place('tree', 10.5, z), place('tree', -10.5, z)]),
    ...[78, 92, 106, 120, 134].flatMap((z) => [place('tree', 10.5, z), place('tree', -10.5, z)]),
    // A few trees softening the outer blocks
    place('tree', -100, 50),
    place('tree', -106, 44),
    place('tree', 104, 60),
    place('tree', 70, -60),
    place('tree', -70, -60),
    place('tree', 74, 66),
  ],
  stacks: [
    { archetype: 'crate', pos: [18, 0.16, -18], count: [5, 4, 1], spacing: 1.02, yaw: 0 },
    { archetype: 'crate', pos: [-12, 0.16, 16], count: [3, 3, 3], spacing: 1.02, yaw: 30 },
    { archetype: 'barrel', pos: [24, 0.16, 8], count: [3, 1, 3], spacing: 0.9, yaw: 0 },
  ],
};

export const TEST_BLOCK: LevelDef = LevelSchema.parse(raw);
