import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsDir: 'build',
    sourcemap: true,
    // rapier3d-compat inlines its WASM as base64 (~4.3 MB raw, ~1.7 MB gzip); see DECISIONS ADR-004.
    chunkSizeWarningLimit: 4500,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('@dimforge')) return 'rapier';
          if (id.includes('node_modules/three')) return 'three';
          return undefined;
        },
      },
    },
  },
  optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
