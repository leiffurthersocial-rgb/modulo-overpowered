import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** A status applied by a hit: which status, how strong, how long. */
export const StatusApplicationSchema = z.object({
  status: z.string(),
  /** Stacks per definition (e.g. chilled accumulates toward frozen at 1). */
  magnitude: z.number().positive().default(1),
  /** Seconds. */
  duration: z.number().positive(),
});
export type StatusApplication = z.infer<typeof StatusApplicationSchema>;

/**
 * Status effect definitions are data. The status system (src/status/statusMath.ts)
 * interprets these fields; a new status that only combines existing fields needs
 * no engine code.
 */
export const StatusDefSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  name: z.string(),
  description: z.string(),
  /** Element that causes it (for HUD color and interactions). */
  element: z.string(),
  /** Icon id (src/ui/icons.ts). */
  icon: z.string(),
  color: hex,
  /** Body tint while active (multiplied into the instance color); `flicker` animates it (fire, shock). */
  tint: hex.optional(),
  flicker: z.boolean().default(false),
  /** Magnitude cap. */
  maxMagnitude: z.number().positive().default(1),
  /** 'add' accumulates magnitude (chill), 'max' keeps the stronger application. */
  stacking: z.enum(['add', 'max']).default('max'),
  /** Magnitude lost per second (chill wears off gradually). */
  decayPerSecond: z.number().nonnegative().default(0),
  /** Damage over time. */
  dot: z.object({ interval: z.number().positive(), damagePerSecond: z.number().nonnegative() }).optional(),
  /** Target can't act (dummies stop righting themselves). */
  stun: z.boolean().default(false),
  /** Body is locked in place (frozen). */
  immobilize: z.boolean().default(false),
  /** Movement / velocity damping per unit magnitude (0..1). */
  slowPerMagnitude: z.number().min(0).max(1).default(0),
  /** Multiplies knockback taken while active. */
  knockbackTaken: z.number().positive().default(1),
  /** Multiplies gravity on the body (and the player) while active; the lowest active value wins (weightless). */
  gravityScale: z.number().min(0).max(4).default(1),
  /** At this magnitude the status turns into another (chilled → frozen). */
  becomes: z.object({ at: z.number().positive(), status: z.string(), duration: z.number().positive() }).optional(),
  /** Periodically tries to spread to nearby bodies with one of these tags (fire → flammable). */
  spread: z
    .object({
      interval: z.number().positive(),
      radius: z.number().positive(),
      chance: z.number().min(0).max(1),
      toTags: z.array(z.string()).min(1),
      magnitude: z.number().positive().default(1),
      duration: z.number().positive(),
    })
    .optional(),
  /** On application, arcs to nearby bodies with one of these tags (shock → metal / wet). */
  arc: z
    .object({
      radius: z.number().positive(),
      toTags: z.array(z.string()).min(1),
      jumps: z.number().int().positive(),
      damage: z.number().nonnegative(),
      duration: z.number().positive(),
    })
    .optional(),
});
export type StatusDef = z.infer<typeof StatusDefSchema>;

/**
 * Elemental interaction rule. `when` describes the incoming hit, `target` lists
 * statuses or material tags of which the target must have at least one.
 */
export const InteractionRuleSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  name: z.string(),
  /** Player-facing explanation (Powers screen). */
  description: z.string(),
  when: z.object({
    element: z.string().optional(),
    /** Physical impact: kinetic powers, thrown objects, hard collisions. */
    kinetic: z.boolean().optional(),
    /** The hit tries to apply this status. */
    status: z.string().optional(),
  }),
  target: z.array(z.string()).min(1),
  effects: z.object({
    removeStatus: z.array(z.string()).default([]),
    addStatus: z.array(StatusApplicationSchema).default([]),
    /** The incoming status is not applied. */
    cancelIncomingStatus: z.boolean().default(false),
    damageMul: z.number().nonnegative().default(1),
    bonusDamage: z.number().default(0),
    /** Lightning chains reach further from/to this target. */
    chainRadiusMul: z.number().positive().default(1),
    /** How hard the payoff hits (0–1): scales hit-stop and camera shake when the rule fires. */
    impact: z.number().min(0).max(1).default(0.4),
    vfx: z
      .object({
        id: z.string(),
        radius: z.number().positive().default(2),
        duration: z.number().positive().default(1),
        /** Steam blocks the camera's view briefly. */
        blocksVision: z.boolean().default(false),
      })
      .optional(),
    /**
     * Chain reaction: after `delay`, the payoff hits everything within `radius` of the target
     * (a shatter cracks the frozen dummies next to it, which shatter in turn).
     */
    propagate: z
      .object({
        radius: z.number().positive(),
        delay: z.number().nonnegative().default(0.1),
        damage: z.number().nonnegative(),
        element: z.string(),
        kinetic: z.boolean().default(false),
        force: z.number().nonnegative().default(0),
        upward: z.number().default(0),
        applies: StatusApplicationSchema.optional(),
      })
      .optional(),
    /** Delayed explosion (burning explosive props). */
    detonate: z
      .object({
        delay: z.number().nonnegative(),
        radius: z.number().positive(),
        force: z.number().nonnegative(),
        upward: z.number().default(0),
        damage: z.number().nonnegative(),
        element: z.string(),
        applies: StatusApplicationSchema.optional(),
      })
      .optional(),
  }),
});
export type InteractionRule = z.infer<typeof InteractionRuleSchema>;
