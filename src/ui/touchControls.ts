import { html, render } from 'lit-html';
import type { Game } from '../game/Game';
import { InputSource, type ButtonAction } from '../input/actions';
import { icon } from './icons';
import { categoryColor, powerUiColor } from './theme';
import { SLOT_ACTIONS } from '../powers/runtime';
import { CATEGORY_LIST } from '../content/powers';
import { saveSettings } from '../settings/settings';

const TOUCH_LOOK_SCALE = 2.4; // touch drags need more gain than mice
const LONG_PRESS = 0.42;
const SWIPE_PX = 36;
export const SCALE_MIN = 0.6;
export const SCALE_MAX = 1.8;

/** Display names for the layout editor. */
export const TOUCH_BUTTON_NAMES: Readonly<Record<string, string>> = {
  attack: 'Attack',
  p1: 'Power 1',
  p2: 'Power 2',
  p3: 'Power 3',
  p4: 'Power 4',
  jump: 'Jump',
  move: 'Movement power',
  cat: 'Category swap',
};

export interface TouchButtonDef {
  id: string;
  action: ButtonAction | 'category';
  /** Center offset from the attack button's center, px at scale 1 (x leftwards, y upwards). */
  x: number;
  y: number;
  size: number;
  slot?: number;
  label?: string;
}

/**
 * Thumb cluster: an arc around the big attack button (most-used = biggest).
 * Inner arc: powers 1–3. Outer: jump, movement power, slot 4 and the category
 * badge (tap = next category, swipe = next/previous, long-press = wheel).
 */
export const TOUCH_LAYOUT: readonly TouchButtonDef[] = [
  { id: 'attack', action: 'attack', x: 0, y: 0, size: 100, slot: 5 },
  { id: 'p1', action: 'power1', x: 122, y: 2, size: 76, slot: 0 },
  { id: 'p2', action: 'power2', x: 88, y: 88, size: 74, slot: 1 },
  { id: 'p3', action: 'power3', x: 2, y: 122, size: 74, slot: 2 },
  { id: 'jump', action: 'jump', x: 218, y: -4, size: 78, label: 'Jump' },
  { id: 'move', action: 'movement', x: 196, y: 104, size: 66, slot: 4 },
  { id: 'dash', action: 'dash', x: 300, y: 40, size: 64, slot: 6 },
  { id: 'slide', action: 'descend', x: 300, y: -34, size: 58, label: 'Slide' },
  { id: 'p4', action: 'power4', x: 26, y: 220, size: 64, slot: 3 },
  { id: 'cat', action: 'category', x: 128, y: 196, size: 64 },
  { id: 'ult', action: 'ultimate', x: 292, y: 136, size: 70, slot: 7 },
];
/** Attack button center from the screen's bottom-right corner (px at scale 1). */
const ANCHOR = 76;

interface CatGesture {
  pointer: number;
  x: number;
  y: number;
  t: number;
  handled: boolean;
}

/**
 * iPad controls: floating left stick, right-side drag-to-look, arc button
 * cluster. Holding a power button keeps steering aim with that finger, so
 * aim-and-release powers are "drag from the button, release to cast" with the
 * ground preview. Multi-touch safe, respects safe areas, blocks Safari gestures.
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
  private cat: CatGesture | null = null;
  private renderedVersion = -1;
  private editing: string | null = null;
  active = false;
  /** Opens / closes the quick-swap wheel (long-press on the category badge). */
  onWheel: ((open: boolean, pointer: PointerEvent | null) => void) | null = null;
  /** Finger offset (px) from the long-press point while the wheel is open. */
  readonly wheelDrag = { x: 0, y: 0 };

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
    game.events.on('categoryChanged', () => (this.renderedVersion = -1));
  }

  setScale(s: number): void {
    document.documentElement.style.setProperty('--touch', String(s));
    this.renderedVersion = -1;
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

  /** Layout editor mode: buttons are dragged instead of pressed. `null` ends it. */
  setEditing(selected: string | null): void {
    this.editing = selected;
    this.releaseAll();
    this.renderedVersion = -1;
  }

  get isEditing(): boolean {
    return this.editing !== null;
  }

  /** Id of the button selected in the layout editor (null outside edit mode). */
  get selectedId(): string | null {
    return this.editing;
  }

  /** Selects a button in the layout editor (no drag). */
  selectEdit(id: string): void {
    if (this.editing === null || !TOUCH_LAYOUT.some((b) => b.id === id)) return;
    this.editing = id;
    this.renderedVersion = -1;
    this.onEditSelect?.(id);
  }

  getButtonScale(id: string): number {
    return this.game.settings.touchLayout[id]?.scale ?? 1;
  }

  /** Sets one button's scale (clamped 0.6-1.8), re-lays it out and persists. */
  setButtonScale(id: string, scale: number): void {
    const cur = this.game.settings.touchLayout[id] ?? { dx: 0, dy: 0, scale: 1 };
    const sc = Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, scale)) * 100) / 100;
    this.game.settings.touchLayout[id] = { ...cur, scale: sc };
    this.renderedVersion = -1;
    this.saveLayout();
  }

  /** Clears the override of one button, or of all when `id` is null. */
  resetLayout(id: string | null): void {
    if (id === null) this.game.settings.touchLayout = {};
    else delete this.game.settings.touchLayout[id];
    this.renderedVersion = -1;
    this.saveLayout();
  }

  saveLayout(): void {
    saveSettings(this.game.settings);
  }

  private releaseAll(): void {
    for (const a of this.btnPointers.values()) this.game.input.setButton(a, InputSource.Touch, false);
    this.btnPointers.clear();
    this.lookPointers.clear();
    this.movePointer = -1;
    this.cat = null;
    this.game.input.setMove(InputSource.Touch, 0, 0);
    if (this.stickEl) this.stickEl.style.opacity = '0.5';
  }

  /** Position (px from the cluster's bottom-right anchor box) with the player's layout overrides. */
  private placement(b: TouchButtonDef): { right: number; bottom: number; size: number } {
    const o = this.game.settings.touchLayout[b.id];
    const size = b.size * (o?.scale ?? 1);
    return { right: ANCHOR + b.x - size / 2 - (o?.dx ?? 0), bottom: ANCHOR + b.y - size / 2 + (o?.dy ?? 0), size };
  }

  private rebuild(): void {
    const l = this.game.loadout;
    const catColor = categoryColor(l.primary);
    render(
      html`
        <div class="move-zone" @pointerdown=${this.moveDown}></div>
        <div class="look-zone" @pointerdown=${this.lookDown}></div>
        <div class="stick" style="opacity:0.5"><div class="knob"></div></div>
        <div class="tbtns ${this.editing ? 'editing' : ''}">
          ${TOUCH_LAYOUT.map((b) => {
            const p = this.placement(b);
            const def = b.slot === undefined ? null : l.slots[b.slot];
            const color = b.action === 'category' ? catColor : def ? powerUiColor(def) : 'rgba(255,255,255,0.5)';
            const style = `right:calc(${p.right}px * var(--touch));bottom:calc(${p.bottom}px * var(--touch));--s:${p.size}px;--c:${color}`;
            const cls = `tbtn t-${b.id} ${this.editing === b.id ? 'selected' : ''}`;
            const label = b.action === 'category' ? `Category: ${l.primary.name}` : (def?.name ?? b.label ?? b.action);
            if (b.action === 'category') {
              return html`<button class=${cls} data-id=${b.id} style=${style} aria-label=${label} @pointerdown=${(e: PointerEvent) => this.catDown(e, b)}>
                ${icon(l.primary.icon, catColor)}
                <span class="cat-dots">${CATEGORY_LIST.map((c) => html`<i class=${c.id === l.primary.id ? 'on' : ''}></i>`)}</span>
              </button>`;
            }
            return html`<button
              class=${cls}
              data-id=${b.id}
              data-action=${b.action}
              data-slot=${b.slot ?? ''}
              style=${style}
              aria-label=${label}
              @pointerdown=${(e: PointerEvent) => this.btnDown(e, b)}
            >
              <span class="lbl ${b.slot !== undefined && b.slot < 4 ? 'num' : ''}">${b.slot !== undefined && b.slot < 4 ? b.slot + 1 : b.action === 'attack' ? 'ATK' : b.action === 'movement' ? 'MOVE' : b.action === 'dash' ? 'DASH' : b.action === 'ultimate' ? 'ULT' : b.label}</span>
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

  // ------------------------------------------------------------ layout editor drag
  private editDrag: { pointer: number; id: string; x: number; y: number; dx: number; dy: number } | null = null;

  private startEdit(e: PointerEvent, b: TouchButtonDef): void {
    const o = this.game.settings.touchLayout[b.id] ?? { dx: 0, dy: 0, scale: 1 };
    this.editing = b.id;
    this.editDrag = { pointer: e.pointerId, id: b.id, x: e.clientX, y: e.clientY, dx: o.dx, dy: o.dy };
    this.renderedVersion = -1;
    this.onEditSelect?.(b.id);
  }
  /** Editor callback: which button is selected (for the size slider). */
  onEditSelect: ((id: string) => void) | null = null;

  private btnDown(e: PointerEvent, b: TouchButtonDef): void {
    e.preventDefault();
    if (this.editing !== null) {
      this.startEdit(e, b);
      return;
    }
    const action = b.action as ButtonAction;
    this.btnPointers.set(e.pointerId, action);
    this.game.input.setButton(action, InputSource.Touch, true);
    (e.currentTarget as HTMLElement).classList.add('pressed');
    // Holding a power button also steers aim with that finger (drag-to-aim).
    if (b.slot !== undefined && b.slot < 5) this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  private catDown(e: PointerEvent, b: TouchButtonDef): void {
    e.preventDefault();
    if (this.editing !== null) {
      this.startEdit(e, b);
      return;
    }
    this.cat = { pointer: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() / 1000, handled: false };
    (e.currentTarget as HTMLElement).classList.add('pressed');
  }

  private readonly moveDown = (e: PointerEvent): void => {
    e.preventDefault();
    if (this.movePointer !== -1 || this.editing !== null) return;
    this.movePointer = e.pointerId;
    this.moveOrigin = { x: e.clientX, y: e.clientY };
    this.stickEl.style.left = `${e.clientX}px`;
    this.stickEl.style.top = `${e.clientY}px`;
    this.stickEl.style.opacity = '1';
    this.knobEl.style.transform = 'translate(-50%, -50%)';
  };

  private readonly lookDown = (e: PointerEvent): void => {
    e.preventDefault();
    if (this.editing !== null) return;
    this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  private readonly onMove = (e: PointerEvent): void => {
    const ed = this.editDrag;
    if (ed && e.pointerId === ed.pointer) {
      e.preventDefault();
      const s = Number(getComputedStyle(document.documentElement).getPropertyValue('--touch') || 1) || 1;
      const cur = this.game.settings.touchLayout[ed.id] ?? { dx: 0, dy: 0, scale: 1 };
      this.game.settings.touchLayout[ed.id] = { ...cur, dx: ed.dx + (e.clientX - ed.x) / s, dy: ed.dy - (e.clientY - ed.y) / s };
      const b = TOUCH_LAYOUT.find((x) => x.id === ed.id)!;
      const el = this.btnEls.find((x) => x.dataset.id === ed.id);
      if (el) {
        const p = this.placement(b);
        el.style.right = `calc(${p.right}px * var(--touch))`;
        el.style.bottom = `calc(${p.bottom}px * var(--touch))`;
      }
      return;
    }
    const c = this.cat;
    if (c && e.pointerId === c.pointer) {
      e.preventDefault();
      if (this.wheelOpen) {
        this.wheelDrag.x = e.clientX - c.x;
        this.wheelDrag.y = e.clientY - c.y;
        return;
      }
      const dx = e.clientX - c.x;
      if (!c.handled && Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - c.y)) {
        c.handled = true;
        this.game.swapCategory(dx < 0 ? 1 : -1);
      }
      return;
    }
    if (e.pointerId === this.movePointer) {
      e.preventDefault();
      const r = 75 * (Number(getComputedStyle(document.documentElement).getPropertyValue('--touch') || 1) || 1);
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
      this.game.input.setButton('sprint', InputSource.Touch, mag > 0.97);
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
    if (this.editDrag && e.pointerId === this.editDrag.pointer) {
      this.editDrag = null;
      this.saveLayout();
      return;
    }
    const c = this.cat;
    if (c && e.pointerId === c.pointer) {
      if (c.handled === false) this.game.swapCategory(1);
      else if (c.handled && this.wheelOpen) this.onWheel?.(false, e);
      this.wheelOpen = false;
      this.cat = null;
      for (const el of this.btnEls) if (el.dataset.id === 'cat') el.classList.remove('pressed');
      return;
    }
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

  private wheelOpen = false;

  update(): void {
    if (!this.active) return;
    const l = this.game.loadout;
    if (this.renderedVersion !== l.version) this.rebuild();
    // Long-press on the category badge opens the wheel.
    const c = this.cat;
    if (c && !c.handled && performance.now() / 1000 - c.t > LONG_PRESS) {
      c.handled = true;
      this.wheelOpen = true;
      this.wheelDrag.x = 0;
      this.wheelDrag.y = 0;
      this.onWheel?.(true, null);
    }
    const held = this.game.runtime.held;
    for (const el of this.btnEls) {
      const slotStr = el.dataset.slot;
      if (!slotStr) continue;
      const slot = Number(slotStr);
      const def = l.slots[slot];
      if (!def) continue;
      el.style.setProperty('--cd', l.cooldownFraction(def).toFixed(3));
      if (def.role === 'ultimate') {
        const u = l.ultimateReady ? 1 : l.ultCharge;
        el.style.setProperty('--u', u.toFixed(3));
        const st = u >= 1 ? 'ultready' : 'ult';
        if (el.dataset.state !== st) el.dataset.state = st;
        continue;
      }
      const state = held && held.slot === slot ? 'held' : !l.infiniteEnergy && l.energy < l.cost(def) ? 'noenergy' : '';
      if (el.dataset.state !== state) el.dataset.state = state;
    }
  }
}

/** Slot → button action (for tests / docs). */
export const SLOT_BUTTON = SLOT_ACTIONS;
