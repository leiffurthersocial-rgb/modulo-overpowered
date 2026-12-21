/**
 * Level-building helpers: plain functions returning level data (blocks), so layouts stay
 * readable and every building gets the same believable trim. Y up, -Z is north.
 */
export type V3 = [number, number, number];

export interface RawBlock {
  pos: V3;
  size: V3;
  rot?: V3;
  material: string;
  tag?: string;
  collider?: boolean;
  castShadow?: boolean;
}

/** A solid box standing on `base` (default: the ground). */
export const solid = (x: number, z: number, w: number, h: number, d: number, material: string, base = 0, tag?: string): RawBlock => ({
  pos: [x, base + h / 2, z],
  size: [w, h, d],
  material,
  tag,
});

/** Visual-only trim: no collider, so it can never snag the player. */
const trim = (x: number, y: number, z: number, w: number, h: number, d: number, material: string): RawBlock => ({
  pos: [x, y, z],
  size: [w, h, d],
  material,
  tag: 'trim',
  collider: false,
});

/**
 * A building: facade mass, plinth, string course above the shops, corner piers, and a
 * roof with a stone edge. The trim is what catches the light; the mass alone is a box.
 */
export function building(x: number, z: number, w: number, h: number, d: number, material = 'facade', opts: { base?: number; piers?: boolean } = {}): RawBlock[] {
  const stone = material === 'facade' ? 'concreteDark' : 'concrete';
  const course = opts.base ?? (material === 'facadeSlate' ? 6 : 4.4);
  const out: RawBlock[] = [
    { pos: [x, h / 2, z], size: [w, h, d], material, tag: 'building' },
    trim(x, 0.25, z, w + 0.2, 0.5, d + 0.2, 'concreteDark'),
    trim(x, h - 0.24, z, w + 0.56, 0.5, d + 0.56, stone),
    trim(x, h - 0.0, z, w - 0.7, 0.06, d - 0.7, 'roofing'),
  ];
  // Roof dressing on anything low enough to stand on or look down at: a raised coping,
  // membrane seams and a vent block tucked into the north-east corner, off the running line.
  if (h < 45) {
    for (const s of [-1, 1]) {
      out.push(trim(x, h + 0.06, z + s * (d / 2 - 0.05), w + 0.5, 0.14, 0.44, stone));
      out.push(trim(x + s * (w / 2 - 0.05), h + 0.06, z, 0.44, 0.14, d + 0.5, stone));
    }
    for (let sx = -w / 2 + 3; sx < w / 2 - 1; sx += 3) out.push(trim(x + sx, h + 0.035, z, 0.1, 0.03, d - 0.8, 'decorMetal'));
    out.push(solid(x + w / 2 - 1.7, z - d / 2 + 1.4, 1.5, 0.95, 1.1, 'decorMetal', h, 'vent'));
    out.push(solid(x + w / 2 - 3.3, z - d / 2 + 1.4, 0.5, 1.5, 0.5, 'decorLight', h, 'vent'));
  }
  if (h > course + 2) out.push(trim(x, course, z, w + 0.4, 0.28, d + 0.4, stone));
  // Tall towers get intermediate bands, which also give the eye a scale.
  for (let y = course + 22; y < h - 10; y += 22) out.push(trim(x, y, z, w + 0.36, 0.5, d + 0.36, stone));
  if (opts.piers !== false)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(trim(x + sx * (w / 2 - 0.22), h / 2, z + sz * (d / 2 - 0.22), 0.8, h - 0.5, 0.8, stone));
  return out;
}

const CONTAINER_H = 2.6;
/** Freight container stacked `level` high; `axis` is the direction of its long side. */
export function container(x: number, z: number, level: number, axis: 'x' | 'z', color: string, len = 12.2): RawBlock[] {
  const y = level * CONTAINER_H;
  const [w, d] = axis === 'x' ? [len, 2.5] : [2.5, len];
  const out: RawBlock[] = [{ pos: [x, y + CONTAINER_H / 2, z], size: [w, CONTAINER_H - 0.02, d], material: color, tag: 'container' }];
  // Corner posts and rails: the frame every real container has.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(trim(x + sx * (w / 2 - 0.06), y + CONTAINER_H / 2, z + sz * (d / 2 - 0.06), 0.2, CONTAINER_H, 0.2, 'decorMetal'));
  return out;
}

/** Raised garden bed: a low kerb to vault or slide past, planted inside. */
export function gardenBed(x: number, z: number, w: number, d: number, base = 0.16): RawBlock[] {
  const out: RawBlock[] = [solid(x, z, w, 0.5, d, 'concrete', base, 'garden'), trim(x, base + 0.52, z, w - 0.6, 0.1, d - 0.6, 'foliageDark')];
  // Clipped hedges in an uneven rhythm along the long side.
  const alongX = w >= d;
  const len = (alongX ? w : d) - 2;
  [0.06, 0.36, 0.72].forEach((t, i) => {
    const s = len * [0.2, 0.26, 0.22][i]!;
    const p = -len / 2 + t * len + s / 2;
    const across = (i - 1) * 0.5;
    out.push(solid(x + (alongX ? p : across), z + (alongX ? across : p), alongX ? s : 1.3, [0.7, 1, 0.55][i]!, alongX ? 1.3 : s, i === 1 ? 'foliage' : 'foliageDark', base + 0.5, 'garden'));
  });
  return out;
}

/** Slim walkway canopy: shade below, a running line on top (3.2 m, one jump + mantle). */
export function canopy(x: number, z: number, len: number, axis: 'x' | 'z', base = 0.16): RawBlock[] {
  const [w, d] = axis === 'x' ? [len, 3] : [3, len];
  const out: RawBlock[] = [solid(x, z, w, 0.22, d, 'concrete', base + 3.1, 'canopy')];
  for (let p = -len / 2 + 1; p <= len / 2 - 1 + 1e-3; p += (len - 2) / 3)
    for (const s of [-1, 1]) out.push(solid(x + (axis === 'x' ? p : s * 1.2), z + (axis === 'x' ? s * 1.2 : p), 0.16, 3.1, 0.16, 'decorMetal', base, 'canopy'));
  out.push(trim(x, base + 3.06, z, axis === 'x' ? len - 1 : 0.12, 0.05, axis === 'x' ? 0.12 : len - 1, 'lampGlow'));
  return out;
}

/** Open steel frame of a building under construction: walkable slabs on corner columns. */
export function steelFrame(x: number, z: number, w: number, d: number, floors: number[]): RawBlock[] {
  const top = floors[floors.length - 1]!;
  const out: RawBlock[] = floors.map((y) => solid(x, z, w, 0.35, d, 'concrete', y - 0.35, 'frame'));
  for (const y of floors) {
    for (const s of [-1, 1]) {
      out.push(trim(x, y - 0.5, z + s * (d / 2 - 0.15), w, 0.4, 0.22, 'steelBeam'));
      out.push(trim(x + s * (w / 2 - 0.15), y - 0.5, z, 0.22, 0.4, d, 'steelBeam'));
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(solid(x + sx * (w / 2 - 0.3), z + sz * (d / 2 - 0.3), 0.45, top + 2.4, 0.45, 'steelBeam', 0, 'frame'));
  return out;
}

/** Backdrop skyline outside the play area: no colliders, no shadows. */
export function skyline(radius: number, count: number): RawBlock[] {
  const mats = ['facade', 'facadeSlate', 'facadeWarm', 'facadeSlate'];
  const out: RawBlock[] = [];
  for (let i = 0; i < count; i++) {
    // Deterministic pseudo-random: same city on every load.
    const r1 = (Math.sin(i * 127.1 + 3.7) * 43758.5453) % 1;
    const r2 = (Math.sin(i * 311.7 + 1.3) * 24634.6345) % 1;
    const a = (i / count) * Math.PI * 2 + r1 * 0.08;
    // Square-ish ring that hugs the perimeter wall.
    const k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const r = radius * Math.min(1.25, k) + Math.abs(r2) * 45;
    const h = 38 + Math.abs(r1) * 95 + (i % 5 === 0 ? 45 : 0);
    const w = 24 + Math.abs(r2) * 16;
    out.push({ pos: [Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r], size: [w, h, w], material: mats[i % 4]!, tag: 'skyline', collider: false, castShadow: false });
  }
  return out;
}
