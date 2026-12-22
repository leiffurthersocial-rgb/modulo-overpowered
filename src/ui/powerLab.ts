import { html, render, nothing } from 'lit-html';
import type { Game } from '../game/Game';
import { STATUS_DEFS } from '../content/statuses';
import { CATEGORIES } from '../content/powers';
import { icon } from './icons';
import { categoryColor } from './theme';

interface LogLine {
  text: string;
  color: string;
  strong: boolean;
}

const MAX_LOG = 8;
/** Panel refresh rate (Hz): the readout is DOM, so it never runs per frame. */
const REFRESH = 8;

/**
 * Power Lab readout (dev scene, `?lab` or Sandbox → Power Lab): per-target
 * health and statuses plus a log of damage, statuses and interactions.
 */
export class PowerLabPanel {
  private readonly el: HTMLElement;
  private readonly log: LogLine[] = [];
  private acc = 0;
  active = false;
  /** Damage summed per target since the lab opened (DPS checks). */
  private readonly totals = new Map<number, number>();

  constructor(parent: HTMLElement, private readonly game: Game) {
    this.el = document.createElement('div');
    this.el.className = 'lab';
    parent.appendChild(this.el);
    game.events.on('damage', (d) => {
      if (!this.active) return;
      this.totals.set(d.entity, (this.totals.get(d.entity) ?? 0) + d.amount);
      this.push(`${this.label(d.entity)} −${Math.round(d.amount)}`, categoryColor(CATEGORIES.get(d.element)), false);
    });
    game.events.on('interaction', (i) => this.active && this.push(`${i.rule.name}: ${this.label(i.entity)}`, '#ffffff', true));
    game.events.on('status', (s) => this.active && this.push(`${this.label(s.entity)} ${s.text}`, '#9aa6b5', false));
  }

  open(): void {
    this.game.openLab();
    this.active = true;
    this.log.length = 0;
    this.totals.clear();
    this.draw();
  }

  close(): void {
    this.active = false;
    render(nothing, this.el);
  }

  private label(e: number): string {
    const i = this.game.labTargets.indexOf(e);
    const prop = this.game.world.prop.get(e);
    const name = prop?.archetype.label ?? 'Target';
    return i >= 0 ? `${name} ${i + 1}` : name;
  }

  private push(text: string, color: string, strong: boolean): void {
    this.log.unshift({ text, color, strong });
    if (this.log.length > MAX_LOG) this.log.length = MAX_LOG;
  }

  update(dt: number): void {
    if (!this.active) return;
    this.acc += dt;
    if (this.acc < 1 / REFRESH) return;
    this.acc = 0;
    this.draw();
  }

  private draw(): void {
    const w = this.game.world;
    const rows = this.game.labTargets.map((e, i) => {
      const d = w.dummy.get(e);
      const st = w.status.get(e);
      const br = w.breakable.get(e);
      const hp = d ? d.hp / d.maxHp : br ? br.hp / br.maxHp : -1;
      const statuses = st ? [...st.set.values()] : [];
      const tags = st ? [...st.tags].filter((t) => t !== 'ice') : [];
      return html`<div class="lab-row">
        <span class="lab-n">${i + 1}</span>
        <div class="lab-main">
          <div class="lab-name">${this.label(e).replace(/ \d+$/, '')}${tags.length ? html`<span class="lab-tags">${tags.join(' · ')}</span>` : nothing}</div>
          ${hp >= 0 ? html`<div class="lab-hp"><i style="width:${Math.max(0, hp) * 100}%"></i></div>` : nothing}
          <div class="lab-st">
            ${statuses.map((s) => {
              const def = STATUS_DEFS.get(s.id);
              return def ? html`<span class="lab-chip" style="--c:${def.color}">${icon(def.icon, def.color, 2.4)}${def.name} ${s.remaining.toFixed(1)}s</span>` : nothing;
            })}
          </div>
        </div>
        <span class="lab-dmg">${Math.round(this.totals.get(e) ?? 0)}</span>
      </div>`;
    });
    render(
      html`<div class="lab-head">Power Lab <button class="lab-reset" @click=${() => this.open()}>Reset</button><button class="lab-reset" @click=${() => this.close()}>Close</button></div>
        <div class="lab-rows">${rows}</div>
        <div class="lab-log">${this.log.map((l) => html`<div class=${l.strong ? 'strong' : ''} style="color:${l.color}">${l.text}</div>`)}</div>`,
      this.el,
    );
  }
}
