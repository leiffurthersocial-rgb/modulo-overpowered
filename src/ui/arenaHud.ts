import { html, render, nothing } from 'lit-html';
import * as THREE from 'three/webgpu';
import type { Game } from '../game/Game';
import type { ArenaStatus } from '../game/arena';

const BEST_KEY = 'mo.arenaBest';
const MAX_BARS = 12;
/** Seconds a health bar stays up after the enemy was last hurt. */
const BAR_SHOW = 2.5;
const _v = new THREE.Vector3();

function loadBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function saveBest(v: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* storage unavailable: best score stays in memory */
  }
}

/**
 * Arena overlay: a compact wave/score banner at the top and an end-of-run card.
 * Re-renders only when the arena emits a change (phase, wave, kill, whole seconds).
 */
export class ArenaHud {
  private readonly root: HTMLElement;
  private readonly barsEl: HTMLElement;
  private readonly bars: { el: HTMLElement; fill: HTMLElement }[] = [];
  /** Per enemy: last seen hp and seconds since it changed (bars show only after a hit). */
  private readonly seen = new Map<number, { hp: number; t: number }>();
  private best = loadBest();

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly onExit: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'arena-hud';
    parent.appendChild(this.root);
    this.barsEl = document.createElement('div');
    this.barsEl.className = 'enemy-bars';
    parent.appendChild(this.barsEl);
    for (let i = 0; i < MAX_BARS; i++) {
      const el = document.createElement('div');
      el.className = 'enemy-bar';
      const fill = document.createElement('div');
      el.appendChild(fill);
      el.style.display = 'none';
      this.barsEl.appendChild(el);
      this.bars.push({ el, fill });
    }
    game.events.on('arena', (s) => this.draw(s));
  }

  /** Per frame: small health bars over enemies that were hurt in the last few seconds. */
  update(dt: number): void {
    const g = this.game;
    const es = g.world.enemy;
    let used = 0;
    if (g.arena.active) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < es.size && used < MAX_BARS; i++) {
        const e = es.entities[i]!;
        const en = es.data[i]!;
        const d = g.world.dummy.get(e);
        const t = g.world.transform.get(e);
        if (!d || !t || en.dead) {
          this.seen.delete(e);
          continue;
        }
        let s = this.seen.get(e);
        if (!s) this.seen.set(e, (s = { hp: d.hp, t: BAR_SHOW }));
        if (d.hp < s.hp) s.t = 0;
        else s.t += dt;
        s.hp = d.hp;
        if (s.t >= BAR_SHOW) continue;
        _v.set(t.pos.x, t.pos.y + (en.def.hp > 150 ? 2 : 1.4), t.pos.z).project(g.camera);
        if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
        const b = this.bars[used++]!;
        b.el.style.display = '';
        b.el.style.transform = `translate(${((_v.x + 1) / 2) * w}px, ${((1 - _v.y) / 2) * h}px)`;
        b.el.style.opacity = String(Math.min(1, (BAR_SHOW - s.t) * 2));
        b.fill.style.width = `${Math.max(0, (d.hp / d.maxHp) * 100)}%`;
      }
    } else if (this.seen.size) this.seen.clear();
    for (let i = used; i < MAX_BARS; i++) {
      const b = this.bars[i]!;
      if (b.el.style.display !== 'none') b.el.style.display = 'none';
    }
  }

  private draw(s: ArenaStatus): void {
    if (s.phase === 'over' && document.pointerLockElement) document.exitPointerLock();
    if (s.phase === 'over' && s.score > this.best) {
      this.best = s.score;
      saveBest(s.score);
    }
    if (s.phase === 'off') {
      render(nothing, this.root);
      return;
    }
    const banner =
      s.phase === 'countdown'
        ? html`<div class="arena-big">${Math.ceil(s.timer)}</div><div class="arena-sub">Get ready</div>`
        : s.phase === 'intermission'
          ? html`<div class="arena-title">Wave ${s.wave} cleared</div><div class="arena-sub">Next wave in ${Math.ceil(s.timer)}</div>`
          : html`<div class="arena-row">
              <div class="arena-stat"><span>Wave</span><b>${s.wave}</b></div>
              <div class="arena-stat"><span>Enemies</span><b>${s.remaining}</b></div>
              <div class="arena-stat"><span>Score</span><b>${s.score}</b></div>
            </div>`;
    render(
      s.phase === 'over'
        ? html`<div class="arena-scrim"></div><div class="arena-over panel">
            <h2>Knocked out</h2>
            <div class="arena-row">
              <div class="arena-stat"><span>Score</span><b>${s.score}</b></div>
              <div class="arena-stat"><span>Waves</span><b>${Math.max(0, s.wave - 1)}</b></div>
              <div class="arena-stat"><span>Kills</span><b>${s.kills}</b></div>
              <div class="arena-stat"><span>Best</span><b>${this.best}</b></div>
            </div>
            <div class="arena-actions">
              <button class="primary" @click=${() => this.game.startArena()}>Retry</button>
              <button @click=${() => (this.game.stopArena(), this.onExit())}>Back to sandbox</button>
            </div>
          </div>`
        : html`<div class="arena-banner">${banner}</div>`,
      this.root,
    );
  }
}
