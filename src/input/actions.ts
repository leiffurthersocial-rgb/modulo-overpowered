/**
 * Device-independent action state. Devices write into it each frame; gameplay
 * reads from it. Button edges (pressed/released) are latched until a fixed
 * simulation step consumes them, so taps are never lost at high frame rates
 * or doubled when two fixed steps run in one frame.
 */
export const BUTTON_ACTIONS = [
  'jump',
  'descend',
  'sprint',
  'power1',
  'power2',
  'power3',
  'power4',
  /** The category's movement power. */
  'movement',
  /** Basic attack (always available). */
  'attack',
  /** The category's second movement power (a dash or burst). */
  'dash',
  /** The category's ultimate (needs a full meter). */
  'ultimate',
  /** Unbound: flight is toggled by its own movement power. */
  'fly_toggle',
  'grab',
  'swap_next',
  'swap_prev',
  /** Tap: Powers screen. Hold: quick-swap wheel. */
  'wheel',
  'pause',
  'sandbox_menu',
  /** Time trial: back to the start ring. */
  'retry',
] as const;

export type ButtonAction = (typeof BUTTON_ACTIONS)[number];

interface ButtonState {
  /** Per-source down flags (bitmask) so devices don't clobber each other. */
  sources: number;
  down: boolean;
  pressed: boolean;
  released: boolean;
  /** Real time the button went down (for hold detection). */
  downTime: number;
}

export const InputSource = {
  Keyboard: 1,
  Mouse: 2,
  Touch: 4,
  Gamepad: 8,
  Script: 16,
} as const;
export type InputSource = (typeof InputSource)[keyof typeof InputSource];

export class ActionState {
  private readonly buttons = new Map<ButtonAction, ButtonState>();
  /** Movement intent, x = right, y = forward, magnitude ≤ 1. */
  moveX = 0;
  moveY = 0;
  /** Accumulated look delta in radians since last consumption. */
  lookX = 0;
  lookY = 0;
  /** Per-source raw move contributions (summed in endFrame). */
  private readonly moveBySource = new Map<number, [number, number]>();
  lastSource: number = InputSource.Keyboard;
  now = 0;

  constructor() {
    for (const a of BUTTON_ACTIONS) {
      this.buttons.set(a, { sources: 0, down: false, pressed: false, released: false, downTime: 0 });
    }
  }

  setButton(action: ButtonAction, source: InputSource, down: boolean): void {
    const b = this.buttons.get(action)!;
    const before = b.sources !== 0;
    b.sources = down ? b.sources | source : b.sources & ~source;
    const after = b.sources !== 0;
    if (!before && after) {
      b.pressed = true;
      b.downTime = this.now;
      this.lastSource = source;
    } else if (before && !after) {
      b.released = true;
    }
    b.down = after;
  }

  setMove(source: InputSource, x: number, y: number): void {
    const v = this.moveBySource.get(source);
    if (v) {
      v[0] = x;
      v[1] = y;
    } else {
      this.moveBySource.set(source, [x, y]);
    }
    if (x !== 0 || y !== 0) this.lastSource = source;
  }

  addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  /** Combine per-source movement. Call once per frame before simulation. */
  resolveMove(): void {
    let x = 0;
    let y = 0;
    for (const v of this.moveBySource.values()) {
      x += v[0];
      y += v[1];
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.moveX = x;
    this.moveY = y;
  }

  isDown(a: ButtonAction): boolean {
    return this.buttons.get(a)!.down;
  }

  wasPressed(a: ButtonAction): boolean {
    return this.buttons.get(a)!.pressed;
  }

  wasReleased(a: ButtonAction): boolean {
    return this.buttons.get(a)!.released;
  }

  /** Consumes one action's press edge (UI meta actions). Returns whether it was pressed. */
  takePress(a: ButtonAction): boolean {
    const b = this.buttons.get(a)!;
    const p = b.pressed;
    b.pressed = false;
    return p;
  }

  /** Clears edge latches; called after a fixed step (or a UI frame) consumed them. */
  consumeEdges(): void {
    for (const b of this.buttons.values()) {
      b.pressed = false;
      b.released = false;
    }
  }

  consumeLook(): void {
    this.lookX = 0;
    this.lookY = 0;
  }

  /** Release everything (on blur / pause) to avoid stuck keys. */
  releaseAll(): void {
    for (const b of this.buttons.values()) {
      if (b.down) b.released = true;
      b.sources = 0;
      b.down = false;
    }
    for (const v of this.moveBySource.values()) {
      v[0] = 0;
      v[1] = 0;
    }
  }
}
