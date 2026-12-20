import { StatusDefSchema, type StatusDef } from '../status/schema';

/**
 * Status effects on world entities (dummies, props). Tuned in the Power Lab (?lab).
 * Player-only self statuses (afterimage, invulnerable, slamming) live on Player.
 */
const RAW = [
  {
    id: 'burning',
    tint: '#ffb27a',
    flicker: true,
    name: 'Burning',
    description: 'Takes fire damage over time and spreads to flammable objects nearby.',
    element: 'fire',
    icon: 'flame',
    color: '#ff6a1f',
    maxMagnitude: 2,
    stacking: 'add',
    dot: { interval: 0.5, damagePerSecond: 11 },
    spread: { interval: 0.75, radius: 2.6, chance: 0.35, toTags: ['flammable'], magnitude: 0.6, duration: 4 },
  },
  {
    id: 'shocked',
    tint: '#cfefff',
    flicker: true,
    name: 'Shocked',
    description: 'Stunned. Arcs to nearby metal and wet objects.',
    element: 'lightning',
    icon: 'bolt',
    color: '#7fd4ff',
    stun: true,
    knockbackTaken: 1.2,
    arc: { radius: 4.5, toTags: ['metal', 'wet'], jumps: 2, damage: 8, duration: 0.8 },
  },
  {
    id: 'chilled',
    tint: '#c4ecff',
    name: 'Chilled',
    description: 'Slowed. Builds up; at full chill the target freezes solid.',
    element: 'frost',
    icon: 'snow',
    color: '#8fe8ff',
    maxMagnitude: 1,
    stacking: 'add',
    decayPerSecond: 0.12,
    slowPerMagnitude: 0.6,
    becomes: { at: 1, status: 'frozen', duration: 2.8 },
  },
  {
    id: 'frozen',
    tint: '#9fe6ff',
    name: 'Frozen',
    description: 'Frozen solid in place. A hard physical hit shatters it for bonus damage.',
    element: 'frost',
    icon: 'crystal',
    color: '#bff4ff',
    stun: true,
    immobilize: true,
    knockbackTaken: 0.4,
  },
  {
    id: 'weightless',
    tint: '#ffc6e6',
    name: 'Weightless',
    description: 'Gravity barely holds it: it floats, drifts and flies much further when hit.',
    element: 'gravity',
    icon: 'weightless',
    color: '#ff8fcb',
    stun: true,
    gravityScale: 0.08,
    knockbackTaken: 1.7,
  },
  {
    id: 'staggered',
    tint: '#e6dcff',
    name: 'Staggered',
    description: 'Knocked off balance: briefly stunned and easier to knock back.',
    element: 'kinetic',
    icon: 'impact',
    color: '#d6c2ff',
    stun: true,
    knockbackTaken: 1.4,
  },
  {
    id: 'dread',
    tint: '#c9a6ff',
    name: 'Dread',
    description: 'Gripped by shadow: slowed, and knocked around far more easily.',
    element: 'shadow',
    icon: 'dread',
    color: '#9b5cff',
    maxMagnitude: 2,
    stacking: 'add',
    slowPerMagnitude: 0.25,
    knockbackTaken: 1.35,
  },
  {
    id: 'wet',
    tint: '#9cc4ee',
    name: 'Wet',
    description: 'Soaked. Conducts lightning further and puts out fire.',
    element: 'water',
    icon: 'drop',
    color: '#4aa3ff',
  },
];

export const STATUS_DEFS: ReadonlyMap<string, StatusDef> = new Map(
  RAW.map((raw) => {
    const s = StatusDefSchema.parse(raw);
    return [s.id, s] as const;
  }),
);
