import { html, render } from 'lit-html';
import type { Game } from '../game/Game';
import { icon } from './icons';
import { BUTTON_HINTS } from '../input/bindings';
import type { ButtonAction } from '../input/actions';

const SLOT_ACTIONS: ButtonAction[] = ['power1', 'power2', 'power3', 'power4'];

/**
 * HUD: rendered with lit-html only when the loadout changes; per-frame values
 * (energy, cooldowns, charge) are written straight to cached elements' styles.
 */
export class Hud {
  private readonly root: HTMLElement;
  private energyFill!: HTMLElement;
  private energyBar!: HTMLElement;
  private slotEls: HTMLElement[] = [];
  private chargeRing!: HTMLElement;
  private nameEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private renderedVersion = -1;
  private nameTimer = 0;
  private toastTimer = 0;
  private lastEnergy = -1;
  private readonly lastCd: number[] = [];
  private readonly lastActive: boolean[] = [];
  touchMode = false;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly onMenu: () => void,
    private readonly onPause: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    parent.appendChild(this.root);
    game.events.on('powerActivated', (inst) => this.showName(inst.def.name, inst.def.color));
    game.events.on('powerDenied', ({ def, reason }) => {
      const idx = def.kind === 'movement' ? 4 : game.loadout.slots.findIndex((s) => s?.id === def.id);
      const el = this.slotEls[idx];
      if (el) {
        el.classList.remove('denied');
        void el.offsetWidth;
        el.classList.add('denied');
      }
      if (reason === 'energy') this.showName('Not enough energy', '#ff4d5e');
    });
    game.events.on('toast', (msg) => this.toast(msg));
    game.events.on('loadoutChanged', () => (this.renderedVersion = -1));
  }

  private rebuild(): void {
    const g = this.game;
    const hints = BUTTON_HINTS.desktop;
    const slot = (def: (typeof g.loadout.slots)[number], key: string, extra = '') =>
      html`<div class="slot ${extra}" style="--c:${def?.color ?? '#555'}">
        ${def ? icon(def.icon, def.color) : ''}
        <span class="key">${this.touchMode ? '' : key}</span>
        <div class="cd"></div>
      </div>`;
    render(
      html`
        <div class="crosshair"></div>
        <div class="charge-ring"></div>
        <div class="toast"></div>
        <div class="top-right">
          <button @click=${this.onMenu} aria-label="Sandbox menu">Sandbox</button>
          <button @click=${this.onPause} aria-label="Pause">Pause</button>
        </div>
        <div class="hud-bottom">
          <div class="power-name"></div>
          ${this.touchMode
            ? ''
            : html`<div class="slots">
                ${g.loadout.slots.map((d, i) => slot(d, hints[SLOT_ACTIONS[i]!] ?? String(i + 1)))}
                ${slot(g.loadout.movement, hints.fly_toggle ?? 'F', 'movement')}
              </div>`}
          <div class="energy"><div></div></div>
        </div>
      `,
      this.root,
    );
    this.energyBar = this.root.querySelector('.energy')!;
    this.energyFill = this.root.querySelector('.energy > div')!;
    this.slotEls = [...this.root.querySelectorAll<HTMLElement>('.slot')];
    this.chargeRing = this.root.querySelector('.charge-ring')!;
    this.nameEl = this.root.querySelector('.power-name')!;
    this.toastEl = this.root.querySelector('.toast')!;
    this.renderedVersion = g.loadout.version;
    this.lastEnergy = -1;
    this.lastCd.length = 0;
    this.lastActive.length = 0;
  }

  showName(text: string, color: string): void {
    if (!this.nameEl) return;
    this.nameEl.textContent = text;
    this.nameEl.style.color = color;
    this.nameEl.style.opacity = '1';
    this.nameTimer = 1.2;
  }

  toast(text: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    this.toastTimer = 2;
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }

  update(dt: number): void {
    const g = this.game;
    if (this.renderedVersion !== g.loadout.version) this.rebuild();
    const e = g.loadout.energy / g.loadout.config.max;
    if (Math.abs(e - this.lastEnergy) > 0.002) {
      this.energyFill.style.transform = `scaleX(${e.toFixed(3)})`;
      this.energyBar.classList.toggle('low', e < 0.2);
      this.lastEnergy = e;
    }
    const defs = [...g.loadout.slots, g.loadout.movement];
    for (let i = 0; i < this.slotEls.length; i++) {
      const def = defs[i];
      const el = this.slotEls[i]!;
      const cd = def ? g.loadout.cooldownFraction(def) : 0;
      if (Math.abs(cd - (this.lastCd[i] ?? -1)) > 0.01) {
        el.style.setProperty('--cd', cd.toFixed(3));
        this.lastCd[i] = cd;
      }
      const active = i === 4 ? !!g.runtime.movementActive : !!g.runtime.charging[i];
      if (active !== this.lastActive[i]) {
        el.classList.toggle('active', active);
        this.lastActive[i] = active;
      }
    }
    const ch = g.runtime.charging.find((c) => c !== null);
    this.chargeRing.style.opacity = ch ? '1' : '0';
    if (ch) this.chargeRing.style.setProperty('--p', ch.charge.toFixed(3));
    if (this.nameTimer > 0) {
      this.nameTimer -= dt;
      if (this.nameTimer <= 0) this.nameEl.style.opacity = '0';
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.style.opacity = '0';
    }
  }
}
