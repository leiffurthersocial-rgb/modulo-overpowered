import { z } from 'zod';

/**
 * Power definitions are pure data. Each power is a list of stages; each stage
 * fires on a trigger and runs a list of effect primitives plus feedback hooks.
 * Adding a power should normally mean adding a file in src/content/powers/.
 */
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/**
 * Direction: named, or a vector in the aim-yaw frame (x = right, y = up, z = forward).
 * 'aim' includes camera pitch; 'move' uses stick/WASD direction (forward if idle).
 */
export const DirectionSchema = z.union([z.enum(['aim', 'move', 'up', 'down', 'forward']), vec3]);

export const TRIGGERS = [
  'activate', // press (or release of a charged power)
  'charge_start', // hold_charge powers: button went down
  'release', // button released (press powers)
  'apex', // player reached top of a jump arc
  'land', // player touched ground
  'contact', // self-impulse touched a body (dash)
  'impact', // projectile / thrown object hit something
  'grab', // grab_throw picked something up
  'throw', // grab_throw threw what it held
  'end', // power ended (toggle off, duration, endOn)
] as const;
export const TriggerSchema = z.enum(TRIGGERS);
export type Trigger = z.infer<typeof TriggerSchema>;

/** `chargeScale`: value is multiplied by lerp(1, chargeScale, charge). */
const chargeScale = z.number().positive().default(1);

export const ImpulseSchema = z.object({
  type: z.literal('impulse'),
  target: z.enum(['self']).default('self'),
  direction: DirectionSchema,
  /** Velocity change (m/s). */
  strength: z.number(),
  chargeScale,
  /** 'set' replaces velocity along the result, 'add' adds to it. */
  mode: z.enum(['set', 'add']).default('set'),
  /** Hold the velocity for this long (s), overriding normal movement. */
  sustain: z.number().nonnegative().default(0),
  /** Gravity while sustained. */
  gravity: z.boolean().default(true),
  /** While sustained, overlapping bodies within this radius fire 'contact'. */
  contactRadius: z.number().nonnegative().default(0),
});

export const ProjectileSchema = z.object({
  type: z.literal('projectile'),
  speed: z.number().positive(),
  chargeScale,
  radius: z.number().positive(),
  radiusChargeScale: z.number().positive().default(1),
  gravity: z.number().default(0),
  lifetime: z.number().positive().default(3),
  color: z.string(),
});

export const AreaEffectSchema = z.object({
  type: z.literal('area_effect'),
  origin: z.enum(['self', 'impact', 'contact']),
  radius: z.number().positive(),
  radiusChargeScale: z.number().positive().default(1),
  /** Outward velocity change at the center (m/s), falls off with distance. */
  force: z.number().nonnegative(),
  chargeScale,
  /** Extra upward velocity change at the center (m/s). */
  upward: z.number().default(0),
  falloff: z.enum(['linear', 'none']).default('linear'),
  damage: z.number().nonnegative().default(0),
  /** Random spin imparted (rad/s). */
  spin: z.number().nonnegative().default(4),
});

export const MovementModeSchema = z.object({
  type: z.literal('movement_mode'),
  mode: z.enum(['ground', 'flight']),
  speed: z.number().positive().default(16),
  boostSpeed: z.number().positive().default(45),
  verticalSpeed: z.number().positive().default(12),
  /** Exponential acceleration rate (1/s). */
  accel: z.number().positive().default(5),
  /** Energy per second while boosting. */
  boostDrain: z.number().nonnegative().default(12),
});

export const GrabThrowSchema = z.object({
  type: z.literal('grab_throw'),
  range: z.number().positive(),
  coneDeg: z.number().positive().max(180),
  maxMass: z.number().positive(),
  /** Hold offset in aim-yaw frame (x right, y up, z forward) from player center. */
  holdOffset: vec3,
  throwSpeed: z.number().positive(),
});

export const TimeScaleSchema = z.object({
  type: z.literal('time_scale'),
  scale: z.number().positive().max(1),
  /** Real-time seconds. */
  duration: z.number().positive(),
});

export const STATUSES = ['stun', 'afterimage', 'invulnerable', 'slamming', 'no_gravity'] as const;
export const StatusEffectSchema = z.object({
  type: z.literal('status_effect'),
  target: z.enum(['self', 'area', 'contact']),
  status: z.enum(STATUSES),
  duration: z.number().positive(),
});

export const EffectSchema = z.discriminatedUnion('type', [
  ImpulseSchema,
  ProjectileSchema,
  AreaEffectSchema,
  MovementModeSchema,
  GrabThrowSchema,
  TimeScaleSchema,
  StatusEffectSchema,
]);
export type Effect = z.infer<typeof EffectSchema>;
export type EffectType = Effect['type'];
export type EffectOf<T extends EffectType> = Extract<Effect, { type: T }>;

export const VFX_IDS = ['burst', 'shockwave', 'muzzle', 'dust', 'sparks', 'dash_burst', 'charge'] as const;
export const FeedbackSchema = z.object({
  /** Camera trauma 0..1 added (scaled by distance for remote events). */
  shake: z.number().min(0).max(1).optional(),
  /** Simulation freeze in seconds. */
  hitStop: z.number().min(0).max(0.2).optional(),
  /** FOV kick in degrees (decays). */
  fovKick: z.number().optional(),
  vfx: z
    .object({
      id: z.enum(VFX_IDS),
      at: z.enum(['self', 'impact', 'contact', 'hand']).default('self'),
      color: z.string().optional(),
      scale: z.number().positive().default(1),
    })
    .optional(),
  /** Sound hook id (see src/audio/sfx.ts). */
  sfx: z.string().optional(),
});
export type Feedback = z.infer<typeof FeedbackSchema>;

export const StageSchema = z.object({
  on: TriggerSchema,
  effects: z.array(EffectSchema).default([]),
  feedback: FeedbackSchema.optional(),
  /** Fire only the first time the trigger happens for this activation. */
  once: z.boolean().default(false),
});
export type Stage = z.infer<typeof StageSchema>;

export const PowerDefSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9_]+$/),
    name: z.string(),
    description: z.string(),
    kind: z.enum(['active', 'movement']),
    /** HUD/VFX accent color. */
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    icon: z.enum(['flight', 'strength', 'blast', 'slam', 'dash', 'generic']),
    energyCost: z.number().nonnegative(),
    /** Extra cost at full charge (hold_charge powers). */
    energyCostCharged: z.number().nonnegative().default(0),
    cooldown: z.number().nonnegative(),
    activation: z.object({
      mode: z.enum(['press', 'hold_charge', 'toggle']),
      chargeTime: z.number().positive().default(1),
      /** Minimum charge fired on a quick tap (0..1). */
      minCharge: z.number().min(0).max(1).default(0),
    }),
    stages: z.array(StageSchema).min(1),
    /** Triggers that end the activation. */
    endOn: z.array(TriggerSchema).default([]),
    /** Safety cap on activation length (s). */
    maxDuration: z.number().positive().default(8),
  })
  .refine((p) => p.stages.some((s) => s.on === 'activate' || s.on === 'charge_start'), {
    message: 'power needs an activate (or charge_start) stage',
  })
  .refine((p) => p.kind !== 'movement' || p.activation.mode === 'toggle', {
    message: 'movement powers must use toggle activation',
  });
export type PowerDef = z.infer<typeof PowerDefSchema>;
