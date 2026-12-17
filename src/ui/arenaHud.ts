import { html, render, nothing } from 'lit-html';
import type { Game } from '../game/Game';
import type { ArenaStatus } from '../game/arena';

const BEST_KEY = 'mo.arenaBest';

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
  private best = loadBest();

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly onExit: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'arena-hud';
    parent.appendChild(this.root);
    game.events.on('arena', (s) => this.draw(s));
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
        ? html`<div class="arena-over panel">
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
