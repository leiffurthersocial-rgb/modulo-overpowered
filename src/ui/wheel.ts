import { html, render, svg } from 'lit-html';
import type { Game } from '../game/Game';
import type { TouchControls } from './touchControls';
import { CATEGORY_LIST } from '../content/powers';
import { icon } from './icons';
import { categoryColor } from './theme';

const HOLD_TO_OPEN = 0.18; // seconds; a shorter press is a tap (Powers screen)
const RADIUS = 120; // max cursor distance, px
const DEAD_ZONE = 36; // px; releasing inside cancels
const R_IN = 40;
const R_OUT = 98;
const R_LABEL = 69;
const PAD_ON = 0.45;

const N = CATEGORY_LIST.length;
const STEP = 360 / N;

function pt(r: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
}

/** Annular sector for wedge `i`; wedge 0 is centred at the top, going clockwise. */
function wedgePath(i: number): string {
  const gap = 2.4;
  const a0 = -90 + i * STEP - STEP / 2 + gap / 2;
  const a1 = a0 + STEP - gap;
  return `M ${pt(R_OUT, a0)} A ${R_OUT} ${R_OUT} 0 0 1 ${pt(R_OUT, a1)} L ${pt(R_IN, a1)} A ${R_IN} ${R_IN} 0 0 0 ${pt(R_IN, a0)} Z`;
}

/**
 * Quick-swap radial wheel (hold Tab / gamepad button 8 / long-press the touch
 * category badge). Direction picks a category wedge; releasing selects it, and
 * releasing in the centre dead zone cancels. Time slows while it is open.
 */
export class QuickWheel {
  private readonly root: HTMLElement;
  private readonly wedges: SVGElement[] = [];
  private readonly labels: HTMLElement[] = [];
  private readonly nameEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  open = false;
  private hl = -1;
  private curX = 0;
  private curY = 0;
  private touchMode = false;
  private padActive = false;
  private holding = false;
  private holdTime = 0;
  private prevSlowMo = false;

  constructor(
    parent: HTMLElement,
    private readonly game: Game,
    private readonly touch: TouchControls,
    /** Called when the wheel key is tapped instead of held. */
    private readonly onTap: () => void,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'wheel';
    this.root.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.root);
    render(
      html`<div class="wheel-ring">
        <svg viewBox="-100 -100 200 200">${CATEGORY_LIST.map((_, i) => svg`<path class="wedge" d=${wedgePath(i)}></path>`)}</svg>
        ${CATEGORY_LIST.map((c, i) => {
          const a = ((-90 + i * STEP) * Math.PI) / 180;
          const left = 50 + (R_LABEL * Math.cos(a)) / 2;
          const top = 50 + (R_LABEL * Math.sin(a)) / 2;
          return html`<div class="wlabel" style="left:${left.toFixed(2)}%;top:${top.toFixed(2)}%">${icon(c.icon, 'currentColor', 2.4)}<span>${c.name}</span></div>`;
        })}
        <div class="wcenter"><div class="wname"></div><div class="whint"></div></div>
      </div>`,
      this.root,
    );
    this.wedges.push(...this.root.querySelectorAll<SVGElement>('.wedge'));
    this.labels.push(...this.root.querySelectorAll<HTMLElement>('.wlabel'));
    this.nameEl = this.root.querySelector('.wname')!;
    this.hintEl = this.root.querySelector('.whint')!;
    // Without pointer lock (headless, lock refused) the raw mouse position drives the wheel.
    window.addEventListener('mousemove', (e) => {
      if (this.open && !this.touchMode && !document.pointerLockElement) {
        this.curX += e.movementX;
        this.curY += e.movementY;
        this.clamp();
      }
    });
    touch.onWheel = (o) => (o ? this.openTouch() : this.close(true));
  }

  /** Per-frame: hold detection, cursor tracking. Allocation-free. */
  update(dt: number, menusOpen: boolean): void {
    const input = this.game.input;
    if (input.takePress('wheel')) {
      this.holding = true;
      this.holdTime = 0;
    }
    if (this.open && (menusOpen || this.game.paused)) {
      this.close(false);
      this.holding = false;
      return;
    }
    if (this.holding && !this.touchMode) {
      if (input.isDown('wheel')) {
        this.holdTime += dt;
        if (!this.open && this.holdTime >= HOLD_TO_OPEN && !menusOpen && !this.touch.isEditing) this.show(false);
      } else {
        this.holding = false;
        if (this.open) this.close(true);
        else if (!this.touch.isEditing) this.onTap();
      }
    }
    if (!this.open) return;
    this.track();
  }

  private openTouch(): void {
    if (this.open || this.touch.isEditing) return;
    this.show(true);
  }

  private show(touch: boolean): void {
    this.touchMode = touch;
    this.open = true;
    this.curX = 0;
    this.curY = 0;
    this.padActive = false;
    this.prevSlowMo = this.game.sandbox.slowMo;
    this.game.setSlowMo(true);
    const cur = this.game.loadout.primary.id;
    for (let i = 0; i < N; i++) {
      const c = CATEGORY_LIST[i]!;
      const col = categoryColor(c);
      this.wedges[i]!.style.setProperty('--c', col);
      this.labels[i]!.style.setProperty('--c', col);
      this.labels[i]!.classList.toggle('current', c.id === cur);
    }
    this.hl = -2; // force first paint
    this.setHighlight(-1);
    this.root.classList.add('open');
  }

  private close(select: boolean): void {
    if (!this.open) return;
    this.open = false;
    this.touchMode = false;
    this.root.classList.remove('open');
    this.game.setSlowMo(this.prevSlowMo);
    if (select && this.hl >= 0) this.game.setCategory(CATEGORY_LIST[this.hl]!.id);
  }

  private clamp(): void {
    const len = Math.hypot(this.curX, this.curY);
    if (len > RADIUS) {
      this.curX = (this.curX / len) * RADIUS;
      this.curY = (this.curY / len) * RADIUS;
    }
  }

  private track(): void {
    const g = this.game;
    if (this.touchMode) {
      this.curX = this.touch.wheelDrag.x;
      this.curY = this.touch.wheelDrag.y;
      this.clamp();
    } else {
      // Mouse (pointer-locked): the look delta the input system gathered, converted back to pixels.
      const s = g.look.sensitivity;
      const inv = g.look.invertY ? 1 : -1;
      let sx = 0;
      let sy = 0;
      if (g.gamepad.connected && navigator.getGamepads) {
        const pads = navigator.getGamepads();
        const pad = pads[0] ?? pads[1] ?? pads[2] ?? pads[3];
        if (pad) {
          // Right stick, or left stick when it is pushed further.
          const rx = pad.axes[2] ?? 0;
          const ry = pad.axes[3] ?? 0;
          const lx = pad.axes[0] ?? 0;
          const ly = pad.axes[1] ?? 0;
          const useL = Math.hypot(lx, ly) > Math.hypot(rx, ry);
          sx = useL ? lx : rx;
          sy = useL ? ly : ry;
        }
      }
      if (Math.hypot(sx, sy) > PAD_ON) {
        this.padActive = true;
        this.curX = sx * RADIUS;
        this.curY = sy * RADIUS;
        this.clamp();
      } else {
        if (this.padActive) {
          this.padActive = false;
          this.curX = 0;
          this.curY = 0;
        }
        this.curX += -g.input.lookX / s;
        this.curY += (g.input.lookY * inv) / s;
        this.clamp();
      }
      // Keep the camera still while the wheel is up.
      g.input.consumeLook();
    }
    let idx = -1;
    if (Math.hypot(this.curX, this.curY) > DEAD_ZONE) {
      const deg = (Math.atan2(this.curY, this.curX) * 180) / Math.PI;
      const rel = (((deg + 90 + STEP / 2) % 360) + 360) % 360;
      idx = Math.min(N - 1, Math.floor(rel / STEP));
    }
    this.setHighlight(idx);
  }

  private setHighlight(i: number): void {
    if (i === this.hl) return;
    if (this.hl >= 0) {
      this.wedges[this.hl]!.classList.remove('on');
      this.labels[this.hl]!.classList.remove('on');
    }
    this.hl = i;
    if (i >= 0) {
      this.wedges[i]!.classList.add('on');
      this.labels[i]!.classList.add('on');
      const c = CATEGORY_LIST[i]!;
      this.nameEl.textContent = c.name;
      this.nameEl.style.color = categoryColor(c);
      this.hintEl.textContent = 'Release to select';
    } else {
      this.nameEl.textContent = 'Quick swap';
      this.nameEl.style.color = '';
      this.hintEl.textContent = this.touchMode ? 'Drag to choose' : 'Move to choose, release to cancel';
    }
  }
}
