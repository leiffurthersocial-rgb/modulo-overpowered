import * as THREE from 'three/webgpu';
import { InputSource } from '../input/actions';
import { percentile, type TierConfig } from '../render/quality';
import type { Game } from './Game';

/**
 * On-device performance test. Real frame times only exist on real hardware, so this runs a
 * fixed tour on the player's device: a few heavy views, a combat stress, then the same view
 * with one expensive feature switched off at a time. The difference is what that feature costs.
 */
interface Step {
  id: string;
  label: string;
  /** [x, y, z, yaw, pitch] */
  view: readonly [number, number, number, number, number];
  tier?: Partial<TierConfig>;
  /** Hide the city, or draw it with a trivial material. */
  scene?: 'empty' | 'flat';
  combat?: boolean;
  frozen?: boolean;
}

const PLAZA = [0, 1.2, 40, 0, -0.05] as const;
/** The view every "without X" step is compared at. */
const HEAVY = [20, 8.2, 60, -2.4, -0.15] as const;

export const PERF_STEPS: readonly Step[] = [
  { id: 'plaza', label: 'Plaza', view: PLAZA },
  { id: 'roofs', label: 'Rooftops', view: [44, 19.5, -69, -2.5, -0.3] },
  { id: 'combat', label: 'Combat', view: [0, 1.2, 30, 0, -0.05], combat: true },
  { id: 'base', label: 'Freight yard', view: HEAVY },
  { id: 'half', label: 'half resolution', view: HEAVY, tier: { renderScale: 0.5 } },
  { id: 'shadows', label: 'no shadows', view: HEAVY, tier: { shadows: false, csm: false } },
  { id: 'post', label: 'no post effects', view: HEAVY, tier: { post: 'none', ao: 0, aa: 'none', bloom: false } },
  { id: 'flat', label: 'plain materials', view: HEAVY, scene: 'flat' },
  { id: 'empty', label: 'no city', view: HEAVY, scene: 'empty' },
  { id: 'frozen', label: 'no simulation', view: HEAVY, frozen: true },
  { id: 'big', label: '1.4x resolution', view: HEAVY, tier: { renderScale: 1.4 } },
  // Again: rules out a one-off hitch in the first run, and shows thermal throttling.
  { id: 'base2', label: 'Yard again', view: HEAVY },
];

/** Shader compiles and buffer resizes land in the settle time, not in the numbers. */
const SETTLE = 1.4;
const MEASURE = 2.2;

export interface PerfRow {
  id: string;
  label: string;
  avg: number;
  p95: number;
  worst: number;
  /** Main-thread time per frame; what's left of `avg` is GPU or waiting for the display. */
  js: number;
  draws: number;
  tris: number;
}

export function summarize(id: string, label: string, ms: number[], js: number[], draws: number, tris: number): PerfRow {
  const avg = (a: number[]): number => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  return { id, label, avg: avg(ms), p95: percentile(ms, 95), worst: Math.max(0, ...ms), js: avg(js), draws, tris };
}

/** One plain sentence on what limits this device, from the "without X" steps. */
export function verdict(rows: readonly PerfRow[]): string {
  const base = rows.filter((r) => r.id === 'base' || r.id === 'base2').sort((a, b) => a.avg - b.avg)[0];
  if (!base) return 'Not enough data.';
  const real = [...rows.filter((r) => ['plaza', 'roofs', 'combat'].includes(r.id)), base];
  const slowest = real.reduce((a, b) => (b.avg > a.avg ? b : a));
  const head = `Slowest view: ${slowest.label}, ${(1000 / slowest.avg).toFixed(0)} fps.`;
  if (base.avg < 17.5) return `${head} The yard holds the display's refresh rate, so the feature steps can't show a difference.`;
  if (base.js > base.avg * 0.8) return `${head} Limited by the processor (JavaScript), not the graphics chip.`;
  const cuts = rows
    .filter((r) => ['half', 'shadows', 'post', 'flat', 'empty', 'frozen'].includes(r.id))
    .map((r) => ({ label: r.label, saved: base.avg - r.avg }))
    .filter((c) => c.saved > 1)
    .sort((a, b) => b.saved - a.saved);
  if (cuts.length === 0) return `${head} No single feature stands out.`;
  return `${head} Biggest savings: ${cuts.slice(0, 3).map((c) => `${c.label} ${c.saved.toFixed(1)} ms`).join(', ')}.`;
}

export class PerfTest {
  running = false;
  private index = -1;
  private t = 0;
  private last = 0;
  private readonly ms: number[] = [];
  private readonly js: number[] = [];
  private rows: PerfRow[] = [];
  private pulse = 0;
  private restore: (() => void) | null = null;
  private readonly flat = new THREE.MeshLambertNodeMaterial({ color: '#9aa0a8' });
  onProgress?: (label: string, done: number, total: number) => void;
  onDone?: (report: string, summary: string) => void;

  constructor(private readonly game: Game) {}

  start(): void {
    if (this.running) return;
    const g = this.game;
    const tier = g.tier;
    const primary = g.loadout.primary.id;
    const infinite = g.sandbox.infiniteEnergy;
    const dynamic = g.settings.dynamicResolution;
    const invert = g.paused;
    g.resetLevel(true);
    g.paused = false;
    g.settings.dynamicResolution = false; // measured at full resolution, or the numbers would hide the problem
    this.restore = () => {
      for (const a of ['power1', 'power4', 'ultimate'] as const) g.input.setButton(a, InputSource.Script, false);
      g.settings.dynamicResolution = dynamic;
      g.loadout.setPrimary(primary, false);
      g.setInfiniteEnergy(infinite);
      g.scene.overrideMaterial = null;
      for (const m of g.cityMeshes) m.visible = true;
      g.setQuality(tier);
      g.resetLevel(true);
      g.paused = invert;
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

  private enter(i: number): void {
    const s = PERF_STEPS[i]!;
    const g = this.game;
    this.index = i;
    this.t = 0;
    this.ms.length = this.js.length = 0;
    g.paused = false;
    g.scene.overrideMaterial = s.scene === 'flat' ? this.flat : null;
    for (const m of g.cityMeshes) m.visible = s.scene !== 'empty';
    g.setQuality(g.tier, s.tier);
    if (s.combat) {
      g.loadout.setPrimary('fire', false);
      g.setInfiniteEnergy(true);
      g.spawnScenario('crowd');
    }
    this.hold(s);
    this.onProgress?.(s.label, i, PERF_STEPS.length);
  }

  private hold(s: Step): void {
    const g = this.game;
    const [x, y, z, yaw, pitch] = s.view;
    g.player.teleport(_at.set(x, y, z), yaw);
    g.cam.yaw = yaw;
    g.cam.pitch = pitch;
  }

  /** Called once per rendered frame. */
  update(): void {
    if (!this.running) return;
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;
    const s = PERF_STEPS[this.index]!;
    const g = this.game;
    this.t += Math.min(dt, 0.25);
    if (s.combat) {
      // Alternate press and release: fireballs, meteors and a supernova, over and over.
      this.pulse += dt;
      const down = this.pulse % 0.5 < 0.25;
      for (const a of ['power1', 'power4', 'ultimate'] as const) g.input.setButton(a, InputSource.Script, down);
    }
    if (s.frozen && this.t > 0.5) g.paused = true;
    if (this.t < SETTLE) return;
    this.ms.push(dt * 1000);
    this.js.push(g.lastFrameMs);
    if (this.t < SETTLE + MEASURE) return;
    this.rows.push(summarize(s.id, s.label, this.ms, this.js, g.drawCalls, g.triangles));
    if (s.combat) for (const a of ['power1', 'power4', 'ultimate'] as const) g.input.setButton(a, InputSource.Script, false);
    if (this.index + 1 < PERF_STEPS.length) return this.enter(this.index + 1);
    const summary = verdict(this.rows);
    const report = this.report(summary);
    this.running = false;
    this.restore?.();
    this.onDone?.(report, summary);
  }

  private report(summary: string): string {
    const g = this.game;
    const c = g.renderer.domElement;
    const lines = this.rows.map(
      (r) => `${r.label.padEnd(16)} ${(1000 / r.avg).toFixed(0).padStart(3)} fps  avg ${r.avg.toFixed(1)}  p95 ${r.p95.toFixed(1)}  worst ${r.worst.toFixed(0)}  js ${r.js.toFixed(1)}  draws ${r.draws}  tris ${Math.round(r.tris / 1000)}k`,
    );
    return [
      `Modulo performance test, ${g.tier} quality, ${g.backend}`,
      `screen ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}, canvas ${c.width}x${c.height} at the last step, cores ${navigator.hardwareConcurrency ?? '?'}`,
      navigator.userAgent,
      summary,
      ...lines,
    ].join('\n');
  }
}

const _at = new THREE.Vector3();
