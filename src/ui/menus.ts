import { html, render, nothing, type TemplateResult } from 'lit-html';
import type { Game } from '../game/Game';
import { POWERS } from '../content/powers';
import { PROP_ARCHETYPES } from '../content/props';
import { QUALITY_TIERS } from '../settings/settings';
import { icon } from './icons';
import { CREDITS } from './credits';

type Tab = 'powers' | 'spawn' | 'world';

/** Sandbox menu (powers, spawn, world toggles) and pause menu (settings). */
export class Menus {
  private readonly root: HTMLElement;
  open: 'none' | 'sandbox' | 'pause' = 'none';
  private tab: Tab = 'powers';
  /** Selected slot in the loadout editor: 0..3 active, 4 movement. */
  private selectedSlot = 0;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly onChange: (open: boolean) => void,
    private readonly onTouchScale: (s: number) => void,
  ) {
    this.root = document.createElement('div');
    parent.appendChild(this.root);
  }

  toggle(which: 'sandbox' | 'pause'): void {
    this.show(this.open === which ? 'none' : which);
  }

  show(which: 'none' | 'sandbox' | 'pause'): void {
    this.open = which;
    this.game.paused = which === 'pause';
    this.game.uiCapture = which !== 'none';
    if (which !== 'none') {
      this.game.input.releaseAll();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    this.onChange(which !== 'none');
    this.draw();
  }

  private close = (): void => this.show('none');

  draw(): void {
    if (this.open === 'none') {
      render(nothing, this.root);
      return;
    }
    const body = this.open === 'sandbox' ? this.sandbox() : this.pause();
    render(
      html`<div class="panel-wrap" @pointerdown=${(e: Event) => e.target === e.currentTarget && this.close()}>
        <div class="panel interactive" role="dialog" aria-modal="true">${body}</div>
      </div>`,
      this.root,
    );
  }

  // ------------------------------------------------------------ sandbox
  private sandbox(): TemplateResult {
    const tabBtn = (t: Tab, label: string) =>
      html`<button class=${this.tab === t ? 'on' : ''} @click=${() => ((this.tab = t), this.draw())}>${label}</button>`;
    return html`
      <div class="panel-head">
        <h2>Sandbox</h2>
        <button class="primary" @click=${this.close}>Resume</button>
      </div>
      <div class="tabs">${tabBtn('powers', 'Powers')} ${tabBtn('spawn', 'Spawn')} ${tabBtn('world', 'World')}</div>
      ${this.tab === 'powers' ? this.powersTab() : this.tab === 'spawn' ? this.spawnTab() : this.worldTab()}
    `;
  }

  private powersTab(): TemplateResult {
    const l = this.game.loadout;
    const slotBtn = (i: number) => {
      const def = i === 4 ? l.movement : l.slots[i];
      const label = i === 4 ? 'Movement' : `Slot ${i + 1}`;
      return html`<button
        class="loadout-slot ${this.selectedSlot === i ? 'selected' : ''}"
        @click=${() => ((this.selectedSlot = i), this.draw())}
        aria-label="${label}: ${def?.name ?? 'empty'}"
      >
        ${def ? icon(def.icon, def.color) : icon('generic', '#555')}
        <span>${def?.name ?? 'Empty'}</span>
        <span style="color:var(--muted);font-size:11px">${label}</span>
      </button>`;
    };
    const wantKind = this.selectedSlot === 4 ? 'movement' : 'active';
    const assign = (id: string | null) => {
      const def = id ? POWERS.get(id)! : null;
      this.game.runtime.cancelAll();
      this.game.player.setMovementMode('ground', null);
      if (this.selectedSlot === 4) l.setMovement(def);
      else l.setSlot(this.selectedSlot, def);
      this.game.saveLoadout();
      this.draw();
    };
    return html`
      <h3>Loadout</h3>
      <div class="loadout-row">${[0, 1, 2, 3, 4].map(slotBtn)}</div>
      <h3>Pick a ${wantKind === 'movement' ? 'movement mode' : 'power'} for the selected slot</h3>
      <div class="power-list">
        ${[...POWERS.values()]
          .filter((p) => p.kind === wantKind)
          .map(
            (p) => html`<button class="power-card" @click=${() => assign(p.id)}>
              ${icon(p.icon, p.color)}
              <div>
                <div>${p.name}</div>
                <div class="desc">${p.description}</div>
              </div>
            </button>`,
          )}
        <button class="power-card" @click=${() => assign(null)}>
          ${icon('generic', '#666')}
          <div><div>Clear slot</div></div>
        </button>
      </div>
    `;
  }

  private spawnTab(): TemplateResult {
    const g = this.game;
    return html`
      <h3>Spawn in front of you</h3>
      <div class="grid-buttons">
        ${[...PROP_ARCHETYPES.values()].map(
          (a) => html`<button @click=${() => g.spawnInFront(a.id)}>${a.label}</button>`,
        )}
        <button @click=${() => g.spawnInFront('dummy', 3)}>3 dummies</button>
        <button @click=${() => g.spawnCrateStack()}>Crate pyramid</button>
      </div>
    `;
  }

  private worldTab(): TemplateResult {
    const g = this.game;
    const s = g.sandbox;
    const toggle = (label: string, on: boolean, fn: (v: boolean) => void) =>
      html`<div class="field">
        <span>${label}</span>
        <button class=${on ? 'on' : ''} @click=${() => (fn(!on), this.draw())} aria-pressed=${on}>${on ? 'On' : 'Off'}</button>
      </div>`;
    return html`
      ${toggle('Infinite energy', s.infiniteEnergy, (v) => g.setInfiniteEnergy(v))}
      ${toggle('Slow motion', s.slowMo, (v) => g.setSlowMo(v))}
      <div class="field">
        <span>Gravity ${s.gravityScale.toFixed(2)}×</span>
        <input
          type="range"
          min="0.1"
          max="2"
          step="0.05"
          .value=${String(s.gravityScale)}
          @input=${(e: Event) => (g.setGravityScale(Number((e.target as HTMLInputElement).value)), this.draw())}
          aria-label="Gravity scale"
        />
      </div>
      <h3>Level</h3>
      <div class="grid-buttons">
        <button @click=${() => (g.resetLevel(), this.close())}>Reset level</button>
      </div>
    `;
  }

  // ------------------------------------------------------------ pause
  private pause(): TemplateResult {
    const g = this.game;
    const st = g.settings;
    const set = (fn: () => void) => {
      fn();
      g.applySettings();
      this.draw();
    };
    const qualityBtn = (q: 'auto' | (typeof QUALITY_TIERS)[number]) =>
      html`<button
        class=${st.quality === q ? 'on' : ''}
        @click=${() =>
          set(() => {
            st.quality = q;
            g.autoTier = q === 'auto';
            if (q !== 'auto') g.setQuality(q);
          })}
      >
        ${q[0]!.toUpperCase() + q.slice(1)}
      </button>`;
    const slider = (label: string, value: number, min: number, max: number, step: number, fn: (v: number) => void) =>
      html`<div class="field">
        <span>${label}</span>
        <input type="range" min=${min} max=${max} step=${step} .value=${String(value)} aria-label=${label}
          @input=${(e: Event) => set(() => fn(Number((e.target as HTMLInputElement).value)))} />
      </div>`;
    return html`
      <div class="panel-head">
        <h2>Paused</h2>
        <button class="primary" @click=${this.close}>Resume</button>
      </div>
      <h3>Graphics</h3>
      <div class="field">
        <span>Quality (now ${g.tier})</span>
        <div class="seg">${(['auto', ...QUALITY_TIERS] as const).map(qualityBtn)}</div>
      </div>
      ${slider(`Field of view ${st.fov}°`, st.fov, 55, 100, 1, (v) => (st.fov = v))}
      <h3>Controls</h3>
      ${slider(`Look sensitivity ${st.sensitivity.toFixed(2)}×`, st.sensitivity, 0.2, 3, 0.05, (v) => (st.sensitivity = v))}
      <div class="field">
        <span>Invert Y</span>
        <button class=${st.invertY ? 'on' : ''} @click=${() => set(() => (st.invertY = !st.invertY))}>${st.invertY ? 'On' : 'Off'}</button>
      </div>
      ${slider(`Touch controls size ${st.touchScale.toFixed(2)}×`, st.touchScale, 0.7, 1.5, 0.05, (v) => {
        st.touchScale = v;
        this.onTouchScale(v);
      })}
      <h3>Credits</h3>
      <div class="credits">${CREDITS.map((c) => html`<div>${c}</div>`)}</div>
    `;
  }
}
