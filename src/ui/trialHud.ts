import type { Game } from '../game/Game';

const fmt = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** Time-trial readout: running clock, ring count and best time, then the result for a few seconds. */
export class TrialHud {
  private readonly root: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly sub: HTMLElement;
  private showResult = 0;
  private lastClock = '';
  private lastSub = '';

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'trial-hud';
    this.root.style.display = 'none';
    this.clock = document.createElement('div');
    this.clock.className = 'trial-clock';
    this.sub = document.createElement('div');
    this.sub.className = 'arena-sub';
    this.root.append(this.clock, this.sub);
    parent.appendChild(this.root);
    game.events.on('trialFinished', ({ route, time, medal, record }) => {
      this.showResult = 5;
      this.root.dataset.medal = medal;
      this.set(fmt(time), `${route.name}: ${medal}${record ? ', new best' : `, best ${fmt(game.trial.best[route.id]!)}`}`);
    });
  }

  update(dt: number): void {
    const t = this.game.trial;
    if (t.active) {
      this.showResult = 0;
      delete this.root.dataset.medal;
      const best = t.best[t.active.id];
      this.set(fmt(t.time), `${t.active.name}  ${t.next}/${t.active.points.length - 1}${best ? `  Best ${fmt(best)}` : ''}`);
    } else if (this.showResult > 0) this.showResult -= dt;
    const vis = t.active || this.showResult > 0 ? '' : 'none';
    if (this.root.style.display !== vis) this.root.style.display = vis;
  }

  private set(clock: string, sub: string): void {
    if (clock !== this.lastClock) this.clock.textContent = this.lastClock = clock;
    if (sub !== this.lastSub) this.sub.textContent = this.lastSub = sub;
  }
}
