/**
 * Gamepad navigation for menus: D-pad / left stick moves focus to the nearest
 * focusable element in that direction, A clicks it, B goes back. Polled from the
 * main loop only while a menu is open (the game ignores the pad then).
 */
const FOCUSABLE = 'button:not([disabled]), input, select, [tabindex="0"]';
const REPEAT_FIRST = 0.35;
const REPEAT = 0.12;

type Dir = 'up' | 'down' | 'left' | 'right';

export class PadNav {
  private prevA = false;
  private prevB = false;
  private held: Dir | null = null;
  private repeatIn = 0;

  constructor(private readonly back: () => void) {}

  /** Call every frame with the open menu's root (null when no menu is open). */
  update(dt: number, root: HTMLElement | null): void {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (const p of pads) if (p && (!pad || p.mapping === 'standard')) pad = p;
    if (!pad) return;
    const btn = (i: number) => !!pad.buttons[i] && (pad.buttons[i]!.pressed || pad.buttons[i]!.value > 0.5);
    if (!root) {
      // Track buttons while closed too, so a held A (jump) isn't read as a click when a menu opens.
      this.prevA = btn(0);
      this.prevB = btn(1);
      this.held = null;
      return;
    }
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    const dir: Dir | null =
      btn(12) || y < -0.6 ? 'up' : btn(13) || y > 0.6 ? 'down' : btn(14) || x < -0.6 ? 'left' : btn(15) || x > 0.6 ? 'right' : null;
    if (dir !== this.held) {
      this.held = dir;
      this.repeatIn = REPEAT_FIRST;
      if (dir) this.move(root, dir);
    } else if (dir) {
      this.repeatIn -= dt;
      if (this.repeatIn <= 0) {
        this.repeatIn = REPEAT;
        this.move(root, dir);
      }
    }
    const a = btn(0);
    const b = btn(1);
    if (a && !this.prevA) {
      const el = document.activeElement;
      if (el instanceof HTMLElement && root.contains(el)) el.click();
      else this.first(root)?.focus();
    }
    if (b && !this.prevB) this.back();
    this.prevA = a;
    this.prevB = b;
  }

  private first(root: HTMLElement): HTMLElement | null {
    return root.querySelector<HTMLElement>(`[aria-pressed="true"], .on, ${FOCUSABLE}`);
  }

  private move(root: HTMLElement, dir: Dir): void {
    const cur = document.activeElement;
    if (!(cur instanceof HTMLElement) || !root.contains(cur)) {
      this.first(root)?.focus();
      return;
    }
    // Range inputs: left/right change the value instead of moving focus.
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (dir === 'left' || dir === 'right')) {
      if (dir === 'left') cur.stepDown();
      else cur.stepUp();
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const r = cur.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of root.querySelectorAll<HTMLElement>(FOCUSABLE)) {
      if (el === cur) continue;
      const o = el.getBoundingClientRect();
      if (o.width === 0 || o.height === 0) continue;
      const dx = o.left + o.width / 2 - cx;
      const dy = o.top + o.height / 2 - cy;
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (along <= 4) continue;
      const score = along + across * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) {
      best.focus();
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
}
