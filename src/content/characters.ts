import type { LocoState, Overlay } from '../anim/stateMachine';

export interface ClipBinding {
  clip: string;
  /** Play once and hold the last frame (restarted on state entry). */
  once?: boolean;
  /** Ground speed (m/s) at which the clip plays at 1×; playback scales with speed. */
  speedRef?: number;
  /** Fixed playback rate multiplier. */
  rate?: number;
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
  /** Bone used for the power hand (projectile origin, charge orb). */
  handBone: string;
  /** Bones (and their children) affected by overlays. */
  upperBodyRoots: string[];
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
    fly_hover: { clip: 'Swim_Idle_Loop', rate: 0.8 },
    fly_forward: { clip: 'Swim_Fwd_Loop', rate: 0.7 },
    dash: { clip: 'Shield_Dash', once: true, rate: 1.8 },
    slam: { clip: 'NinjaJump_Idle_Loop' },
  },
  overlays: {
    charge: { clip: 'Spell_Simple_Idle_Loop' },
    hold: { clip: 'Walk_Carry_Loop' },
    throw: { clip: 'OverhandThrow', once: true, rate: 1.8 },
    punch: { clip: 'Spell_Simple_Shoot', once: true, rate: 1.5 },
  },
  handBone: 'hand_l', // UAL spell clips cast with the left hand
  upperBodyRoots: ['spine_02'],
};
