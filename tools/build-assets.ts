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
import { mkdir, copyFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { NodeIO, Node, type Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { copyToDocument, createDefaultPropertyResolver, dedup, meshopt, prune, resample, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { MATERIALS, HDRIS, CHARACTER } from './assets.manifest';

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
  const src = join(SRC, 'ambientcg', m.ambientCgId);
  if (!(await exists(join(src, 'color.jpg')))) {
    console.warn(`! missing ${m.ambientCgId}, run npm run assets:fetch`);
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
  const manifest = { version: 1, materials, hdris, characters };
  await writeFile(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('wrote public/assets/manifest.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
