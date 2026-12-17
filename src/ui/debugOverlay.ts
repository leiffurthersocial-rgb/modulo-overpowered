import type { Game } from '../game/Game';
import { saveSettings } from '../settings/settings';

/** FPS, frame-time graph, draw calls, physics bodies, power state, backend. Toggled from Pause → Debug (or ?debug). */
export class DebugOverlay {
  private readonly el: HTMLElement;
  private readonly text: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private timer = 0;
  visible = false;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'debug';
    this.el.style.display = 'none';
    this.text = document.createElement('div');
    this.canvas = document.createElement('canvas');
    this.canvas.width = 420;
    this.canvas.height = 96;
    this.ctx = this.canvas.getContext('2d');
    this.el.append(this.text, this.canvas);
    parent.appendChild(this.el);
  }

  toggle(): void {
    this.setVisible(!this.visible);
    this.game.settings.debugOverlay = this.visible;
    saveSettings(this.game.settings);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.el.style.display = v ? '' : 'none';
    // Lets the FPS counter step aside instead of covering the overlay's corner.
    document.documentElement.classList.toggle('debug-on', v);
    this.timer = 0;
  }

  update(dt: number): void {
    if (!this.visible) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const g = this.game;
    const s = g.stats;
    const samples = s.samples;
    let worst = 0;
    for (let i = 0; i < samples.length; i++) worst = Math.max(worst, samples[i]!);
    const active = g.runtime.instances
      .filter((i) => !i.ended)
      .map((i) => `${i.def.name}${i.phase === 'charging' ? ` ${Math.round(i.charge * 100)}%` : ` (${i.phase})`}`)
      .join(', ');
    const p = g.player;
    const row = (k: string, v: string) => `<div class="row"><span>${k}</span><span>${v}</span></div>`;
    this.text.innerHTML =
      row('FPS', s.fps.toFixed(0)) +
      row('Frame (worst 4 s)', `${worst.toFixed(1)} ms`) +
      row('Draw calls', String(g.drawCalls)) +
      row('Triangles', (g.triangles / 1000).toFixed(0) + 'k') +
      row('Backend', g.backend === 'webgpu' ? 'WebGPU' : 'WebGL2') +
      row('Quality', g.tier + (g.autoTier ? ' (auto)' : '')) +
      row('Bodies', String(g.physics.world.bodies.len())) +
      row('Particles', String(g.vfx.particleCount)) +
      row('Time scale', g.clock.timeScale.toFixed(2)) +
      row('Mode', `${p.mode}${p.grounded ? ' / grounded' : ''}`) +
      row('Speed', `${p.velocity.length().toFixed(1)} m/s`) +
      row('Powers', active || 'none');
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, h - (16.7 / 50) * h, w, 1);
    ctx.fillRect(0, h - (33.3 / 50) * h, w, 1);
    const n = samples.length;
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const v = samples[(s.index + i) % n]!;
      ctx.fillStyle = v > 33.4 ? '#ff4d5e' : v > 17.5 ? '#ffb800' : '#34e0ff';
      const bh = Math.min(h, (v / 50) * h);
      ctx.fillRect(i * bw, h - bh, Math.max(1, bw - 0.5), bh);
    }
  }
}

/** Small corner FPS readout, refreshed at ~4 Hz (text only written when it changes). */
export class FpsCounter {
  private readonly el: HTMLElement;
  private timer = 0;
  private last = -1;
  visible = false;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'fps-counter';
    this.el.style.display = 'none';
    parent.appendChild(this.el);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.el.style.display = v ? '' : 'none';
    this.last = -1;
    this.timer = 0;
  }

  update(dt: number): void {
    if (!this.visible) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.25;
    const fps = Math.round(this.game.stats.fps);
    if (fps !== this.last) {
      this.last = fps;
      this.el.textContent = `${fps} FPS`;
    }
  }
}
