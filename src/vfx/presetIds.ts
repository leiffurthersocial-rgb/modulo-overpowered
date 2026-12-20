/**
 * VFX preset ids that power data may reference (src/vfx/vfx.ts implements them).
 * Kept dependency-free so schemas and tests can import it without three.js.
 */
export const VFX_IDS = [
  // generic
  'burst',
  'shockwave',
  'muzzle',
  'dust',
  'sparks',
  'dash_burst',
  'charge',
  // fire
  'fire_burst',
  'fire_muzzle',
  'flame_cone',
  'fire_ring',
  'embers',
  // lightning
  'lightning_strike',
  'lightning_warn',
  'spark_burst',
  'static_trail',
  // frost
  'ice_burst',
  'frost_nova',
  'ice_muzzle',
  'shatter',
  'steam',
  'ice_wall',
  // kinetic
  'force_wave',
  'impact_ripple',
  // gravity
  'gravity_pulse',
  // shadow
  'shadow_burst',
  // earth, water, air
  'earth_burst',
  'water_splash',
  'wind_gust',
  'wind_slash',
  'wind_dismantle',
  'wind_cut',
  'implosion',
  'gravity_crush',
] as const;
export type VfxId = (typeof VFX_IDS)[number];

/** Ground decals (fade out). */
export const DECAL_IDS = ['scorch', 'frost', 'char', 'crack', 'dent', 'wet'] as const;
export type DecalId = (typeof DECAL_IDS)[number];

/** Beam / chain visual styles. */
export const BEAM_STYLES = ['lightning', 'flame', 'frost', 'force'] as const;
/** Projectile visual shapes. */
export const PROJECTILE_SHAPES = ['orb', 'fireball', 'shard'] as const;
/** Lingering zone visuals. */
export const ZONE_STYLES = ['fire_ground', 'fire_ring', 'frost_field', 'static_field', 'storm', 'gravity_well', 'flood', 'none'] as const;
export type BeamStyle = (typeof BEAM_STYLES)[number];
