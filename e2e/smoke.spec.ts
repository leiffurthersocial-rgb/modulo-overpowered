import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

/** Scripted session: movement, all 12 powers across the 4 categories, grab and throw. */
type Mo = {
  ready: boolean;
  press(a: string, down: boolean): void;
  move(x: number, y: number): void;
  look(dx: number, dy: number): void;
  stats(): Record<string, unknown> & { fps: number; frameMs: number[]; drawCalls: number };
};

const readStats = (page: Page) => page.evaluate(() => (window as unknown as { __MO__: Mo }).__MO__.stats());

async function tap(page: Page, action: string, holdMs = 80): Promise<void> {
  await page.evaluate((a) => (window as unknown as { __MO__: Mo }).__MO__.press(a, true), action);
  await page.waitForTimeout(holdMs);
  await page.evaluate((a) => (window as unknown as { __MO__: Mo }).__MO__.press(a, false), action);
}

test('boots, casts every power, logs FPS', async ({ page }, info) => {
  // ~40 screenshots in a software renderer (no GPU in CI) are slow.
  test.setTimeout(840_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const dir = `e2e/artifacts/${info.project.name}`;
  mkdirSync(dir, { recursive: true });
  // GPU-less CI renders every frame on the CPU. Since the post-processing pass the desktop
  // Chromium run at medium no longer fits the budget, so in CI it covers the WebGL2 fallback
  // and gameplay at low; the iPad WebKit run still covers medium with post-processing.
  const quality = process.env.QUALITY ?? (process.env.CI && info.project.name === 'desktop-chromium' ? 'low' : 'medium');
  await page.goto(`/?autostart&debug&quality=${quality}`);
  await page.waitForFunction(() => (window as unknown as { __MO__?: Mo }).__MO__?.ready === true, null, { timeout: 90_000 });
  // Textures, HDRI and the glTF hero stream in after the game is playable.
  await page
    .waitForFunction(() => (window as unknown as { __MO__: Mo }).__MO__.stats().character === 'gltf', null, { timeout: 30_000 })
    .catch(() => undefined);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/01-spawn.png` });

  const fpsLog: { t: number; fps: number; drawCalls: number }[] = [];
  const t0 = Date.now();
  const sample = async () => {
    const s = await readStats(page);
    fpsLog.push({ t: Date.now() - t0, fps: s.fps, drawCalls: s.drawCalls });
  };

  // Walk forward + look around
  await page.evaluate(() => (window as unknown as { __MO__: Mo }).__MO__.move(0, 1));
  await page.waitForTimeout(900);
  await page.evaluate(() => (window as unknown as { __MO__: Mo }).__MO__.look(0.6, 0));
  await sample();
  await tap(page, 'jump');
  await page.waitForTimeout(600);
  await page.evaluate(() => (window as unknown as { __MO__: Mo }).__MO__.move(0, 0));
  await page.evaluate(() => (window as unknown as { __MO__: Mo }).__MO__.look(-0.6, 0));

  // Every category's three powers, each held for its input type. Screenshots mid-cast and on impact.
  type G = { game: { setCategory(id: string): void; spawnInFront(a: string, n?: number): void; loadout: { slots: ({ id: string; input: string } | null)[] } } };
  for (const cat of ['fire', 'lightning', 'frost', 'kinetic', 'gravity']) {
    await page.evaluate((c) => (window as unknown as { __MO__: G }).__MO__.game.setCategory(c), cat);
    await page.evaluate(() => (window as unknown as { __MO__: G }).__MO__.game.spawnInFront('dummy', 1));
    await page.waitForTimeout(450);
    const slots = await page.evaluate(() => (window as unknown as { __MO__: G }).__MO__.game.loadout.slots.slice(0, 3).map((s) => ({ id: s!.id, input: s!.input })));
    for (const [i, s] of slots.entries()) {
      const hold = s.input === 'tap' ? 80 : s.input === 'aim_release' ? 500 : 800;
      const action = `power${i + 1}`;
      await page.evaluate((a) => (window as unknown as { __MO__: Mo }).__MO__.press(a, true), action);
      await page.waitForTimeout(hold);
      await page.screenshot({ path: `${dir}/${cat}-${s.id}-cast.png` });
      await page.evaluate((a) => (window as unknown as { __MO__: Mo }).__MO__.press(a, false), action);
      await page.waitForTimeout(s.input === 'aim_release' ? 700 : 300);
      await page.screenshot({ path: `${dir}/${cat}-${s.id}-impact.png` });
      await page.waitForTimeout(500);
    }
    // Basic attack combo + the category's movement power.
    for (let k = 0; k < 3; k++) {
      await tap(page, 'attack');
      await page.waitForTimeout(350);
    }
    await page.screenshot({ path: `${dir}/${cat}-attack.png` });
    await tap(page, 'movement');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/${cat}-movement.png` });
    await page.waitForTimeout(500);
    await sample();
  }

  // Grab + throw (spawn a crate in front so there is always a target)
  await page.evaluate(() => (window as unknown as { __MO__: Mo }).__MO__.look(0, -0.1));
  await page.evaluate(() => (window as unknown as { __MO__: { game: { spawnInFront(a: string): void } } }).__MO__.game.spawnInFront('crate'));
  await page.waitForTimeout(700);
  await tap(page, 'grab');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/kinetic-grab-hold.png` });
  await tap(page, 'grab');
  await page.waitForTimeout(700);
  await sample();

  const stats = await readStats(page);
  const frames = stats.frameMs.filter((x) => x > 0);
  const sorted = [...frames].sort((a, b) => a - b);
  const report = {
    project: info.project.name,
    quality,
    backend: stats.backend,
    tier: stats.tier,
    elapsedMs: Date.now() - t0,
    avgFps: fpsLog.reduce((a, s) => a + s.fps, 0) / Math.max(1, fpsLog.length),
    p50FrameMs: sorted[Math.floor(sorted.length * 0.5)] ?? 0,
    p95FrameMs: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
    maxDrawCalls: Math.max(...fpsLog.map((s) => s.drawCalls)),
    triangles: stats.triangles,
    bodies: stats.bodies,
    character: stats.character,
    samples: fpsLog,
    errors,
  };
  writeFileSync(`${dir}/fps.json`, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report, samples: undefined }, null, 2));
  expect(errors.filter((e) => !/WebGPU is not available|GPU stall|powerPreference/i.test(e))).toEqual([]);
  expect(stats.drawCalls).toBeGreaterThan(0);
});
