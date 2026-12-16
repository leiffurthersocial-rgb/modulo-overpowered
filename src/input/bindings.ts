import type { ButtonAction } from './actions';

/** Desktop key bindings (KeyboardEvent.code → action). Data, not code. */
export const KEY_BINDINGS: Record<string, ButtonAction> = {
  Space: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Digit1: 'power1',
  Digit2: 'power2',
  Digit3: 'power3',
  Digit4: 'power4',
  KeyE: 'power3',
  KeyR: 'power4',
  KeyQ: 'swap_next',
  KeyG: 'grab',
  Escape: 'pause',
  KeyP: 'pause',
  Tab: 'wheel',
  KeyB: 'sandbox_menu',
  Backquote: 'debug',
};

export const MOVE_KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
} as const;

/** MouseEvent.button → action. */
export const MOUSE_BINDINGS: Record<number, ButtonAction> = {
  0: 'power1',
  2: 'power2',
};

/** Standard Gamepad mapping (https://w3c.github.io/gamepad/#remapping). */
export const GAMEPAD_BINDINGS: Record<number, ButtonAction> = {
  0: 'jump', // A / Cross
  1: 'grab', // B / Circle
  2: 'power3', // X / Square
  3: 'power4', // Y / Triangle
  4: 'swap_prev', // LB
  5: 'swap_next', // RB
  6: 'power2', // LT
  7: 'power1', // RT
  8: 'wheel', // Back / Share: tap = Powers screen, hold = wheel
  9: 'pause', // Start / Options
  10: 'sprint', // L3
  12: 'sandbox_menu', // D-pad up
};

/** Human-readable hints for the HUD, per device family. */
export const BUTTON_HINTS: Record<'desktop' | 'gamepad', Partial<Record<ButtonAction, string>>> = {
  desktop: {
    power1: 'LMB',
    power2: 'RMB',
    power3: 'E',
    power4: 'R',
    swap_next: 'Q',
    wheel: 'Tab',
    grab: 'G',
    jump: 'Space',
    sprint: 'Shift',
  },
  gamepad: {
    power1: 'RT',
    power2: 'LT',
    power3: 'X',
    power4: 'Y',
    swap_next: 'RB',
    swap_prev: 'LB',
    wheel: 'View',
    grab: 'B',
    jump: 'A',
  },
};
