/**
 * Animation state selection + crossfade weights. Engine-agnostic: the same
 * weights drive the procedural fallback rig or an AnimationMixer (glTF clips).
 */
export const LOCO_STATES = [
  'idle',
  'walk',
  'run',
  'jump',
  'fall',
  'land',
  'fly_hover',
  'fly_forward',
  'dash',
  'slam',
  'slide',
] as const;
export type LocoState = (typeof LOCO_STATES)[number];

export const OVERLAYS = ['none', 'charge', 'hold', 'throw', 'punch', 'channel', 'aim'] as const;
export type Overlay = (typeof OVERLAYS)[number];

export interface AnimParams {
  /** Horizontal speed (m/s). */
  speed: number;
  verticalSpeed: number;
  grounded: boolean;
  flying: boolean;
  dashing: boolean;
  slamming: boolean;
  sliding: boolean;
  /** Seconds since landing (large if airborne). */
  sinceLanded: number;
  /** Impact speed of the last landing. */
  landImpact: number;
  airTime: number;
}

export const WALK_SPEED = 0.6;
export const RUN_SPEED = 8.5;

export function selectState(p: AnimParams): LocoState {
  if (p.dashing) return 'dash';
  if (p.sliding) return 'slide';
  if (p.flying) return p.speed > 7 ? 'fly_forward' : 'fly_hover';
  if (p.slamming && !p.grounded) return 'slam';
  if (!p.grounded) {
    if (p.verticalSpeed > 0.5 && p.airTime < 0.7) return 'jump';
    if (p.airTime > 0.12) return 'fall';
  }
  if (p.sinceLanded < 0.2 && p.landImpact > 9) return 'land';
  if (p.speed > RUN_SPEED) return 'run';
  if (p.speed > WALK_SPEED) return 'walk';
  return 'idle';
}

/** Per-state fade-in times (s). Snappier for action states. */
const FADE: Record<LocoState, number> = {
  idle: 0.2,
  walk: 0.15,
  run: 0.15,
  jump: 0.08,
  fall: 0.2,
  land: 0.05,
  fly_hover: 0.3,
  fly_forward: 0.25,
  dash: 0.04,
  slam: 0.08,
  slide: 0.08,
};

export class BlendState {
  readonly weights = new Float32Array(LOCO_STATES.length);
  current: LocoState = 'idle';
  /** Seconds in current state. */
  time = 0;

  constructor() {
    this.weights[0] = 1;
  }

  weight(s: LocoState): number {
    return this.weights[LOCO_STATES.indexOf(s)]!;
  }

  update(target: LocoState, dt: number): void {
    if (target !== this.current) {
      this.current = target;
      this.time = 0;
    } else {
      this.time += dt;
    }
    const ti = LOCO_STATES.indexOf(target);
    const w = this.weights;
    w[ti] = Math.min(1, w[ti]! + dt / FADE[target]);
    // Renormalize the rest so all weights sum to 1.
    let others = 0;
    for (let i = 0; i < w.length; i++) if (i !== ti) others += w[i]!;
    const remaining = 1 - w[ti]!;
    for (let i = 0; i < w.length; i++) {
      if (i === ti) continue;
      w[i] = others > 1e-6 ? (w[i]! / others) * remaining : 0;
      if (w[i]! < 1e-4) w[i] = 0;
    }
  }
}

/** Upper-body overlay with its own fade. */
export class OverlayState {
  current: Overlay = 'none';
  weight = 0;
  time = 0;

  update(target: Overlay, dt: number): void {
    if (target !== 'none' && target !== this.current) {
      this.current = target;
      this.time = 0;
    }
    this.time += dt;
    const goal = target === 'none' ? 0 : 1;
    const rate = goal > this.weight ? 12 : 5;
    this.weight += (goal - this.weight) * Math.min(1, rate * dt);
    if (this.weight < 0.01 && target === 'none') {
      this.weight = 0;
      this.current = 'none';
    }
  }
}

/**
 * Full-body action layer (punches, slides, leaps, hit reactions) on top of
 * locomotion. One action at a time; a new one replaces the old with a short
 * crossfade. Pure state: the character view turns it into mixer weights.
 */
export class ActionState {
  current: string | null = null;
  /** Seconds since the current action started. */
  time = 0;
  /** Seconds the action holds full weight before fading out. */
  duration = 0;
  fadeIn = 0.06;
  fadeOut = 0.15;
  weight = 0;
  /** Incremented on every play() so the view can restart the clip. */
  serial = 0;

  play(name: string, duration: number, fadeIn = 0.06, fadeOut = 0.15): void {
    this.current = name;
    this.time = 0;
    this.duration = duration;
    this.fadeIn = fadeIn;
    this.fadeOut = fadeOut;
    this.serial++;
  }

  stop(): void {
    if (this.current) this.duration = Math.min(this.duration, this.time);
  }

  update(dt: number): void {
    if (!this.current) {
      this.weight = 0;
      return;
    }
    this.time += dt;
    const fin = Math.min(1, this.time / Math.max(1e-3, this.fadeIn));
    const out = this.time <= this.duration ? 1 : Math.max(0, 1 - (this.time - this.duration) / Math.max(1e-3, this.fadeOut));
    this.weight = Math.min(fin, out);
    if (this.time > this.duration + this.fadeOut) {
      this.current = null;
      this.weight = 0;
    }
  }
}
