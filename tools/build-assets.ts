/**
 * Optimizes /assets-src into /public/assets and writes /public/assets/manifest.json.
 *
 * Textures: color → sRGB WebP, normal → WebP (q90), AO/roughness/metalness are
 * packed into one ORM WebP (R=AO, G=roughness, B=metalness), matching three.js
 * channel conventions. KTX2/Basis is the target once `toktx` is available in CI
 * (see docs/DECISIONS.md, ADR-006).
 *
 * Usage: npm run assets:build
 */
import { mkdir, copyFile, writeFile, access, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { sampleFamilies } from '../src/content/audio';
import sharp from 'sharp';
import { NodeIO, Node, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { copyToDocument, createDefaultPropertyResolver, dedup, flatten, join as joinPrims, meshopt, prune, resample, simplify, textureCompress, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { MATERIALS, HDRIS, MODELS, CHARACTER, materialSrcDir } from './assets.manifest';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'assets-src');
const OUT = join(ROOT, 'public', 'assets');

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function channel(path: string | null, size: number, fallback: number): Promise<Buffer> {
  if (path && (await exists(path))) {
    return sharp(path).resize(size, size).greyscale().extractChannel(0).raw().toBuffer();
  }
  return Buffer.alloc(size * size, fallback);
}

export interface BuiltMaterial {
  key: string;
  color: string;
  normal: string;
  orm: string;
  tileSize: number;
  hasMetalness: boolean;
}

async function buildMaterial(m: (typeof MATERIALS)[number]): Promise<BuiltMaterial | null> {
  const src = join(SRC, materialSrcDir(m));
  if (!(await exists(join(src, 'color.jpg')))) {
    console.warn(`! missing ${m.polyHavenId ?? m.ambientCgId}, run npm run assets:fetch`);
    return null;
  }
  const size = m.resolution === '2K' ? 2048 : 1024;
  const dir = join(OUT, 'materials', m.key);
  await mkdir(dir, { recursive: true });
  await sharp(join(src, 'color.jpg')).resize(size, size).webp({ quality: 82 }).toFile(join(dir, 'color.webp'));
  await sharp(join(src, 'normal.jpg')).resize(size, size).webp({ quality: 90 }).toFile(join(dir, 'normal.webp'));
  const hasMetal = await exists(join(src, 'metalness.jpg'));
  const [ao, rough, metal] = await Promise.all([
    channel(join(src, 'ao.jpg'), size, 255),
    channel(join(src, 'roughness.jpg'), size, 200),
    channel(hasMetal ? join(src, 'metalness.jpg') : null, size, 0),
  ]);
  const orm = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    orm[i * 3] = ao[i]!;
    orm[i * 3 + 1] = rough[i]!;
    orm[i * 3 + 2] = metal[i]!;
  }
  await sharp(orm, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 85 })
    .toFile(join(dir, 'orm.webp'));
  console.log(`✓ material ${m.key}`);
  const base = `assets/materials/${m.key}`;
  return {
    key: m.key,
    color: `${base}/color.webp`,
    normal: `${base}/normal.webp`,
    orm: `${base}/orm.webp`,
    tileSize: m.tileSize,
    hasMetalness: hasMetal,
  };
}

export interface BuiltCharacter {
  url: string;
  clips: string[];
  /** Model height in meters (bounding box of the bind pose). */
  height: number;
}

/**
 * Builds the player character: base GLB (mesh + skeleton + clips) plus clips copied
 * from other GLBs that share the skeleton (channels are re-targeted by bone name).
 * Unlisted clips are removed; the result is resampled and meshopt-compressed.
 */
async function buildCharacter(): Promise<BuiltCharacter | null> {
  const basePath = join(SRC, CHARACTER.base);
  if (!(await exists(basePath))) {
    console.warn(`! missing ${CHARACTER.base}: character falls back to the procedural rig (see docs/ASSETS.md)`);
    return null;
  }
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc: Document = await io.read(basePath);
  const root = doc.getRoot();
  const wanted = new Set(CHARACTER.clips);
  const byName = new Map(root.listNodes().map((n) => [n.getName(), n] as const));
  for (const rel of CHARACTER.extraAnimationSources) {
    const p = join(SRC, rel);
    if (!(await exists(p))) {
      console.warn(`! missing ${rel}, skipping its clips`);
      continue;
    }
    const src = await io.read(p);
    const anims = src.getRoot().listAnimations().filter((a) => wanted.has(a.getName()) && !root.listAnimations().some((b) => b.getName() === a.getName()));
    const fallback = createDefaultPropertyResolver(doc, src);
    copyToDocument(doc, src, anims, (prop) => {
      if (prop instanceof Node) {
        const match = byName.get(prop.getName());
        if (!match) throw new Error(`bone ${prop.getName()} from ${rel} has no match in base skeleton`);
        return match;
      }
      return fallback(prop);
    });
  }
  for (const a of root.listAnimations()) if (!wanted.has(a.getName())) a.dispose();
  // Bone lengths and scales never change in these clips: keep translation only for
  // the hips/root (locomotion bob) and drop every scale track. ~60% smaller.
  const KEEP_TRANSLATION = new Set(['root', 'pelvis']);
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const path = ch.getTargetPath();
      const bone = ch.getTargetNode()?.getName() ?? '';
      if (path === 'scale' || (path === 'translation' && !KEEP_TRANSLATION.has(bone))) {
        const sampler = ch.getSampler();
        ch.dispose();
        sampler?.dispose();
      }
    }
  }
  // Unused second UV set.
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) prim.setAttribute('TEXCOORD_1', null);
  // Bind-pose height (meters) before quantization.
  let minY = Infinity;
  let maxY = -Infinity;
  for (const mesh of root.listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      minY = Math.min(minY, pos.getMin([0, 0, 0])[1]!);
      maxY = Math.max(maxY, pos.getMax([0, 0, 0])[1]!);
    }
  const missing = CHARACTER.clips.filter((c) => !root.listAnimations().some((a) => a.getName() === c));
  if (missing.length) console.warn(`! clips not found: ${missing.join(', ')}`);
  await doc.transform(prune(), dedup(), resample(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const outDir = join(OUT, 'characters');
  await mkdir(outDir, { recursive: true });
  const outPath = join(outDir, `${CHARACTER.key}.glb`);
  await io.write(outPath, doc);
  const clips = root.listAnimations().map((a) => a.getName());
  console.log(`✓ character ${CHARACTER.key}: ${clips.length} clips, height ${(maxY - minY).toFixed(2)} m`);
  return { url: `assets/characters/${CHARACTER.key}.glb`, clips, height: maxY - minY };
}

export interface BuiltModel {
  url: string;
  /** Bounding box (m); the mesh is centred on the origin. */
  size: [number, number, number];
}

/** Bakes one scanned model: chosen nodes → world space → simplified, 512 px WebP, meshopt. */
async function buildModel(m: (typeof MODELS)[number]): Promise<BuiltModel | null> {
  const path = join(SRC, 'polyhaven-models', m.polyHavenId, `${m.polyHavenId}.gltf`);
  if (!(await exists(path))) {
    console.warn(`! missing model ${m.polyHavenId}, run npm run assets:fetch`);
    return null;
  }
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(path);
  const root = doc.getRoot();
  for (const n of root.listNodes()) if (n.getMesh() && m.nodes && !m.nodes.test(n.getName())) n.dispose();
  // Bake node transforms so the bounding box below is the real one.
  await doc.transform(flatten());
  const meshNodes = root.listNodes().filter((n) => n.getMesh());
  const seen = new Set<unknown>();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const n of meshNodes) {
    const mesh = n.getMesh()!;
    if (seen.has(mesh)) n.setMesh(mesh.clone()); // shared mesh, different place
    seen.add(mesh);
    const mat = n.getWorldMatrix();
    for (const p of n.getMesh()!.listPrimitives()) {
      p.setAttribute('TANGENT', null);
      p.setAttribute('TEXCOORD_1', null);
      const pos = p.getAttribute('POSITION')!.clone();
      const nor = p.getAttribute('NORMAL')!.clone();
      p.setAttribute('POSITION', pos).setAttribute('NORMAL', nor);
      const v = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, v) as [number, number, number];
        const w = [0, 1, 2].map((k) => mat[k]! * x + mat[4 + k]! * y + mat[8 + k]! * z + mat[12 + k]!);
        pos.setElement(i, w);
        for (let k = 0; k < 3; k++) {
          min[k] = Math.min(min[k]!, w[k]!);
          max[k] = Math.max(max[k]!, w[k]!);
        }
        const [nx, ny, nz] = nor.getElement(i, v) as [number, number, number];
        const r = [0, 1, 2].map((k) => mat[k]! * nx + mat[4 + k]! * ny + mat[8 + k]! * nz);
        const l = Math.hypot(...r) || 1;
        nor.setElement(i, r.map((c) => c / l));
      }
    }
    n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  const dims = max.map((v, k) => v - min[k]!);
  const scale = typeof m.fit === 'number' ? [m.fit, m.fit, m.fit] : m.fit.map((s, k) => s / dims[k]!);
  for (const n of meshNodes)
    for (const p of n.getMesh()!.listPrimitives()) {
      const pos = p.getAttribute('POSITION')!;
      const v = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        pos.setElement(i, v.map((c, k) => (c - (min[k]! + max[k]!) / 2) * scale[k]!));
      }
    }
  await doc.transform(prune(), dedup(), joinPrims(), weld());
  const count = () => root.listMeshes().reduce((t, x) => t + x.listPrimitives().reduce((s, p) => s + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
  const before = count();
  await doc.transform(
    simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, m.tris / before), error: 0.02 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }),
    prune(),
    unpartition(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await mkdir(join(OUT, 'models'), { recursive: true });
  const out = join(OUT, 'models', `${m.key}.glb`);
  await io.write(out, doc);
  const kb = Math.round((await stat(out)).size / 1024);
  const size = dims.map((d, k) => +(d * scale[k]!).toFixed(3)) as [number, number, number];
  const prims = root.listMeshes().reduce((t, x) => t + x.listPrimitives().length, 0);
  console.log(`✓ model ${m.key}: ${before} → ${count()} tris, ${prims} draw(s), ${kb} KB, ${size.join(' × ')} m`);
  return { url: `assets/models/${m.key}.glb`, size };
}

/** All files under a directory (recursive). */
async function walk(dir: string): Promise<string[]> {
  if (!(await exists(dir))) return [];
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

/**
 * Kenney CC0 sample families referenced by src/content/audio.ts → mono MP3
 * (decodes everywhere, Safari included). Needs the system `ffmpeg`; skipped
 * with a warning without it (the game falls back to synth layers).
 */
async function buildAudio(): Promise<Record<string, string[]>> {
  const run = promisify(execFile);
  try {
    await run('ffmpeg', ['-version']);
  } catch {
    console.warn('! ffmpeg not found: skipping audio');
    return {};
  }
  const files = (await walk(join(SRC, 'kenney'))).filter((f) => f.endsWith('.ogg'));
  const out: Record<string, string[]> = {};
  await mkdir(join(OUT, 'audio'), { recursive: true });
  for (const fam of sampleFamilies()) {
    const re = new RegExp(`/${fam}_(\\d{3})\\.ogg$`);
    // Three variants are enough for variety; keeps the streamed download small.
    const variants = files.filter((f) => re.test(f)).sort().slice(0, 3);
    if (variants.length === 0) {
      console.warn(`! missing sample family ${fam}`);
      continue;
    }
    out[fam] = [];
    for (const [i, src] of variants.entries()) {
      const name = `${fam}_${i}.mp3`;
      await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '80k', join(OUT, 'audio', name)]);
      out[fam].push(`assets/audio/${name}`);
    }
    console.log(`✓ audio ${fam} (${variants.length})`);
  }
  return out;
}

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });
  const materials: BuiltMaterial[] = [];
  for (const m of MATERIALS) {
    const built = await buildMaterial(m);
    if (built) materials.push(built);
  }
  const hdris: Record<string, string> = {};
  for (const h of HDRIS) {
    const src = join(SRC, 'polyhaven', h.polyHavenId, `${h.resolution}.hdr`);
    if (!(await exists(src))) {
      console.warn(`! missing HDRI ${h.polyHavenId}`);
      continue;
    }
    await mkdir(join(OUT, 'hdri'), { recursive: true });
    await copyFile(src, join(OUT, 'hdri', `${h.key}.hdr`));
    hdris[h.key] = `assets/hdri/${h.key}.hdr`;
    console.log(`✓ hdri ${h.key}`);
  }
  const character = await buildCharacter();
  const characters: Record<string, BuiltCharacter> = {};
  if (character) characters[CHARACTER.key] = character;
  const models: Record<string, BuiltModel> = {};
  for (const m of MODELS) {
    const built = await buildModel(m);
    if (built) models[m.key] = built;
  }
  const audio = await buildAudio();
  const manifest = { version: 1, materials, hdris, characters, models, audio };
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('wrote public/assets/manifest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
