/**
 * Fixed-timestep clock with interpolation, time scaling and hit-stop.
 *
 * - Simulation runs at FIXED_DT (60 Hz) regardless of display rate.
 * - `timeScale` slows simulated time (slow-mo); effects stack by taking the minimum.
 * - Hit-stop freezes the simulation for a few real-time milliseconds while
 *   rendering, camera shake and UI keep running.
 */
export const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;
const MAX_STEPS = 5;

interface ScaleEffect {
  scale: number;
  remaining: number;
}

export class FixedStepClock {
  accumulator = 0;
  /** Interpolation factor between the previous and current fixed state. */
  alpha = 0;
  /** Effective scale applied this frame (eased). */
  timeScale = 1;
  /** Player-controlled global multiplier (sandbox slow-mo toggle). */
  baseScale = 1;
  hitStop = 0;
  simTime = 0;
  realTime = 0;
  frame = 0;
  private readonly effects: ScaleEffect[] = [];
  private readonly pool: ScaleEffect[] = [];

  /** Push a temporary time-scale (e.g. slow-mo on dash hit). Duration is real time. */
  pushTimeScale(scale: number, duration: number): void {
    const fx = this.pool.pop() ?? { scale: 1, remaining: 0 };
    fx.scale = Math.max(0.01, scale);
    fx.remaining = duration;
    this.effects.push(fx);
  }

  addHitStop(seconds: number): void {
    // Hit-stops don't stack additively; the longest wins (capped for feel).
    this.hitStop = Math.min(0.2, Math.max(this.hitStop, seconds));
  }

  get targetScale(): number {
    let s = this.baseScale;
    for (let i = 0; i < this.effects.length; i++) s = Math.min(s, this.effects[i]!.scale);
    return s;
  }

  /** Advances by a real-time delta and returns how many fixed steps to run. */
  advance(realDt: number): number {
    const dt = Math.min(Math.max(realDt, 0), MAX_FRAME_DT);
    this.realTime += dt;
    this.frame++;

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i]!;
      fx.remaining -= dt;
      if (fx.remaining <= 0) {
        this.effects.splice(i, 1);
        this.pool.push(fx);
      }
    }
    // Ease toward target: fast in (snappy slow-mo), slightly slower out.
    const target = this.targetScale;
    const rate = target < this.timeScale ? 30 : 8;
    this.timeScale += (target - this.timeScale) * Math.min(1, rate * dt);
    if (Math.abs(target - this.timeScale) < 0.001) this.timeScale = target;

    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt);
      return 0;
    }

    this.accumulator += dt * this.timeScale;
    let steps = Math.floor(this.accumulator / FIXED_DT);
    if (steps > MAX_STEPS) {
      steps = MAX_STEPS;
      this.accumulator = 0; // spiral-of-death guard: drop the backlog
    } else {
      this.accumulator -= steps * FIXED_DT;
    }
    this.simTime += steps * FIXED_DT;
    this.alpha = this.accumulator / FIXED_DT;
    return steps;
  }
}
