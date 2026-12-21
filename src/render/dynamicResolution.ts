/** Frame budget (ms) the controller aims for: 60 fps with a little slack for timer jitter. */
const SLOW_MS = 19;
const FAST_MS = 17.4;
const STEP = 0.1;
const MIN_SCALE = 0.6;
/** Seconds of frames averaged per decision. */
const WINDOW = 1;
const FIRST_RETRY = 8;
const MAX_RETRY = 120;

/**
 * Lowers the render resolution when frames run over budget and carefully raises it again.
 * With vsync a frame never measures faster than the display, so going back up is a guess:
 * each failed attempt doubles the wait before the next, which stops visible see-sawing.
 */
export class DynamicResolution {
  scale = 1;
  private time = 0;
  private frames = 0;
  private stable = 0;
  private retry = FIRST_RETRY;
  private raised = false;

  /** Feeds one frame (unclamped seconds). Returns true when `scale` changed. */
  update(dt: number): boolean {
    // Tab switches and loading hitches say nothing about GPU load.
    if (dt <= 0 || dt > 0.25) return false;
    this.time += dt;
    this.frames++;
    if (this.time < WINDOW) return false;
    const ms = (this.time / this.frames) * 1000;
    const elapsed = this.time;
    this.time = 0;
    this.frames = 0;
    if (ms > SLOW_MS) {
      this.stable = 0;
      if (this.raised) this.retry = Math.min(MAX_RETRY, this.retry * 2);
      this.raised = false;
      return this.set(this.scale - STEP);
    }
    if (ms > FAST_MS) {
      this.stable = 0;
      return false;
    }
    this.stable += elapsed;
    if (this.stable < this.retry) return false;
    this.stable = 0;
    this.raised = this.set(this.scale + STEP);
    return this.raised;
  }

  /** Back to full resolution (quality change, or the option was turned off). */
  reset(): void {
    this.scale = 1;
    this.time = this.frames = this.stable = 0;
    this.retry = FIRST_RETRY;
    this.raised = false;
  }

  private set(next: number): boolean {
    const v = Math.min(1, Math.max(MIN_SCALE, Math.round(next * 10) / 10));
    if (v === this.scale) return false;
    this.scale = v;
    return true;
  }
}
