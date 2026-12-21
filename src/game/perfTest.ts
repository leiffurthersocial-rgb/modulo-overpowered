import * as THREE from 'three/webgpu';
import { InputSource } from '../input/actions';
import { percentile, type TierConfig } from '../render/quality';
import { QUALITY_TIERS, type QualityTier } from '../settings/settings';
import type { Game } from './Game';

/**
 * On-device performance test. Real frame times only exist on real hardware, so this runs on
 * the player's device:
 *  1. a tour of heavy views and stress scenes at the current quality,
 *  2. the same two scenes at every quality level,
 *  3. one view with a single feature switched off at a time (the difference is its cost).
 *
 * The display caps the frame rate, so "60 fps" alone hides how close to the limit a device
 * runs. On WebGPU each step also measures how long the GPU works on a frame.
 */
type View = readonly [x: number, y: number, z: number, yaw: number, pitch: number];

interface Step {
  id: string;
  label: string;
  group: 'tour' | 'tier' | 'feature';
  view: View;
  /** Quality level to run at (default: the player's current one). */
  quality?: QualityTier;
  /** Overrides on top of the quality level. */
  tier?: Partial<TierConfig>;
  /** Hide the city or the props, or draw everything with a trivial material. */
  scene?: 'nocity' | 'noprops' | 'flat';
  /** Scenario to spawn. */
  spawn?: string;
  /** Fire area powers the whole time. */
  combat?: boolean;
  /** Turn once around: covers every direction and catches hitches when things come into view. */
  spin?: boolean;
  frozen?: boolean;
}

const PLAZA: View = [0, 1.2, 40, 0, -0.05];
const FIGHT: View = [0, 1.2, 30, 0, -0.05];
/** The view every "without X" step is compared at. */
const HEAVY: View = [20, 8.2, 60, -2.4, -0.15];

const feature = (id: string, label: string, rest: Partial<Step> = {}): Step => ({ id, label, group: 'feature', view: HEAVY, ...rest });

export const PERF_STEPS: readonly Step[] = [
  { id: 'plaza', label: 'Plaza, full turn', group: 'tour', view: PLAZA, spin: true },
  { id: 'roofs', label: 'Rooftops, full turn', group: 'tour', view: [44, 19.5, -69, -2.5, -0.3], spin: true },
  { id: 'combat', label: 'Combat', group: 'tour', view: FIGHT, spawn: 'crowd', combat: true },
  { id: 'debris', label: 'Many objects', group: 'tour', view: FIGHT, spawn: 'crate_tower', combat: true },
  ...QUALITY_TIERS.flatMap((q): Step[] => [
    { id: `${q}:view`, label: `${q}: freight yard`, group: 'tier', view: HEAVY, quality: q },
    { id: `${q}:combat`, label: `${q}: combat`, group: 'tier', view: FIGHT, quality: q, spawn: 'crowd', combat: true },
  ]),
  feature('base', 'Freight yard'),
  feature('half', 'half resolution', { tier: { renderScale: 0.5 } }),
  feature('big', '1.4x resolution', { tier: { renderScale: 1.4 } }),
  feature('shadows', 'no shadows', { tier: { shadows: false, csm: false } }),
  feature('ao', 'no ambient occlusion', { tier: { ao: 0 } }),
  feature('bloom', 'no bloom', { tier: { bloom: false } }),
  feature('aa', 'no anti-aliasing', { tier: { aa: 'none' } }),
  feature('post', 'no post effects', { tier: { post: 'none', ao: 0, aa: 'none', bloom: false } }),
  feature('flat', 'plain materials', { scene: 'flat' }),
  feature('nocity', 'no city', { scene: 'nocity' }),
  feature('noprops', 'no props', { scene: 'noprops' }),
  feature('frozen', 'no simulation', { frozen: true }),
  // Again: rules out a one-off hitch in the first run, and shows thermal throttling.
  feature('base2', 'Freight yard again'),
];

/** Shader compiles and buffer resizes land in the settle time, not in the numbers. */
const SETTLE = 1.3;
/** A new quality level compiles more. */
const SETTLE_TIER = 2.4;
const MEASURE = 2;
export const PERF_SECONDS = PERF_STEPS.reduce((s, x) => s + MEASURE + (x.group === 'tier' ? SETTLE_TIER : SETTLE), 0);

export interface PerfRow {
  id: string;
  label: string;
  /** Frames the game finished while measuring; 0 means the picture was frozen. */
  frames: number;
  avg: number;
  p95: number;
  worst: number;
  /** Main-thread time per frame, and the part of it spent submitting draw calls. */
  js: number;
  submit: number;
  /** GPU time per frame (WebGPU only, NaN elsewhere). */
  gpu: number;
  draws: number;
  tris: number;
}

const mean = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0) / a.length;

/** What a frame costs regardless of the display cap: the busier of processor and graphics chip. */
export function busy(r: PerfRow): number {
  if (Number.isFinite(r.gpu)) return Math.max(r.js, r.gpu);
  return r.avg < 17.5 ? r.js : r.avg;
}

/** Best quality level that leaves headroom in both of its scenes, or null if none was measured. */
export function recommend(rows: readonly PerfRow[]): QualityTier | null {
  let best: QualityTier | null = null;
  for (const q of QUALITY_TIERS) {
    const mine = rows.filter((r) => r.id.startsWith(`${q}:`) && r.frames > 0);
    if (mine.length === 0) continue;
    if (best === null || mine.every((r) => r.avg < 17.6 && r.p95 < 20 && busy(r) < 13)) best = q;
    else break;
  }
  return best;
}

/** A few plain sentences: does it hold 60, which level fits, what costs the most. */
export function verdict(rows: readonly PerfRow[]): string {
  const frozen = rows.filter((r) => r.frames === 0);
  if (frozen.length > 0) return `The game stopped drawing in ${frozen.length} of ${rows.length} steps, so those numbers are left out. The error is in the report.`;
  const out: string[] = [];
  const tour = rows.filter((r) => ['plaza', 'roofs', 'combat', 'debris'].includes(r.id));
  if (tour.length > 0) {
    const slow = tour.reduce((a, b) => (b.avg > a.avg ? b : a));
    out.push(`Slowest scene: ${slow.label}, ${(1000 / slow.avg).toFixed(0)} fps.`);
  }
  const rec = recommend(rows);
  if (rec) out.push(`Best level for this device: ${rec}.`);
  const base = rows.filter((r) => r.id === 'base' || r.id === 'base2').sort((a, b) => busy(a) - busy(b))[0];
  if (!base) return out.join(' ') || 'Not enough data.';
  const hasGpu = Number.isFinite(base.gpu);
  if (!hasGpu && base.avg < 17.5) {
    out.push('GPU time is not available here and the yard holds the display rate, so feature costs are hidden.');
    return out.join(' ');
  }
  if (hasGpu ? base.js > base.gpu * 1.2 : base.js > base.avg * 0.8) out.push('The processor is the busier side, not the graphics chip.');
  const cost = (r: PerfRow): number => (hasGpu ? r.gpu : r.avg);
  const cuts = rows
    .filter((r) => ['shadows', 'ao', 'bloom', 'aa', 'post', 'flat', 'nocity', 'noprops', 'half'].includes(r.id))
    .map((r) => ({ label: r.label, saved: cost(base) - cost(r) }))
    .filter((c) => c.saved > 0.5)
    .sort((a, b) => b.saved - a.saved);
  if (cuts.length > 0) out.push(`Biggest savings: ${cuts.slice(0, 4).map((c) => `${c.label} ${c.saved.toFixed(1)} ms`).join(', ')}.`);
  return out.join(' ');
}

interface GpuQueue {
  onSubmittedWorkDone(): Promise<unknown>;
}

const BUTTONS = ['power1', 'power4', 'ultimate'] as const;

export class PerfTest {
  running = false;
  private index = -1;
  private t = 0;
  private last = 0;
  private readonly ms: number[] = [];
  private readonly js: number[] = [];
  private readonly submit: number[] = [];
  private gpu: number[] = [];
  private gpuPending = false;
  private draws = 0;
  private tris = 0;
  private seenFrames = 0;
  private startFrames = 0;
  private rows: PerfRow[] = [];
  private pulse = 0;
  private quality: QualityTier = 'medium';
  private queue: GpuQueue | null = null;
  private hidden: THREE.Object3D[] = [];
  private restore: (() => void) | null = null;
  private readonly flat = new THREE.MeshLambertNodeMaterial({ color: '#9aa0a8' });
  onProgress?: (label: string, done: number, total: number) => void;
  onDone?: (report: string, summary: string) => void;

  constructor(private readonly game: Game) {}

  start(): void {
    if (this.running) return;
    const g = this.game;
    const tier = (this.quality = g.tier);
    const primary = g.loadout.primary.id;
    const infinite = g.sandbox.infiniteEnergy;
    const dynamic = g.settings.dynamicResolution;
    const paused = g.paused;
    g.resetLevel(true);
    g.settings.dynamicResolution = false; // measured at full resolution, or the numbers would hide the problem
    this.queue = (g.renderer.backend as unknown as { device?: { queue?: GpuQueue } }).device?.queue ?? null;
    this.restore = () => {
      this.buttons(false);
      this.show();
      g.settings.dynamicResolution = dynamic;
      g.loadout.setPrimary(primary, false);
      g.setInfiniteEnergy(infinite);
      g.setQuality(tier);
      g.resetLevel(true);
      g.paused = paused;
    };
    this.rows = [];
    this.running = true;
    this.last = performance.now();
    this.enter(0);
  }

  cancel(): void {
    if (!this.running) return;
    this.running = false;
    this.restore?.();
  }

  private buttons(down: boolean): void {
    for (const a of BUTTONS) this.game.input.setButton(a, InputSource.Script, down);
  }

  /** Undoes the scene changes of the last step. */
  private show(): void {
    this.game.scene.overrideMaterial = null;
    for (const o of this.hidden) o.visible = true;
    this.hidden = [];
  }

  private hide(objects: readonly THREE.Object3D[]): void {
    for (const o of objects) {
      if (!o.visible) continue;
      o.visible = false;
      this.hidden.push(o);
    }
  }

  private enter(i: number): void {
    const s = PERF_STEPS[i]!;
    const prev = PERF_STEPS[i - 1];
    const g = this.game;
    this.index = i;
    this.t = 0;
    this.draws = this.tris = 0;
    this.ms.length = this.js.length = this.submit.length = 0;
    // A fresh array: GPU answers still on their way belong to the previous step.
    this.gpu = [];
    g.paused = false;
    this.show();
    if (s.scene === 'flat') g.scene.overrideMaterial = this.flat;
    if (s.scene === 'nocity') this.hide(g.cityMeshes);
    if (s.scene === 'noprops') this.hide(g.propMeshes);
    g.setQuality(s.quality ?? this.quality, s.tier);
    // Leftovers of a fight would make the next step look slower than it is.
    if (prev?.combat) g.resetLevel(true);
    if (s.combat) {
      g.loadout.setPrimary('fire', false);
      g.setInfiniteEnergy(true);
    }
    const [x, y, z, yaw, pitch] = s.view;
    g.player.teleport(_at.set(x, y, z), yaw);
    g.cam.yaw = yaw;
    g.cam.pitch = pitch;
    if (s.spawn) g.spawnScenario(s.spawn);
    this.onProgress?.(s.label, i, PERF_STEPS.length);
  }

  /** Called at the start of every frame, after the previous one was submitted. */
  update(): void {
    if (!this.running) return;
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    const s = PERF_STEPS[this.index]!;
    const g = this.game;
    const settle = s.group === 'tier' ? SETTLE_TIER : SETTLE;
    this.t += Math.min(dt, 0.25);
    if (s.combat) {
      // Alternate press and release: fireballs, meteors and a supernova, over and over.
      this.pulse += dt;
      this.buttons(this.pulse % 0.5 < 0.25);
    }
    if (s.spin) g.cam.yaw = s.view[3] + Math.max(0, (this.t - settle) / MEASURE) * Math.PI * 2;
    if (s.frozen && this.t > 0.5) g.paused = true;
    if (this.t < settle) {
      this.seenFrames = this.startFrames = g.framesDone;
      return;
    }
    if (g.framesDone !== this.seenFrames) {
      // Counters are only fresh when the last frame ran to its end.
      this.seenFrames = g.framesDone;
      this.js.push(g.lastFrameMs);
      this.submit.push(g.lastRenderMs);
      this.draws = Math.max(this.draws, g.drawCalls);
      this.tris = Math.max(this.tris, g.triangles);
    }
    this.ms.push(dt * 1000);
    this.probeGpu();
    if (this.t < settle + MEASURE) return;
    this.finish(s);
    if (s.combat) this.buttons(false);
    if (this.index + 1 < PERF_STEPS.length) return this.enter(this.index + 1);
    const summary = verdict(this.rows);
    const report = this.report(summary);
    this.running = false;
    this.restore?.();
    this.onDone?.(report, summary);
  }

  /**
   * GPU time: how long the queue needs to drain right after a frame was submitted. The probe is
   * placed in a microtask after this frame's own work, one at a time so probes don't overlap.
   */
  private probeGpu(): void {
    const q = this.queue;
    if (!q || this.gpuPending) return;
    this.gpuPending = true;
    const sink = this.gpu;
    this.game.afterRender = () => {
      const t0 = performance.now();
      q.onSubmittedWorkDone().then(
        () => {
          sink.push(performance.now() - t0);
          this.gpuPending = false;
        },
        () => (this.queue = null),
      );
    };
  }

  private finish(s: Step): void {
    this.rows.push({
      id: s.id,
      label: s.label,
      frames: this.game.framesDone - this.startFrames,
      avg: mean(this.ms),
      p95: percentile(this.ms, 95),
      worst: Math.max(0, ...this.ms),
      js: mean(this.js),
      submit: mean(this.submit),
      // With frames queued up the probe waits for older ones too; the frame time is the honest limit then.
      gpu: this.gpu.length > 0 ? Math.min(percentile(this.gpu, 50), mean(this.ms)) : NaN,
      draws: this.draws,
      tris: this.tris,
    });
  }

  private report(summary: string): string {
    const g = this.game;
    const c = g.renderer.domElement;
    const info = (g.renderer.backend as unknown as { device?: { adapterInfo?: { vendor?: string; architecture?: string } } }).device?.adapterInfo;
    const n = (v: number, d = 1): string => (Number.isFinite(v) ? v.toFixed(d) : '-');
    const line = (r: PerfRow): string =>
      r.frames === 0
        ? `${r.label.padEnd(22)} NOT DRAWN (the game threw an error every frame)`
        : `${r.label.padEnd(22)} ${n(1000 / r.avg, 0).padStart(3)} fps  avg ${n(r.avg)}  p95 ${n(r.p95)}  worst ${n(r.worst, 0)}  gpu ${n(r.gpu)}  js ${n(r.js)} (draw ${n(r.submit)})  calls ${r.draws}  tris ${Math.round(r.tris / 1000)}k`;
    const rows = (group: Step['group']): string[] => this.rows.filter((r) => PERF_STEPS.find((s) => s.id === r.id)?.group === group).map(line);
    return [
      `Modulo performance test 2, ${this.quality} quality, ${g.backend}${info?.vendor ? `, ${info.vendor} ${info.architecture ?? ''}` : ''}`,
      `screen ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}, canvas ${c.width}x${c.height}, cores ${navigator.hardwareConcurrency ?? '?'}`,
      navigator.userAgent,
      summary,
      ...(g.frameError ? ['', `ERROR in ${g.frameErrors} frames: ${g.frameError}`] : []),
      '',
      `Scenes at ${this.quality}`,
      ...rows('tour'),
      '',
      'Every quality level',
      ...rows('tier'),
      '',
      `What each feature costs (${this.quality}, freight yard)`,
      ...rows('feature'),
    ].join('\n');
  }
}

const _at = new THREE.Vector3();
