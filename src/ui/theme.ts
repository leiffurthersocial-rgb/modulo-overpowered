import { CATEGORIES } from '../content/powers';
import type { CategoryDef, InputType, PowerDef } from '../powers/schema';

/**
 * UI colors per element. The colorblind-safe set (Okabe–Ito) keeps the four
 * elements distinct under protan/deutan/tritan vision; icons differ by shape
 * too, so color is never the only cue.
 */
const COLORBLIND: Record<string, string> = {
  fire: '#e69f00',
  lightning: '#f0e442',
  frost: '#56b4e9',
  kinetic: '#cc79a7',
  gravity: '#009e73',
};

let colorblind = false;

export function setColorblind(on: boolean): void {
  colorblind = on;
  document.documentElement.classList.toggle('cb', on);
}

export function categoryColor(c: CategoryDef | undefined): string {
  if (!c) return '#8a93a0';
  return colorblind ? (COLORBLIND[c.id] ?? c.palette.primary) : c.palette.primary;
}

export function powerUiColor(p: PowerDef | null | undefined): string {
  if (!p) return '#8a93a0';
  return categoryColor(CATEGORIES.get(p.category));
}

export const INPUT_LABEL: Record<InputType, string> = {
  tap: 'Tap',
  hold_charge: 'Hold to charge',
  hold_channel: 'Hold to channel',
  aim_release: 'Aim, then release',
};

/** True when the OS asks for reduced motion. */
export function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}
