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
import { mkdir, copyFile, writeFile, access, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { LOOP_PAD, sampleFamilies } from '../src/content/audio';
import { LOOPS, MUSIC, ONE_SHOTS } from './audio.sources';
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

/** Peak level of a file in dBFS (after leading silence). */
async function peakDb(run: (a: string[]) => Promise<{ stderr: string }>, input: string[], filter: string): Promise<number> {
  const { stderr } = await run(['-hide_banner', ...input, '-af', `${filter ? `${filter},` : ''}volumedetect`, '-f', 'null', '-']);
  return Number(/max_volume: (-?[\d.]+) dB/.exec(stderr)?.[1] ?? 0);
}

/**
 * CC0 sounds used by src/content/audio.ts → MP3 (decodes everywhere, Safari included): Kenney
 * families by name, OpenGameArt files from tools/audio.sources.ts, seamless loops and music.
 * Needs the system `ffmpeg`; skipped with a warning without it (the game falls back to synths).
 */
async function buildAudio(): Promise<Record<string, string[]>> {
  const exec = promisify(execFile);
  const ff = (args: string[]): Promise<{ stderr: string }> => exec('ffmpeg', args, { maxBuffer: 1 << 24 });
  try {
    await ff(['-version']);
  } catch {
    console.warn('! ffmpeg not found: skipping audio');
    return {};
  }
  const kenney = (await walk(join(SRC, 'kenney'))).filter((f) => f.endsWith('.ogg'));
  const oga = join(SRC, 'opengameart');
  const out: Record<string, string[]> = {};
  const dir = join(OUT, 'audio');
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const trim = 'silenceremove=start_periods=1:start_threshold=-46dB';
  const encode = async (input: string[], filter: string, name: string, channels: number, rate: string): Promise<void> => {
    await ff(['-y', '-loglevel', 'error', ...input, '-af', filter, '-ac', String(channels), '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', rate, join(dir, name)]);
  };

  const missing: string[] = [];
  const families = sampleFamilies();
  for (const fam of families) {
    const re = new RegExp(`/${fam}_(\\d{3})\\.ogg$`);
    // Three variants are enough for variety; keeps the streamed download small.
    const own = ONE_SHOTS[fam]?.map((f) => join(oga, f));
    const variants = own ?? kenney.filter((f) => re.test(f)).sort().slice(0, 3);
    out[fam] = [];
    for (const [i, src] of variants.entries()) {
      if (!(await exists(src))) {
        missing.push(src);
        continue;
      }
      const name = `${fam}_${i}.mp3`;
      // Kenney packs are mastered evenly already; the OpenGameArt ones range over 40 dB.
      const gain = own ? -1.5 - (await peakDb(ff, ['-i', src], trim)) : 0;
      await encode(['-i', src], own ? `${trim},volume=${gain}dB` : 'anull', name, 1, '80k');
      out[fam].push(`assets/audio/${name}`);
    }
    if (out[fam].length === 0) {
      delete out[fam];
      console.warn(`! missing sample family ${fam}`);
    }
  }
  for (const [id, l] of Object.entries(LOOPS)) {
    const src = join(oga, l.file);
    if (!(await exists(src))) {
      missing.push(src);
      continue;
    }
    // One period = source shifted by the crossfade, its tail faded into its head. The file holds
    // a little more than one period, so the player can loop inside it, clear of encoder padding.
    const ch = l.stereo ? 2 : 1;
    const x = Math.min(1, l.length * 0.25);
    const raw = join(dir, `${id}.f32`);
    const pcm = ['-f', 'f32le', '-ar', '44100', '-ac', String(ch)];
    await ff(['-y', '-loglevel', 'error', '-ss', String(l.from), '-t', String(l.length + x), '-i', src, '-af', l.filter ?? 'anull', ...pcm, raw]);
    const file = await readFile(raw);
    const inp = new Float32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
    const [period, fade, pad] = [l.length, x, LOOP_PAD * 2].map((t) => Math.round(t * 44100)) as [number, number, number];
    if (inp.length < (period + fade - 4410) * ch) throw new Error(`${l.file} is too short for a ${l.length} s loop`);
    const loop = new Float32Array((period + pad) * ch);
    let peak = 0;
    for (let i = 0; i < period + pad; i++) {
      const t = i % period;
      const k = Math.max(0, (t - (period - fade)) / fade);
      for (let c = 0; c < ch; c++) {
        const tail = (inp[(t + fade) * ch + c] ?? 0) * Math.cos((k * Math.PI) / 2);
        const head = k > 0 ? (inp[(t + fade - period) * ch + c] ?? 0) * Math.sin((k * Math.PI) / 2) : 0;
        loop[i * ch + c] = tail + head;
        peak = Math.max(peak, Math.abs(tail + head));
      }
    }
    for (let i = 0; i < loop.length; i++) loop[i] = (loop[i]! / peak) * 0.7;
    await writeFile(raw, Buffer.from(loop.buffer));
    await encode([...pcm, '-i', raw], 'anull', `${id}.mp3`, ch, l.stereo ? '96k' : '72k');
    await rm(raw);
    out[id] = [`assets/audio/${id}.mp3`];
  }
  for (const [id, file] of Object.entries(MUSIC)) {
    const src = join(oga, file);
    if (!(await exists(src))) {
      missing.push(src);
      continue;
    }
    await encode(['-i', src], 'loudnorm=I=-18:TP=-2', `music_${id}.mp3`, 2, '112k');
    out[`music_${id}`] = [`assets/audio/music_${id}.mp3`];
  }
  for (const m of missing) console.warn(`! missing ${m.slice(SRC.length + 1)}`);
  console.log(`✓ audio: ${Object.keys(out).length} sounds`);
  return out;
}

async function buildModels(): Promise<Record<string, BuiltModel>> {
  const models: Record<string, BuiltModel> = {};
  for (const m of MODELS) {
    const built = await buildModel(m);
    if (built) models[m.key] = built;
  }
  return models;
}

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });
  // `npm run assets:build -- --audio`: only the sounds, everything else stays as built.
  if (process.argv.includes('--audio')) {
    const old = JSON.parse(await readFile(join(OUT, 'manifest.json'), 'utf8')) as Record<string, unknown>;
    await writeFile(join(OUT, 'manifest.json'), JSON.stringify({ ...old, audio: await buildAudio() }, null, 2) + '\n');
    return;
  }
  // `-- --models`: only the props and set dressing.
  if (process.argv.includes('--models')) {
    const old = JSON.parse(await readFile(join(OUT, 'manifest.json'), 'utf8')) as { models?: Record<string, BuiltModel> };
    await writeFile(join(OUT, 'manifest.json'), JSON.stringify({ ...old, models: { ...old.models, ...(await buildModels()) } }, null, 2) + '\n');
    return;
  }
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
  const models = await buildModels();
  const audio = await buildAudio();
  const manifest = { version: 1, materials, hdris, characters, models, audio };
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('wrote public/assets/manifest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
