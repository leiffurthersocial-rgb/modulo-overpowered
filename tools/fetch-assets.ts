/**
 * Downloads CC0 source assets listed in tools/assets.manifest.ts into /assets-src.
 *
 * Archives are untrusted data: we only extract files whose names match an
 * allowlist of image extensions, strip directories from entry names, and never
 * execute anything. Re-running skips assets that are already present.
 *
 * Usage: npm run assets:fetch [-- --force]
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import { join, basename, dirname, normalize } from 'node:path';
import { unzipSync } from 'fflate';
import { MATERIALS, HDRIS, MODELS, AMBIENTCG_MAPS, POLYHAVEN_MAPS, materialSrcDir } from './assets.manifest';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'assets-src');
const force = process.argv.includes('--force');
const SAFE_EXT = /\.(jpg|jpeg|png)$/i;

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function download(url: string): Promise<Uint8Array> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 4) throw err;
      const wait = 500 * 2 ** attempt;
      console.warn(`  retry ${attempt} in ${wait}ms: ${(err as Error).message}`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw new Error('unreachable');
}

/** Poly Haven texture set: one jpg per map from the files API (dl.polyhaven.org only). */
async function fetchPolyHavenMaterial(m: (typeof MATERIALS)[number]): Promise<void> {
  const id = m.polyHavenId!;
  const dir = join(SRC, materialSrcDir(m));
  if (!force && (await exists(join(dir, 'color.jpg')))) {
    console.log(`= ${id} (cached)`);
    return;
  }
  const info = (await (await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`)).json()) as Record<
    string,
    Record<string, { jpg?: { url: string } }>
  >;
  await mkdir(dir, { recursive: true });
  const res = m.resolution.toLowerCase();
  for (const [kind, mapName] of Object.entries(POLYHAVEN_MAPS)) {
    const entry = info[kind]?.[res]?.jpg;
    if (!entry) {
      console.warn(`  ${id}: no ${kind} ${res}`);
      continue;
    }
    const url = new URL(entry.url);
    if (url.hostname !== 'dl.polyhaven.org') throw new Error(`Unexpected host ${url.hostname}`);
    console.log(`↓ Poly Haven ${id} ${kind} ${res}`);
    await writeFile(join(dir, `${mapName}.jpg`), await download(entry.url));
  }
}

async function fetchMaterial(m: (typeof MATERIALS)[number]): Promise<void> {
  if (m.polyHavenId) return fetchPolyHavenMaterial(m);
  if (!m.ambientCgId) throw new Error(`material ${m.key} has no source id`);
  const dir = join(SRC, materialSrcDir(m));
  if (!force && (await exists(join(dir, 'color.jpg')))) {
    console.log(`= ${m.ambientCgId} (cached)`);
    return;
  }
  const file = `${m.ambientCgId}_${m.resolution}-JPG.zip`;
  console.log(`↓ ambientCG ${file}`);
  const zip = await download(`https://ambientcg.com/get?file=${encodeURIComponent(file)}`);
  const entries = unzipSync(zip, {
    filter: (f) => SAFE_EXT.test(f.name) && f.originalSize < 64 * 1024 * 1024,
  });
  await mkdir(dir, { recursive: true });
  let kept = 0;
  for (const [name, data] of Object.entries(entries)) {
    const base = basename(name); // never trust archive paths
    for (const [suffix, mapName] of Object.entries(AMBIENTCG_MAPS)) {
      if (new RegExp(`_${suffix}\\.(jpg|jpeg|png)$`, 'i').test(base)) {
        const ext = base.split('.').pop()!.toLowerCase().replace('jpeg', 'jpg');
        await writeFile(join(dir, `${mapName}.${ext}`), data);
        kept++;
      }
    }
  }
  console.log(`  kept ${kept} maps`);
}

async function fetchHdri(h: (typeof HDRIS)[number]): Promise<void> {
  const dir = join(SRC, 'polyhaven', h.polyHavenId);
  const out = join(dir, `${h.resolution}.hdr`);
  if (!force && (await exists(out))) {
    console.log(`= ${h.polyHavenId} (cached)`);
    return;
  }
  const info = (await (await fetch(`https://api.polyhaven.com/files/${h.polyHavenId}`)).json()) as {
    hdri: Record<string, { hdr: { url: string; md5: string } }>;
  };
  const entry = info.hdri[h.resolution]?.hdr;
  if (!entry) throw new Error(`No ${h.resolution} HDR for ${h.polyHavenId}`);
  const url = new URL(entry.url);
  if (url.hostname !== 'dl.polyhaven.org') throw new Error(`Unexpected host ${url.hostname}`);
  console.log(`↓ Poly Haven ${h.polyHavenId} ${h.resolution}`);
  const data = await download(entry.url);
  await mkdir(dir, { recursive: true });
  await writeFile(out, data);
}

/** Poly Haven glTF + its buffers/textures at 1K. Paths are confined to the model's folder. */
async function fetchModel(id: string): Promise<void> {
  const dir = join(SRC, 'polyhaven-models', id);
  const main = join(dir, `${id}.gltf`);
  if (!force && (await exists(main))) {
    console.log(`= ${id} (cached)`);
    return;
  }
  const info = (await (await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`)).json()) as {
    gltf: Record<string, { gltf: { url: string; include: Record<string, { url: string }> } }>;
  };
  const src = info.gltf['1k']?.gltf;
  if (!src) throw new Error(`No 1k glTF for ${id}`);
  console.log(`↓ Poly Haven model ${id}`);
  const files = Object.entries(src.include).map(([p, f]) => [p, f.url] as const);
  for (const [path, href] of files) {
    const rel = normalize(path);
    if (rel.startsWith('..') || rel.startsWith('/') || !/\.(bin|jpg|png)$/i.test(rel)) throw new Error(`Unexpected file ${path}`);
    if (new URL(href).hostname !== 'dl.polyhaven.org') throw new Error(`Unexpected host for ${path}`);
    await mkdir(dirname(join(dir, rel)), { recursive: true });
    await writeFile(join(dir, rel), await download(href));
  }
  if (new URL(src.url).hostname !== 'dl.polyhaven.org') throw new Error(`Unexpected host for ${id}`);
  await writeFile(main, await download(src.url)); // last: its presence marks a complete download
}

async function main(): Promise<void> {
  await mkdir(SRC, { recursive: true });
  for (const m of MATERIALS) await fetchMaterial(m);
  for (const h of HDRIS) await fetchHdri(h);
  for (const id of new Set(MODELS.map((m) => m.polyHavenId))) await fetchModel(id);
  console.log('done → assets-src/. Next: npm run assets:build');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
