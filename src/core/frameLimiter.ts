/**
 * Skips display refreshes to hold a frame rate limit. Frames are due on a fixed schedule, so
 * a limit that doesn't divide the refresh rate still averages out right.
 */
export class FrameLimiter {
  private due = 0;

  /** True when a frame should run at `now` (ms). `limit` 0 = every refresh. */
  ready(now: number, limit: number): boolean {
    if (limit <= 0) return true;
    // Refresh timestamps jitter (Safari rounds them to whole ms): slightly early counts as due.
    if (now < this.due - EARLY_MS) return false;
    const step = 1000 / limit;
    // After a hitch, start a new schedule instead of rushing to catch up.
    this.due = now - this.due > step ? now + step : this.due + step;
    return true;
  }
}

const EARLY_MS = 3;
