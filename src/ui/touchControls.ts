import { html, render } from 'lit-html';
import type { Game } from '../game/Game';
import { InputSource, type ButtonAction } from '../input/actions';
import { icon } from './icons';

const TOUCH_LOOK_SCALE = 2.4; // touch drags need more gain than mice

interface Btn {
  action: ButtonAction;
  /** Position in the button cluster (px from cluster's bottom-right, scaled). */
  right: number;
  bottom: number;
  size: number;
  slot?: number;
  label?: string;
}

/** Thumb cluster around the bottom-right corner. */
const BUTTONS: Btn[] = [
  { action: 'jump', right: 0, bottom: 0, size: 84, label: 'Jump' },
  { action: 'power1', right: 96, bottom: 4, size: 70, slot: 0 },
  { action: 'power2', right: 84, bottom: 86, size: 70, slot: 1 },
  { action: 'power3', right: 10, bottom: 104, size: 70, slot: 2 },
  { action: 'power4', right: 176, bottom: 6, size: 62, slot: 3 },
  { action: 'fly_toggle', right: 176, bottom: 84, size: 56, slot: 4 },
  { action: 'descend', right: 10, bottom: 190, size: 56, label: 'Down' },
  { action: 'sprint', right: 92, bottom: 172, size: 56, label: 'Boost' },
];

/**
 * iPad controls: floating left stick, right-side drag-to-look, big thumb buttons.
 * Multi-touch safe (each pointer tracked independently), respects safe areas,
 * and blocks Safari gestures (pinch, double-tap zoom, overscroll) on the canvas.
 */
export class TouchControls {
  private readonly root: HTMLElement;
  private stickEl!: HTMLElement;
  private knobEl!: HTMLElement;
  private movePointer = -1;
  private moveOrigin = { x: 0, y: 0 };
  private readonly lookPointers = new Map<number, { x: number; y: number }>();
  private btnEls: HTMLElement[] = [];
  private readonly btnPointers = new Map<number, ButtonAction>();
  private renderedVersion = -1;
  active = false;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.style.display = 'none';
    parent.appendChild(this.root);
    // Block iOS pinch/gesture zoom globally.
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  }

  setScale(s: number): void {
    document.documentElement.style.setProperty('--touch', String(s));
  }

  enable(): void {
    if (this.active) return;
    this.active = true;
    this.root.style.display = '';
    window.addEventListener('pointermove', this.onMove, { passive: false });
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    this.rebuild();
  }

  setVisible(v: boolean): void {
    if (this.active) this.root.style.display = v ? '' : 'none';
    if (!v) this.releaseAll();
  }

  private releaseAll(): void {
    for (const a of this.btnPointers.values()) this.game.input.setButton(a, InputSource.Touch, false);
    this.btnPointers.clear();
    this.lookPointers.clear();
    this.movePointer = -1;
    this.game.input.setMove(InputSource.Touch, 0, 0);
    if (this.stickEl) this.stickEl.style.opacity = '0.5';
  }

  private rebuild(): void {
    const l = this.game.loadout;
    render(
      html`
        <div class="move-zone" @pointerdown=${this.moveDown}></div>
        <div class="look-zone" @pointerdown=${this.lookDown}></div>
        <div class="stick" style="opacity:0.5"><div class="knob"></div></div>
        <div class="tbtns">
          ${BUTTONS.map((b) => {
            const def = b.slot === undefined ? null : b.slot === 4 ? l.movement : l.slots[b.slot];
            if (b.slot !== undefined && !def) return '';
            return html`<button
              class="tbtn"
              data-action=${b.action}
              style="right:calc(${b.right}px * var(--touch));bottom:calc(${b.bottom}px * var(--touch));--s:${b.size}px;${def ? `border-color:${def.color}` : ''}"
              @pointerdown=${(e: PointerEvent) => this.btnDown(e, b.action)}
              aria-label=${def?.name ?? b.label ?? b.action}
            >
              ${def ? icon(def.icon, def.color) : b.label}
              ${def ? html`<div class="cd"></div>` : ''}
            </button>`;
          })}
        </div>
      `,
      this.root,
    );
    this.stickEl = this.root.querySelector('.stick')!;
    this.knobEl = this.root.querySelector('.knob')!;
    this.btnEls = [...this.root.querySelectorAll<HTMLElement>('.tbtn')];
    this.renderedVersion = l.version;
  }

  private btnDown(e: PointerEvent, action: ButtonAction): void {
    e.preventDefault();
    this.btnPointers.set(e.pointerId, action);
    this.game.input.setButton(action, InputSource.Touch, true);
    (e.currentTarget as HTMLElement).classList.add('pressed');
    // Holding a power button also lets that finger steer aim (charge-and-aim).
    this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  private readonly moveDown = (e: PointerEvent): void => {
    e.preventDefault();
    if (this.movePointer !== -1) return;
    this.movePointer = e.pointerId;
    this.moveOrigin = { x: e.clientX, y: e.clientY };
    this.stickEl.style.left = `${e.clientX}px`;
    this.stickEl.style.top = `${e.clientY}px`;
    this.stickEl.style.opacity = '1';
    this.knobEl.style.transform = 'translate(-50%, -50%)';
  };

  private readonly lookDown = (e: PointerEvent): void => {
    e.preventDefault();
    this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerId === this.movePointer) {
      e.preventDefault();
      const r = (75 * Number(getComputedStyle(document.documentElement).getPropertyValue('--touch') || 1)) || 75;
      let dx = e.clientX - this.moveOrigin.x;
      let dy = e.clientY - this.moveOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > r) {
        dx = (dx / len) * r;
        dy = (dy / len) * r;
      }
      this.knobEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const nx = dx / r;
      const ny = -dy / r;
      const mag = Math.hypot(nx, ny);
      const dead = 0.12;
      const k = mag < dead ? 0 : (mag - dead) / (1 - dead) / Math.max(mag, 1e-6);
      this.game.input.setMove(InputSource.Touch, nx * k, ny * k);
      // Push the stick all the way to sprint.
      this.game.input.setButton('sprint', InputSource.Touch, mag > 0.97 && this.game.player.mode !== 'flight');
      return;
    }
    const lp = this.lookPointers.get(e.pointerId);
    if (lp) {
      e.preventDefault();
      const s = this.game.look.sensitivity * TOUCH_LOOK_SCALE;
      this.game.input.addLook(-(e.clientX - lp.x) * s, (this.game.look.invertY ? 1 : -1) * (e.clientY - lp.y) * s);
      lp.x = e.clientX;
      lp.y = e.clientY;
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.movePointer) {
      this.movePointer = -1;
      this.game.input.setMove(InputSource.Touch, 0, 0);
      this.game.input.setButton('sprint', InputSource.Touch, false);
      this.stickEl.style.opacity = '0.5';
      this.stickEl.style.left = '';
      this.stickEl.style.top = '';
      this.knobEl.style.transform = 'translate(-50%, -50%)';
    }
    this.lookPointers.delete(e.pointerId);
    const action = this.btnPointers.get(e.pointerId);
    if (action) {
      this.btnPointers.delete(e.pointerId);
      if (![...this.btnPointers.values()].includes(action)) this.game.input.setButton(action, InputSource.Touch, false);
      for (const el of this.btnEls) if (el.dataset.action === action) el.classList.remove('pressed');
    }
  };

  update(): void {
    if (!this.active) return;
    const l = this.game.loadout;
    if (this.renderedVersion !== l.version) this.rebuild();
    for (const el of this.btnEls) {
      const a = el.dataset.action;
      const slot = a === 'fly_toggle' ? l.movement : a?.startsWith('power') ? l.slots[Number(a.slice(5)) - 1] : null;
      if (slot) el.style.setProperty('--cd', l.cooldownFraction(slot).toFixed(3));
    }
  }
}
