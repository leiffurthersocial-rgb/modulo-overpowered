import { html, render } from 'lit-html';
import * as THREE from 'three/webgpu';
import type { Game } from '../game/Game';
import { icon, iconMarkup } from './icons';
import { BUTTON_HINTS } from '../input/bindings';
import { SLOT_ACTIONS } from '../powers/runtime';
import { STATUS_DEFS } from '../content/statuses';
import { categoryColor, powerUiColor } from './theme';
import { CATEGORY_LIST } from '../content/powers';
import type { PowerDef } from '../powers/schema';

const MAX_MARKERS = 16;

/** Energy cost readout: per cast, or per second for channels. */
export function costLabel(def: PowerDef): string {
  if (def.input === 'hold_channel') return `${def.drainPerSecond}/s`;
  return String(def.energyCost);
}
const MARKER_RANGE = 45;
const _v = new THREE.Vector3();

interface Marker {
  el: HTMLElement;
  key: string;
}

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
  private crosshair!: HTMLElement;
  private nameEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private calloutEl!: HTMLElement;
  private flashEl!: HTMLElement;
  private hurtEl!: HTMLElement;
  private markerRoot!: HTMLElement;
  private readonly markers: Marker[] = [];
  private renderedVersion = -1;
  private nameTimer = 0;
  private toastTimer = 0;
  private calloutTimer = 0;
  private flash = 0;
  private hurt = 0;
  private hitTimer = 0;
  private swapTimer = 0;
  private lastEnergy = -1;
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
    game.events.on('powerActivated', (inst) => this.showName(inst.def.name, powerUiColor(inst.def)));
    game.events.on('powerDenied', ({ def, reason }) => {
      const el = this.slotEls.find((x) => x.dataset.slot === String(game.loadout.slotOf(def)));
      if (el) {
        el.classList.remove('denied');
        void el.offsetWidth;
        el.classList.add('denied');
      }
      if (reason === 'energy') this.showName('Not enough energy', '#ff4d5e');
    });
    game.events.on('toast', (msg) => this.toast(msg));
    game.events.on('loadoutChanged', () => (this.renderedVersion = -1));
    game.events.on('categoryChanged', (c) => {
      this.renderedVersion = -1;
      this.swapTimer = 0.3;
      this.showName(c.name, categoryColor(c));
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
    const kind = i === 3 ? 'secondary' : i === 4 ? 'movement' : '';
    return html`<div class="slot ${kind}" style="--c:${color}" data-slot=${i}>
      <div class="cd"></div>
      ${def ? icon(def.presentation.icon, color) : ''}
      <span class="key">${key}</span>
      <span class="cost">${def ? costLabel(def) : ''}</span>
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
        <div class="markers"></div>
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
        <div class="power-name"></div>
        ${this.touchMode
          ? ''
          : html`<div class="cluster" style="--c:${color}">
              <div class="cat-row">
                <div class="cat-badge">
                  ${icon(cat.icon, color, 2.4)}
                  <div class="cat-text">
                    <span class="cat-name">${cat.name}</span>
                    <span class="cat-passive">${cat.passive.name}</span>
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
                ${this.slot(l.slots[3] ?? null, 3)} ${this.slot(l.movement, 4)}
              </div>
              <div class="attack-hint"><span class="key">${hints.attack ?? 'LMB'}</span>${l.basic?.name ?? 'Attack'}</div>
            </div>`}
      `,
      this.root,
    );
    const q = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!;
    this.hpFill = q('.hp .fill');
    this.hpText = q('.hp .val');
    this.enFill = q('.en .fill');
    this.enText = q('.en .val');
    this.enBar = q('.en');
    this.crosshair = q('.crosshair');
    this.nameEl = q('.power-name');
    this.toastEl = q('.toast');
    this.calloutEl = q('.callout');
    this.flashEl = q('.flash');
    this.hurtEl = q('.hurt');
    this.markerRoot = q('.markers');
    this.clusterEl = this.root.querySelector('.cluster') as HTMLElement;
    this.slotEls = [...this.root.querySelectorAll<HTMLElement>('.slot')];
    this.markers.length = 0;
    for (let i = 0; i < MAX_MARKERS; i++) {
      const el = document.createElement('div');
      el.className = 'marker';
      el.style.display = 'none';
      this.markerRoot.appendChild(el);
      this.markers.push({ el, key: '' });
    }
    this.renderedVersion = l.version;
    this.lastEnergy = -1;
    this.lastHp = -1;
    this.lastCd.length = 0;
    this.lastState.length = 0;
    if (this.swapTimer > 0 && this.clusterEl) this.clusterEl.classList.add('swapping');
  }

  showName(text: string, color: string): void {
    if (!this.nameEl) return;
    this.nameEl.textContent = text;
    this.nameEl.style.color = color;
    this.nameEl.style.opacity = '1';
    this.nameTimer = 1.1;
  }

  toast(text: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    this.toastTimer = 2.2;
  }

  private callout(text: string): void {
    if (!this.calloutEl) return;
    this.calloutEl.textContent = text;
    this.calloutEl.classList.remove('show');
    void this.calloutEl.offsetWidth;
    this.calloutEl.classList.add('show');
    this.calloutTimer = 1.4;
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

    // ---- power slots: cooldown sweep, cost/energy state, held state
    const held = g.runtime.held;
    for (let k = 0; k < this.slotEls.length; k++) {
      const el = this.slotEls[k]!;
      const i = Number(el.dataset.slot);
      const def = l.slots[i];
      const cd = def ? l.cooldownFraction(def) : 0;
      if (Math.abs(cd - (this.lastCd[k] ?? -1)) > 0.01) {
        el.style.setProperty('--cd', cd.toFixed(3));
        el.dataset.cdText = cd > 0 && def ? (l.cooldownRemaining(def.id)).toFixed(1) : '';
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
    if (this.nameTimer > 0) {
      this.nameTimer -= dt;
      if (this.nameTimer <= 0) this.nameEl.style.opacity = '0';
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.style.opacity = '0';
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.calloutEl.classList.remove('show');
    }
    this.updateMarkers();
  }

  /** Status icons above affected targets (projected each frame, pooled DOM). */
  private updateMarkers(): void {
    const g = this.game;
    const cam = g.camera;
    const w = window.innerWidth;
    const h = window.innerHeight;
    let n = 0;
    for (const e of g.world.status.entities) {
      if (n >= MAX_MARKERS) break;
      const sc = g.world.status.get(e)!;
      if (sc.set.size === 0) continue;
      const t = g.world.transform.get(e);
      if (!t || g.world.breakable.get(e)?.broken) continue;
      if (t.pos.distanceToSquared(cam.position) > MARKER_RANGE * MARKER_RANGE) continue;
      _v.copy(t.pos);
      _v.y += g.world.dummy.has(e) ? 1.35 : 1.1;
      _v.project(cam);
      if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) continue;
      const m = this.markers[n++]!;
      let key = '';
      for (const id of sc.set.keys()) key += id + ',';
      if (key !== m.key) {
        let markup = '';
        for (const id of sc.set.keys()) {
          const def = STATUS_DEFS.get(id);
          if (def) markup += `<span title="${def.name}">${iconMarkup(def.icon, def.color)}</span>`;
        }
        m.el.innerHTML = markup;
        m.key = key;
      }
      m.el.style.display = '';
      m.el.style.transform = `translate(${((_v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-_v.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (let i = n; i < this.markers.length; i++) {
      const m = this.markers[i]!;
      if (m.el.style.display !== 'none') m.el.style.display = 'none';
    }
  }
}
