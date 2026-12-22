import { lastPerfResult } from '../game/perfTest';
import { html, render, nothing, type TemplateResult } from 'lit-html';
import type { Game } from '../game/Game';
import { medalFor } from '../game/timeTrial';
import { BUTTON_HINTS } from '../input/bindings';
import type { ButtonAction } from '../input/actions';
import { powersScreen, type PowersScreenState } from './powersScreen';
import { setColorblind } from './theme';
import { PROP_ARCHETYPES } from '../content/props';
import { SCENARIOS } from '../content/scenarios';
import { FPS_GOALS, QUALITY_TIERS } from '../settings/settings';
import { CREDITS } from './credits';
import type { DebugOverlay, FpsCounter } from './debugOverlay';

const CONTROL_NAMES: readonly [ButtonAction, string][] = [
  ['attack', 'Attack'],
  ['power1', 'Power 1'],
  ['power2', 'Power 2'],
  ['power3', 'Power 3'],
  ['power4', 'Power 4'],
  ['movement', 'Movement power'],
  ['dash', 'Dash'],
  ['ultimate', 'Ultimate'],
  ['swap_next', 'Next element'],
  ['wheel', 'Element wheel (hold), powers (tap)'],
  ['jump', 'Jump, wall run, climb'],
  ['descend', 'Slide'],
  ['sprint', 'Sprint'],
  ['grab', 'Grab, throw'],
  ['retry', 'Restart time trial'],
];

type Tab = 'scenes' | 'trials' | 'spawn' | 'world';
type Open = 'none' | 'sandbox' | 'pause' | 'powers';
type SettingsTab = 'graphics' | 'sound' | 'controls' | 'debug' | 'credits';

/** Powers screen, sandbox menu (spawn, world toggles) and pause menu (settings). */
export class Menus {
  /** Opens the Power Lab (set by main). */
  onLab?: () => void;
  /** Debug widgets driven by the Debug section of the pause menu (set by main). */
  onPerfTest?: () => void;
  onPerfLast?: () => void;
  onPhoto?: () => void;
  debug?: { overlay: DebugOverlay; fps: FpsCounter };
  private readonly root: HTMLElement;
  /** Touch layout editor hooks (set by main). */
  touchActive?: () => boolean;
  onEditTouch?: () => void;
  open: Open = 'none';
  private tab: Tab = 'scenes';
  private settingsTab: SettingsTab = 'graphics';
  /** HUD scale hook (set by main). */
  onHudScale?: (s: number) => void;
  private readonly powersState: PowersScreenState = { category: '', power: '' };

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly onChange: (open: boolean) => void,
    private readonly onTouchScale: (s: number) => void,
  ) {
    this.root = document.createElement('div');
    parent.appendChild(this.root);
  }

  toggle(which: Exclude<Open, 'none'>): void {
    this.show(this.open === which ? 'none' : which);
  }

  show(which: Open): void {
    if (which === 'powers' && this.open !== 'powers') {
      // Open on the equipped category, with its slot-1 power selected.
      this.powersState.category = this.game.loadout.primary.id;
      this.powersState.power = this.game.loadout.slots[0]?.id ?? '';
    }
    if (which !== this.open) this.game.sfx.play(which === 'none' ? 'ui_close' : 'ui_open');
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

  /** Root element of the open menu (gamepad focus navigation). */
  get element(): HTMLElement {
    return this.root;
  }

  /** Gamepad B / Escape-style back: the Powers screen returns to play, as do the other menus. */
  back(): void {
    this.show('none');
  }

  draw(): void {
    if (this.open === 'none') {
      render(nothing, this.root);
      return;
    }
    if (this.open === 'powers') {
      render(
        html`<div class="panel-wrap ps-wrap interactive" role="dialog" aria-modal="true" aria-label="Powers">
          ${powersScreen(this.game, this.powersState, () => this.draw(), this.close)}
        </div>`,
        this.root,
      );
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
      <div class="tabs">
        <button @click=${() => this.show('powers')}>Powers</button> ${tabBtn('scenes', 'Scenes')} ${tabBtn('trials', 'Time trials')}
        ${tabBtn('spawn', 'Spawn')} ${tabBtn('world', 'Rules')}
      </div>
      ${this.tab === 'scenes' ? this.scenesTab() : this.tab === 'trials' ? this.trialsTab() : this.tab === 'spawn' ? this.spawnTab() : this.worldTab()}
    `;
  }

  private scenesTab(): TemplateResult {
    const g = this.game;
    return html`
      <div class="scenario-grid">
        ${SCENARIOS.map(
          (s) => html`<button class="scenario" @click=${() => (g.spawnScenario(s.id), this.close())}>
            <strong>${s.name}</strong><span>${s.hint}</span>
          </button>`,
        )}
      </div>
    `;
  }

  private trialsTab(): TemplateResult {
    const g = this.game;
    return html`
      <div class="scenario-grid">
        ${g.trial.routes.map((r) => {
          const best = g.trial.best[r.id];
          const medal = best ? medalFor(best.time, r.par) : 'none';
          return html`<button class="scenario trial" data-medal=${medal} @click=${() => (g.gotoTrial(r.id), this.close())}>
            <strong>${r.name}</strong>
            <span class="trial-time">${best ? `${best.time.toFixed(2)} s` : 'No time yet'}</span>
            <span>${medal === 'gold' ? 'Gold. Beat your ghost.' : `Gold is ${r.par} s`}</span>
          </button>`;
        })}
      </div>
      <p class="hint">Run through the rings in order. The clock starts when you leave the first one, and your best run comes along as a ghost.</p>
    `;
  }

  private spawnTab(): TemplateResult {
    const g = this.game;
    return html`
      <div class="grid-buttons">
        ${[...PROP_ARCHETYPES.values()]
          .filter((a) => a.spawnable && a.id !== 'rubble')
          .map((a) => html`<button @click=${() => g.spawnInFront(a.id)}>${a.label}</button>`)}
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
        <button @click=${() => (g.loadout.resetPicks(), g.saveLoadout())}>Reset power layout</button>
        ${g.arena.active ? html`<button @click=${() => (g.stopArena(), this.close())}>Leave Arena</button>` : ''}
        <button @click=${() => this.onLab?.()}>Power Lab</button>
      </div>
    `;
  }

  /** Every action with its key and pad button, from the binding tables. */
  private controlsList(): TemplateResult {
    const { desktop, gamepad } = BUTTON_HINTS;
    return html`<h3>Buttons</h3>
      <div class="keys">
        <span></span><b>Keyboard and mouse</b><b>Gamepad</b>
        <span>Move, look</span><i>WASD, mouse</i><i>Sticks</i>
        ${CONTROL_NAMES.map(([action, name]) => html`<span>${name}</span><i>${desktop[action] ?? ''}</i><i>${gamepad[action] ?? ''}</i>`)}
      </div>`;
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
            g.setQuality(q === 'auto' ? g.tier : q);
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
    const toggle = (label: string, on: boolean, fn: () => void) =>
      html`<div class="field">
        <span>${label}</span>
        <button class=${on ? 'on' : ''} aria-pressed=${on} @click=${() => set(fn)}>${on ? 'On' : 'Off'}</button>
      </div>`;
    const tabBtn = (t: SettingsTab, label: string) =>
      html`<button class=${this.settingsTab === t ? 'on' : ''} aria-pressed=${this.settingsTab === t} @click=${() => ((this.settingsTab = t), this.draw())}>${label}</button>`;
    let body: TemplateResult;
    switch (this.settingsTab) {
      case 'graphics':
        body = html`
          <div class="field">
            <span>Quality (now ${g.tier})</span>
            <div class="seg">${(['auto', ...QUALITY_TIERS] as const).map(qualityBtn)}</div>
          </div>
          ${slider(`Field of view ${st.fov}°`, st.fov, 55, 100, 1, (v) => (st.fov = v))}
          <div class="field">
            <span>FPS goal</span>
            <div class="seg">
              ${FPS_GOALS.map((f) => html`<button class=${st.fpsGoal === f ? 'on' : ''} @click=${() => set(() => (st.fpsGoal = f))}>${f || 'No limit'}</button>`)}
            </div>
          </div>
          ${toggle('Adjust graphics to reach the goal', st.dynamicResolution, () => (st.dynamicResolution = !st.dynamicResolution))}
          ${toggle('Motion blur on dashes and big hits', st.motionBlur, () => (st.motionBlur = !st.motionBlur))}
          ${slider(`Camera shake ${Math.round(st.cameraShake * 100)}%`, st.cameraShake, 0, 1, 0.05, (v) => (st.cameraShake = v))}
          ${slider(`HUD size ${st.hudScale.toFixed(2)}×`, st.hudScale, 0.8, 1.4, 0.05, (v) => {
            st.hudScale = v;
            this.onHudScale?.(v);
          })}
          ${toggle('Colorblind-safe element colors', st.colorblind, () => {
            st.colorblind = !st.colorblind;
            setColorblind(st.colorblind);
          })}
        `;
        break;
      case 'sound': {
        const vol = (label: string, k: keyof typeof st.volume) =>
          slider(`${label} ${Math.round(st.volume[k] * 100)}%`, st.volume[k], 0, 1, 0.05, (v) => (st.volume[k] = v));
        body = html`
          ${vol('Master volume', 'master')} ${vol('Effects', 'effects')} ${vol('Ambience', 'ambience')} ${vol('Music', 'music')}
          <p class="hint">On an iPad, sound also follows the mute setting in Control Center.</p>
        `;
        break;
      }
      case 'controls':
        body = html`
          ${slider(`Look sensitivity ${st.sensitivity.toFixed(2)}×`, st.sensitivity, 0.2, 3, 0.05, (v) => (st.sensitivity = v))}
          ${toggle('Invert Y', st.invertY, () => (st.invertY = !st.invertY))}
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
          ${this.controlsList()}
        `;
        break;
      case 'debug':
        body = html`
          ${toggle('Debug overlay', st.debugOverlay, () => {
            st.debugOverlay = !st.debugOverlay;
            this.debug?.overlay.setVisible(st.debugOverlay);
          })}
          ${toggle('FPS counter', st.showFps, () => {
            st.showFps = !st.showFps;
            this.debug?.fps.setVisible(st.showFps);
          })}
          <div class="field">
            <span>Performance test (about a minute, hands off)</span>
            <button @click=${() => (this.close(), this.onPerfTest?.())}>Run test</button>
            ${lastPerfResult() ? html`<button @click=${() => (this.close(), this.onPerfLast?.())}>Last results</button>` : ''}
          </div>
          <p class="hint">The test tours the city, tries every quality level, switches features off one by one and gives you a report to copy. The overlay shows frame time, draw calls, triangles, physics bodies, particles, the renderer backend and the active power state.</p>
        `;
        break;
      default:
        body = html`<div class="credits">${CREDITS.map((c) => html`<div>${c}</div>`)}</div>`;
    }
    return html`
      <div class="panel-head">
        <h2>Paused</h2>
        <button class="primary" @click=${this.close}>Resume</button>
      </div>
      <div class="quick-row">
        <button @click=${() => this.onPhoto?.()}>Photo mode</button>
        <button @click=${() => (g.player.teleport(g.player.spawn, g.player.spawnYaw), g.cam.snapBehind(g.player.spawnYaw), this.close())}>Back to plaza</button>
        <button @click=${() => (g.resetLevel(), this.close())}>Reset level</button>
        ${document.fullscreenEnabled
          ? html`<button @click=${() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).then(() => this.draw())}>
              ${document.fullscreenElement ? 'Leave full screen' : 'Full screen'}
            </button>`
          : nothing}
      </div>
      <div class="tabs">
        ${tabBtn('graphics', 'Display')} ${tabBtn('sound', 'Sound')} ${tabBtn('controls', 'Controls')} ${tabBtn('debug', 'Debug')}
        ${tabBtn('credits', 'Credits')}
      </div>
      ${body}
    `;
  }
}
