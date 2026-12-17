import { ActionState, InputSource } from './actions';
import { KEY_BINDINGS, MOVE_KEYS, MOUSE_BINDINGS, GAMEPAD_BINDINGS } from './bindings';

export interface LookSettings {
  /** Radians per pixel at sensitivity 1. */
  sensitivity: number;
  invertY: boolean;
}

/** Keyboard + mouse with pointer lock. */
export class KeyboardMouseDevice {
  private readonly held = new Set<string>();
  pointerLocked = false;
  /** When false, input is routed to UI (menus open). */
  enabled = true;

  constructor(
    private readonly state: ActionState,
    private readonly canvas: HTMLElement,
    private readonly look: LookSettings,
  ) {
    window.addEventListener('keydown', this.onKey, { passive: false });
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('blur', () => {
      this.held.clear();
      state.releaseAll();
    });
    canvas.addEventListener('mousedown', this.onMouse);
    window.addEventListener('mouseup', this.onMouse);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // Mouse wheel cycles the primary category (quick-swap).
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled || Math.abs(e.deltaY) < 4) return;
        const a = e.deltaY > 0 ? 'swap_next' : 'swap_prev';
        this.state.setButton(a, InputSource.Mouse, true);
        this.state.setButton(a, InputSource.Mouse, false);
        e.preventDefault();
      },
      { passive: false },
    );
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === canvas;
    });
  }

  requestLock(): void {
    if (document.pointerLockElement === this.canvas) return;
    // Pointer lock can fail (iframes, headless, user gesture rules): never throw.
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      /* ignore */
    }
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const down = e.type === 'keydown';
    const action = KEY_BINDINGS[e.code];
    if (action === 'sandbox_menu' || action === 'debug' || action === 'pause' || action === 'wheel') {
      // Meta actions work even while menus are open.
      if (down && !e.repeat) this.state.setButton(action, InputSource.Keyboard, true);
      if (!down) this.state.setButton(action, InputSource.Keyboard, false);
      e.preventDefault();
      return;
    }
    if (down) this.held.add(e.code);
    else this.held.delete(e.code);
    if (action && this.enabled) {
      if (!(down && e.repeat)) this.state.setButton(action, InputSource.Keyboard, down);
      e.preventDefault();
    } else if (action && !down) {
      this.state.setButton(action, InputSource.Keyboard, false);
    }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  };

  private readonly onMouse = (e: MouseEvent): void => {
    // Thumb buttons would otherwise navigate the browser back/forward.
    if (e.button >= 3) e.preventDefault();
    const action = MOUSE_BINDINGS[e.button];
    if (!action) return;
    const down = e.type === 'mousedown';
    if (down && !this.pointerLocked && this.enabled) {
      // First click only grabs the pointer; don't fire a power.
      this.requestLock();
      return;
    }
    if (down && !this.enabled) return;
    this.state.setButton(action, InputSource.Mouse, down);
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || !this.enabled) return;
    const s = this.look.sensitivity;
    this.state.addLook(-e.movementX * s, (this.look.invertY ? 1 : -1) * e.movementY * s);
  };

  update(): void {
    if (!this.enabled) {
      this.state.setMove(InputSource.Keyboard, 0, 0);
      return;
    }
    const k = (codes: readonly string[]): number => (codes.some((c) => this.held.has(c)) ? 1 : 0);
    this.state.setMove(
      InputSource.Keyboard,
      k(MOVE_KEYS.right) - k(MOVE_KEYS.left),
      k(MOVE_KEYS.forward) - k(MOVE_KEYS.back),
    );
  }
}

const DEADZONE = 0.15;
function deadzone(v: number): number {
  const a = Math.abs(v);
  if (a < DEADZONE) return 0;
  return (Math.sign(v) * (a - DEADZONE)) / (1 - DEADZONE);
}

/** Gamepad API, standard mapping. Polled each frame. */
export class GamepadDevice {
  connected = false;
  enabled = true;
  private readonly prev: boolean[] = [];

  constructor(
    private readonly state: ActionState,
    private readonly look: LookSettings,
  ) {
    window.addEventListener('gamepadconnected', () => (this.connected = true));
    window.addEventListener('gamepaddisconnected', () => {
      this.connected = false;
      state.setMove(InputSource.Gamepad, 0, 0);
    });
  }

  /** Dual-rumble feedback where supported (Chrome; Safari ignores it). */
  rumble(strong: number, weak: number, seconds: number): void {
    if (!this.connected || !navigator.getGamepads) return;
    const pad = navigator.getGamepads().find((p) => p && p.mapping === 'standard');
    const act = (pad as (Gamepad & { vibrationActuator?: { playEffect?(t: string, p: object): Promise<unknown> } }) | undefined)?.vibrationActuator;
    act?.playEffect?.('dual-rumble', { duration: seconds * 1000, strongMagnitude: strong, weakMagnitude: weak })?.catch(() => undefined);
  }

  update(dt: number): void {
    if (!this.connected || !navigator.getGamepads) return;
    const pad = navigator.getGamepads().find((p) => p && p.mapping === 'standard') ?? navigator.getGamepads()[0];
    if (!pad) return;
    const ax = pad.axes;
    if (this.enabled) {
      this.state.setMove(InputSource.Gamepad, deadzone(ax[0] ?? 0), -deadzone(ax[1] ?? 0));
      const rate = 3.2 * (this.look.sensitivity / 0.0022) * dt; // rad/s scaled by sensitivity
      this.state.addLook(-deadzone(ax[2] ?? 0) * rate, (this.look.invertY ? 1 : -1) * deadzone(ax[3] ?? 0) * rate * 0.7);
    } else {
      this.state.setMove(InputSource.Gamepad, 0, 0);
    }
    for (const [idxStr, action] of Object.entries(GAMEPAD_BINDINGS)) {
      const idx = Number(idxStr);
      const btn = pad.buttons[idx];
      const down = !!btn && (btn.pressed || btn.value > 0.5);
      if (down !== (this.prev[idx] ?? false)) {
        // While a menu is open the D-pad navigates it (ui/padNav.ts), so only Start/View stay live.
        const meta = action === 'pause' || action === 'wheel';
        if (this.enabled || meta || !down) this.state.setButton(action, InputSource.Gamepad, down);
        this.prev[idx] = down;
      }
    }
  }
}
