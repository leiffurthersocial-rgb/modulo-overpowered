import { html, render, nothing, type TemplateResult } from 'lit-html';
import type { Game } from '../game/Game';
import { CATEGORY_LIST, powersOf } from '../content/powers';
import { categoryColor, powerUiColor } from './theme';
import { PROP_ARCHETYPES } from '../content/props';
import { QUALITY_TIERS } from '../settings/settings';
import { icon } from './icons';
import { CREDITS } from './credits';
import type { DebugOverlay, FpsCounter } from './debugOverlay';

type Tab = 'powers' | 'spawn' | 'world';

/** Sandbox menu (powers, spawn, world toggles) and pause menu (settings). */
export class Menus {
  /** Opens the Power Lab (set by main). */
  onLab?: () => void;
  /** Debug widgets driven by the Debug section of the pause menu (set by main). */
  debug?: { overlay: DebugOverlay; fps: FpsCounter };
  private readonly root: HTMLElement;
  /** Touch layout editor hooks (set by main). */
  touchActive?: () => boolean;
  onEditTouch?: () => void;
  open: 'none' | 'sandbox' | 'pause' = 'none';
  private tab: Tab = 'powers';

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
    const g = this.game;
    const l = g.loadout;
    return html`
      <h3>Primary category (slots 1–3)</h3>
      <div class="power-list">
        ${CATEGORY_LIST.map(
          (c) => html`<button class="power-card ${l.primary.id === c.id ? 'on' : ''}" @click=${() => (g.setCategory(c.id), this.draw())}>
            ${icon(c.icon, categoryColor(c))}
            <div>
              <div>${c.name}</div>
            </div>
          </button>`,
        )}
      </div>
      <h3>Slot 4 (any power from another category)</h3>
      <div class="power-list">
        ${CATEGORY_LIST.filter((c) => c.id !== l.primary.id).flatMap((c) =>
          powersOf(c.id).map(
            (p) => html`<button
              class="power-card ${l.secondary?.id === p.id ? 'on' : ''}"
              @click=${() => (g.runtime.cancelAll(), l.setSecondary(p.id), g.saveLoadout(), this.draw())}
            >
              ${icon(p.presentation.icon, powerUiColor(p))}
              <div>
                <div>${p.name}</div>
                <div class="desc">${p.description}</div>
              </div>
            </button>`,
          ),
        )}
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
      ${toggle('No cooldowns', s.noCooldowns, (v) => g.setNoCooldowns(v))}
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
        ${g.arena.active
          ? html`<button @click=${() => (g.stopArena(), this.close())}>Leave Arena</button>`
          : html`<button class="primary" @click=${() => (g.startArena(), this.close())}>Start Arena</button>`}
        <button @click=${() => this.onLab?.()}>Power Lab</button>
      </div>
    `;
  }

  private resetTouchLayout(): void {
    this.game.settings.touchLayout = {};
    this.onTouchScale(this.game.settings.touchScale);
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
      ${this.touchActive?.()
        ? html`<div class="field">
            <span>Touch button layout</span>
            <div class="seg">
              <button @click=${() => this.onEditTouch?.()}>Edit touch layout</button>
              <button @click=${() => set(() => this.resetTouchLayout())}>Reset layout</button>
            </div>
          </div>`
        : nothing}
      <h3>Debug</h3>
      <div class="field">
        <span>Debug overlay</span>
        <button class=${st.debugOverlay ? 'on' : ''} aria-pressed=${st.debugOverlay}
          @click=${() => set(() => ((st.debugOverlay = !st.debugOverlay), this.debug?.overlay.setVisible(st.debugOverlay)))}>${st.debugOverlay ? 'On' : 'Off'}</button>
      </div>
      <div class="field">
        <span>FPS counter</span>
        <button class=${st.showFps ? 'on' : ''} aria-pressed=${st.showFps}
          @click=${() => set(() => ((st.showFps = !st.showFps), this.debug?.fps.setVisible(st.showFps)))}>${st.showFps ? 'On' : 'Off'}</button>
      </div>
      <h3>Credits</h3>
      <div class="credits">${CREDITS.map((c) => html`<div>${c}</div>`)}</div>
    `;
  }
}
