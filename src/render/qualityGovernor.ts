import type { QualityTier } from '../settings/settings';

/** Frame time relative to the goal: slower than this is a problem, faster than that is on target. */
const SLOW = 1.14;
const FAST = 1.05;
/** Seconds of frames averaged per decision. */
const WINDOW = 1;
/** Seconds on target before trying one step more; doubles each time the step was too much. */
const FIRST_RETRY = 8;
const MAX_RETRY = 240;
/** A new quality level compiles shaders, which is a visible hitch: be surer first. */
const TIER_RETRY = 30;
/** Steps down without any gain before concluding that the graphics aren't the problem. */
const USELESS_STEPS = 3;
/** Seconds to leave things alone after that. */
const REST = 120;

interface Rung {
  tier: QualityTier;
  scale: number;
}

/** Ultra is only for players who pick it. */
const LADDER: readonly (readonly [QualityTier, number])[] = [['low', 0.6], ['medium', 0.7], ['high', 0.7]];

function build(tier: QualityTier, auto: boolean): Rung[] {
  const out: Rung[] = [];
  const add = (t: QualityTier, from: number): void => {
    for (let s = Math.round(from * 10); s <= 10; s++) out.push({ tier: t, scale: s / 10 });
  };
  if (auto && tier !== 'ultra') for (const [t, from] of LADDER) add(t, from);
  else add(tier, 0.6);
  return out;
}

/**
 * Adjusts the graphics until frames meet the goal. All settings form one ladder from "low at 60%
 * resolution" to "high at full resolution"; it climbs down when frames are late and carefully up
 * again when they are on time. The display hides how much time is left, so going up is a guess:
 * each failed attempt doubles the wait, which stops visible see-sawing.
 */
export class QualityGovernor {
  tier: QualityTier = 'medium';
  scale = 1;
  private auto = false;
  private rungs: Rung[] = build('medium', false);
  private i = this.rungs.length - 1;
  private time = 0;
  private frames = 0;
  private stable = 0;
  private retry = FIRST_RETRY;
  private raised = false;
  private rest = 0;
  /** Where the current run of steps down began, to undo it if it gains nothing. */
  private from = -1;
  private fromMs = 0;
  private steps = 0;
  private jumped = false;

  /** Starts over at a level chosen by the player or the device check. */
  reset(tier: QualityTier = this.tier, auto = this.auto): void {
    this.auto = auto;
    this.rungs = build(tier, auto);
    this.i = this.rungs.findIndex((r) => r.tier === tier && r.scale === 1);
    this.time = this.frames = this.stable = this.rest = 0;
    this.retry = FIRST_RETRY;
    this.raised = false;
    this.endDescent();
    this.apply(this.i);
  }

  /** Feeds one frame (unclamped seconds). Returns true when `tier` or `scale` changed. */
  update(dt: number, goalFps: number): boolean {
    // Tab switches and loading hitches say nothing about the load.
    if (dt <= 0 || dt > 0.25) return false;
    this.time += dt;
    this.frames++;
    if (this.time < WINDOW) return false;
    const elapsed = this.time;
    const ms = (elapsed / this.frames) * 1000;
    const load = (ms * goalFps) / 1000;
    this.time = this.frames = 0;
    if (this.rest > 0) {
      this.rest -= elapsed;
      return false;
    }
    if (load > SLOW) return this.down(ms, load);
    this.endDescent();
    if (load > FAST) {
      this.stable = 0;
      return false;
    }
    this.stable += elapsed;
    const next = this.rungs[this.i + 1];
    if (!next || this.stable < (next.tier === this.tier ? this.retry : Math.max(this.retry, TIER_RETRY))) return false;
    this.stable = 0;
    this.raised = true;
    return this.apply(this.i + 1);
  }

  private down(ms: number, load: number): boolean {
    this.stable = 0;
    if (this.raised) this.retry = Math.min(MAX_RETRY, this.retry * 2);
    this.raised = false;
    if (this.from < 0) {
      this.from = this.i;
      this.fromMs = ms;
      this.steps = 0;
    } else if (ms < this.fromMs * 0.95) {
      // It helps: judge the next steps against this.
      this.from = this.i;
      this.fromMs = ms;
      this.steps = 0;
      this.jumped = false;
    }
    if (this.steps >= USELESS_STEPS || this.i === 0) {
      const lower = this.lowerTier();
      if (this.steps > 0 && !this.jumped && lower >= 0) {
        // Resolution is not it. A lower level also means fewer objects and shadows to submit.
        this.jumped = true;
        this.steps = USELESS_STEPS - 1;
        return this.apply(lower);
      }
      if (this.steps === 0) return false;
      // Not the graphics (Low Power Mode, a busy processor): don't make the game ugly for nothing.
      const back = this.from;
      this.endDescent();
      this.rest = REST;
      return this.apply(back);
    }
    this.steps++;
    return this.apply(this.i - (load > 1.6 && this.i > 1 ? 2 : 1));
  }

  /** Top rung of the next lower level, or -1. */
  private lowerTier(): number {
    for (let k = this.i - 1; k >= 0; k--) if (this.rungs[k]!.tier !== this.tier) return k;
    return -1;
  }

  private endDescent(): void {
    this.from = -1;
    this.steps = 0;
    this.jumped = false;
  }

  private apply(i: number): boolean {
    const r = this.rungs[i]!;
    const changed = r.tier !== this.tier || r.scale !== this.scale;
    this.i = i;
    this.tier = r.tier;
    this.scale = r.scale;
    return changed;
  }
}

/** The display's own refresh rate, from the fastest stretch of frames seen so far. */
export class RefreshRate {
  hz = 60;
  private start = 0;
  private n = 0;

  /** Call on every display refresh with its timestamp (ms). */
  tick(now: number): void {
    if (this.n === 0) this.start = now;
    if (this.n++ < 30) return;
    this.hz = Math.max(this.hz, Math.min(240, (30 * 1000) / Math.max(1, now - this.start)));
    this.n = 0;
  }
}

/** The frame rate to aim for: no higher than the display can show; without a goal, 60. */
export function targetFps(goal: number, hz: number): number {
  return goal > 0 ? Math.min(goal, Math.max(60, hz)) : 60;
}
