import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke tests: load the game, run ~10 s of scripted input, save screenshots and
 * an FPS log per project to e2e/artifacts/<project>/.
 * Desktop = Chromium; iPad = WebKit with iPad Pro 11 emulation (touch, DPR 2).
 */
export default defineConfig({
  testDir: 'e2e',
  // GPU-less runners render WebGL on the CPU (ADR-002): on 2-vCPU GitHub runners the
  // desktop 1280×720 run alone took 78 s of a 120 s budget, and screenshots wait for slow frames.
  timeout: 240_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Smaller in CI: its CPUs draw every pixel, and slow runners went past the time limit at 720p.
        viewport: process.env.CI ? { width: 960, height: 540 } : { width: 1280, height: 720 },
        // No GPU in CI/cloud containers: Chromium has no usable WebGPU adapter there (SwiftShader's
        // software WebGPU fails buffer allocation), so this exercises the WebGL2 fallback path.
        // Real WebGPU must be checked on hardware (see docs/DECISIONS.md, ADR-002).
      },
    },
    {
      name: 'ipad-webkit',
      use: { ...devices['iPad Pro 11 landscape'] },
    },
  ],
});
