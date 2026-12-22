import * as THREE from 'three/webgpu';
import { InputSource } from '../input/actions';
import { percentile, type TierConfig } from '../render/quality';
import { QUALITY_TIERS, type QualityTier } from '../settings/settings';
import type { Game } from './Game';
import { displayInterval, frameCost, isReal, mean, rowLine, savings, trimmedMean, verdict, type Estimate, type PerfRow } from './perfReport';

/**
 * On-device performance test. Real frame times only exist on real hardware, so this runs on the
 * player's device. Every step has two parts:
 *  - live: the game runs normally; gives fps, hitches and processor time.
 *  - burst: the game is held still and the same frame is drawn K and then 2K times back to back,
 *    each time until the graphics chip is done. The difference divided by K is the cost of one
 *    frame. The display cap, the browser's fixed delays and Safari's 1 ms clock all cancel out,
 *    and it works the same on WebGPU and WebGL.
 * Steps wait until shaders are compiled, measure until the number is stable, and are repeated
 * when the page was in the background. Progress is saved, so a browser crash costs one step.
 */
type View = readonly [x: number, y: number, z: number, yaw: number, pitch: number];

interface Step {
  id: string;
  label: string;
  group: PerfRow['group'];
  view: View;
  /** Quality level to run at (default: the player's current one). */
  quality?: QualityTier;
  /** Overrides on top of the quality level. */
  tier?: Partial<TierConfig>;
  /** Hide the city or the props, or draw everything with a trivial material. */
  scene?: 'nocity' | 'noprops' | 'flat';
  spawn?: string;
  /** Fire area powers the whole time. */
  combat?: boolean;
  /** Turn once around: covers every direction and catches hitches when things come into view. */
  spin?: boolean;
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
  feature('base', 'Freight yard'),
  feature('half', 'half resolution', { tier: { renderScale: 0.5 } }),
  feature('shadows', 'no shadows', { tier: { shadows: false, csm: false } }),
  feature('ao', 'no ambient occlusion', { tier: { ao: 0 } }),
  feature('base2', 'Freight yard again'),
  feature('bloom', 'no bloom', { tier: { bloom: false } }),
  feature('aa', 'no anti-aliasing', { tier: { aa: 'none' } }),
  feature('post', 'no post effects', { tier: { post: 'none', ao: 0, aa: 'none', bloom: false } }),
  feature('base3', 'Freight yard again'),
  feature('flat', 'plain materials', { scene: 'flat' }),
  feature('nocity', 'no city', { scene: 'nocity' }),
  feature('noprops', 'no props', { scene: 'noprops' }),
  feature('base4', 'Freight yard again'),
  // Heaviest last: if a level is too much for the device, everything else is already measured.
  ...QUALITY_TIERS.flatMap((q): Step[] => [
    { id: `${q}:view`, label: `${q}: freight yard`, group: 'tier', view: HEAVY, quality: q },
    { id: `${q}:combat`, label: `${q}: combat`, group: 'tier', view: FIGHT, quality: q, spawn: 'crowd', combat: true },
  ]),
];

/** A feature the current level doesn't use has nothing to switch off. */
export function isNoop(s: Step, c: TierConfig): boolean {
  if (s.group !== 'feature' || !s.tier || s.id === 'half') return false;
  return Object.entries(s.tier).every(([k, v]) => c[k as keyof TierConfig] === v);
}

/** Seconds on a typical device, for the progress text. */
export const PERF_SECONDS = 60;
const LIVE_TOUR = 2.5;
const LIVE_SHORT = 0.6;
/** Aim for this much work in the smaller burst (ms), so 1 ms clock steps don't matter. */
const BURST_MS = 24;
const MAX_BURST = 8;
/** Frames longer than this (ms) are timed directly. */
const SLOW_FRAME = 60;
/** A level this many times over the frame budget makes the next one pointless (and risky). */
const TOO_SLOW = 2.5;

/** The page was in the background: the numbers are worthless, repeat the step. */
class Interrupted extends Error {}
class Cancelled extends Error {}
/** The graphics device is gone; nothing can be drawn until the page reloads. */
class DeviceLost extends Error {}

const RELOADED = 'the page reloaded here (iPads do that when memory runs out)';
const PENDING_KEY = 'modulo.perf.pending';
const LAST_KEY = 'modulo.perf.last';
/** A saved run older than this belongs to an earlier visit. */
const PENDING_MS = 3 * 60_000;

interface Pending {
  at: number;
  quality: QualityTier;
  interval: number;
  rows: PerfRow[];
  current: string;
}

function read<T>(key: string): T | null {
  try {
    const s = localStorage.getItem(key);
    // JSON has no NaN: missing numbers come back as null.
    return s ? (JSON.parse(s, (_, v: unknown) => (v === null ? NaN : v)) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the test still runs, it just can't survive a crash.
  }
}

export interface PerfResult {
  report: string;
  summary: string;
}

export const lastPerfResult = (): PerfResult | null => read<PerfResult>(LAST_KEY);

/** A run that a crash or reload cut off a moment ago. */
export function pendingPerfRun(): boolean {
  const p = read<Pending>(PENDING_KEY);
  return !!p && Array.isArray(p.rows) && Date.now() - p.at < PENDING_MS;
}

interface Device {
  queue: { onSubmittedWorkDone(): Promise<unknown> };
  lost: Promise<{ message: string }>;
  adapterInfo?: { vendor?: string; architecture?: string };
  addEventListener(type: 'uncapturederror', fn: (e: { error: { message: string } }) => void): void;
  removeEventListener(type: 'uncapturederror', fn: (e: { error: { message: string } }) => void): void;
}

const BUTTONS = ['power1', 'power4', 'ultimate'] as const;

export class PerfTest {
  running = false;
  private cancelled = false;
  private interrupted = false;
  private lost = '';
  private gpuError = '';
  private burstError = '';
  private rows: PerfRow[] = [];
  private quality: QualityTier = 'medium';
  private interval = 1000 / 60;
  private hidden: THREE.Object3D[] = [];
  private device: Device | null = null;
  private pulse = 0;
  private wasCombat = false;
  private readonly flat = new THREE.MeshLambertNodeMaterial({ color: '#9aa0a8' });
  onProgress?: (label: string, done: number, total: number) => void;
  onDone?: (result: PerfResult) => void;

  constructor(private readonly game: Game) {}

  cancel(): void {
    this.cancelled = true;
  }

  /** Runs the whole test. Never rejects, and always puts the game back the way it was. */
  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.cancelled = this.interrupted = false;
    this.lost = this.gpuError = this.burstError = '';
    const g = this.game;
    const backend = g.renderer.backend as unknown as { device?: Device };
    this.device = backend.device ?? null;
    this.device?.lost.then(
      (i) => (this.lost ||= i.message || 'unknown reason'),
      () => undefined,
    );
    const onGpuError = (e: { error: { message: string } }): void => void (this.gpuError ||= e.error.message);
    this.device?.addEventListener('uncapturederror', onGpuError);
    const onHide = (): void => {
      if (document.hidden) this.interrupted = true;
    };
    document.addEventListener('visibilitychange', onHide);
    // The test needs no touch for a minute, and a locked screen would stop it.
// Not awaited: some browsers leave the request unanswered without a tap, and that must not stop the test.
    let release = (): void => undefined;
    try {
      const lock = (navigator as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
      lock?.request('screen').then(
        (w) => {
          release = () => void w.release().catch(() => undefined);
          if (!this.running) release();
        },
        () => undefined,
      );
    } catch {
      // No wake lock: the screen may dim, nothing else.
    }

    let restore: (() => void) | null = null;
    let result: PerfResult | null = null;
    try {
      this.onProgress?.('waiting for the game to finish loading', 0, PERF_STEPS.length);
      await this.loaded();
      const saved = {
        tier: g.tier,
        primary: g.loadout.primary.id,
        infinite: g.sandbox.infiniteEnergy,
        dynamic: g.settings.dynamicResolution,
        fpsGoal: g.settings.fpsGoal,
        paused: g.paused,
        capture: g.uiCapture,
      };
      restore = () => {
        g.held = false;
        this.buttons(false);
        this.show();
        g.settings.dynamicResolution = saved.dynamic;
        g.settings.fpsGoal = saved.fpsGoal;
        g.loadout.setPrimary(saved.primary, false);
        g.setInfiniteEnergy(saved.infinite);
        g.setQuality(saved.tier);
        g.resetLevel(true);
        g.paused = saved.paused;
        g.uiCapture = saved.capture;
      };
      g.settings.dynamicResolution = false; // measured at full resolution, or the numbers would hide the problem
      g.settings.fpsGoal = 0;
      g.uiCapture = true; // a stray key must not move the player or open a menu
      g.paused = false;
      g.resetLevel(true);
      this.resume(saved.tier);
      await this.measureDisplay();
      await this.runSteps();
      result = this.report();
    } catch (err) {
      // Whatever went wrong, hand over the numbers measured so far.
      if (!(err instanceof Cancelled)) result = this.report(err instanceof Error ? err.message : String(err));
    } finally {
      write(PENDING_KEY, null);
      document.removeEventListener('visibilitychange', onHide);
      this.device?.removeEventListener('uncapturederror', onGpuError);
      release();
      try {
        restore?.();
      } catch (err) {
        console.error(err);
      }
      g.held = false;
      this.running = false;
    }
    if (result) {
      write(LAST_KEY, result);
      this.onDone?.(result);
    }
  }

  /** Continues a run the browser cut off; the step it was in counts as failed. */
  private resume(tier: QualityTier): void {
    const p = pendingPerfRun() ? read<Pending>(PENDING_KEY) : null;
    this.quality = p?.quality ?? tier;
    this.rows = p?.rows ?? [];
    const s = p && PERF_STEPS.find((x) => x.id === p.current);
    if (s && !this.rows.some((r) => r.id === s.id)) this.rows.push(failedRow(s, RELOADED));
    if (this.rows.filter((r) => r.failed === RELOADED).length > 1) throw new Error('the browser keeps reloading the page during the test');
  }

  private async runSteps(): Promise<void> {
    const steps = PERF_STEPS.filter((s) => !isNoop(s, this.game.configFor(this.quality)));
    for (const [i, s] of steps.entries()) {
      if (this.rows.some((r) => r.id === s.id)) continue;
      const skip = this.skipReason(s);
      if (skip) {
        this.rows.push(failedRow(s, skip));
        continue;
      }
      this.onProgress?.(s.label, i, steps.length);
      write(PENDING_KEY, { at: Date.now(), quality: this.quality, interval: this.interval, rows: this.rows, current: s.id } satisfies Pending);
      this.rows.push(await this.runStep(s));
    }
  }

  /** Once a level is far too slow or fails, the levels above it can only be worse. */
  private skipReason(s: Step): string | null {
    if (s.group !== 'tier') return null;
    for (const r of this.rows) {
      if (r.group !== 'tier' || r.id.split(':')[0] === s.quality) continue;
      const lower = r.id.split(':')[0];
      if (r.failed) return `skipped, ${lower} already failed`;
      if (frameCost(r) > (1000 / 60) * TOO_SLOW) return `skipped, ${lower} is already far too slow`;
    }
    return null;
  }

  private async runStep(s: Step): Promise<PerfRow> {
    for (let attempt = 0; ; attempt++) {
      try {
        this.interrupted = false;
        return await this.measure(s);
      } catch (err) {
        if (err instanceof Cancelled || err instanceof DeviceLost) throw err;
        if (err instanceof Interrupted && attempt < 4) continue;
        return failedRow(s, err instanceof Error ? err.message.split('\n')[0]! : String(err));
      } finally {
        this.game.held = false;
        this.buttons(false);
      }
    }
  }

  private async measure(s: Step): Promise<PerfRow> {
    const g = this.game;
    this.enter(s);
    await this.settle();
    const live = await this.live(s, s.group === 'tour' ? LIVE_TOUR : LIVE_SHORT);
    let cost: Estimate;
    let { draws, tris } = live;
    if (s.combat) {
      // A fight changes all the time: sample it at several moments.
      const moments: number[] = [];
      for (let i = 0; i < 4; i++) {
        if (i > 0) await this.live(s, 0.4);
        moments.push((await this.burst(300)).ms);
        draws = Math.max(draws, g.drawCalls);
        tris = Math.max(tris, g.triangles);
      }
      cost = { ms: mean(moments), err: trimmedMean(moments).err };
    } else cost = await this.burst(1100);
    return { id: s.id, label: s.label, group: s.group, ...live, cost: cost.ms, err: cost.err, draws, tris };
  }

  private enter(s: Step): void {
    const g = this.game;
    g.held = false;
    g.paused = false;
    this.show();
    if (s.scene === 'flat') g.scene.overrideMaterial = this.flat;
    if (s.scene === 'nocity') this.hide(g.cityMeshes);
    if (s.scene === 'noprops') this.hide(g.propMeshes);
    g.setQuality(s.quality ?? this.quality, s.tier);
    // Leftovers of a fight would make this step look slower than it is.
    if (this.wasCombat) g.resetLevel(true);
    this.wasCombat = !!s.combat;
    this.pulse = 0;
    if (s.combat) {
      g.loadout.setPrimary('fire', false);
      g.setInfiniteEnergy(true);
    }
    const [x, y, z, yaw, pitch] = s.view;
    g.player.teleport(_at.set(x, y, z), yaw);
    g.cam.yaw = yaw;
    g.cam.pitch = pitch;
    if (s.spawn) g.spawnScenario(s.spawn);
  }

  // ---------------------------------------------------------------- waiting

  /** Next frame, as a timestamp. Throws when the run can't go on. */
  private async tick(): Promise<number> {
    const t = await new Promise<number>((r) => requestAnimationFrame(r));
    this.check();
    return t;
  }

  private check(): void {
    if (this.cancelled) throw new Cancelled();
    if (this.lost) throw new DeviceLost(`The browser took the graphics device away: ${this.lost}`);
    if (this.interrupted) throw new Interrupted('the page kept going to the background');
  }

  /** Until nothing new is compiled or uploaded for a while (at most `max` seconds). */
  private async quiet(still: number, min: number, max: number): Promise<void> {
    const mem = this.game.renderer.info.memory;
    const start = await this.tick();
    let changed = start;
    let seen = -1;
    let frames = 0;
    for (;;) {
      const now = await this.tick();
      frames++;
      const sum = mem.programs * 1e4 + mem.textures;
      if (sum !== seen) {
        seen = sum;
        changed = now;
      }
      const t = (now - start) / 1000;
      if (t > max || (t > min && frames > 8 && (now - changed) / 1000 > still)) return;
    }
  }

  /** The automatic quality check and texture streaming must be over, or they change the numbers. */
  private async loaded(): Promise<void> {
    const g = this.game;
    const start = performance.now();
    while (!(g.ready && g.benchDone && g.hdriReady) && performance.now() - start < 12_000) {
      this.interrupted = false;
      await this.tick();
    }
    this.interrupted = false;
    try {
      await this.quiet(1, 1, 8);
    } catch (err) {
      if (!(err instanceof Interrupted)) throw err;
    }
  }

  private settle(): Promise<void> {
    return this.quiet(0.3, 0.6, 6);
  }

  /** With the game held still the frame gap is the display's own: 60 Hz, 120 Hz, or 30 in Low Power Mode. */
  private async measureDisplay(): Promise<void> {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        this.interrupted = false;
        this.game.held = true;
        const gaps: number[] = [];
        let last = await this.tick();
        const start = last;
        while (gaps.length < 45 && last - start < 2500) {
          const t = await this.tick();
          gaps.push(t - last);
          last = t;
        }
        this.interval = displayInterval(gaps.slice(5));
        return;
      } catch (err) {
        if (!(err instanceof Interrupted)) throw err;
      } finally {
        this.game.held = false;
      }
    }
  }

  // ---------------------------------------------------------------- measuring

  private async live(s: Step, seconds: number): Promise<Omit<PerfRow, 'id' | 'label' | 'group' | 'cost' | 'err'>> {
    const g = this.game;
    g.held = false;
    // The first tick may still belong to a held frame.
    await this.tick();
    let last = await this.tick();
    const start = last;
    const gaps: number[] = [];
    const sim: number[] = [];
    const submit: number[] = [];
    let seen = g.framesDone;
    const errors = g.frameErrors;
    let draws = 0;
    let tris = 0;
    // At least a few frames, however slow the device is.
    while (last - start < seconds * 1000 || gaps.length < 4) {
      if (s.combat) {
        // Alternate press and release: fireballs, meteors and a supernova, over and over.
        this.buttons(this.pulse % 0.5 < 0.25);
      }
      if (s.spin) g.cam.yaw = s.view[3] + ((last - start) / (seconds * 1000)) * Math.PI * 2;
      const t = await this.tick();
      gaps.push(t - last);
      this.pulse += (t - last) / 1000;
      last = t;
      if (g.framesDone !== seen) {
        // Counters are only fresh when the last frame ran to its end.
        seen = g.framesDone;
        sim.push(g.lastFrameMs - g.lastRenderMs);
        submit.push(g.lastRenderMs);
        draws = Math.max(draws, g.drawCalls);
        tris = Math.max(tris, g.triangles);
      }
    }
    if (sim.length === 0 || g.frameErrors - errors > gaps.length / 2) throw new Error(`not drawn, every frame failed: ${g.frameError || 'unknown error'}`);
    return {
      fps: 1000 / mean(gaps),
      p95: percentile(gaps, 95),
      worst: Math.max(...gaps),
      missed: gaps.filter((x) => x > this.interval * 1.5).length / gaps.length,
      sim: mean(sim),
      submit: mean(submit),
      draws,
      tris,
    };
  }

  /** Cost of drawing the current frame once, see the top of the file. Stops as soon as it is precise. */
  private async burst(budget: number): Promise<Estimate> {
    if (this.burstError) return { ms: NaN, err: NaN };
    try {
      return await this.measureBurst(budget);
    } catch (err) {
      if (err instanceof Cancelled || err instanceof Interrupted || err instanceof DeviceLost) throw err;
      // This browser can't do it: carry on with live numbers only instead of failing every step.
      this.burstError = err instanceof Error ? err.message : String(err);
      return { ms: NaN, err: NaN };
    } finally {
      this.game.held = false;
    }
  }

  private async measureBurst(budget: number): Promise<Estimate> {
    const g = this.game;
    g.held = true;
    await this.idle();
    await this.draw(1); // caches and clock speed back up
    const single = await this.draw(1);
    const k = Math.max(1, Math.min(MAX_BURST, Math.round(BURST_MS / Math.max(0.5, single))));
    // On a slow device the fixed delays don't matter: timing single frames gives twice the samples.
    const direct = single > SLOW_FRAME;
    const slopes: number[] = [];
    const end = performance.now() + budget;
    let est: Estimate;
    for (;;) {
      if (direct) slopes.push(await this.draw(1));
      else {
        // Swap the order every time, so a drift doesn't favour one side.
        const swap = slopes.length % 2 === 1;
        const first = await this.draw(swap ? 2 * k : k);
        const second = await this.draw(swap ? k : 2 * k);
        slopes.push(Math.max(0, swap ? first - second : second - first) / k);
      }
      est = trimmedMean(slopes);
      if (slopes.length >= 6 && est.err < est.ms * 0.015) break;
      if (slopes.length >= 3 && performance.now() > end) break;
      // Give the browser a turn: it would call the page unresponsive otherwise.
      await this.tick();
    }
    g.held = false;
    return est;
  }

  /** Milliseconds to draw `count` frames, from an idle graphics chip until it is idle again. */
  private async draw(count: number): Promise<number> {
    const t0 = performance.now();
    for (let i = 0; i < count; i++) this.game.drawAgain();
    await this.idle();
    const ms = performance.now() - t0;
    this.check();
    return ms;
  }

  /** Resolves when the graphics chip has finished everything. */
  private async idle(): Promise<void> {
    if (this.device) {
      let timer = 0;
      const late = new Promise<never>((_, no) => (timer = window.setTimeout(() => no(new Error('the graphics chip did not answer for 8 seconds')), 8_000)));
      const lost = this.device.lost.then((i) => {
        throw new DeviceLost(`The browser took the graphics device away: ${i.message || 'unknown reason'}`);
      });
      try {
        await Promise.race([this.device.queue.onSubmittedWorkDone(), lost, late]);
      } finally {
        clearTimeout(timer);
      }
      return;
    }
    const gl = (this.game.renderer.backend as unknown as { gl?: WebGL2RenderingContext }).gl;
    if (!gl) return;
    if (gl.isContextLost()) throw new DeviceLost('The browser took the graphics context away.');
    // Reading a pixel back is the only call every browser really waits for (gl.finish isn't).
    const bound = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, _pixel);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bound);
  }

  // ---------------------------------------------------------------- scene changes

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

  private report(stopped = ''): PerfResult {
    const g = this.game;
    const c = g.renderer.domElement;
    const info = this.device?.adapterInfo;
    const summary = (this.lost ? 'The test stopped early because the browser took the graphics device away. Reload the page to keep playing. ' : stopped ? 'The test stopped early. ' : '') + verdict(this.rows, this.interval);
    const group = (k: PerfRow['group']): string[] => this.rows.filter((r) => r.group === k).map(rowLine);
    const saved = savings(this.rows).map((s) => `${s.label.padEnd(22)} ${s.ms >= 0 ? 'saves' : 'costs'} ${Math.abs(s.ms).toFixed(1)} ms ±${s.err.toFixed(1)}${isReal(s) ? '' : '  (too small to tell)'}`);
    const report = [
      `Modulo performance test 3, ${this.quality} quality, ${g.backend}${info?.vendor ? `, ${info.vendor} ${info.architecture ?? ''}` : ''}`,
      `screen ${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio} ${Math.round(1000 / this.interval)} Hz, canvas ${c.width}x${c.height} at the last step, cores ${navigator.hardwareConcurrency ?? '?'}`,
      navigator.userAgent,
      summary,
      ...(stopped ? ['', `STOPPED: ${stopped}`] : []),
      ...(g.frameError ? ['', `ERROR in ${g.frameErrors} frames: ${g.frameError}`] : []),
      ...(this.burstError ? ['', `Drawing cost not available: ${this.burstError}`] : []),
      ...(this.gpuError ? ['', `GPU ERROR: ${this.gpuError.slice(0, 600)}`] : []),
      '',
      '"draw" is the time one frame needs without the display cap.',
      '',
      `Scenes at ${this.quality}`,
      ...group('tour'),
      '',
      `What each feature costs (${this.quality}, freight yard)`,
      ...saved,
      '',
      'Raw feature steps',
      ...group('feature'),
      '',
      'Every quality level',
      ...group('tier'),
    ].join('\n');
    return { report, summary };
  }
}

function failedRow(s: Step, failed: string): PerfRow {
  return { id: s.id, label: s.label, group: s.group, failed, fps: NaN, p95: NaN, worst: NaN, missed: NaN, sim: NaN, submit: NaN, cost: NaN, err: NaN, draws: 0, tris: 0 };
}

const _pixel = new Uint8Array(4);
const _at = new THREE.Vector3();
