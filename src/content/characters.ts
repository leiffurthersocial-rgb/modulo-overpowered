import type { LocoState, Overlay } from '../anim/stateMachine';

export interface ClipBinding {
  clip: string;
  /** Play once and hold the last frame (restarted on state entry). */
  once?: boolean;
  /** Ground speed (m/s) at which the clip plays at 1×; playback scales with speed. */
  speedRef?: number;
  /** Fixed playback rate multiplier. */
  rate?: number;
  /** Hold the clip still at this fraction (0..1) of its length: a pose, not a motion. */
  pose?: number;
}

/** Full-body action clip (src/anim/stateMachine.ts ActionState). */
export interface ActionBinding extends ClipBinding {
  /** Seconds of full weight; defaults to the clip length / rate. */
  duration?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** While running, play on the upper body only so the legs keep running (casts, punches). */
  upperWhenMoving?: boolean;
  /** Loop the clip for `duration` (slides). */
  loop?: boolean;
}

export interface CharacterDef {
  key: string;
  /** Materials from src/content/materials.ts replacing the GLB's own (by GLB material name). */
  materials: Record<string, string>;
  /** Yaw correction so the model faces -Z (game forward). */
  yawOffset: number;
  states: Record<LocoState, ClipBinding>;
  /** Upper-body overlays (masked to spine/arms). */
  overlays: Record<Exclude<Overlay, 'none'>, ClipBinding>;
  /** Named full-body actions that power stages trigger with `feedback.anim`. */
  actions: Record<string, ActionBinding>;
  /** Bone used for the power hand (projectile origin, charge orb). */
  handBone: string;
  /** Bones (and their children) affected by overlays. */
  upperBodyRoots: string[];
  /** [upper arm, forearm, hand] per side, left first: used by the carry IK. */
  armBones?: [string, string, string][];
}

/** Quaternius Universal Animation Library mannequin. Data only: swap clips here. */
export const HERO: CharacterDef = {
  key: 'hero',
  materials: { M_Main: 'player', M_Joints: 'playerAccent' },
  yawOffset: Math.PI,
  states: {
    idle: { clip: 'Idle_Loop' },
    walk: { clip: 'Jog_Fwd_Loop', speedRef: 4.6 },
    run: { clip: 'Sprint_Loop', speedRef: 8.5 },
    jump: { clip: 'Jump_Start', once: true, rate: 1.4 },
    fall: { clip: 'Jump_Loop' },
    land: { clip: 'Jump_Land', once: true, rate: 1.6 },
    // Flight is a pose, not a swim: an upright, loose hover and a straight-bodied cruise.
    // Game.animate pitches the whole body along the flight path and banks it into turns.
    fly_hover: { clip: 'Idle_Loop', rate: 0.55 },
    fly_forward: { clip: 'Idle_Loop', rate: 0.3 },
    dash: { clip: 'Shield_Dash', once: true, rate: 1.8 },
    slam: { clip: 'NinjaJump_Idle_Loop' },
    slide: { clip: 'Slide_Loop' },
  },
  overlays: {
    charge: { clip: 'Spell_Simple_Idle_Loop' },
    hold: { clip: 'Walk_Carry_Loop' },
    throw: { clip: 'OverhandThrow', once: true, rate: 1.8 },
    punch: { clip: 'Spell_Simple_Shoot', once: true, rate: 1.5 },
    // Both arms driven forward and braced: reads as pouring a stream or beam.
    channel: { clip: 'Spell_Simple_Shoot', pose: 0.4 },
    aim: { clip: 'Pistol_Aim_Neutral' },
  },
  actions: {
    // Basic attack combo
    jab: { clip: 'Punch_Jab', rate: 1.7, upperWhenMoving: true, fadeIn: 0.04, fadeOut: 0.12 },
    cross: { clip: 'Punch_Cross', rate: 1.7, upperWhenMoving: true, fadeIn: 0.04, fadeOut: 0.12 },
    hook: { clip: 'Melee_Hook', rate: 1.15, fadeIn: 0.04, fadeOut: 0.2 },
    // Casting
    cast: { clip: 'Spell_Simple_Shoot', rate: 1.5, upperWhenMoving: true, fadeIn: 0.05 },
    cast_enter: { clip: 'Spell_Simple_Enter', rate: 1.6, upperWhenMoving: true, fadeIn: 0.05 },
    throw: { clip: 'OverhandThrow', rate: 1.9, upperWhenMoving: true, fadeIn: 0.05 },
    shove: { clip: 'Shield_OneShot', rate: 1.5, fadeIn: 0.04, fadeOut: 0.2 },
    stomp: { clip: 'NinjaJump_Land', rate: 1.6, fadeIn: 0.04, fadeOut: 0.25 },
    // Movement
    leap: { clip: 'NinjaJump_Start', rate: 1.3, fadeIn: 0.04, fadeOut: 0.25 },
    land_heavy: { clip: 'NinjaJump_Land', rate: 1.4, fadeIn: 0.03, fadeOut: 0.25 },
    slide: { clip: 'Slide_Loop', loop: true, duration: 0.55, fadeIn: 0.05, fadeOut: 0.2 },
    slide_start: { clip: 'Slide_Start', rate: 1.8, fadeIn: 0.04 },
    lunge: { clip: 'Sword_Dash', rate: 1.6, fadeIn: 0.03, fadeOut: 0.2 },
    dash: { clip: 'Shield_Dash', rate: 1.8, fadeIn: 0.03, fadeOut: 0.15 },
    roll: { clip: 'Roll', rate: 1.5, fadeIn: 0.04, fadeOut: 0.15 },
    crouch: { clip: 'Crouch_Idle_Loop', loop: true, duration: 0.4, fadeIn: 0.1 },
    // Reactions
    hurt: { clip: 'Hit_Chest', rate: 1.2, upperWhenMoving: true, fadeIn: 0.03, fadeOut: 0.15 },
    knockback: { clip: 'Hit_Knockback', rate: 1.2, fadeIn: 0.03, fadeOut: 0.2 },
  },
  handBone: 'hand_l', // UAL spell clips cast with the left hand
  upperBodyRoots: ['spine_02'],
  armBones: [
    ['upperarm_l', 'lowerarm_l', 'hand_l'],
    ['upperarm_r', 'lowerarm_r', 'hand_r'],
  ],
};
