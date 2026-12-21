import type { ButtonAction } from './actions';

/** Desktop key bindings (KeyboardEvent.code → action). Data, not code. */
export const KEY_BINDINGS: Record<string, ButtonAction> = {
  Space: 'jump',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  // Not Ctrl: Ctrl+W (slide while running) closes the browser tab.
  KeyZ: 'descend',
  Digit1: 'power1',
  Digit2: 'power2',
  Digit3: 'power3',
  Digit4: 'power4',
  Digit5: 'movement',
  KeyE: 'power2',
  KeyR: 'power3',
  KeyF: 'power4',
  KeyC: 'movement',
  KeyV: 'dash',
  KeyX: 'ultimate',
  AltLeft: 'dash',
  KeyQ: 'swap_next',
  KeyG: 'grab',
  Escape: 'pause',
  KeyP: 'pause',
  Tab: 'wheel',
  KeyB: 'sandbox_menu',
  KeyT: 'retry',
};

export const MOVE_KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
} as const;

/** MouseEvent.button → action. */
export const MOUSE_BINDINGS: Record<number, ButtonAction> = {
  0: 'attack',
  2: 'power1',
  3: 'dash', // back thumb button
  4: 'power4', // forward thumb button
};

/** Standard Gamepad mapping (https://w3c.github.io/gamepad/#remapping). */
export const GAMEPAD_BINDINGS: Record<number, ButtonAction> = {
  0: 'jump', // A / Cross
  1: 'movement', // B / Circle
  2: 'attack', // X / Square
  3: 'power3', // Y / Triangle
  4: 'dash', // LB
  5: 'swap_next', // RB
  6: 'power2', // LT
  7: 'power1', // RT
  8: 'wheel', // View / Share: tap = Powers screen, hold = wheel
  9: 'pause', // Start / Options
  10: 'sprint', // L3
  11: 'descend', // R3: slide (and descend in flight)
  12: 'power4', // D-pad up
  13: 'ultimate', // D-pad down
  14: 'sandbox_menu', // D-pad left
  15: 'swap_prev', // D-pad right
};

/** Human-readable hints for the HUD, per device family. */
export const BUTTON_HINTS: Record<'desktop' | 'gamepad', Partial<Record<ButtonAction, string>>> = {
  desktop: {
    attack: 'LMB',
    power1: 'RMB',
    power2: 'E',
    power3: 'R',
    power4: 'F',
    movement: 'C',
    dash: 'V',
    ultimate: 'X',
    swap_next: 'Q',
    wheel: 'Tab',
    grab: 'G',
    jump: 'Space',
    sprint: 'Shift',
    descend: 'Z',
    retry: 'T',
  },
  gamepad: {
    attack: 'X',
    power1: 'RT',
    power2: 'LT',
    power3: 'Y',
    power4: 'D-pad up',
    descend: 'R3',
    movement: 'B',
    dash: 'LB',
    swap_next: 'RB',
    swap_prev: 'D-pad right',
    wheel: 'View',
    ultimate: 'D-pad down',
    jump: 'A',
    sprint: 'L3',
  },
};
