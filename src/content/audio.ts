import { z } from 'zod';

/**
 * Sound bank: each `sfx` hook id (used by power stages, combat and UI) maps to
 * layers. A layer is either a CC0 sample family (Kenney, built to
 * public/assets/audio by `npm run assets:build`; a random variant is picked) or
 * a procedural synth voice. Synth layers also play when samples haven't loaded,
 * so the game is never silent.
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
});
export type SoundDef = z.infer<typeof SoundDefSchema>;
export type SoundLayer = SoundDef['layers'][number];

const s = (sample: string, gain = 1, rate: [number, number] = [0.95, 1.05], delay = 0) => ({ sample, gain, rate, delay });
const syn = (synth: 'noise' | 'sine' | 'square' | 'sawtooth' | 'triangle', f0: number, f1: number, dur: number, gain: number, delay = 0) => ({ synth, f0, f1, dur, gain, delay });

const RAW: Record<string, unknown> = {
  // ---------------------------------------------------------------- fire: roar, crackle, boom
  fire_windup: { layers: [s('thrusterFire', 0.35, [1.2, 1.4]), syn('noise', 300, 1400, 0.25, 0.12)] },
  fire_cast: { layers: [s('thrusterFire', 0.6, [1.1, 1.3]), syn('noise', 900, 300, 0.3, 0.15)] },
  fire_impact: { layers: [s('explosionCrunch', 0.7, [1.0, 1.15]), s('lowFrequency_explosion', 0.5, [1.1, 1.3])], maxVoices: 4 },
  fire_charge: { layers: [s('thrusterFire', 0.35, [0.7, 0.8]), syn('sawtooth', 120, 360, 0.9, 0.04)] },
  fire_ring: { layers: [s('lowFrequency_explosion', 0.8, [0.9, 1.0]), s('thrusterFire', 0.6, [0.8, 0.9], 0.05)] },
  fire_stream: { layers: [s('thrusterFire', 0.45, [0.85, 1.0])], maxVoices: 2, minGap: 0.25 },
  fire_stream_end: { layers: [syn('noise', 1200, 250, 0.35, 0.12)] },
  // ---------------------------------------------------------------- lightning: crack, zap, rumble
  lightning_cast: { layers: [s('laserSmall', 0.55, [0.8, 1.0]), syn('square', 1800, 200, 0.12, 0.05)], maxVoices: 4 },
  lightning_charge: { layers: [s('forceField', 0.45, [1.2, 1.4])] },
  lightning_impact: { layers: [s('laserLarge', 0.5, [1.3, 1.6]), s('impactMetal', 0.35, [1.2, 1.4])], maxVoices: 4 },
  lightning_dash: { layers: [s('laserRetro', 0.5, [0.7, 0.8]), syn('noise', 3000, 700, 0.25, 0.18)] },
  lightning_warn: { layers: [s('forceField', 0.35, [1.6, 1.8])] },
  thunder: { layers: [s('laserLarge', 0.6, [0.55, 0.65]), s('lowFrequency_explosion', 0.9, [0.8, 0.9], 0.03)], maxVoices: 2 },
  // ---------------------------------------------------------------- frost: chime, crack, crystal
  frost_windup: { layers: [syn('triangle', 1800, 2600, 0.2, 0.05), syn('noise', 4000, 2500, 0.2, 0.06)] },
  frost_cast: { layers: [s('impactGlass_light', 0.55, [1.2, 1.4]), s('laserSmall', 0.2, [1.6, 1.8])], maxVoices: 4 },
  frost_impact: { layers: [s('impactGlass_medium', 0.6, [1.0, 1.2])], maxVoices: 4 },
  frost_nova: { layers: [s('impactGlass_heavy', 0.7, [0.8, 0.9]), s('forceField', 0.4, [0.7, 0.8])] },
  ice_wall: { layers: [s('impactMining', 0.8, [0.7, 0.8]), s('impactGlass_heavy', 0.6, [0.6, 0.7], 0.06)] },
  shatter: { layers: [s('impactGlass_heavy', 0.9, [0.9, 1.1]), s('impactGlass_medium', 0.5, [1.1, 1.3], 0.04)], maxVoices: 4 },
  steam: { layers: [syn('noise', 5000, 2500, 0.9, 0.1)], minGap: 0.2 },
  // ---------------------------------------------------------------- kinetic: thump, whoosh, crunch
  force_windup: { layers: [syn('noise', 400, 1600, 0.2, 0.15)] },
  force_push: { layers: [s('impactPunch_heavy', 0.7, [0.7, 0.8]), s('forceField', 0.45, [0.6, 0.7]), syn('noise', 1500, 200, 0.35, 0.2)] },
  grab: { layers: [s('impactSoft_medium', 0.6, [0.9, 1.1])] },
  throw: { layers: [syn('noise', 600, 2200, 0.25, 0.25)] },
  leap: { layers: [syn('noise', 300, 1200, 0.3, 0.2), s('impactSoft_heavy', 0.4, [0.8, 0.9])] },
  dive: { layers: [syn('sawtooth', 500, 120, 0.4, 0.06), syn('noise', 2000, 400, 0.4, 0.15)] },
  slam: { layers: [s('impactPlate_heavy', 0.8, [0.6, 0.7]), s('lowFrequency_explosion', 0.9, [0.9, 1.0]), syn('sine', 70, 25, 0.7, 0.5)], maxVoices: 2 },
  impact_heavy: { layers: [s('impactPunch_heavy', 0.8), syn('sine', 90, 35, 0.35, 0.35)] },
  // ---------------------------------------------------------------- gravity: deep hum, suck, boom
  gravity_windup: { layers: [syn('sine', 60, 140, 0.3, 0.25), s('forceField', 0.3, [0.45, 0.5])] },
  singularity: { layers: [s('forceField', 0.6, [0.35, 0.4]), syn('sine', 45, 30, 2, 0.35), syn('noise', 300, 1200, 1.8, 0.12)], maxVoices: 2 },
  implosion: { layers: [s('lowFrequency_explosion', 1.0, [0.7, 0.8]), s('impactPlate_heavy', 0.6, [0.5, 0.6], 0.04), syn('sine', 90, 28, 0.8, 0.5)], maxVoices: 2 },
  uplift: { layers: [s('forceField', 0.5, [0.6, 0.7]), syn('sine', 70, 220, 0.6, 0.3), syn('noise', 200, 1400, 0.5, 0.12)] },
  crush: { layers: [s('impactPlate_heavy', 0.9, [0.55, 0.65]), s('lowFrequency_explosion', 0.8, [1.0, 1.1]), syn('sine', 60, 22, 0.6, 0.5)], maxVoices: 2 },
  zero_g: { layers: [syn('sine', 120, 420, 0.5, 0.2), s('forceField', 0.35, [1.1, 1.2])] },
  // ---------------------------------------------------------------- melee + movement
  swing: { layers: [syn('noise', 700, 2600, 0.14, 0.16)], maxVoices: 2, minGap: 0.05 },
  flare_jump: { layers: [s('thrusterFire', 0.7, [0.9, 1.0]), s('lowFrequency_explosion', 0.6, [1.2, 1.4])] },
  ice_slide: { layers: [s('impactGlass_light', 0.4, [0.7, 0.8]), syn('noise', 4500, 1800, 0.45, 0.12)] },
  volt_lance_charge: { layers: [s('forceField', 0.5, [0.9, 1.0]), s('laserRetro', 0.35, [0.5, 0.6])] },
  // ---------------------------------------------------------------- world
  hit: { layers: [s('impactPunch_medium', 0.5)], maxVoices: 4, minGap: 0.03 },
  explosion: { layers: [s('explosionCrunch', 0.9, [0.8, 0.95]), s('lowFrequency_explosion', 1.0, [0.8, 0.9])], maxVoices: 3 },
  break_wood: { layers: [s('impactWood_heavy', 0.8), s('impactPlank_medium', 0.5, [0.9, 1.1], 0.03)] },
  break_metal: { layers: [s('impactMetal_heavy', 0.8, [0.8, 1.0])] },
  land: { layers: [s('impactSoft_heavy', 0.5, [0.8, 0.9])], maxVoices: 1 },
  swap: { bus: 'ui', layers: [s('switch', 0.6, [0.95, 1.05]), syn('triangle', 600, 900, 0.12, 0.04)], maxVoices: 1 },
  deny: { bus: 'ui', layers: [s('error', 0.35)], maxVoices: 1, minGap: 0.15 },
  // ---------------------------------------------------------------- UI
  ui_click: { bus: 'ui', layers: [s('click', 0.5)], maxVoices: 2 },
  ui_select: { bus: 'ui', layers: [s('select', 0.5)], maxVoices: 2 },
  ui_open: { bus: 'ui', layers: [s('open', 0.5)], maxVoices: 1 },
  ui_close: { bus: 'ui', layers: [s('close', 0.5)], maxVoices: 1 },
  ui_confirm: { bus: 'ui', layers: [s('confirmation', 0.5)], maxVoices: 1 },
  ui_tick: { bus: 'ui', layers: [s('tick', 0.35)], maxVoices: 2, minGap: 0.03 },
};

export const SOUNDS: ReadonlyMap<string, SoundDef> = new Map(Object.entries(RAW).map(([k, v]) => [k, SoundDefSchema.parse(v)]));

/** Every sample family the bank references (the asset build copies exactly these). */
export function sampleFamilies(): string[] {
  const set = new Set<string>();
  for (const d of SOUNDS.values()) for (const l of d.layers) if ('sample' in l) set.add(l.sample);
  return [...set].sort();
}
