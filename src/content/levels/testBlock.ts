import { LevelSchema, type LevelDef } from '../schema';
import { building, canopy, container, gardenBed, skyline, solid, steelFrame, type V3 } from './kit';

/**
 * The city block, ~300 × 300 m. Pure data: the level builder turns blocks into merged
 * static meshes + colliders and props into physics entities.
 *
 * Laid out around movement. The open plaza (big area powers) sits in the middle, and
 * four districts ring it, each with its own way up and its own rhythm:
 *   North: the skyline, stepped rooftops climbing to the tower balcony.
 *   East:  the construction site (open steel frame, crane jib) and the parkour park.
 *   South: the freight yard (container stacks, gantry) and the brick terraces.
 *   West:  the canyon, a long wall-run alley between two buildings.
 * Gaps: ≤ 9 m = sprint jump, ≤ 14 m = double jump, more = a movement power.
 * Rises: ≤ 4 m, so jump + mantle always makes the next roof.
 */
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
  sun: { dir: [0.86, 0.46, 0.22], intensity: 6.2, color: '#ffd3a1' },
  atmosphere: { fogColor: '#b4c4d8', fogDensity: 0.0012, heightFogDensity: 0.0006, heightFogTop: 8, exposure: 0.95, envIntensity: 0.42, skyIntensity: 1, skyClamp: 6 },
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
    // Inlay: a dark cross and square that break up the paving and point at the four districts
    ...[
      [0, 25.2, 3, 33.6],
      [0, -25.2, 3, 33.6],
      [25.2, 0, 33.6, 3],
      [-25.2, 0, 33.6, 3],
      [0, 21, 43.2, 1.2],
      [0, -21, 43.2, 1.2],
      [21, 0, 1.2, 40.8],
      [-21, 0, 1.2, 40.8],
    ].map(([x, z, w, d], i) => ({ pos: [x!, 0.163 + (i > 3 ? 0.002 : 0), z!] as V3, size: [w!, 0.01, d!] as V3, material: 'pavingDark', tag: 'decal', collider: false, castShadow: false })),
    // Fountain: a stone basin with still water and a stepped plinth
    solid(0, 3.7, 8, 0.75, 0.6, 'concrete', 0.16),
    solid(0, -3.7, 8, 0.75, 0.6, 'concrete', 0.16),
    solid(3.7, 0, 0.6, 0.75, 6.8, 'concrete', 0.16),
    solid(-3.7, 0, 0.6, 0.75, 6.8, 'concrete', 0.16),
    solid(0, 0, 6.8, 0.45, 6.8, 'poolWater', 0.16),
    solid(0, 0, 2.6, 0.9, 2.6, 'concreteDark', 0.16),
    solid(0, 0, 1.4, 2.6, 1.4, 'slabWall', 0.16),
    { pos: [-30, 0.5, 30], size: [6, 1, 2], material: 'concreteDark' },
    { pos: [30, 0.5, -30], size: [2, 1, 6], material: 'concreteDark' },
    { pos: [12, 0.5, -34], size: [6, 1, 1], material: 'concreteDark' },

    // Plaza rooms: garden beds and canopies in the outer band. The middle 40 m stays open for
    // big powers; the edges give cover, things to vault and a rooftop line at 3.4 m.
    ...gardenBed(31, 3, 7, 10),
    ...gardenBed(-31, 2, 7, 14),
    ...gardenBed(13, 31, 13, 6),
    ...gardenBed(-13, 31, 13, 6),
    ...gardenBed(-7, -30, 9, 6),
    ...canopy(25.2, 1, 17, 'z'),
    ...canopy(-25.2, 1, 17, 'z'),
    ...canopy(13, 25.5, 16, 'x'),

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
    { pos: [68, 3.5, -10], size: [1, 7, 24], material: 'slabWall', tag: 'parkour' },
    { pos: [74, 3.5, -10], size: [1, 7, 24], material: 'slabWall', tag: 'parkour' },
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

    // Landmark towers and backdrop
    ...building(-78, -78, 34, 80, 34),
    ...building(78, -82, 26, 120, 26, 'facadeSlate'),
    ...building(-84, 76, 36, 52, 30, 'facadeWarm'),
    ...building(80, 78, 32, 66, 32, 'facadeSlate'),
    ...building(0, -128, 60, 40, 24, 'facadeWarm'),
    ...building(-124, 0, 24, 92, 44, 'facadeSlate'),
    ...building(124, -10, 24, 32, 64),
    ...building(118, 118, 30, 140, 30),
    ...building(-120, -122, 34, 24, 34, 'facadeWarm'),
    ...building(40, 124, 44, 28, 26, 'facadeWarm'),
    ...building(-40, 126, 30, 70, 22, 'facadeSlate'),
    ...building(-100, 26, 14, 18, 26, 'facadeWarm'),
    ...building(100, 40, 20, 24, 22),
    ...building(28, -98, 18, 22, 18, 'facadeSlate'),
    ...building(-26, -100, 22, 30, 22, 'facadeWarm'),
    ...building(98, -36, 18, 20, 24, 'facadeWarm'),

    // North, the skyline: steps up to the first roof, then west → east, each roof ~3 m higher
    solid(-57.5, -63, 3.4, 2.4, 3.4, 'concreteDark', 0, 'step'),
    solid(-57.5, -68, 3.4, 4.8, 3.4, 'concreteDark', 0, 'step'),
    ...building(-46, -69, 16, 7, 16, 'facadeWarm'),
    ...building(-22.5, -69, 21, 10, 16),
    solid(0, -69, 10, 0.5, 10, 'metal', 11.5, 'gantry'),
    ...[-65, -73].flatMap((z) => [solid(-2, z, 0.5, 11.5, 0.5, 'decorMetal'), solid(2, z, 0.5, 11.5, 0.5, 'decorMetal')]),
    ...building(21, -69, 18, 13, 16, 'facadeWarm'),
    ...building(44, -69, 14, 16.5, 16),
    solid(78, -82, 31, 0.6, 31, 'concrete', 18.4, 'balcony'),
    // Roof furniture: things to vault, and cover
    solid(-49, -73, 3, 2.4, 3, 'slabWall', 7),
    solid(-22, -65, 6, 1.1, 1.6, 'decorMetal', 10),
    solid(-28, -73, 3.4, 2.6, 3, 'slabWall', 10),
    solid(24, -73, 3.4, 2.6, 3, 'slabWall', 13),
    solid(17, -66, 1.6, 1.1, 5, 'decorMetal', 13),
    solid(46, -73, 3, 2.4, 3, 'slabWall', 16.5),

    // East, the construction site: open floors, then the crane jib over the parkour park
    ...steelFrame(79, -51, 14, 15, [4, 8, 12, 16]),
    solid(88.6, -58, 2.2, 32, 2.2, 'craneYellow', 0, 'crane'),
    solid(88.6, -30, 1.8, 1.1, 76, 'craneYellow', 27.5, 'crane'),
    solid(88.6, -58, 3, 3, 3, 'decorMetal', 28.6, 'crane'),
    solid(88.6, -70, 3, 3, 4, 'concreteDark', 24.6, 'crane'),
    { pos: [88.6, 18.5, 2], size: [0.12, 18, 0.12], material: 'decorMetal', collider: false, tag: 'crane' },
    ...container(88.6, 2, 0, 'x', 'containerYellow', 6.1).map((b) => ({ ...b, pos: [b.pos[0], b.pos[1] + 7, b.pos[2]] as V3 })),

    // South, the freight yard
    ...container(22, 66, 0, 'x', 'containerRed'),
    ...container(22, 69, 0, 'x', 'containerBlue'),
    ...container(22, 66, 1, 'x', 'containerTeal'),
    ...container(38, 70, 0, 'z', 'containerYellow'),
    ...container(38, 70, 1, 'z', 'containerRed'),
    ...container(38, 73, 2, 'z', 'containerBlue', 6.1),
    ...container(53, 66, 0, 'x', 'containerBlue'),
    ...container(53, 66, 1, 'x', 'containerTeal'),
    ...container(53, 69, 0, 'x', 'containerRed'),
    ...container(18, 84, 0, 'z', 'containerTeal'),
    ...container(21, 84, 0, 'z', 'containerRed'),
    ...container(21, 84, 1, 'z', 'containerBlue'),
    ...container(21, 81, 2, 'z', 'containerYellow', 6.1),
    ...container(36, 88, 0, 'x', 'containerBlue'),
    ...container(36, 88, 1, 'x', 'containerYellow'),
    ...container(36, 91, 0, 'x', 'containerTeal'),
    ...container(34, 88, 2, 'x', 'containerRed', 6.1),
    ...container(51, 86, 0, 'z', 'containerRed'),
    ...container(51, 86, 1, 'z', 'containerTeal'),
    ...container(54, 86, 0, 'z', 'containerYellow'),
    ...container(24, 103, 0, 'x', 'containerBlue'),
    ...container(24, 103, 1, 'x', 'containerRed'),
    ...container(42, 104, 0, 'x', 'containerTeal'),
    ...container(57, 103, 0, 'x', 'containerYellow', 6.1),
    // Gantry crane straddling the yard: a high line across it
    solid(37, 79, 50, 1.2, 2, 'craneYellow', 13, 'crane'),
    ...[74, 84].flatMap((z) => [solid(13, z, 0.9, 13, 0.9, 'craneYellow'), solid(61, z, 0.9, 13, 0.9, 'craneYellow')]),
    ...[13, 61].map((x) => solid(x, 79, 0.9, 1, 11, 'craneYellow', 12)),
    { pos: [30, 10.6, 79], size: [0.12, 5, 0.12], material: 'decorMetal', collider: false },
    solid(30, 79, 2, 1, 1.4, 'steelBeam', 7.4, 'crane'),

    // South-west, the brick terraces: a climbing square of roofs
    solid(-59.5, 70, 3.6, 3, 3.6, 'concreteDark', 0, 'step'),
    ...building(-46, 72, 20, 6, 16, 'facadeWarm'),
    ...building(-21, 72, 16, 9.5, 16, 'facadeWarm'),
    ...building(-21, 95, 16, 13, 16),
    ...building(-47, 96, 18, 17, 18, 'facadeSlate'),
    solid(-48, 75, 3, 2.4, 3, 'slabWall', 6),
    solid(-41, 70, 1.4, 1.1, 6, 'decorMetal', 6),
    solid(-18, 76, 3, 2.4, 3, 'slabWall', 9.5),
    solid(-22, 94, 5, 1.1, 1.6, 'decorMetal', 13),
    solid(-50, 99, 4, 3, 4, 'slabWall', 17),

    // West, the canyon: 36 m of facing walls, 5 m apart, with beams across the top
    ...building(-75, -14, 8, 13, 36, 'facadeSlate', { piers: false }),
    ...building(-89, -14, 10, 15, 36, 'facadeWarm', { piers: false }),
    ...[-26, -14, -2].map((z) => solid(-81.5, z, 5, 0.6, 1.6, 'steelBeam', 10.4, 'beam')),
    solid(-68, 8, 3.4, 3, 3.4, 'concreteDark', 0, 'step'),
    solid(-73, 8.5, 3.4, 6, 3.4, 'concreteDark', 0, 'step'),
    solid(-78, 8.5, 3.4, 9.4, 3.4, 'concreteDark', 0, 'step'),

    ...skyline(190, 40),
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
    // Parked cars (1.5 m tall, so y is half of that above the 2 cm road strips)
    ...(
      [
        [-52, -20, 0],
        [-52, 10, 0],
        [-60.4, 26, 0],
        [52, -6, 180],
        [60, 30, 180],
        [60, -22, 0],
        [-10, -54, 90],
        [26, -46, 90],
        [18, 54, 90],
        [-24, 46.2, 90],
        [4, -88, 0],
        [-4, -112, 0],
        [-4, 84, 180],
        [4, 110, 0],
        [-72, -44, 75],
        [-80, -47, 100],
      ] as [number, number, number][]
    ).map(([x, z, yaw]) => prop('car', x, z, yaw, 0.79)),
    // Barrels
    { archetype: 'barrel', pos: [14, 0.76, 12], yaw: 0 },
    { archetype: 'barrel', pos: [15, 0.76, 13], yaw: 0 },
    { archetype: 'barrel', pos: [13.6, 0.76, 13.4], yaw: 0 },
    { archetype: 'barrel', pos: [-14, 0.76, -6], yaw: 0 },
    { archetype: 'barrel', pos: [-15, 0.76, -5], yaw: 0 },
    { archetype: 'barrel', pos: [26, 5.6, 46], yaw: 0 },
    { archetype: 'crate_big', pos: [-30, 6, 48], yaw: 20 },
    { archetype: 'crate_big', pos: [10, 1.16, -14], yaw: 10 },
    prop('barrel_explosive', -16, 0, 0, 0.76),
    prop('barrel_explosive', 28, 76, 0, 0.6),
    prop('barrel_explosive', 45, 80, 0, 0.6),
    prop('barrel_explosive', 46, 81, 0, 0.6),
    prop('barrel', 29.2, 76.6, 0, 0.6),
    prop('barrel', 44, 95, 0, 0.6),
    prop('crate_big', 30, 82, 15, 1),
    prop('crate_big', 45, 74, -10, 1),
    prop('crate_big', 27, 96, 30, 1),
    prop('bin', -63.8, 63.4, 0, 0.475),
    prop('bin', 9.6, -60, 0, 0.475),
    ...[-42, -38, -34].map((x) => prop('barrier', x, -43.6, 0, 0.425)),
    ...[66, 69, 72].map((x) => prop('barrier', x, -62.4, 0, 0.425)),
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
    // Street clutter: utility boxes, hydrants, shuttered shopfronts, rooftop units
    place('utility', -61, -40, 90),
    place('utility', 61.5, 40, -90),
    place('utility', 11, -62.5, 0),
    place('utility', -11, 62, 180),
    place('hydrant', -47, -57.6),
    place('hydrant', 24, 57.6, 180),
    place('hydrant', 63.6, 8, 90),
    place('hydrant', 8.4, -84, 90),
    ...[-50, -44].map((x) => place('shutter', x, -60.85, 0)),
    place('shutter_tag', -42, -60.85, 0),
    ...[-52, -40].map((x) => place('shutter', x, 63.85, 180)),
    ...[17, 25].map((x) => place('shutter_tag', x, -60.85, 0)),
    ...[-16, -10, -4].map((z) => place(z === -10 ? 'shutter' : 'shutter_tag', -70.85, z, 90)),
    ...[-26, -20].map((z) => place('shutter', -83.85, z, 90)),
    ...(
      [
        [-41, 7, -73, 0],
        [-17, 10, -73, 0],
        [-19.4, 10, -73, 0],
        [15, 13, -73, 90],
        [28, 13, -64, 180],
        [40, 16.5, -65, 90],
        [-54, 6, 76, 90],
        [-27, 9.5, 77, 0],
        [-16, 13, 100, 180],
        [-41, 17, 92, 0],
        [-74, 13, -26, 90],
        [-74, 13, -23, 90],
        [-90, 15, -6, 90],
      ] as [number, number, number, number][]
    ).map(([x, y, z, yaw]) => place('aircon', x, z, yaw, y)),
  ],
  // Timed movement lines: fly through the rings in order (src/game/timeTrial.ts)
  routes: [
    {
      id: 'skyline',
      name: 'Skyline Run',
      par: 14,
      points: [[-57.5, 6.4, -68], [-46, 8.6, -69], [-22.5, 11.8, -69], [0, 13.6, -69], [21, 14.8, -69], [44, 18.2, -69], [65.5, 20.6, -72], [79, 17.6, -51], [79, 1.6, -34]],
    },
    {
      id: 'freight',
      name: 'Freight Yard Dash',
      par: 11,
      points: [[12, 1.6, 60], [22, 6.8, 66], [38, 9.4, 73], [53, 6.8, 66], [51, 6.8, 86], [34, 9.4, 88], [21, 9.4, 81], [24, 6.8, 103]],
    },
    {
      id: 'canyon',
      name: 'Canyon Sprint',
      par: 3.2,
      points: [[-81.5, 1.6, 10], [-81.5, 3.6, -3], [-81.5, 3.6, -14], [-81.5, 3.6, -25], [-81.5, 1.6, -38]],
    },
    {
      id: 'terraces',
      name: 'Terrace Climb',
      par: 7.6,
      points: [[-59.5, 4.6, 70], [-46, 7.6, 72], [-21, 11.2, 72], [-21, 14.8, 95], [-47, 18.8, 92]],
    },
  ],
  stacks: [
    { archetype: 'crate', pos: [18, 0.16, -18], count: [5, 4, 1], spacing: 1.02, yaw: 0 },
    { archetype: 'crate', pos: [-12, 0.16, 16], count: [3, 3, 3], spacing: 1.02, yaw: 30 },
    { archetype: 'barrel', pos: [24, 0.16, 8], count: [3, 1, 3], spacing: 0.9, yaw: 0 },
  ],
};

export const TEST_BLOCK: LevelDef = LevelSchema.parse(raw);
