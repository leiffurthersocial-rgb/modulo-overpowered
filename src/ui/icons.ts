import { svg, type SVGTemplateResult } from 'lit-html';

/** Simple bold glyphs for power slots (stroke = currentColor). */
const ICONS: Record<string, SVGTemplateResult> = {
  flight: svg`<path d="M4 20 L16 8 L28 20" /><path d="M8 26 L16 18 L24 26" />`,
  strength: svg`<rect x="3" y="12" width="5" height="8" rx="1"/><rect x="24" y="12" width="5" height="8" rx="1"/><rect x="8" y="9" width="4" height="14" rx="1"/><rect x="20" y="9" width="4" height="14" rx="1"/><path d="M12 16 H20"/>`,
  blast: svg`<circle cx="16" cy="16" r="5"/><path d="M16 3 V8 M16 24 V29 M3 16 H8 M24 16 H29 M7 7 L10.5 10.5 M21.5 21.5 L25 25 M25 7 L21.5 10.5 M10.5 21.5 L7 25"/>`,
  slam: svg`<path d="M16 3 V17 M10 11 L16 17 L22 11"/><path d="M4 26 H28"/><path d="M6 21 L9 24 M26 21 L23 24"/>`,
  dash: svg`<path d="M14 8 L24 16 L14 24"/><path d="M3 11 H11 M5 16 H13 M3 21 H11"/>`,
  generic: svg`<circle cx="16" cy="16" r="9"/>`,
};

export function icon(id: string, color = 'currentColor'): SVGTemplateResult {
  return svg`<svg viewBox="0 0 32 32" fill="none" stroke=${color} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id] ?? ICONS.generic}</svg>`;
}
