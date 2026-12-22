import { z } from 'zod';

/**
 * Sandbox "combo playground" setups, spawned in front of the player from the
 * Sandbox menu. Offsets are in the player's frame: x right, z forward (metres),
 * y = height of the object's base above the ground under the player.
 * Each one is built around a combo worth trying (the hint is shown as a toast).
 */
const ItemSchema = z.object({
  prop: z.string(),
  at: z.tuple([z.number(), z.number(), z.number()]),
  /** Yaw relative to the player's facing (degrees). */
  yaw: z.number().default(0),
});

export const ScenarioSchema = z.object({
  id: z.string(),
  name: z.string(),
  hint: z.string(),
  items: z.array(ItemSchema).min(1),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

/** n × m grid of one prop, centred `dist` metres ahead. */
function grid(prop: string, cols: number, rows: number, gap: number, dist: number, y = 0): z.input<typeof ItemSchema>[] {
  const out: z.input<typeof ItemSchema>[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ prop, at: [(c - (cols - 1) / 2) * gap, y, dist + r * gap] });
  return out;
}

/** Props on a circle around a point `dist` metres ahead. */
function ring(prop: string, n: number, radius: number, dist: number): z.input<typeof ItemSchema>[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { prop, at: [Math.cos(a) * radius, 0, dist + Math.sin(a) * radius] as [number, number, number], yaw: (a * 180) / Math.PI };
  });
}

const RAW: z.input<typeof ScenarioSchema>[] = [
  {
    id: 'crowd',
    name: 'Crowd',
    hint: 'Pull them together (Vortex, Night Snare, Tornado), then hit the knot with one big blast.',
    items: grid('dummy', 4, 3, 1.8, 11),
  },
  {
    id: 'car_park',
    name: 'Cargo yard',
    hint: 'Telekinesis: Launch a cargo block into the dummies. Kinetic: Grab one and throw it.',
    items: [
      { prop: 'car', at: [-7, 0, 9], yaw: 90 },
      { prop: 'car', at: [-2.4, 0, 9], yaw: 90 },
      { prop: 'car', at: [2.4, 0, 9], yaw: 90 },
      { prop: 'car', at: [7, 0, 9], yaw: 90 },
      ...grid('dummy', 3, 1, 2.6, 20),
    ],
  },
  {
    id: 'powder_keg',
    name: 'Powder keg',
    hint: 'Set one barrel off and the ring goes up in a chain. Fire ignites, Lightning detonates.',
    items: [...ring('barrel_explosive', 8, 4, 13), { prop: 'dummy', at: [0, 0, 13] }, { prop: 'dummy', at: [-1.4, 0, 12] }, { prop: 'dummy', at: [1.4, 0, 14] }],
  },
  {
    id: 'storm_drain',
    name: 'Storm drain',
    hint: 'Wet and metal targets carry lightning further: one Arc Bolt chains through all of them.',
    items: [
      { prop: 'water_tank', at: [0, 0, 12] },
      { prop: 'dummy_wet', at: [-3, 0, 10] },
      { prop: 'dummy_wet', at: [3, 0, 10] },
      { prop: 'dummy_metal', at: [-5, 0, 14] },
      { prop: 'dummy_metal', at: [5, 0, 14] },
      { prop: 'dummy_wet', at: [0, 0, 16] },
      { prop: 'dummy', at: [-2, 0, 18] },
      { prop: 'dummy', at: [2, 0, 18] },
    ],
  },
  {
    id: 'crate_tower',
    name: 'Crate tower',
    hint: 'Freeze it with Frost Nova, then hit it with something heavy to shatter it.',
    items: [
      ...[0, 1, 2, 3, 4, 5].flatMap((h) => [
        { prop: 'crate', at: [-0.51, h * 1.01, 10] as [number, number, number] },
        { prop: 'crate', at: [0.51, h * 1.01, 10] as [number, number, number] },
      ]),
      { prop: 'dummy', at: [0, 6.06, 10] },
    ],
  },
  {
    id: 'heavyweight',
    name: 'Heavyweight',
    hint: 'Two 420 kg heavies: too big to grab. Stagger them, then Launch a cargo block or Slam them.',
    items: [
      { prop: 'enemy_heavy', at: [-2.5, 0, 12] },
      { prop: 'enemy_heavy', at: [2.5, 0, 12] },
      { prop: 'car', at: [-7, 0, 6], yaw: 90 },
    ],
  },
  {
    id: 'frozen_crowd',
    name: 'Frozen crowd',
    hint: 'Frost: Frost Nova in the middle, then swap to Kinetic or Telekinesis and hit the frozen crowd: Shatter chain.',
    items: [...ring('dummy', 6, 3.2, 6), { prop: 'dummy', at: [0, 0, 6] }, { prop: 'car', at: [7, 0, 10], yaw: 90 }],
  },
  {
    id: 'juggle',
    name: 'Juggle',
    hint: 'Kinetic: Skyward Uppercut launches them weightless. Hit them in the air for Freefall, or swap to Fire and burn them where they hang (Skyfire).',
    items: grid('dummy', 3, 1, 1.6, 4),
  },
  {
    id: 'dread_line',
    name: 'Dread line',
    hint: 'Shadow: Reaper Wave fills the line with dread, a second one reaps it. Or punch one (Devour spreads it), burn them (Nightfire) or shock them (Blackout).',
    items: grid('dummy', 5, 2, 1.8, 8),
  },
  {
    id: 'storm_drain_ice',
    name: 'Whiteout',
    hint: 'Frost: Avalanche into the group until it freezes, then Ground Slam the frozen pile for a Shatter chain.',
    items: [...ring('dummy', 7, 2.6, 12), { prop: 'dummy', at: [0, 0, 12] }],
  },
  {
    id: 'firing_line',
    name: 'Firing line',
    hint: 'Targets at 10, 18, 26 and 34 m: check what each power can reach.',
    items: [10, 18, 26, 34].map((d, i) => ({ prop: i % 2 ? 'dummy_metal' : 'dummy', at: [(i - 1.5) * 2.5, 0, d] as [number, number, number] })),
  },
  {
    id: 'flash_flood',
    name: 'Flash flood',
    hint: 'Water: Flood the pack. Then Frost freezes all of it at once, and a Kinetic hit shatters the lot.',
    items: grid('dummy', 4, 2, 2.2, 13),
  },
  {
    id: 'wildfire',
    name: 'Wildfire',
    hint: 'Fire: set one alight. Air: blast the burning one and the firestorm leaps to the rest.',
    items: [...ring('dummy', 7, 3.2, 14), { prop: 'dummy', at: [0, 0, 14] }],
  },
  {
    id: 'mud_pit',
    name: 'Mud pit',
    hint: 'Water soaks them, Earth turns the water to mud and roots them, a Kinetic hit cracks the ground under the whole pack.',
    items: grid('dummy', 3, 3, 2.4, 12),
  },
  {
    id: 'fortress',
    name: 'Fortress',
    hint: 'Earth: raise a Fissure ridge or a Rampart, climb it with Pillar Launch, and drop a Boulder on the pack from above.',
    items: [...grid('dummy', 5, 1, 2.2, 20), ...grid('crate', 3, 1, 1.2, 15)],
  },
];

export const SCENARIOS: readonly Scenario[] = RAW.map((s) => ScenarioSchema.parse(s));
