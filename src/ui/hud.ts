import { html, render } from 'lit-html';
import type { Game } from '../game/Game';
import { icon } from './icons';
import { BUTTON_HINTS } from '../input/bindings';
import { SLOT_ACTIONS } from '../powers/runtime';
import { categoryColor, powerUiColor } from './theme';
import { CATEGORY_LIST } from '../content/powers';
import type { PowerDef } from '../powers/schema';


/**
 * In-game HUD. lit-html renders structure only when the loadout changes;
 * per-frame values (bars, cooldown sweeps, crosshair, status markers) are
 * written to cached elements so the HUD costs no allocations per frame.
 */
export class Hud {
  private readonly root: HTMLElement;
  private hpFill!: HTMLElement;
  private hpText!: HTMLElement;
  private enFill!: HTMLElement;
  private enText!: HTMLElement;
  private enBar!: HTMLElement;
  private slotEls: HTMLElement[] = [];
  private clusterEl!: HTMLElement;
  private ultEl: HTMLElement | null = null;
  private lastUlt = -1;
  private crosshair!: HTMLElement;
  private toastEl!: HTMLElement;
  private calloutEl!: HTMLElement;
  private flashEl!: HTMLElement;
  private hurtEl!: HTMLElement;
  private renderedVersion = -1;
  private toastTimer = 0;
  private calloutTimer = 0;
  private comboCount = 0;
  private flash = 0;
  private hurt = 0;
  private hitTimer = 0;
  private swapTimer = 0;
  private lastEnergy = -1;
  private vitalsEl!: HTMLElement;
  private calm: boolean | null = null;
  private lastHp = -1;
  private readonly lastCd: number[] = [];
  private readonly lastState: string[] = [];
  touchMode = false;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly actions: { powers: () => void; sandbox: () => void; pause: () => void },
  ) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    parent.appendChild(this.root);
    game.events.on('powerDenied', ({ def, reason }) => {
      const el = this.slotEls.find((x) => x.dataset.slot === String(game.loadout.slotOf(def)));
      if (el) {
        el.classList.remove('denied');
        void el.offsetWidth;
        el.classList.add('denied');
      }
      if (reason === 'energy') this.toast('Not enough energy');
    });
    game.events.on('toast', (msg) => this.toast(msg));
    game.events.on('loadoutChanged', () => (this.renderedVersion = -1));
    game.events.on('categoryChanged', () => {
      this.renderedVersion = -1;
      this.swapTimer = 0.3;
    });
    game.events.on('interaction', ({ rule }) => this.callout(rule.name));
    game.events.on('flash', ({ strength, color }) => {
      this.flashEl.style.background = `radial-gradient(circle at 50% 55%, ${color}55 0%, ${color}22 45%, transparent 75%)`;
      this.flash = Math.max(this.flash, strength * 3);
    });
    game.events.on('damage', () => (this.hitTimer = 0.18));
    game.events.on('playerHit', (amount) => (this.hurt = Math.min(1, this.hurt + amount / 40)));
  }

  private slot(def: PowerDef | null, i: number) {
    const hints = BUTTON_HINTS.desktop;
    const key = hints[SLOT_ACTIONS[i]!] ?? String(i + 1);
    const color = powerUiColor(def);
    const kind = i === 4 || i === 6 ? 'movement' : '';
    return html`<div class="slot ${kind}" style="--c:${color}" data-slot=${i}>
      <div class="cd"></div>
      <span class="num">${i === 4 ? 'MOVE' : i === 6 ? 'DASH' : i + 1}</span>
      <span class="key">${key}</span>
    </div>`;
  }

  private rebuild(): void {
    const g = this.game;
    const l = g.loadout;
    const cat = l.primary;
    const color = categoryColor(cat);
    const hints = BUTTON_HINTS.desktop;
    render(
      html`
        <div class="flash"></div>
        <div class="hurt"></div>
        <div class="crosshair"><i></i><i></i><i></i><i></i><b></b></div>
        <div class="callout"></div>
        <div class="toast" role="status"></div>
        <div class="vitals" style="--c:${color}">
          <div class="bar hp"><span class="label">Health</span><div class="track"><div class="fill"></div></div><span class="val"></span></div>
          <div class="bar en"><span class="label">Energy</span><div class="track"><div class="fill"></div></div><span class="val"></span></div>
        </div>
        <div class="top-right">
          <button @click=${this.actions.powers} aria-label="Powers">${icon('powers')}<span>Powers</span></button>
          <button @click=${this.actions.sandbox} aria-label="Sandbox">${icon('sandbox')}<span>Sandbox</span></button>
          <button @click=${this.actions.pause} aria-label="Pause">${icon('pause')}</button>
        </div>
        ${this.touchMode
          ? ''
          : html`<div class="cluster" style="--c:${color}">
              <div class="cat-row">
                <div class="cat-badge">
                  ${icon(cat.icon, color, 2.4)}
                  <div class="cat-text">
                    <span class="cat-name">${cat.name}</span>
                  </div>
                </div>
                <div class="cat-pips">
                  ${CATEGORY_LIST.map(
                    (c) => html`<span class="pip ${c.id === cat.id ? 'on' : ''}" style="--pc:${categoryColor(c)}">${icon(c.icon, c.id === cat.id ? categoryColor(c) : '#8d96a3', 2.8)}</span>`,
                  )}
                  <span class="key">${hints.swap_next ?? 'Q'}</span>
                </div>
              </div>
              <div class="slots">
                ${l.slots.slice(0, 3).map((d, i) => this.slot(d, i))}
                <div class="slot-sep"></div>
                ${this.slot(l.slots[3] ?? null, 3)} ${this.slot(l.movement, 4)} ${l.slots[6] ? this.slot(l.slots[6], 6) : ''}
                ${l.ultimate
                  ? html`<div class="ult" style="--c:${color}" title=${l.ultimate.name}>
                      <div class="ult-ring"></div>
                      <span class="num">ULT</span>
                      <span class="key">${hints.ultimate ?? 'X'}</span>
                    </div>`
                  : ''}
              </div>
              <div class="attack-hint"><span class="key">${hints.attack ?? 'LMB'}</span>${l.basic?.name ?? 'Attack'}</div>
            </div>`}
      `,
      this.root,
    );
    const q = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
    this.vitalsEl = q('.vitals');
    this.calm = null;
    this.hpFill = q('.hp .fill');
    this.hpText = q('.hp .val');
    this.enFill = q('.en .fill');
    this.enText = q('.en .val');
    this.enBar = q('.en');
    this.crosshair = q('.crosshair');
    this.toastEl = q('.toast');
    this.calloutEl = q('.callout');
    this.flashEl = q('.flash');
    this.hurtEl = q('.hurt');
    this.clusterEl = this.root.querySelector('.cluster') as HTMLElement;
    this.ultEl = this.root.querySelector<HTMLElement>('.ult');
    this.lastUlt = -1;
    this.slotEls = [...this.root.querySelectorAll<HTMLElement>('.slot')];
    this.renderedVersion = l.version;
    this.lastEnergy = -1;
    this.lastHp = -1;
    this.lastCd.length = 0;
    this.lastState.length = 0;
    if (this.swapTimer > 0 && this.clusterEl) this.clusterEl.classList.add('swapping');
  }

  toast(text: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    this.toastTimer = 2.2;
  }

  private callout(text: string): void {
    if (!this.calloutEl) return;
    // Interactions inside the callout window chain into a combo count.
    this.comboCount = this.calloutTimer > 0 ? this.comboCount + 1 : 1;
    this.calloutEl.textContent = this.comboCount > 1 ? `${text}  ×${this.comboCount}` : text;
    this.calloutEl.classList.remove('show');
    void this.calloutEl.offsetWidth;
    this.calloutEl.classList.add('show');
    this.calloutTimer = 2;
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }

  setScale(s: number): void {
    document.documentElement.style.setProperty('--hud-scale', String(s));
  }

  update(dt: number): void {
    const g = this.game;
    const l = g.loadout;
    if (this.renderedVersion !== l.version) this.rebuild();

    // ---- vitals
    const e = l.energy / l.config.max;
    if (Math.abs(e - this.lastEnergy) > 0.002) {
      this.enFill.style.transform = `scaleX(${e.toFixed(3)})`;
      this.enText.textContent = String(Math.floor(l.energy));
      this.enBar.classList.toggle('low', e < 0.2);
      this.lastEnergy = e;
    }
    const hp = g.player.hp / g.player.maxHp;
    if (Math.abs(hp - this.lastHp) > 0.002) {
      this.hpFill.style.transform = `scaleX(${hp.toFixed(3)})`;
      this.hpText.textContent = String(Math.ceil(g.player.hp));
      this.lastHp = hp;
    }

    // Full bars carry no information: they fade back until something changes.
    const calm = e > 0.995 && hp > 0.995;
    if (calm !== this.calm) {
      this.calm = calm;
      this.vitalsEl.classList.toggle('calm', calm);
    }

    // ---- power slots: cooldown sweep, cost/energy state, held state
    const held = g.runtime.held;
    for (let k = 0; k < this.slotEls.length; k++) {
      const el = this.slotEls[k]!;
      const i = Number(el.dataset.slot);
      const def = l.slots[i];
      const cd = def ? l.cooldownFraction(def) : 0;
      if (Math.abs(cd - (this.lastCd[k] ?? -1)) > 0.01) {
        el.style.setProperty('--cd', cd.toFixed(3));
        el.dataset.cdText = cd > 0 && def ? (Math.ceil(l.cooldownRemaining(def.id) * 10) / 10).toFixed(1) : '';
        this.lastCd[k] = cd;
      }
      let state = '';
      if (def) {
        if (held && held.slot === i) state = held.phase;
        else if (l.swapLock > 0) state = 'swapping';
        else if (!l.infiniteEnergy && l.energy < l.cost(def)) state = 'noenergy';
        else if (cd > 0) state = 'cooldown';
        else state = 'ready';
      }
      if (state !== this.lastState[k]) {
        el.dataset.state = state;
        this.lastState[k] = state;
      }
      if (held && held.slot === i && held.phase === 'charging') el.style.setProperty('--charge', held.charge.toFixed(3));
    }
    // ---- ultimate meter: fills with damage dealt, pulses when ready
    if (this.ultEl) {
      const u = l.ultimateReady ? 1 : l.ultCharge;
      if (Math.abs(u - this.lastUlt) > 0.004) {
        this.ultEl.style.setProperty('--u', u.toFixed(3));
        this.ultEl.classList.toggle('ready', u >= 1);
        this.lastUlt = u;
      }
    }
    if (this.swapTimer > 0) {
      this.swapTimer -= dt;
      if (this.swapTimer <= 0) this.clusterEl?.classList.remove('swapping');
    }

    // ---- crosshair: grows on targets, pulses on hits, charge ring while charging
    const target = g.cam.aimEntity;
    const onTarget = target >= 0 && (g.world.dummy.has(target) || g.world.status.has(target));
    this.crosshair.classList.toggle('target', onTarget);
    this.hitTimer = Math.max(0, this.hitTimer - dt);
    this.crosshair.classList.toggle('hit', this.hitTimer > 0);
    const charging = held !== null && held.phase === 'charging';
    this.crosshair.classList.toggle('charging', charging);
    if (charging) this.crosshair.style.setProperty('--p', held.charge.toFixed(3));
    this.crosshair.style.setProperty('--cc', held ? powerUiColor(held.def) : '#ffffff');

    // ---- overlays
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 6);
      this.flashEl.style.opacity = Math.min(1, this.flash).toFixed(3);
    }
    if (this.hurt > 0) {
      this.hurt = Math.max(0, this.hurt - dt * 1.5);
      this.hurtEl.style.opacity = this.hurt.toFixed(3);
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.style.opacity = '0';
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.calloutEl.classList.remove('show');
    }
  }

}
