import { z } from 'zod';

/**
 * Arena enemies. Pure data: each archetype is a dummy-style physics body (see
 * `props.ts`, `enemy_*`) driven by `src/systems/enemies.ts`. Every power already
 * works on them because they carry the same status and dummy components.
 */
export const EnemyDefSchema = z.object({
  id: z.string(),
  label: z.string(),
  /** Prop archetype used for the body and visuals (must have `dummy: true`). */
  archetype: z.string(),
  hp: z.number().positive(),
  /** Chase speed (m/s) and how quickly it reaches it (1/s). */
  speed: z.number().positive(),
  accel: z.number().positive(),
  /** Distance at which it starts an attack. */
  attackRange: z.number().positive(),
  /** Telegraph: wind-up seconds before the hit lands (pose + ground ring). */
  windup: z.number().positive(),
  /** Seconds standing still after the attack. */
  recover: z.number().nonnegative(),
  /** Seconds between attacks. */
  cooldown: z.number().nonnegative(),
  /** Stays at least this far away (backs off when closer): ranged archetypes kite. */
  minRange: z.number().nonnegative().default(0),
  attack: z.object({
    /**
     * melee: lunge, hits everything within `radius` of the enemy.
     * bolt: marks the player's position at wind-up start and strikes it when the
     * wind-up ends; `radius` is the strike radius there, so moving away dodges it.
     */
    kind: z.enum(['melee', 'bolt']).default('melee'),
    damage: z.number().nonnegative(),
    /** Hit radius around the enemy (m). */
    radius: z.number().positive(),
    force: z.number(),
    upward: z.number().default(0),
  }),
  /** Damage multiplier per element (missing = 1). < 1 resists, > 1 is a weakness. */
  resist: z.record(z.string(), z.number().nonnegative()).default({}),
  /** Stun taken is multiplied by this (heavies shrug off staggers). */
  staggerTaken: z.number().nonnegative().default(1),
  /** Telegraph colour. */
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  /** Score for a kill. */
  score: z.number().int().nonnegative(),
});
export type EnemyDefInput = z.input<typeof EnemyDefSchema>;
export type EnemyDef = z.output<typeof EnemyDefSchema>;

const RAW: EnemyDefInput[] = [
  {
    id: 'brawler',
    label: 'Brawler',
    archetype: 'enemy_brawler',
    hp: 60,
    speed: 5.2,
    accel: 6,
    attackRange: 1.9,
    windup: 0.55,
    recover: 0.6,
    cooldown: 0.9,
    attack: { damage: 9, radius: 2.3, force: 7, upward: 3 },
    color: '#ff5a3c',
    score: 100,
  },
  {
    id: 'cinder',
    label: 'Cinder',
    archetype: 'enemy_cinder',
    hp: 70,
    speed: 4.8,
    accel: 6,
    attackRange: 2,
    windup: 0.6,
    recover: 0.6,
    cooldown: 1,
    attack: { damage: 11, radius: 2.5, force: 8, upward: 3 },
    resist: { fire: 0.2, frost: 1.6 },
    color: '#ff8a1f',
    score: 150,
  },
  {
    id: 'glacier',
    label: 'Glacier',
    archetype: 'enemy_glacier',
    hp: 70,
    speed: 4.6,
    accel: 6,
    attackRange: 2,
    windup: 0.6,
    recover: 0.6,
    cooldown: 1,
    attack: { damage: 11, radius: 2.5, force: 8, upward: 3 },
    resist: { frost: 0.2, fire: 1.6 },
    color: '#62d8ff',
    score: 150,
  },
  {
    // Ranged: keeps 9-18 m away and calls a dodgeable bolt on where you stood.
    id: 'arcer',
    label: 'Arcer',
    archetype: 'enemy_arcer',
    hp: 45,
    speed: 4.4,
    accel: 5,
    attackRange: 18,
    minRange: 9,
    windup: 0.9,
    recover: 0.5,
    cooldown: 2.2,
    attack: { kind: 'bolt', damage: 10, radius: 1.8, force: 6, upward: 4 },
    resist: { lightning: 0.25, kinetic: 1.3 },
    color: '#59c8ff',
    score: 175,
  },
  {
    id: 'heavy',
    label: 'Heavy',
    archetype: 'enemy_heavy',
    hp: 220,
    speed: 3.2,
    accel: 3,
    attackRange: 3.4,
    windup: 1.1,
    recover: 1.2,
    cooldown: 1.6,
    attack: { damage: 22, radius: 4.2, force: 16, upward: 7 },
    resist: { kinetic: 0.7 },
    staggerTaken: 0.3,
    color: '#ff3355',
    score: 400,
  },
];

export const ENEMY_DEFS: ReadonlyMap<string, EnemyDef> = new Map(RAW.map((r) => [r.id, EnemyDefSchema.parse(r)]));

/** Arena waves: who spawns in each. After the last wave the list loops with more enemies. */
export const ArenaWaveSchema = z.object({
  enemies: z.array(z.object({ id: z.string(), count: z.number().int().positive() })).min(1),
});
export type ArenaWave = z.output<typeof ArenaWaveSchema>;

export const ARENA = {
  /** Spawn ring around the plaza centre (m). */
  spawnRadius: 30,
  /** Seconds between waves. */
  intermission: 2.5,
  /** Enemies alive at once; the rest queue. */
  maxAlive: 10,
  /** Extra enemies per loop through the wave list (fraction of each count). */
  loopGrowth: 0.35,
  waves: [
    { enemies: [{ id: 'brawler', count: 3 }] },
    { enemies: [{ id: 'brawler', count: 4 }, { id: 'cinder', count: 1 }] },
    { enemies: [{ id: 'brawler', count: 3 }, { id: 'cinder', count: 1 }, { id: 'arcer', count: 1 }] },
    { enemies: [{ id: 'brawler', count: 3 }, { id: 'glacier', count: 2 }, { id: 'arcer', count: 1 }] },
    { enemies: [{ id: 'heavy', count: 1 }, { id: 'brawler', count: 3 }, { id: 'arcer', count: 2 }] },
    { enemies: [{ id: 'heavy', count: 2 }, { id: 'cinder', count: 2 }, { id: 'glacier', count: 2 }, { id: 'arcer', count: 2 }] },
  ].map((w) => ArenaWaveSchema.parse(w)),
};
