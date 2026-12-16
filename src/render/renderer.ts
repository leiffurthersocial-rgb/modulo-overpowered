import * as THREE from 'three/webgpu';

export type Backend = 'webgpu' | 'webgl2';

export interface RendererBundle {
  renderer: THREE.WebGPURenderer;
  backend: Backend;
}

/**
 * Creates a WebGPURenderer. WebGPU is used when available, otherwise three.js
 * falls back to its WebGL2 backend automatically. `?webgl` forces the fallback
 * so both paths can be tested on any device.
 */
export async function createRenderer(canvas: HTMLCanvasElement, forceWebGL: boolean): Promise<RendererBundle> {
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: true,
    forceWebGL,
    powerPreference: 'high-performance',
  });
  await renderer.init();
  const backendObj = renderer.backend as unknown as { isWebGPUBackend?: boolean };
  const backend: Backend = backendObj.isWebGPUBackend ? 'webgpu' : 'webgl2';
  // AgX (ADR-017): keeps saturated emissive VFX from skewing to white/yellow like ACES does,
  // and rolls off the bright golden-hour sky gracefully.
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft was removed in r18x
  return { renderer, backend };
}
