import { z } from 'zod';

/**
 * Sound bank: each `sfx` hook id (used by power stages, combat and UI) maps to
 * layers. A layer is either a CC0 sample family (Kenney or OpenGameArt, built to
 * public/assets/audio by `npm run assets:build`; a random variant is picked) or
 * a procedural synth voice. Synth layers also play when samples haven't loaded,
 * so the game is never silent.
 *
 * Banks: `<bank>:<id>` overrides `<id>` for powers of a category whose `sfxBank` is
 * `<bank>`, so a water slam splashes and an earth slam cracks rock without either
 * power naming its own sounds.
 *
 * Mixing rules (src/audio/sfx.ts): per-id voice cap, a minimum retrigger gap,
 * per-bus gains and a master limiter, so stacked casts don't clip.
 */
const SampleLayer = z.object({
  /** Sample family, e.g. 'impactGlass_heavy' (variants _000.._004 are picked at random). */
  sample: z.string(),
  gain: z.number().min(0).max(2).default(1),
  /** Playback-rate range (pitch). */
  rate: z.tuple([z.number().positive(), z.number().positive()]).default([0.95, 1.05]),
  /** Start offset in seconds (stagger layers). */
  delay: z.number().min(0).default(0),
});
const SynthLayer = z.object({
  synth: z.enum(['noise', 'sine', 'square', 'sawtooth', 'triangle']),
  f0: z.number().positive(),
  f1: z.number().positive(),
  dur: z.number().positive(),
  gain: z.number().min(0).max(1),
  /** Noise only: bandpass Q. */
  q: z.number().positive().default(0.8),
  delay: z.number().min(0).default(0),
});
export const SoundDefSchema = z.object({
  bus: z.enum(['sfx', 'ui']).default('sfx'),
  layers: z.array(z.union([SampleLayer, SynthLayer])).min(1),
  /** Concurrent voices of this id; the oldest is cut beyond it. */
  maxVoices: z.number().int().positive().default(3),
  /** Minimum seconds between two starts of this id. */
  minGap: z.number().min(0).default(0.04),
  /** Dips ambience and music this much (0–1) for a moment, so big hits have room. */
  duck: z.number().min(0).max(1).default(0),
  /** Reverb send (0 = dry). Distant sounds get more on top. */
  reverb: z.number().min(0).max(1).default(0.12),
});
export type SoundDef = z.infer<typeof SoundDefSchema>;
export type SoundLayer = SoundDef['layers'][number];

const s = (sample: string, gain = 1, rate: [number, number] = [0.95, 1.05], delay = 0) => ({ sample, gain, rate, delay });
const syn = (synth: 'noise' | 'sine' | 'square' | 'sawtooth' | 'triangle', f0: number, f1: number, dur: number, gain: number, delay = 0) => ({ synth, f0, f1, dur, gain, delay });

const RAW: Record<string, unknown> = {
  // ---------------------------------------------------------------- fire: roar, crackle, boom
  fire_windup: { layers: [s('fire_puff', 0.35, [1.1, 1.3]), syn('noise', 300, 1400, 0.25, 0.12)] },
  fire_cast: { layers: [s('fire_whoosh', 0.7, [1.0, 1.2]), s('thrusterFire', 0.35, [1.1, 1.3])] },
  fire_impact: { layers: [s('boom_crack', 0.6, [0.9, 1.05]), s('explosionCrunch', 0.4, [1.0, 1.15]), s('fire_whoosh', 0.4, [0.8, 0.9], 0.05)], maxVoices: 4, duck: 0.2, reverb: 0.18 },
  fire_charge: { layers: [s('thrusterFire', 0.35, [0.7, 0.8]), syn('sawtooth', 120, 360, 0.9, 0.04)] },
  fire_ring: { layers: [s('boom_deep', 0.8, [0.9, 1.0]), s('fire_whoosh', 0.8, [0.7, 0.8], 0.04)], duck: 0.35 },
  fire_stream: { layers: [s('fire_whoosh', 0.6, [0.9, 1.0])], maxVoices: 1 },
  fire_stream_end: { layers: [syn('noise', 1200, 250, 0.35, 0.12)] },
  // ---------------------------------------------------------------- lightning: crack, zap, rumble
  lightning_cast: { layers: [s('laserSmall', 0.55, [0.8, 1.0]), syn('square', 1800, 200, 0.12, 0.05)], maxVoices: 4 },
  lightning_charge: { layers: [s('forceField', 0.45, [1.2, 1.4])] },
  lightning_impact: { layers: [s('laserLarge', 0.5, [1.3, 1.6]), s('impactMetal', 0.35, [1.2, 1.4])], maxVoices: 4 },
  lightning_dash: { layers: [s('laserRetro', 0.5, [0.7, 0.8]), syn('noise', 3000, 700, 0.25, 0.18)] },
  lightning_warn: { layers: [s('forceField', 0.35, [1.6, 1.8])] },
  thunder: { layers: [s('boom_crack', 0.9, [1.0, 1.2]), s('laserLarge', 0.35, [0.55, 0.65]), s('boom_deep', 0.8, [0.7, 0.8], 0.04), s('thunder_roll', 0.55, [0.9, 1.1], 0.15)], maxVoices: 2, duck: 0.5, reverb: 0.3 },
  // ---------------------------------------------------------------- frost: chime, crack, crystal
  frost_windup: { layers: [syn('triangle', 1800, 2600, 0.2, 0.05), syn('noise', 4000, 2500, 0.2, 0.06)] },
  frost_cast: { layers: [s('impactGlass_light', 0.55, [1.2, 1.4]), s('laserSmall', 0.2, [1.6, 1.8])], maxVoices: 4 },
  frost_impact: { layers: [s('ice_shatter', 0.5, [1.1, 1.3]), s('impactGlass_medium', 0.35, [1.0, 1.2])], maxVoices: 4 },
  frost_nova: { layers: [s('freeze', 0.8, [0.95, 1.05]), s('ice_shatter', 0.5, [0.7, 0.8], 0.1)], duck: 0.3, reverb: 0.3 },
  ice_wall: { layers: [s('freeze', 0.55, [1.2, 1.35]), s('impactMining', 0.7, [0.7, 0.8]), s('ice_shatter', 0.5, [0.6, 0.7], 0.06)], duck: 0.2 },
  shatter: { layers: [s('ice_shatter', 0.9, [0.85, 1.05]), s('impactGlass_heavy', 0.5, [0.9, 1.1], 0.03)], maxVoices: 4, reverb: 0.25 },
  steam: { layers: [syn('noise', 5000, 2500, 0.9, 0.1)], minGap: 0.2 },
  // ---------------------------------------------------------------- kinetic: thump, whoosh, crunch
  force_windup: { layers: [syn('noise', 400, 1600, 0.2, 0.15)] },
  force_push: { layers: [s('impactPunch_heavy', 0.7, [0.7, 0.8]), s('forceField', 0.45, [0.6, 0.7]), syn('noise', 1500, 200, 0.35, 0.2)] },
  grab: { layers: [s('impactSoft_medium', 0.6, [0.9, 1.1])] },
  throw: { layers: [s('swish', 0.7, [0.6, 0.75]), syn('noise', 600, 2200, 0.25, 0.12)] },
  leap: { layers: [s('swish', 0.5, [0.55, 0.65]), s('impactSoft_heavy', 0.4, [0.8, 0.9])] },
  dive: { layers: [syn('sawtooth', 500, 120, 0.4, 0.06), syn('noise', 2000, 400, 0.4, 0.15)] },
  slam: { layers: [s('cannon', 0.7, [0.6, 0.7]), s('impactPlate_heavy', 0.5, [0.6, 0.7]), s('rock_fall', 0.45, [0.8, 1.0], 0.2), syn('sine', 70, 25, 0.7, 0.5)], maxVoices: 2, duck: 0.5, reverb: 0.22 },
  impact_heavy: { layers: [s('impactPunch_heavy', 0.8), syn('sine', 90, 35, 0.35, 0.35)] },
  punch_heavy: { layers: [s('impactPunch_heavy', 1.0, [0.75, 0.85]), s('boom_crack', 0.45, [1.1, 1.3]), syn('sine', 110, 35, 0.4, 0.4)], duck: 0.35, reverb: 0.2 },
  // ---------------------------------------------------------------- gravity: deep hum, suck, boom
  gravity_charge: { layers: [s('forceField', 0.35, [0.55, 0.6]), syn('sine', 70, 180, 0.8, 0.22)] },
  gravity_windup: { layers: [syn('sine', 60, 140, 0.3, 0.25), s('forceField', 0.3, [0.45, 0.5])] },
  singularity: { layers: [s('forceField', 0.6, [0.35, 0.4]), syn('sine', 45, 30, 2, 0.35), syn('noise', 300, 1200, 1.8, 0.12)], maxVoices: 2 },
  implosion: { layers: [s('boom_deep', 1.0, [0.6, 0.7]), s('impactPlate_heavy', 0.5, [0.5, 0.6], 0.04), syn('sine', 90, 28, 0.8, 0.5)], maxVoices: 2, duck: 0.45, reverb: 0.25 },
  uplift: { layers: [s('forceField', 0.5, [0.6, 0.7]), syn('sine', 70, 220, 0.6, 0.3), syn('noise', 200, 1400, 0.5, 0.12)] },
  crush: { layers: [s('impactPlate_heavy', 0.9, [0.55, 0.65]), s('lowFrequency_explosion', 0.8, [1.0, 1.1]), syn('sine', 60, 22, 0.6, 0.5)], maxVoices: 2 },
  zero_g: { layers: [syn('sine', 120, 420, 0.5, 0.2), s('forceField', 0.35, [1.1, 1.2])] },
  // ---------------------------------------------------------------- melee + movement
  swing: { layers: [s('swish', 0.55, [0.95, 1.15])], maxVoices: 2, minGap: 0.05 },
  flare_jump: { layers: [s('fire_whoosh', 0.8, [0.8, 0.9]), s('boom_deep', 0.6, [1.1, 1.3])] },
  ice_slide: { layers: [s('impactGlass_light', 0.4, [0.7, 0.8]), syn('noise', 4500, 1800, 0.45, 0.12)] },
  volt_lance_charge: { layers: [s('forceField', 0.5, [0.9, 1.0]), s('laserRetro', 0.35, [0.5, 0.6])] },
  // ---------------------------------------------------------------- world
  hit: { layers: [s('impactPunch_medium', 0.5)], maxVoices: 4, minGap: 0.03 },
  explosion: { layers: [s('cannon', 0.9, [0.7, 0.85]), s('explosionCrunch', 0.6, [0.8, 0.95]), s('boom_deep', 0.8, [0.7, 0.8]), s('metal_fall', 0.25, [0.8, 1.0], 0.35)], maxVoices: 3, duck: 0.6, reverb: 0.28 },
  break_wood: { layers: [s('impactWood_heavy', 0.8), s('impactPlank_medium', 0.5, [0.9, 1.1], 0.03)] },
  break_metal: { layers: [s('impactMetal_heavy', 0.7, [0.8, 1.0]), s('metal_fall', 0.5, [0.9, 1.1], 0.08)] },
  break_stone: { layers: [s('rock_break', 0.9, [0.8, 1.0]), s('rock_fall', 0.5, [0.9, 1.1], 0.15)] },
  land: { layers: [s('impactSoft_heavy', 0.6, [0.75, 0.85]), s('stones', 0.25, [0.8, 1.0], 0.03)], maxVoices: 1 },
  swap: { bus: 'ui', layers: [s('switch', 0.6, [0.95, 1.05]), syn('triangle', 600, 900, 0.12, 0.04)], maxVoices: 1 },
  deny: { bus: 'ui', layers: [s('error', 0.35)], maxVoices: 1, minGap: 0.15 },
  // ---------------------------------------------------------------- moving around
  step: { layers: [s('footstep_concrete', 0.4, [0.9, 1.1])], maxVoices: 2, minGap: 0.1, reverb: 0.05 },
  air_jump: { layers: [s('swish', 0.35, [0.8, 0.95]), syn('noise', 500, 1800, 0.2, 0.14)], maxVoices: 2 },
  wall_kick: { layers: [s('footstep_concrete', 0.8, [0.75, 0.85]), s('swish_light', 0.35, [0.8, 0.9])], maxVoices: 2 },
  mantle: { layers: [s('impactSoft_medium', 0.5, [0.9, 1.05]), s('stones', 0.2, [1.1, 1.3], 0.05)], maxVoices: 1 },
  slide_start: { layers: [s('swish', 0.4, [0.65, 0.75]), s('stones', 0.25, [0.9, 1.1])], maxVoices: 1 },
  boost: { layers: [s('air_burst', 0.6, [0.8, 0.95]), s('boom_deep', 0.35, [1.2, 1.4])], maxVoices: 1 },
  // ---------------------------------------------------------------- time trials: ring pitch climbs along the route
  trial_start: { bus: 'ui', layers: [syn('triangle', 392, 392, 0.16, 0.2), syn('triangle', 587, 587, 0.3, 0.2, 0.1)], maxVoices: 1 },
  trial_ring: { bus: 'ui', layers: [syn('triangle', 587, 587, 0.4, 0.22), syn('sine', 1174, 1174, 0.55, 0.12, 0.04)], maxVoices: 3 },
  trial_finish: {
    bus: 'ui',
    layers: [syn('triangle', 523, 523, 0.5, 0.18), syn('triangle', 659, 659, 0.5, 0.18, 0.09), syn('triangle', 784, 784, 0.6, 0.18, 0.18), syn('sine', 1046, 1046, 0.9, 0.2, 0.27)],
    maxVoices: 1,
    duck: 0.4,
  },
  ult_ready: { bus: 'ui', layers: [syn('sine', 440, 880, 0.35, 0.14), syn('triangle', 1318, 1318, 0.5, 0.1, 0.18)], maxVoices: 1 },
  // ---------------------------------------------------------------- water: splash, slosh, bubbles
  'water:force_windup': { layers: [s('splash_small', 0.4, [0.6, 0.7]), syn('noise', 300, 1100, 0.3, 0.14)] },
  'water:swing': { layers: [s('splash_small', 0.4, [0.95, 1.15]), s('swish', 0.3, [0.8, 0.9])], maxVoices: 3 },
  'water:hit': { layers: [s('splash_small', 0.55), s('impactPunch_medium', 0.35)], maxVoices: 4, minGap: 0.03 },
  'water:frost_cast': { layers: [s('splash_mid', 0.45, [1.0, 1.15]), s('bubble', 0.35)] },
  'water:frost_impact': { layers: [s('splash_mid', 0.7), s('bubble', 0.35, [0.8, 1], 0.08)] },
  'water:frost_nova': { layers: [s('splash_big', 0.85, [0.85, 0.95]), s('boom_deep', 0.35, [1.1, 1.2])] },
  'water:force_push': { layers: [s('splash_big', 0.95, [0.7, 0.8]), s('boom_deep', 0.55, [0.8, 0.9])], duck: 0.4, reverb: 0.25 },
  'water:leap': { layers: [s('splash_mid', 0.7, [0.9, 1.0]), s('swish', 0.3, [0.7, 0.8])] },
  'water:ice_slide': { layers: [s('splash_mid', 0.6, [1.1, 1.2]), syn('noise', 1800, 700, 0.5, 0.14)] },
  'water:slam': { layers: [s('splash_big', 1.0, [0.7, 0.85]), s('boom_deep', 0.8, [0.7, 0.8])], duck: 0.5, reverb: 0.25 },
  // ---------------------------------------------------------------- earth: grind, crack, rubble
  'earth:force_windup': { layers: [s('rock_fall', 0.4, [0.7, 0.8]), syn('sine', 60, 90, 0.3, 0.25)] },
  'earth:leap': { layers: [s('rock_break', 0.6, [0.8, 0.9]), s('impactSoft_heavy', 0.4, [0.8, 0.9])] },
  'earth:throw': { layers: [s('boulder', 0.45, [1.1, 1.25]), s('swish', 0.4, [0.6, 0.7])] },
  'earth:impact_heavy': { layers: [s('boulder', 0.8, [0.75, 0.9]), s('rock_break', 0.7, [0.85, 1.0]), syn('sine', 80, 32, 0.35, 0.35)], duck: 0.2 },
  'earth:hit': { layers: [s('stones', 0.5, [0.9, 1.1]), s('impactPunch_heavy', 0.45, [0.8, 0.9])], maxVoices: 4, minGap: 0.03 },
  'earth:slam': {
    layers: [s('boulder', 0.9, [0.6, 0.7]), s('rock_break', 0.9, [0.65, 0.8]), s('boom_deep', 0.8, [0.6, 0.7]), s('rock_fall', 0.5, [0.8, 1.0], 0.25)],
    maxVoices: 2,
    duck: 0.5,
    reverb: 0.22,
  },
  // ---------------------------------------------------------------- air: blades, gusts, pressure
  'air:swing': { layers: [s('blade', 0.4, [1.1, 1.3]), s('swish', 0.55, [1.0, 1.2])], maxVoices: 4 },
  'air:hit': { layers: [s('blade', 0.5, [0.85, 1.0]), s('swish_light', 0.4, [0.9, 1.1])], maxVoices: 4, minGap: 0.03 },
  'air:force_push': { layers: [s('air_burst', 0.8, [0.7, 0.85]), s('swish', 0.6, [0.5, 0.6])], duck: 0.3 },
  'air:leap': { layers: [s('air_burst', 0.6, [0.9, 1.0]), s('swish', 0.35, [0.7, 0.8])] },
  'air:uplift': { layers: [s('air_burst', 0.8, [0.55, 0.65]), syn('noise', 200, 1400, 1.2, 0.2)] },
  'air:zero_g': { layers: [s('air_burst', 0.6, [0.5, 0.6]), syn('noise', 300, 2400, 0.9, 0.16)] },
  'air:implosion': { layers: [syn('noise', 2600, 240, 0.45, 0.3), s('boom_deep', 0.6, [0.9, 1.0], 0.3)], duck: 0.35 },
  'air:impact_heavy': { layers: [s('air_burst', 0.6, [1.0, 1.2]), s('boom_deep', 0.4, [1.2, 1.4])] },
  'air:slam': { layers: [s('air_burst', 0.9, [0.5, 0.6]), s('boom_deep', 0.8, [0.9, 1.0]), s('swish', 0.5, [0.45, 0.55])], duck: 0.45, reverb: 0.2 },
  // ---------------------------------------------------------------- shadow: growls, voids, reversed breath
  'shadow:swing': { layers: [s('swish', 0.5, [0.55, 0.65]), s('shadow_growl', 0.25, [1.2, 1.4])], maxVoices: 3 },
  'shadow:hit': { layers: [s('shadow_growl', 0.45, [0.8, 1.0]), s('impactPunch_medium', 0.45, [0.7, 0.8])], maxVoices: 4, minGap: 0.03 },
  'shadow:gravity_windup': { layers: [s('shadow_growl', 0.6, [0.6, 0.7]), syn('sine', 50, 110, 0.4, 0.25)], reverb: 0.35 },
  'shadow:implosion': { layers: [s('shadow_growl', 0.7, [0.5, 0.6]), s('boom_deep', 0.8, [0.75, 0.9], 0.03)], maxVoices: 3, duck: 0.35, reverb: 0.35 },
  'shadow:zero_g': { layers: [s('shadow_growl', 0.45, [0.9, 1.0]), syn('noise', 1400, 200, 0.5, 0.16)], reverb: 0.35 },
  'shadow:force_push': { layers: [s('blade', 0.45, [0.6, 0.7]), s('shadow_growl', 0.6, [0.55, 0.65]), s('swish', 0.6, [0.4, 0.5])], duck: 0.35, reverb: 0.3 },
  // ---------------------------------------------------------------- signature sounds of single powers
  meteor_fall: { layers: [s('fire_whoosh', 0.7, [0.45, 0.55]), syn('noise', 2200, 260, 1, 0.2)], maxVoices: 2 },
  avalanche: { layers: [s('impactSoft_heavy', 0.7, [0.5, 0.6]), s('boom_deep', 0.6, [0.7, 0.8]), syn('noise', 900, 260, 1.5, 0.3), s('freeze', 0.35, [0.8, 0.9])], maxVoices: 2, duck: 0.35, reverb: 0.25 },
  wave_roll: { layers: [s('splash_big', 0.9, [0.55, 0.65]), syn('noise', 420, 1500, 1.4, 0.24), s('boom_deep', 0.5, [0.7, 0.8]), s('splash_mid', 0.5, [0.7, 0.8], 0.5)], maxVoices: 3, duck: 0.35, reverb: 0.22 },
  geyser: { layers: [s('splash_big', 0.8, [1.0, 1.15]), syn('noise', 600, 3200, 0.7, 0.24)], maxVoices: 2 },
  whip: { layers: [s('swish_light', 0.6, [0.8, 1.0]), s('splash_small', 0.4, [1.1, 1.3], 0.08)], maxVoices: 3 },
  bubble_cast: { layers: [s('bubble', 0.6, [0.6, 0.75]), s('splash_small', 0.3, [0.8, 0.9])] },
  bubble_pop: { layers: [s('bubble', 0.7, [0.9, 1.1]), s('splash_mid', 0.5, [1.0, 1.2]), syn('sine', 260, 720, 0.18, 0.14)] },
  shadow_cast: { layers: [s('shadow_growl', 0.45, [1.2, 1.4]), s('swish', 0.45, [0.6, 0.7])], maxVoices: 4, reverb: 0.25 },
  scythe: { layers: [s('blade', 0.7, [0.45, 0.55]), s('swish', 0.7, [0.4, 0.5]), s('shadow_growl', 0.45, [0.6, 0.7])], maxVoices: 2, duck: 0.25, reverb: 0.3 },
  claws: { layers: [s('shadow_growl', 0.7, [0.45, 0.55]), s('blade', 0.4, [0.55, 0.65], 0.06), syn('sine', 70, 38, 0.9, 0.3)], maxVoices: 2, reverb: 0.35 },
  stone_cage: { layers: [s('rock_break', 0.9, [0.7, 0.8]), s('boulder', 0.7, [0.7, 0.8], 0.05), s('impactMining', 0.6, [0.55, 0.65], 0.12)], maxVoices: 2, duck: 0.3, reverb: 0.2 },
  boulder_roll: { layers: [s('boulder', 0.7, [0.85, 1.0]), s('rock_fall', 0.5, [0.7, 0.8])], maxVoices: 2 },
  tornado: { layers: [s('air_burst', 0.8, [0.45, 0.55]), syn('noise', 260, 1700, 1.8, 0.24)], maxVoices: 2, reverb: 0.2 },
  // ---------------------------------------------------------------- UI
  ui_click: { bus: 'ui', layers: [s('click', 0.5)], maxVoices: 2 },
  ui_select: { bus: 'ui', layers: [s('select', 0.5)], maxVoices: 2 },
  ui_open: { bus: 'ui', layers: [s('open', 0.5)], maxVoices: 1 },
  ui_close: { bus: 'ui', layers: [s('close', 0.5)], maxVoices: 1 },
  ui_confirm: { bus: 'ui', layers: [s('confirmation', 0.5)], maxVoices: 1 },
  ui_tick: { bus: 'ui', layers: [s('tick', 0.35)], maxVoices: 2, minGap: 0.03 },
};

export const SOUNDS: ReadonlyMap<string, SoundDef> = new Map(Object.entries(RAW).map(([k, v]) => [k, SoundDefSchema.parse(v)]));

/** Sound for an id played by a power of `bank`: the bank's own version if it has one. */
export function resolveSound(id: string, bank?: string): string {
  const own = bank ? `${bank}:${id}` : id;
  return SOUNDS.has(own) ? own : id;
}

/** Seconds of extra periodic audio on both ends of a loop file (the player loops inside it). */
export const LOOP_PAD = 0.15;

/** Continuous sounds, faded in and out by the game (sample ids and lengths from tools/audio.sources.ts). */
export interface LoopDef {
  sample: string;
  /** Loop period in seconds. */
  length: number;
  gain: number;
  bus: 'sfx' | 'ambience';
  rate?: number;
}
export const LOOP_SOUNDS = {
  city: { sample: 'loop_city', length: 14, gain: 0.2, bus: 'ambience' },
  park: { sample: 'loop_park', length: 28, gain: 0.55, bus: 'ambience' },
  wind: { sample: 'loop_wind', length: 4.8, gain: 0.9, bus: 'sfx' },
  scrape: { sample: 'loop_scrape', length: 0.82, gain: 0.45, bus: 'sfx' },
  fire: { sample: 'loop_fire', length: 7, gain: 0.7, bus: 'sfx' },
  jet: { sample: 'loop_jet', length: 6, gain: 0.4, bus: 'sfx', rate: 0.6 },
  water: { sample: 'loop_water', length: 6, gain: 0.8, bus: 'sfx' },
  frost: { sample: 'loop_frost', length: 3, gain: 0.4, bus: 'sfx' },
  hum: { sample: 'loop_hum', length: 7, gain: 0.6, bus: 'sfx' },
} satisfies Record<string, LoopDef>;
export type LoopId = keyof typeof LOOP_SOUNDS;

/** Loops heard while channelling a beam of an element, and near a lingering area of it. */
export const ELEMENT_LOOPS: Record<string, { beam: LoopId[]; zone: LoopId } | undefined> = {
  fire: { beam: ['fire', 'jet'], zone: 'fire' },
  frost: { beam: ['frost'], zone: 'frost' },
  water: { beam: ['water', 'jet'], zone: 'water' },
  air: { beam: ['wind'], zone: 'wind' },
  gravity: { beam: ['hum'], zone: 'hum' },
  shadow: { beam: ['hum'], zone: 'hum' },
};

/** Every sample family the bank references (the asset build copies exactly these). */
export function sampleFamilies(): string[] {
  const set = new Set<string>();
  for (const d of SOUNDS.values()) for (const l of d.layers) if ('sample' in l) set.add(l.sample);
  return [...set].sort();
}
