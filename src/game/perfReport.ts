import { QUALITY_TIERS, type QualityTier } from '../settings/settings';

/** Pure maths and wording of the performance test, separate from the runner so it can be unit tested. */
export interface PerfRow {
  id: string;
  label: string;
  group: 'tour' | 'tier' | 'feature';
  /** Why there are no numbers (error, crash, skipped). */
  failed?: string;
  /** Played live: frame rate, slow frames, and the share of frames that missed the display. */
  fps: number;
  p95: number;
  worst: number;
  missed: number;
  /** Main-thread time per frame: simulation and everything else, then submitting draw calls. */
  sim: number;
  submit: number;
  /** Time to draw one frame with the display cap out of the way, and its uncertainty. */
  cost: number;
  err: number;
  draws: number;
  tris: number;
}

export interface Estimate {
  ms: number;
  err: number;
}

export const mean = (a: readonly number[]): number => (a.length === 0 ? NaN : a.reduce((s, v) => s + v, 0) / a.length);

/**
 * Mean of the middle half, with its standard error. The mean averages out Safari's 1 ms clock
 * steps (a median can't), the trimming drops samples hit by a garbage collection.
 */
export function trimmedMean(values: readonly number[]): Estimate {
  if (values.length === 0) return { ms: NaN, err: NaN };
  const s = [...values].sort((a, b) => a - b);
  const cut = s.length >= 4 ? Math.floor(s.length / 4) : 0;
  const mid = s.slice(cut, s.length - cut);
  const m = mean(mid);
  if (mid.length < 2) return { ms: m, err: NaN };
  const sd = Math.sqrt(mid.reduce((a, v) => a + (v - m) ** 2, 0) / (mid.length - 1));
  return { ms: m, err: sd / Math.sqrt(mid.length) };
}

/** Display interval from idle frame gaps: ignores the odd dropped frame. */
export function displayInterval(gaps: readonly number[]): number {
  const s = [...gaps].sort((a, b) => a - b);
  const mid = s[Math.floor(s.length / 2)] ?? 1000 / 60;
  return mean(gaps.filter((g) => g > mid * 0.6 && g < mid * 1.4)) || mid;
}

/** What a frame takes: processor and graphics chip work in parallel, so the slower one counts. */
export function frameCost(r: PerfRow): number {
  return Math.max(r.sim + r.submit, Number.isFinite(r.cost) ? r.cost : 0);
}

const TARGET = 1000 / 60;
/** Share of the frame a level may use: the rest is for heat, bigger fights and the browser. */
const HEADROOM = 0.8;

/** Best level that holds 60 fps with headroom in every scene it was tested in. Null: not tested. */
export function recommend(rows: readonly PerfRow[]): QualityTier | null {
  let best: QualityTier | null = null;
  for (const q of QUALITY_TIERS) {
    const mine = rows.filter((r) => r.id.startsWith(`${q}:`));
    if (mine.length === 0 || mine.some((r) => r.failed)) break;
    if (best === null || mine.every((r) => frameCost(r) < TARGET * HEADROOM)) best = q;
    else break;
  }
  return best;
}

export interface Saving extends Estimate {
  label: string;
  id: string;
}

/**
 * What each feature costs. The baseline is measured several times between the features; each
 * feature is compared with the baselines around it, so a device warming up doesn't distort it.
 */
export function savings(rows: readonly PerfRow[]): Saving[] {
  const list = rows.filter((r) => r.group === 'feature' && !r.failed && Number.isFinite(r.cost));
  const isBase = (r: PerfRow): boolean => r.id.startsWith('base');
  const out: Saving[] = [];
  list.forEach((r, i) => {
    if (isBase(r)) return;
    let a = i - 1;
    while (a >= 0 && !isBase(list[a]!)) a--;
    let b = i + 1;
    while (b < list.length && !isBase(list[b]!)) b++;
    const before = list[a];
    const after = list[b];
    const ref = before ?? after;
    if (!ref) return;
    const k = before && after ? (i - a) / (b - a) : 0;
    const base = ref.cost + (before && after ? (after.cost - before.cost) * k : 0);
    out.push({ id: r.id, label: r.label, ms: base - r.cost, err: Math.hypot(r.err || 0, ref.err || 0) });
  });
  return out.sort((x, y) => y.ms - x.ms);
}

/** Bigger than the measurement noise and big enough to matter. */
export const isReal = (s: Saving): boolean => s.ms > Math.max(0.2, s.err * 2.5);

/** A few plain sentences: does it hold 60, which level fits, what costs the most. */
export function verdict(rows: readonly PerfRow[], interval: number): string {
  const out: string[] = [];
  const failed = rows.filter((r) => r.failed && !r.failed.startsWith('skipped'));
  if (failed.length > 0) out.push(`${failed.length} of ${rows.length} steps failed (${failed.map((r) => r.label).slice(0, 3).join(', ')}); the reason is in the report.`);
  if (interval > 25) out.push(`This screen only refreshes ${Math.round(1000 / interval)} times a second right now. On an iPad that usually means Low Power Mode is on.`);
  const tour = rows.filter((r) => r.group === 'tour' && !r.failed);
  if (tour.length > 0) {
    const slow = tour.reduce((a, b) => (b.fps < a.fps ? b : a));
    const heavy = tour.reduce((a, b) => (frameCost(b) > frameCost(a) ? b : a));
    out.push(`Slowest scene: ${slow.label}, ${slow.fps.toFixed(0)} fps.`);
    out.push(`Heaviest scene: ${heavy.label}, ${frameCost(heavy).toFixed(1)} ms of work per frame (60 fps allows ${TARGET.toFixed(1)}).`);
    if (heavy.sim + heavy.submit > (heavy.cost || 0) * 1.1) out.push('The processor is the limit there, not the graphics chip.');
  }
  const rec = recommend(rows);
  if (rec) {
    const fits = rows.filter((r) => r.id.startsWith(`${rec}:`)).every((r) => frameCost(r) < TARGET);
    out.push(fits ? `Best level for this device: ${rec}.` : `Even ${rec} is too heavy for 60 fps here.`);
  }
  const real = savings(rows).filter((s) => isReal(s));
  if (real.length > 0) out.push(`Most expensive: ${real.slice(0, 4).map((s) => `${s.label} saves ${s.ms.toFixed(1)} ms`).join(', ')}.`);
  const bases = rows.filter((r) => r.id.startsWith('base') && !r.failed && Number.isFinite(r.cost));
  const first = bases[0];
  const last = bases[bases.length - 1];
  if (first && last && last.cost > first.cost * 1.12) out.push(`The device slowed down by ${Math.round((last.cost / first.cost - 1) * 100)}% during the test, probably from heat.`);
  return out.join(' ') || 'Not enough data.';
}

const n = (v: number, d = 1): string => (Number.isFinite(v) ? v.toFixed(d) : '-');

export function rowLine(r: PerfRow): string {
  if (r.failed) return `${r.label.padEnd(22)} ${r.failed}`;
  const err = Number.isFinite(r.err) ? ` ±${r.err.toFixed(1)}` : '';
  const live = Number.isFinite(r.fps) ? `${n(r.fps, 0).padStart(3)} fps  p95 ${n(r.p95)}  worst ${n(r.worst, 0)}  missed ${n(r.missed * 100, 0)}%  ` : '';
  return `${r.label.padEnd(22)} ${live}draw ${n(r.cost)}${err} ms  js ${n(r.sim + r.submit)} (submit ${n(r.submit)})  calls ${r.draws}  tris ${Math.round(r.tris / 1000)}k`;
}
