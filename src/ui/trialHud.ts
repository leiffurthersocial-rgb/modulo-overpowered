import type { Game } from '../game/Game';

const fmt = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const signed = (d: number): string => `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}`;

/** Time-trial readout: clock, gap to your best at each ring, then the result with a retry button. */
export class TrialHud {
  private readonly root: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly delta: HTMLElement;
  private readonly sub: HTMLElement;
  private showResult = 0;
  private showDelta = 0;
  private lastClock = '';
  private lastSub = '';

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    const el = (cls: string): HTMLElement => Object.assign(document.createElement('div'), { className: cls });
    this.root = el('trial-hud');
    this.root.style.display = 'none';
    this.clock = el('trial-clock');
    this.delta = el('trial-delta');
    this.sub = el('arena-sub');
    const retry = document.createElement('button');
    retry.className = 'trial-retry interactive';
    retry.textContent = 'Retry (T)';
    retry.addEventListener('click', () => {
      if (game.lastTrial) game.gotoTrial(game.lastTrial);
    });
    this.root.append(this.clock, this.delta, this.sub, retry);
    parent.appendChild(this.root);
    game.events.on('trialRing', ({ delta }) => {
      if (delta !== null) this.setDelta(delta);
    });
    game.events.on('trialFinished', ({ route, time, medal, record, previous }) => {
      this.showResult = 7;
      this.root.dataset.medal = medal;
      if (previous !== null) this.setDelta(time - previous);
      const next = medal === 'gold' ? '' : `, gold is ${route.par} s`;
      this.set(fmt(time), `${route.name}: ${medal}${record ? ', new best' : ''}${next}`);
    });
  }

  private setDelta(d: number): void {
    this.showDelta = 2;
    this.delta.textContent = signed(d);
    this.delta.dataset.ahead = String(d < 0);
  }

  update(dt: number): void {
    const t = this.game.trial;
    if (t.active) {
      this.showResult = 0;
      delete this.root.dataset.medal;
      const best = t.best[t.active.id];
      this.set(fmt(t.time), `${t.active.name}  ${t.next}/${t.active.points.length - 1}${best ? `  Best ${fmt(best.time)}` : `  Gold ${t.active.par} s`}`);
      this.showDelta -= dt;
    } else if (this.showResult > 0) {
      this.showResult -= dt;
      this.showDelta = this.showResult;
    }
    const d = this.showDelta > 0 ? 'visible' : 'hidden';
    if (this.delta.style.visibility !== d) this.delta.style.visibility = d;
    const vis = t.active || this.showResult > 0 ? '' : 'none';
    if (this.root.style.display !== vis) this.root.style.display = vis;
  }

  private set(clock: string, sub: string): void {
    if (clock !== this.lastClock) this.clock.textContent = this.lastClock = clock;
    if (sub !== this.lastSub) this.sub.textContent = this.lastSub = sub;
  }
}
