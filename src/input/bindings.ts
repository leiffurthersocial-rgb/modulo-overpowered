import type { ButtonAction } from './actions';

/** Desktop key bindings (KeyboardEvent.code → action). Data, not code. */
export const KEY_BINDINGS: Record<string, ButtonAction> = {
  Space: 'jump',
  KeyC: 'descend',
  ControlLeft: 'descend',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Digit1: 'power1',
  Digit2: 'power2',
  Digit3: 'power3',
  Digit4: 'power4',
  KeyQ: 'power3',
  KeyE: 'power4',
  KeyF: 'fly_toggle',
  KeyG: 'grab',
  Escape: 'pause',
  KeyP: 'pause',
  Tab: 'sandbox_menu',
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
  1: 'descend', // B / Circle
  2: 'grab', // X / Square
  3: 'fly_toggle', // Y / Triangle
  4: 'power3', // LB
  5: 'power4', // RB
  6: 'power2', // LT
  7: 'power1', // RT
  8: 'sandbox_menu', // Back / Share
  9: 'pause', // Start / Options
  10: 'sprint', // L3
};

/** Human-readable hints for the HUD, per device family. */
export const BUTTON_HINTS: Record<'desktop' | 'gamepad', Partial<Record<ButtonAction, string>>> = {
  desktop: {
    power1: 'LMB',
    power2: 'RMB',
    power3: 'Q',
    power4: 'E',
    fly_toggle: 'F',
    grab: 'G',
    jump: 'Space',
    sprint: 'Shift',
  },
  gamepad: {
    power1: 'RT',
    power2: 'LT',
    power3: 'LB',
    power4: 'RB',
    fly_toggle: 'Y',
    grab: 'X',
    jump: 'A',
  },
};
