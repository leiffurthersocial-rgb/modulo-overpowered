import type { QualityTier } from '../settings/settings';
import { QUALITY_TIERS } from '../settings/settings';

export interface TierConfig {
  /** Max device pixel ratio used for the drawing buffer. */
  pixelRatio: number;
  /** Resolution scale applied on top (dynamic-res hook). */
  renderScale: number;
  shadows: boolean;
  shadowMapSize: number;
  shadowRadius: number;
  bloom: boolean;
  particlesGlow: number;
  particlesDust: number;
  anisotropy: number;
  windLines: boolean;
}

/** Data table: what each tier scales. */
export const TIERS: Record<QualityTier, TierConfig> = {
  low: { pixelRatio: 1, renderScale: 0.8, shadows: false, shadowMapSize: 1024, shadowRadius: 1, bloom: false, particlesGlow: 384, particlesDust: 160, anisotropy: 1, windLines: false },
  medium: { pixelRatio: 1.5, renderScale: 1, shadows: true, shadowMapSize: 1024, shadowRadius: 2, bloom: false, particlesGlow: 900, particlesDust: 400, anisotropy: 4, windLines: true },
  high: { pixelRatio: 2, renderScale: 1, shadows: true, shadowMapSize: 2048, shadowRadius: 3, bloom: true, particlesGlow: 1600, particlesDust: 700, anisotropy: 8, windLines: true },
  ultra: { pixelRatio: 2, renderScale: 1, shadows: true, shadowMapSize: 4096, shadowRadius: 4, bloom: true, particlesGlow: 2048, particlesDust: 1024, anisotropy: 16, windLines: true },
};

export interface DeviceInfo {
  backend: 'webgpu' | 'webgl2';
  /** navigator.deviceMemory in GB (undefined on Safari/Firefox). */
  deviceMemory?: number;
  cores?: number;
  touch: boolean;
}

/** Initial guess before the warmup benchmark refines it. */
export function detectTier(d: DeviceInfo): QualityTier {
  if (d.deviceMemory !== undefined && d.deviceMemory <= 2) return 'low';
  if (d.cores !== undefined && d.cores <= 2) return 'low';
  // Touch devices (iPad) target medium for a stable 60 fps.
  if (d.touch) return 'medium';
  if (d.backend === 'webgl2') return 'medium';
  if ((d.deviceMemory ?? 8) >= 8 && (d.cores ?? 8) >= 8) return 'high';
  return 'medium';
}

/**
 * Adjusts a tier from the measured warmup frame time (p75, ms). Allows one step
 * up when there's lots of headroom and drops as far as needed to hit ~60 fps.
 */
export function adjustTierForBenchmark(tier: QualityTier, p75FrameMs: number): QualityTier {
  let i = QUALITY_TIERS.indexOf(tier);
  if (p75FrameMs > 28) i -= 2;
  else if (p75FrameMs > 19) i -= 1;
  else if (p75FrameMs < 9 && i < QUALITY_TIERS.indexOf('high')) i += 1;
  return QUALITY_TIERS[Math.max(0, Math.min(QUALITY_TIERS.length - 1, i))]!;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!;
}
