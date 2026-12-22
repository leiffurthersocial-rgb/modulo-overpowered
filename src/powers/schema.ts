import { z } from 'zod';
import { StatusApplicationSchema } from '../status/schema';
import { BEAM_STYLES, DECAL_IDS, PROJECTILE_SHAPES, VFX_IDS, ZONE_STYLES } from '../vfx/presetIds';

/**
 * Powers are pure data (ADR-006). A Category groups three powers and gives them
 * an identity and a passive; each Power is a list of stages; each stage fires on
 * a trigger and runs effect primitives plus presentation hooks. Adding a power
 * normally means adding one file in src/content/powers/ (docs/ADDING_A_POWER.md).
 */
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/**
 * Direction: named, or a vector in the aim-yaw frame (x = right, y = up, z = forward).
 * 'aim' includes camera pitch; 'move' uses stick/WASD direction (forward if idle).
 */
export const DirectionSchema = z.union([z.enum(['aim', 'move', 'up', 'down', 'forward', 'recoil']), vec3]);

export const TRIGGERS = [
  'windup', // button accepted, cast time starts (anticipation)
  'activate', // the cast happens (after cast time / on charge release / on aim release)
  'charge_start', // hold_charge: button went down
  'aim_start', // aim_release: button went down (targeting preview shown)
  'tick', // hold_channel: every channel.tickInterval while held
  'release', // hold_channel: button released or energy ran out
  'apex', // player reached top of a jump arc
  'land', // player touched ground
  'contact', // sustained self-impulse touched a body (dash)
  'impact', // projectile / beam / thrown object hit something
  'hit', // an area_effect of this activation hit at least one target (once per activation; hit-confirm feedback)
  'grab', // grab_throw picked something up
  'throw', // grab_throw threw what it held
  'end', // activation ended
] as const;
export const TriggerSchema = z.enum(TRIGGERS);
export type Trigger = z.infer<typeof TriggerSchema>;

/** `chargeScale`: value is multiplied by lerp(1, chargeScale, charge). */
const chargeScale = z.number().positive().default(1);

/** Where an effect happens. */
export const OriginSchema = z.enum(['self', 'hand', 'impact', 'contact', 'target']);
export type Origin = z.infer<typeof OriginSchema>;

/** Damage + status payload shared by every primitive that hits things. */
const hitFields = {
  damage: z.number().nonnegative().default(0),
  /** Damage is multiplied by lerp(1, damageChargeScale, charge). */
  damageChargeScale: z.number().positive().default(1),
  /** Stun seconds (dummies stop righting themselves). */
  stun: z.number().nonnegative().default(0),
  applies: StatusApplicationSchema.optional(),
};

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
  /** Only while airborne (channel recoil that holds you up, but never drags you along the ground). */
  airOnly: z.boolean().default(false),
  /** 'add' mode: stop adding once you already move this fast along the direction (m/s). */
  maxSpeed: z.number().positive().optional(),
  /** While sustained, overlapping bodies within this radius fire 'contact'. */
  contactRadius: z.number().nonnegative().default(0),
  /**
   * Melee lunge assist: if a target is within `range` and `coneDeg` of the view
   * direction, lunge toward it instead, stopping `stop` metres short.
   */
  assist: z.object({ range: z.number().positive(), coneDeg: z.number().positive().max(180).default(70), stop: z.number().nonnegative().default(1.4) }).optional(),
});

export const ProjectileSchema = z.object({
  type: z.literal('projectile'),
  speed: z.number().positive(),
  chargeScale,
  radius: z.number().positive(),
  radiusChargeScale: z.number().positive().default(1),
  gravity: z.number().default(0),
  lifetime: z.number().positive().default(3),
  /** Volley: projectiles fired at once, fanned by spreadDeg. */
  count: z.number().int().positive().default(1),
  spreadDeg: z.number().nonnegative().default(0),
  /** Bodies it flies through before stopping; every one fires 'impact'. Walls always stop it. */
  pierce: z.number().int().nonnegative().default(0),
  /** Steers toward the nearest dummy or enemy ahead, in degrees per second (0 = flies straight). */
  homing: z.number().nonnegative().default(0),
  /** Visual shape (src/vfx/presetIds.ts). */
  shape: z.enum(PROJECTILE_SHAPES).default('orb'),
  color: hex.optional(),
  /**
   * 'hand': fired from the hand at the crosshair. 'sky': dropped from `skyHeight` above
   * the activation's target point (aim_release powers), slightly behind it so it reads as falling in.
   */
  launch: z.enum(['hand', 'sky']).default('hand'),
  skyHeight: z.number().positive().default(26),
});

export const AreaEffectSchema = z.object({
  type: z.literal('area_effect'),
  origin: OriginSchema,
  /** 'cone' fans out along the aim from the origin (flamethrower, shockwave punch). */
  shape: z.enum(['sphere', 'cone']).default('sphere'),
  coneDeg: z.number().positive().max(180).default(60),
  radius: z.number().positive(),
  radiusChargeScale: z.number().positive().default(1),
  /** Outward velocity change at the center (m/s), falls off with distance. Negative pulls inward. */
  force: z.number(),
  chargeScale,
  /** Extra upward velocity change at the center (m/s). */
  upward: z.number().default(0),
  falloff: z.enum(['linear', 'none']).default('linear'),
  /** Random spin imparted (rad/s). */
  spin: z.number().nonnegative().default(4),
  /** Also push the player (explosions), scaled by their knockback resistance. */
  affectsPlayer: z.boolean().default(false),
  /** Only hits the body that caused the last 'impact' (piercing projectiles: no splash). */
  single: z.boolean().default(false),
  /** Only hits targets that currently carry this status (detonators like Combustion). */
  requiresStatus: z.string().optional(),
  /** Removes `requiresStatus` from each target it hits. */
  consumesStatus: z.boolean().default(false),
  /**
   * Push direction: away from the effect origin, away from the caster (negative force =
   * pull to the caster), or toward the crosshair point (hurl everything at what you aim at).
   */
  pushFrom: z.enum(['origin', 'caster', 'aim']).default('origin'),
  /** Each target hit erupts in its own explosion (detonators). */
  explodeEach: z
    .object({
      radius: z.number().positive(),
      force: z.number().nonnegative(),
      upward: z.number().default(0),
      damage: z.number().nonnegative(),
      applies: StatusApplicationSchema.optional(),
    })
    .optional(),
  ...hitFields,
});

export const BeamSchema = z.object({
  type: z.literal('beam'),
  /** Instant hitscan from the hand toward the crosshair. Fires 'impact' on a hit. */
  range: z.number().positive(),
  style: z.enum(BEAM_STYLES).default('lightning'),
  /** Visual thickness (m). */
  width: z.number().positive().default(0.12),
  ...hitFields,
});

export const TeleportSchema = z.object({
  type: z.literal('teleport'),
  /**
   * Blink: you vanish and reappear up to `distance` m away (stopped short of walls). Everything
   * within `pathRadius` of the path is hit and shoved sideways; the path is drawn as a beam.
   * Fires 'hit' if anything was struck and 'impact' at the arrival point.
   */
  direction: DirectionSchema.default('aim'),
  distance: z.number().positive(),
  /** Ignore the aim's pitch (stay at the same height). */
  flatten: z.boolean().default(true),
  pathRadius: z.number().nonnegative().default(1.6),
  /** Pass through walls (Shadow). If you arrive inside geometry you stay phased until you're out. */
  throughWalls: z.boolean().default(false),
  /** Speed you come out of the blink with, along the path (m/s). */
  exitSpeed: z.number().nonnegative().default(10),
  force: z.number().nonnegative().default(8),
  upward: z.number().default(3),
  style: z.enum(BEAM_STYLES).default('lightning'),
  width: z.number().positive().default(0.3),
  ...hitFields,
});

export const ChainSchema = z.object({
  type: z.literal('chain'),
  /** Jumps from the impacted target to up to `jumps` more nearby targets. */
  jumps: z.number().int().positive(),
  radius: z.number().positive(),
  /** Damage multiplier per jump. */
  falloff: z.number().min(0).max(1).default(0.8),
  style: z.enum(BEAM_STYLES).default('lightning'),
  ...hitFields,
});

export const ZoneSchema = z.object({
  type: z.literal('zone'),
  /** Lingering area: ground fire, expanding rings, frost fields. */
  origin: OriginSchema,
  radius: z.number().positive(),
  radiusChargeScale: z.number().positive().default(1),
  /** Grows from this radius to `radius` over growTime (expanding ring). */
  growFrom: z.number().nonnegative().default(0),
  growTime: z.number().nonnegative().default(0),
  /** If set, only the band [r - ringWidth, r] hits (ring of fire). */
  ringWidth: z.number().positive().optional(),
  duration: z.number().positive(),
  tickInterval: z.number().positive().default(0.5),
  /** Each entity is hit at most once per zone. */
  hitOnce: z.boolean().default(false),
  /** Per tick, outward velocity change; negative pulls toward the center (gravity well). */
  force: z.number().default(0),
  upward: z.number().default(0),
  /** Orbit speed (m/s): steers bodies into a circle around the center (whirlpools, tornadoes). */
  swirl: z.number().nonnegative().default(0),
  /** Orbit radius as a fraction of the zone radius. */
  swirlRadius: z.number().positive().max(1).default(0.5),
  /** Orbiting bodies are carried at about this height (m); leave out to keep them on the ground. */
  swirlHeight: z.number().positive().optional(),
  /**
   * Rolls away along the flattened aim at this speed (m/s), following the ground and stopping
   * at walls. The activation's 'target' point travels with it, so later stages can hit there.
   */
  travel: z.number().nonnegative().default(0),
  /** Travelling lanes (waves): a front this wide (m) and 2 × radius deep. `force` then carries things along. */
  width: z.number().positive().optional(),
  style: z.enum(ZONE_STYLES).default('none'),
  /** The zone moves with the caster (auras: Overdrive's static field). */
  follow: z.boolean().default(false),
  /** Draw an arc from this height (m) above the zone center to every target a tick hits (static fields); 0 = none. */
  arcHeight: z.number().nonnegative().default(0),
  ...hitFields,
});

export const SummonPropSchema = z.object({
  type: z.literal('summon_prop'),
  archetype: z.string(),
  origin: OriginSchema.default('target'),
  /** Seconds before it disappears (it can break earlier). */
  lifetime: z.number().positive(),
  /** Faces the player (walls) or random yaw. */
  orient: z.enum(['face_player', 'random']).default('face_player'),
  /** Metres along the flattened aim direction from the origin (lines of props: Fissure). */
  along: z.number().default(0),
});

export const MovementModeSchema = z.object({
  type: z.literal('movement_mode'),
  /** 'toggle' enters flight from the ground and lands from flight. */
  mode: z.enum(['ground', 'flight', 'toggle']),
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
  /** How fast the object travels to the hold point (1/s): low values read as a telekinetic pull. */
  pullSpeed: z.number().positive().default(7),
  /** 'hands' carries overhead with arm IK; 'telekinesis' floats it beside you, hand raised. */
  carry: z.enum(['hands', 'telekinesis']).default('hands'),
  /** Prop archetype torn out of the ground in front of you when nothing grabbable is in range. */
  fallbackProp: z.string().optional(),
});

export const TimeScaleSchema = z.object({
  type: z.literal('time_scale'),
  scale: z.number().positive().max(1),
  /** Real-time seconds. */
  duration: z.number().positive(),
});

/** Player self statuses handled by Player (not the world status system). */
/**
 * phased: you pass through walls, props and enemies and ignore gravity (Shadow).
 * gliding: falls slowly and steers well in the air (Air).
 */
export const SELF_STATUSES = ['afterimage', 'invulnerable', 'slamming', 'phased', 'gliding', 'haste'] as const;
export const StatusEffectSchema = z.object({
  type: z.literal('status_effect'),
  /** self = the player; area/contact/impact/chain = entities hit by the previous effect of that kind. */
  target: z.enum(['self', 'area', 'contact', 'impact', 'chain']),
  status: z.string(),
  magnitude: z.number().positive().default(1),
  duration: z.number().positive(),
});

export const EffectSchema = z.discriminatedUnion('type', [
  ImpulseSchema,
  ProjectileSchema,
  AreaEffectSchema,
  BeamSchema,
  ChainSchema,
  TeleportSchema,
  ZoneSchema,
  SummonPropSchema,
  MovementModeSchema,
  GrabThrowSchema,
  TimeScaleSchema,
  StatusEffectSchema,
]);
export type Effect = z.infer<typeof EffectSchema>;
export type EffectType = Effect['type'];
export type EffectOf<T extends EffectType> = Extract<Effect, { type: T }>;

export const FeedbackSchema = z.object({
  /** Camera trauma 0..1 added (scaled by distance and the camera-shake setting). */
  shake: z.number().min(0).max(1).optional(),
  /** Simulation freeze in seconds. */
  hitStop: z.number().min(0).max(0.2).optional(),
  /** FOV kick in degrees (decays). */
  fovKick: z.number().optional(),
  vfx: z
    .object({
      id: z.enum(VFX_IDS),
      at: OriginSchema.default('self'),
      /** Defaults to the category palette. */
      color: hex.optional(),
      scale: z.number().positive().default(1),
    })
    .optional(),
  /** Ground decal that fades out. */
  decal: z.object({ id: z.enum(DECAL_IDS), at: OriginSchema.default('impact'), radius: z.number().positive(), life: z.number().positive().default(8) }).optional(),
  /** Short-lived point light (budgeted per tier). */
  light: z.object({ at: OriginSchema.default('impact'), intensity: z.number().positive(), radius: z.number().positive(), duration: z.number().positive() }).optional(),
  /**
   * World colour grade for `duration` s (ultimates, "domain" moments): the whole scene is
   * tinted toward `tint`, darkened by `dark` and desaturated by `desat`, fading in and out.
   */
  grade: z
    .object({
      tint: hex,
      dark: z.number().min(0).max(0.95).default(0.4),
      desat: z.number().min(0).max(1).default(0.3),
      duration: z.number().positive(),
      fadeIn: z.number().positive().default(0.35),
      fadeOut: z.number().positive().default(1),
    })
    .optional(),
  /** Screen-space impact flash 0..1. */
  flash: z.number().min(0).max(1).optional(),
  /** Radial motion blur 0..1 (dash, big impacts; respects the motion-blur setting). */
  blur: z.number().min(0).max(1).optional(),
  /** Gamepad rumble. */
  rumble: z.object({ strong: z.number().min(0).max(1), weak: z.number().min(0).max(1), duration: z.number().positive() }).optional(),
  /** Sound hook id (src/audio/sfx.ts). */
  sfx: z.string().optional(),
  /** Full-body character action (key of the character's `actions`, e.g. jab, leap, slide). */
  anim: z.string().optional(),
  /** Override how long the action holds full weight (seconds). */
  animDuration: z.number().positive().optional(),
  /** Charged casts grow the effect: vfx/decal/light/shake scale by 1 + charge * chargeGrow. */
  chargeGrow: z.number().nonnegative().default(0),
});
export type Feedback = z.infer<typeof FeedbackSchema>;

export const StageSchema = z.object({
  on: TriggerSchema,
  effects: z.array(EffectSchema).default([]),
  feedback: FeedbackSchema.optional(),
  /** Fire only the first time the trigger happens for this activation. */
  once: z.boolean().default(false),
  /** Run this stage this many seconds after its trigger (thunder strike). */
  delay: z.number().nonnegative().default(0),
  /** Combo powers only: run this stage only on this combo step (0-based). */
  step: z.number().int().nonnegative().optional(),
});
export type Stage = z.infer<typeof StageSchema>;

export const INPUT_TYPES = ['tap', 'hold_charge', 'hold_channel', 'aim_release'] as const;
export type InputType = (typeof INPUT_TYPES)[number];

/** Upper-body animation overlay used while casting. */
export const POWER_ROLES = ['active', 'movement', 'dash', 'basic', 'ultimate'] as const;
export type PowerRole = (typeof POWER_ROLES)[number];

export const CAST_ANIMS = ['cast', 'charge', 'channel', 'throw', 'push', 'none'] as const;

export const PowerDefSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9_]+$/),
    name: z.string(),
    /** One line for cards and tooltips. */
    description: z.string(),
    category: z.string(),
    /**
     * active: one of the category's exactly 4 slotted powers.
     * movement: the category's movement power (dedicated button).
     * basic: the category's basic attack (always available, free).
     */
    role: z.enum(POWER_ROLES).default('active'),
    /** Slot order inside its category and role. */
    order: z.number().int().positive(),
    /** Successive presses within `window` seconds advance the combo step (stages can filter on `step`). */
    combo: z.object({ steps: z.number().int().min(2), window: z.number().positive() }).optional(),
    input: z.enum(INPUT_TYPES),
    energyCost: z.number().nonnegative(),
    /** Extra cost at full charge (hold_charge). */
    energyCostCharged: z.number().nonnegative().default(0),
    /** Energy per second while channeling (hold_channel). */
    drainPerSecond: z.number().nonnegative().default(0),
    cooldown: z.number().nonnegative(),
    /** Anticipation: seconds between the accepted press and 'activate'. */
    castTime: z.number().nonnegative().default(0),
    /** Seconds after 'activate' before another power can start. */
    recovery: z.number().nonnegative().default(0),
    charge: z
      .object({
        time: z.number().positive().default(1),
        min: z.number().min(0).max(1).default(0),
        /** Seconds held before charge starts building, so a quick tap casts at charge 0. */
        delay: z.number().min(0).default(0),
      })
      .default({ time: 1, min: 0, delay: 0 }),
    channel: z
      .object({ tickInterval: z.number().positive().default(0.1), maxDuration: z.number().positive().default(4) })
      .default({ tickInterval: 0.1, maxDuration: 4 }),
    aim: z
      .object({
        range: z.number().positive().default(25),
        /** Preview size (m). */
        radius: z.number().positive().default(2),
        shape: z.enum(['circle', 'wall']).default('circle'),
        /** Targets closer than this (m) snap to the caster's feet (summon-under-yourself powers); 0 = off. */
        snapToSelf: z.number().nonnegative().default(0),
      })
      .default({ range: 25, radius: 2, shape: 'circle', snapToSelf: 0 }),
    stages: z.array(StageSchema).min(1),
    /** Triggers that end the activation. */
    endOn: z.array(TriggerSchema).default([]),
    /** Safety cap on activation length (s). */
    maxDuration: z.number().positive().default(8),
    presentation: z.object({
      /** Icon id (src/ui/icons.ts). */
      icon: z.string(),
      anim: z.enum(CAST_ANIMS).default('cast'),
      /** Overrides the category's primary color. */
      color: hex.optional(),
      /** Card stat line overrides, e.g. { damage: '40 + burn' }. */
      stats: z.record(z.string(), z.string()).optional(),
      /** Particle trail on the caster while the power is active (movement and dash shape language). */
      trail: z
        .object({ shape: z.enum(['fireball', 'shard', 'spark', 'force', 'orb', 'boulder', 'bubble', 'void', 'gust']), radius: z.number().positive().default(0.35) })
        .optional(),
    }),
  })
  .refine((p) => p.stages.some((s) => s.on === 'activate'), { message: 'power needs an activate stage' })
  .refine((p) => p.input !== 'hold_channel' || p.stages.some((s) => s.on === 'tick'), {
    message: 'hold_channel powers need a tick stage',
  })
  .refine(
    (p) =>
      p.input === 'aim_release' ||
      // A travelling zone keeps the target point up to date for later stages.
      p.stages.some((s) => s.effects.some((fx) => fx.type === 'zone' && fx.travel > 0 && fx.origin !== 'target')) ||
      p.stages.every((s) => s.effects.every((fx) => !('origin' in fx && fx.origin === 'target') && !(fx.type === 'projectile' && fx.launch === 'sky'))),
    { message: "origin 'target' and sky projectiles need an aim_release power or a travelling zone (only they keep a target point)" },
  );
export type PowerDef = z.infer<typeof PowerDefSchema>;
export type PowerInput = z.input<typeof PowerDefSchema>;

export const PassiveSchema = z.object({
  name: z.string(),
  description: z.string(),
  /** Multipliers and hooks read by the engine while the category is the primary one. */
  modifiers: z
    .object({
      moveSpeed: z.number().positive().optional(),
      knockbackTaken: z.number().positive().optional(),
      thrownDamage: z.number().positive().optional(),
      thrownSpeed: z.number().positive().optional(),
      /** Chance that any of your hits also applies a status. */
      onHitStatus: StatusApplicationSchema.extend({ chance: z.number().min(0).max(1) }).optional(),
    })
    .default({}),
});

export const CategoryDefSchema = z.object({
  id: z.string().regex(/^[a-z0-9_]+$/),
  name: z.string(),
  description: z.string(),
  /** Element id used by statuses and interactions (usually equal to id). */
  element: z.string(),
  palette: z.object({ primary: hex, secondary: hex, emissive: hex }),
  icon: z.string(),
  /** Sound bank: `<bank>:<id>` in src/content/audio.ts replaces `<id>` for this category's powers. */
  sfxBank: z.string(),
  vfxTheme: z.enum(['fire', 'lightning', 'frost', 'kinetic', 'gravity', 'shadow', 'earth', 'water', 'air']),
  passive: PassiveSchema,
  /** Order of the category in menus, the wheel and quick-swap. */
  order: z.number().int().nonnegative(),
});
export type CategoryDef = z.infer<typeof CategoryDefSchema>;
export type CategoryInput = z.input<typeof CategoryDefSchema>;
