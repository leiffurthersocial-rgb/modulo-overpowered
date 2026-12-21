import { svg, type SVGTemplateResult } from 'lit-html';

/**
 * Bold stroke glyphs (32×32, stroke = color). Each element has its own shape
 * language so icons stay distinguishable without color (colorblind mode):
 * fire = curved flames, lightning = zigzags, frost = straight crystal lines,
 * kinetic = arcs and impact lines.
 */
const ICONS: Record<string, SVGTemplateResult> = {
  // ---- categories
  cat_fire: svg`<path d="M16 29c-6 0-9-4.5-9-9 0-5 4-7 5-12 3 2 4 5 4 7 1-2 1-4 0-7 5 3 9 7 9 12 0 5-3 9-9 9z"/><path d="M16 29c-2.5 0-4-2-4-4 0-3 3-4 4-7 2 2 4 4 4 7 0 2-1.5 4-4 4z"/>`,
  cat_lightning: svg`<path d="M19 3 L8 18 H16 L13 29 L24 13 H16 Z"/>`,
  cat_frost: svg`<path d="M16 3 V29 M4.7 9.5 L27.3 22.5 M4.7 22.5 L27.3 9.5"/><path d="M12.5 5 L16 8.5 L19.5 5 M12.5 27 L16 23.5 L19.5 27"/>`,
  cat_kinetic: svg`<path d="M9 22 C5 17 6 10 11 7"/><path d="M23 22 C27 17 26 10 21 7"/><circle cx="16" cy="15" r="4.5"/><path d="M16 22 V29 M11 26 L8 29 M21 26 L24 29"/>`,
  cat_gravity: svg`<circle cx="16" cy="16" r="4"/><path d="M5 16 a11 5 0 0 0 22 0 M27 16 a11 5 0 0 0 -22 0" transform="rotate(-25 16 16)"/>`,
  cat_shadow: svg`<path d="M22 5 a11 11 0 1 0 5 17 a9 9 0 0 1 -5 -17z"/><path d="M9 27 c2 -2 4 -2 6 0 M17 29 c2 -2 4 -2 6 0"/>`,
  cat_earth: svg`<path d="M3 26 L11 12 L16 19 L21 9 L29 26 Z"/><path d="M8 26 l3 -4 M19 26 l2 -5"/>`,
  cat_water: svg`<path d="M16 4 C11 12 8 16 8 20 a8 8 0 0 0 16 0 C24 16 21 12 16 4z"/><path d="M12 21 a4 4 0 0 0 4 4"/>`,
  cat_air: svg`<path d="M4 11 H20 a4 4 0 1 0 -4 -4"/><path d="M4 17 H25 a4 4 0 1 1 -4 4"/><path d="M4 23 H13"/>`,
  rooted: svg`<path d="M16 4 V18 M16 18 L9 28 M16 18 L23 28 M16 18 V29"/><path d="M10 9 h12"/>`,
  dread: svg`<path d="M4 16 C9 8 23 8 28 16 C23 24 9 24 4 16z"/><circle cx="16" cy="16" r="3.5"/>`,
  // ---- earth / water / air / shadow signature powers (own shape language: earth = blocky slabs,
  // water = waves and drops, air = open swirls, shadow = crescents and eyes)
  fissure: svg`<path d="M3 28 H29"/><path d="M5 28 V22 H9 V28 M11 28 V17 H15 V28 M17 28 V12 H21 V28 M23 28 V7 H27 V28"/>`,
  boulder_roll: svg`<circle cx="18" cy="16" r="9"/><path d="M13 11 L18 16 L15 22 M18 16 L25 14"/><path d="M3 12 H7 M2 17 H6 M3 22 H7"/>`,
  pillar_launch: svg`<rect x="11" y="16" width="10" height="13"/><path d="M16 12 V3 M12 7 L16 3 L20 7"/><circle cx="16" cy="13" r="1.6"/>`,
  earth_spike: svg`<path d="M3 28 H29"/><path d="M9 28 L16 5 L23 28"/><path d="M12.5 18 L16 20 L19.5 17"/><path d="M5 23 l3 -3 M27 23 l-3 -3"/>`,
  rampart: svg`<path d="M4 28 V12 H8 V9 H12 V12 H20 V9 H24 V12 H28 V28 Z"/><path d="M4 20 H28 M12 20 V28 M20 12 V20"/>`,
  stone_prison: svg`<path d="M6 28 V10 L10 6 M26 28 V10 L22 6 M12 28 V5 M20 28 V5 M16 28 V4"/><path d="M3 28 H29"/>`,
  riptide: svg`<path d="M3 20 c4-6 8-6 12 0 s8 6 12 0"/><path d="M20 9 L28 14 L20 19"/><path d="M4 26 h8 M16 26 h8"/>`,
  tidal_wave: svg`<path d="M3 26 C6 26 7 20 10 14 C14 5 24 4 27 10 C23 8 19 11 20 16 C21 20 25 20 27 18"/><path d="M3 29 H29"/>`,
  flood: svg`<path d="M3 13 c3-3 5-3 8 0 s5 3 8 0 s5-3 8 0"/><path d="M3 20 c3-3 5-3 8 0 s5 3 8 0 s5-3 8 0"/><path d="M3 27 c3-3 5-3 8 0 s5 3 8 0 s5-3 8 0"/><path d="M16 3 c-2 3-3 4-3 5.5 a3 3 0 0 0 6 0 c0-1.5-1-2.5-3-5.5z"/>`,
  air_blast: svg`<path d="M4 16 H12"/><path d="M14 8 c6 0 10 4 10 8 s-4 8-10 8"/><path d="M19 11 c3 1 5 3 5 5 s-2 4-5 5"/><path d="M27 7 l2 -2 M27 25 l2 2"/>`,
  tornado: svg`<path d="M4 6 H28 M7 11 H25 M10 16 H22 M12 21 H20 M14 26 H18"/><path d="M15 29 h2"/>`,
  updraft: svg`<path d="M4 29 H28"/><path d="M10 25 c-3-5 3-7 0-12 s3-7 0-10 M22 25 c3-5-3-7 0-12 s-3-7 0-10"/><path d="M13 8 L16 4 L19 8 M16 4 V22"/>`,
  thousand_cuts: svg`<path d="M5 9 L27 23 M7 25 L25 6 M4 17 L28 14 M14 4 L19 28"/>`,
  pressure_drop: svg`<circle cx="16" cy="16" r="3"/><path d="M16 4 V9 M16 23 V28 M4 16 H9 M23 16 H28"/><path d="M13 7 L16 10 L19 7 M13 25 L16 22 L19 25 M7 13 L10 16 L7 19 M25 13 L22 16 L25 19"/>`,
  night_snare: svg`<ellipse cx="16" cy="25" rx="12" ry="4"/><path d="M9 24 c-1-5 1-9 3-12 M16 23 V8 M23 24 c1-5-1-9-3-12"/><path d="M10 12 l2 0 l0 -2 M14 8 l2 -2 l2 2 M22 12 l-2 0 l0 -2"/>`,
  cleave: svg`<path d="M5 27 L27 5"/><path d="M4 18 L14 28" opacity="0.7"/><path d="M18 4 L28 14" opacity="0.7"/><path d="M9 9 c2-1 4-1 5 0"/>`,
  overdrive: svg`<circle cx="16" cy="16" r="11"/><path d="M17 7 L11 17 H16 L14 25 L21 14 H16 Z"/>`,
  // ---- gravity powers
  singularity: svg`<circle cx="16" cy="16" r="3.5"/><path d="M16 4 C24 4 28 10 26 16 M28 16 C28 24 22 28 16 26 M16 28 C8 28 4 22 6 16 M4 16 C4 8 10 4 16 6"/>`,
  uplift: svg`<path d="M4 27 H28"/><path d="M10 22 V9 M6 13 L10 9 L14 13 M22 22 V9 M18 13 L22 9 L26 13"/><rect x="12.5" y="15" width="7" height="6" rx="1"/>`,
  crush: svg`<path d="M4 28 H28"/><path d="M16 4 V17 M11 12 L16 17 L21 12"/><path d="M8 24 L11 21 M24 24 L21 21 M16 24 V21"/>`,
  zero_g: svg`<path d="M6 26 C10 26 12 6 22 6"/><circle cx="22" cy="6" r="2"/><path d="M5 12 h4 M24 15 h4 M8 19 h3"/>`,
  fist_gravity: svg`<path d="M7 14 h12 a3 3 0 0 1 0 6 H17 a3 3 0 0 1 0 6 H9 a2 2 0 0 1-2-2 Z M11 14 V10 M15 14 V10 M19 14 v-3"/><circle cx="26" cy="9" r="2.5"/><path d="M21 9 a5 2.4 0 0 0 10 0"/>`,
  weightless: svg`<circle cx="16" cy="12" r="5"/><path d="M9 24 h14 M12 28 h8 M16 17 v3"/>`,
  // ---- fire powers
  fireball: svg`<circle cx="20" cy="13" r="6.5"/><path d="M14.5 17 L5 26 M13 13 L4 17 M17.5 19 L12 28"/>`,
  flame_stream: svg`<path d="M4 16 L28 7 M4 16 L28 25"/><path d="M14 16 c3-3 6-2 8-5 M15 17.5 c3 2 7 1 9 4"/>`,
  inferno_ring: svg`<ellipse cx="16" cy="21" rx="12" ry="5"/><path d="M8 19 c-1-4 2-5 1-9 3 2 3 5 2 8 M16 16 c-1-5 2-7 1-12 3 3 4 7 2 11 M24 19 c1-4-2-5-1-9 -3 2-3 5-2 8"/>`,
  // ---- lightning powers
  arc_bolt: svg`<circle cx="5" cy="23" r="2.5"/><circle cx="27" cy="9" r="2.5"/><path d="M7.5 22 L13 14 L17 19 L24.5 10"/><path d="M27 12 L25 20 L29 24"/>`,
  thunder_strike: svg`<path d="M8 12 a5 5 0 0 1 2-8 a6 6 0 0 1 11 0 a4.5 4.5 0 0 1 3 8 Z"/><path d="M17 13 L12 21 H18 L14 28"/><path d="M6 29 H26"/>`,
  static_dash: svg`<path d="M17 8 L27 16 L17 24"/><path d="M3 12 L7 10 L9 14 L13 12 M3 20 L7 18 L9 22 L13 20"/>`,
  // ---- frost powers
  ice_shard: svg`<path d="M16 3 L20 11 L16 19 L12 11 Z M6 12 L9 18 L6 24 L3 18 Z M26 12 L29 18 L26 24 L23 18 Z"/>`,
  frost_nova: svg`<path d="M16 9 L20 16 L16 23 L12 16 Z"/><path d="M16 3 V7 M16 25 V29 M4 16 H8 M24 16 H28 M7.5 7.5 L10 10 M24.5 24.5 L22 22 M24.5 7.5 L22 10 M7.5 24.5 L10 22"/>`,
  ice_wall: svg`<path d="M4 28 V16 L8 9 L12 16 L16 6 L20 16 L24 10 L28 16 V28 Z"/><path d="M4 22 H28 M12 22 V28 M20 22 V28"/>`,
  // ---- kinetic powers
  grab: svg`<path d="M9 17 V8 a2 2 0 0 1 4 0 V15 M13 7 a2 2 0 0 1 4 0 V15 M17 8 a2 2 0 0 1 4 0 V16 M21 11 a2 2 0 0 1 4 0 V19 c0 6-4 9-8 9 -4 0-6-2-8-5 l-3-5 a2 2 0 0 1 3.5-2 L9 17"/>`,
  slam: svg`<path d="M16 3 V17 M10 11 L16 17 L22 11"/><path d="M4 26 H28"/><path d="M6 21 L9 24 M26 21 L23 24"/>`,
  force_push: svg`<path d="M5 9 V23"/><path d="M11 8 C15 12 15 20 11 24 M17 6 C22 11 22 21 17 26 M23 4 C29 10 29 22 23 28"/>`,
  // ---- basic attacks (fist + element mark)
  fist_fire: svg`<path d="M7 14 h12 a3 3 0 0 1 0 6 H17 a3 3 0 0 1 0 6 H9 a2 2 0 0 1-2-2 Z M11 14 V10 M15 14 V10 M19 14 v-3"/><path d="M25 12 c2-2 1-4 0-6 3 1 4 4 3 6 -0.5 1.5-2 2-3 0z"/>`,
  fist_lightning: svg`<path d="M7 14 h12 a3 3 0 0 1 0 6 H17 a3 3 0 0 1 0 6 H9 a2 2 0 0 1-2-2 Z M11 14 V10 M15 14 V10 M19 14 v-3"/><path d="M27 4 L23 10 H27 L24 16"/>`,
  fist_frost: svg`<path d="M7 14 h12 a3 3 0 0 1 0 6 H17 a3 3 0 0 1 0 6 H9 a2 2 0 0 1-2-2 Z M11 14 V10 M15 14 V10 M19 14 v-3"/><path d="M25.5 4 V14 M21.2 6.5 L29.8 11.5 M21.2 11.5 L29.8 6.5"/>`,
  fist_kinetic: svg`<path d="M7 14 h12 a3 3 0 0 1 0 6 H17 a3 3 0 0 1 0 6 H9 a2 2 0 0 1-2-2 Z M11 14 V10 M15 14 V10 M19 14 v-3"/><path d="M24 7 C28 10 28 18 24 21 M27 4 C32 9 32 19 27 24"/>`,
  // ---- movement powers
  flare_jump: svg`<path d="M10 26 L22 6 M17 6 H22 V11"/><path d="M6 29 c0-3 2-4 2-6 2 1 3 3 2 5 M13 29 c0-2 1-3 1-4 1.5 1 2 2 1.5 4"/>`,
  ice_slide: svg`<path d="M4 25 H28 M8 29 L12 25 M16 29 L20 25 M24 29 L28 25"/><path d="M8 20 L20 8 M14 8 H20 V14"/>`,
  kinetic_vault: svg`<path d="M16 26 V5 M10 11 L16 5 L22 11"/><path d="M5 29 H27 M8 24 C10 26 12 27 16 27 C20 27 22 26 24 24"/>`,
  volt_lance: svg`<path d="M4 20 L14 16 L12 13 L28 6 L18 15 L21 17 L6 26"/><path d="M3 9 L7 11 M2 14 L6 15"/>`,
  // ---- statuses (small, read above targets)
  flame: svg`<path d="M16 28c-5 0-8-3.5-8-8 0-5 4-7 5-12 3 2 4 5 4 7 1-2 1-4 0-7 5 3 7 7 7 12 0 4.5-3 8-8 8z"/>`,
  bolt: svg`<path d="M19 3 L8 18 H16 L13 29 L24 13 H16 Z"/>`,
  snow: svg`<path d="M16 4 V28 M5.6 10 L26.4 22 M5.6 22 L26.4 10"/>`,
  crystal: svg`<path d="M16 3 L26 10 V22 L16 29 L6 22 V10 Z M6 10 L16 16 L26 10 M16 16 V29"/>`,
  impact: svg`<path d="M16 4 L18.5 12 L27 10 L21 16 L27 22 L18.5 20 L16 28 L13.5 20 L5 22 L11 16 L5 10 L13.5 12 Z"/>`,
  drop: svg`<path d="M16 4 C21 11 24 15 24 20 a8 8 0 0 1-16 0 C8 15 11 11 16 4 Z"/>`,
  // ---- UI
  powers: svg`<circle cx="10" cy="10" r="5"/><circle cx="22" cy="10" r="5"/><circle cx="10" cy="22" r="5"/><path d="M22 17 V27 M17 22 H27"/>`,
  sandbox: svg`<path d="M4 12 L16 5 L28 12 L16 19 Z M4 12 V21 L16 28 V19 M28 12 V21 L16 28"/>`,
  pause: svg`<path d="M11 7 V25 M21 7 V25"/>`,
  swap: svg`<path d="M6 11 H24 L19 6 M26 21 H8 L13 26"/>`,
  close: svg`<path d="M8 8 L24 24 M24 8 L8 24"/>`,
  meteor: svg`<circle cx="21" cy="20" r="5.5"/><path d="M17 16 L5 4 M21 14.5 L13 3 M15.5 20 L4 12"/><path d="M8 29 H30"/>`,
  storm_cell: svg`<path d="M7 13 a5 5 0 0 1 2-8 a6 6 0 0 1 11 0 a4.5 4.5 0 0 1 4 8 Z"/><path d="M11 15 L8 21 H12 L10 26 M20 15 L17 21 H21 L19 26"/><path d="M5 29 H27"/>`,
  cryo_beam: svg`<path d="M4 16 H28"/><path d="M4 12.5 H20 M4 19.5 H20"/><path d="M26 10 V22 M21.8 12.5 L30.2 19.5 M21.8 19.5 L30.2 12.5"/>`,
  barrage: svg`<circle cx="9" cy="16" r="2.5"/><circle cx="17" cy="10" r="2"/><circle cx="17" cy="22" r="2"/><circle cx="25" cy="16" r="2.5"/><path d="M3 16 H5 M11 10 H14 M11 22 H14 M19 16 H21"/>`,
  graviton_grenade: svg`<circle cx="16" cy="18" r="6"/><path d="M5 18 a11 4 0 0 0 22 0" transform="rotate(-15 16 18)"/><path d="M16 4 V8 M10 6 L12 9 M22 6 L20 9"/>`,
  combustion: svg`<path d="M16 29c-4 0-6.5-3-6.5-6.5 0-3.5 3-5 3.5-8.5 2 1.5 3 3.5 3 5 1-1.5 1-3 0-5 3.5 2 6.5 5 6.5 8.5 0 3.5-2.5 6.5-6.5 6.5z"/><path d="M5 8 L9 11 M16 3 V7 M27 8 L23 11 M3 17 H6 M26 17 H29"/>`,
  tesla_coil: svg`<circle cx="16" cy="7" r="3.5"/><path d="M16 10.5 V27 M11 27 H21 M12.5 15 H19.5 M13 20 H19"/><path d="M4 5 L7 8 L5 10 L9 13 M28 5 L25 8 L27 10 L23 13"/>`,
  glacial_spire: svg`<path d="M11 29 V10 L16 3 L21 10 V29"/><path d="M16 3 V29 M4 29 H28"/><path d="M5 22 L11 18 M27 22 L21 18"/>`,
  force_pull: svg`<path d="M27 9 V23"/><path d="M21 8 C17 12 17 20 21 24 M15 6 C10 11 10 21 15 26 M9 4 C3 10 3 22 9 28"/>`,
  gravity_lash: svg`<circle cx="25" cy="8" r="3.5"/><path d="M5 26 C9 20 12 22 14 17 C16 12 19 14 22 10.5"/><path d="M6 13 a5 2.4 0 0 0 10 0" transform="rotate(-30 11 13)"/>`,
  generic: svg`<circle cx="16" cy="16" r="9"/>`,
};

export const ICON_IDS: ReadonlySet<string> = new Set(Object.keys(ICONS));

export function icon(id: string, color = 'currentColor', width = 2.6): SVGTemplateResult {
  return svg`<svg viewBox="0 0 32 32" fill="none" stroke=${color} stroke-width=${width} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id] ?? ICONS.generic}</svg>`;
}

/** Raw markup for imperative DOM (status markers above targets). */
export function iconMarkup(id: string, color: string): string {
  const el = document.createElement('div');
  // lit's svg templates can't be stringified directly; keep a tiny map of paths for status markers.
  el.innerHTML = `<svg viewBox="0 0 32 32" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${STATUS_PATHS[id] ?? ''}</svg>`;
  return el.innerHTML;
}

const STATUS_PATHS: Record<string, string> = {
  flame: '<path d="M16 28c-5 0-8-3.5-8-8 0-5 4-7 5-12 3 2 4 5 4 7 1-2 1-4 0-7 5 3 7 7 7 12 0 4.5-3 8-8 8z"/>',
  bolt: '<path d="M19 3 L8 18 H16 L13 29 L24 13 H16 Z"/>',
  snow: '<path d="M16 4 V28 M5.6 10 L26.4 22 M5.6 22 L26.4 10"/>',
  crystal: '<path d="M16 3 L26 10 V22 L16 29 L6 22 V10 Z M6 10 L16 16 L26 10 M16 16 V29"/>',
  impact: '<path d="M16 4 L18.5 12 L27 10 L21 16 L27 22 L18.5 20 L16 28 L13.5 20 L5 22 L11 16 L5 10 L13.5 12 Z"/>',
  drop: '<path d="M16 4 C21 11 24 15 24 20 a8 8 0 0 1-16 0 C8 15 11 11 16 4 Z"/>',
};
