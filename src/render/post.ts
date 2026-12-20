import * as THREE from 'three/webgpu';
import {
  dot,
  float,
  Fn,
  length,
  mix,
  pass,
  renderOutput,
  screenUV,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { lensflare } from 'three/addons/tsl/display/LensflareNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import type { TierConfig } from './quality';

export interface PostOptions {
  motionBlur: boolean;
}

/**
 * The post pipeline (TSL, so it runs on WebGPU and the WebGL2 fallback).
 *
 *   scene (color + depth; GTAO reconstructs normals from depth)
 *     → GTAO (high+; multiplies the lit color, cheap single-pass variant)
 *     → bloom (medium+; threshold tuned so only emissive VFX and the sun glint bloom)
 *     → radial motion blur (dash / big impacts, if enabled)
 *     → AgX tone mapping + sRGB (renderOutput)
 *     → grade (saturation, contrast, warm lift) + vignette
 *     → FXAA (medium) / SMAA (high+)
 *
 * Low tier renders straight to the screen (renderer tone mapping only).
 */
export class PostFX {
  pipeline: THREE.RenderPipeline | null = null;
  /** 0..1, decays in Game; drives the radial blur. */
  readonly blur = uniform(0);
  readonly bloomStrength = uniform(0.75);
  readonly aoStrength = uniform(0.85);
  /** World grade override (ultimates): 0 = off. */
  readonly gradeMix = uniform(0);
  readonly gradeTint = uniform(new THREE.Color(1, 1, 1));
  readonly gradeDesat = uniform(0);
  private key = '';

  constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
  ) {}

  /** (Re)builds the pipeline when the tier or relevant settings change. */
  configure(c: TierConfig, opts: PostOptions): void {
    const key = `${c.post}|${c.ao}|${c.aa}|${c.bloom}|${opts.motionBlur}`;
    if (key === this.key) return;
    this.key = key;
    this.pipeline?.dispose();
    this.pipeline = null;
    if (c.post === 'none') return;

    const pipeline = new THREE.RenderPipeline(this.renderer);
    pipeline.outputColorTransform = false;
    const scenePass = pass(this.scene, this.camera);
    const sceneTex = scenePass.getTextureNode('output');
    let col = sceneTex as unknown as THREE.Node<'vec4'>;

    if (opts.motionBlur) {
      const amount = this.blur;
      col = Fn(() => {
        // 6 taps toward the screen center: a zoom blur that sells speed (dash, slam).
        // Zero cost in look when idle (all taps coincide), small fixed cost in bandwidth.
        const dir = screenUV.sub(0.5).mul(amount.mul(0.06));
        const acc = vec4(0).toVar();
        for (let i = 0; i < 6; i++) acc.addAssign(sceneTex.sample(screenUV.sub(dir.mul(i / 5))));
        return acc.div(6);
      })() as unknown as THREE.Node<'vec4'>;
    }

    if (c.ao > 0) {
      // GTAO rebuilds normals from depth. A normals MRT would also catch transparent effect
      // quads (particles write no depth but would stamp their normals) and GTAO would draw
      // them as noisy rectangles; depth-only also saves a render target.
      const depthTex = scenePass.getTextureNode('depth');
      // The typings require a normal node, but GTAONode accepts null (it reconstructs from depth).
      const aoPass = ao(depthTex, null as unknown as THREE.Node, this.camera);
      aoPass.resolutionScale = c.ao;
      aoPass.samples.value = c.ao >= 1 ? 16 : 10;
      aoPass.radius.value = 0.6;
      aoPass.distanceExponent.value = 1.4;
      aoPass.thickness.value = 1.2;
      const aoTerm = aoPass.getTextureNode().sample(screenUV).r;
      col = vec4(col.rgb.mul(mix(float(1), aoTerm, this.aoStrength)), col.a) as unknown as THREE.Node<'vec4'>;
    }

    if (c.bloom) {
      // Threshold above the lit scene so concrete in the sun doesn't glow; emissive VFX are > 1.5.
      const b = bloom(col, 1, 0.3, 1.5);
      b.strength = this.bloomStrength as unknown as typeof b.strength;
      col = col.add(b) as unknown as THREE.Node<'vec4'>;
      if (c.aa === 'smaa') {
        // High+: pseudo lens flare (three.js LensflareNode, after the official webgpu example):
        // warm ghosts and a halo from whatever blooms (the sun glint, explosions), softened by
        // a Gaussian blur at quarter resolution.
        const flare = lensflare(b, {
          ghostTint: vec3(1, 0.78, 0.55),
          threshold: float(0.55),
          ghostSamples: float(4),
          ghostSpacing: float(0.22),
          ghostAttenuationFactor: float(28),
          downSampleRatio: 4,
        });
        const soft = gaussianBlur(flare, float(8));
        col = col.add(vec4(soft.rgb.mul(0.45), 0)) as unknown as THREE.Node<'vec4'>;
      }
    }

    // Tone map + sRGB, then grade in display space.
    const display = renderOutput(col);
    const graded = Fn(() => {
      const c0 = display.rgb.toVar();
      // Saturation +16% (AgX is deliberately muted), contrast around a slightly low pivot, warm highlights / cool shadows.
      const luma = dot(c0, vec3(0.2126, 0.7152, 0.0722));
      // Less saturated in the shadows, a touch richer in the light; cool shadows / warm
      // highlights split tone so the golden key separates from the sky fill.
      const sat = mix(vec3(luma), c0, mix(float(0.94), float(1.08), smoothstep(0.15, 0.7, luma)));
      const contrast = sat.sub(0.45).mul(1.22).add(0.45);
      const split = mix(vec3(0.94, 0.98, 1.07), vec3(1.04, 1.0, 0.95), smoothstep(0.2, 0.85, luma));
      const base = contrast.mul(split);
      // Ultimate grade: desaturate, then multiply toward the tint (keeps highlights, so emissive
      // powers still glow through the darkness).
      const bl = dot(base, vec3(0.2126, 0.7152, 0.0722));
      const gd = mix(base, vec3(bl), this.gradeDesat);
      // Ultimate grade capped at 80% so targets and debris keep some local colour.
      const toned = mix(base, gd.mul(this.gradeTint).mul(1.1), this.gradeMix.mul(0.8));
      // Vignette: soft, only in the corners.
      const d = length(screenUV.sub(0.5).mul(vec2(1.25, 1)));
      const vig = mix(float(1), float(0.62), smoothstep(0.36, 0.95, d));
      return vec4(toned.mul(vig).clamp(0, 1), display.a);
    })();

    let out: THREE.Node = graded;
    if (c.aa === 'smaa') out = smaa(graded);
    else if (c.aa === 'fxaa') out = fxaa(graded);
    pipeline.outputNode = out;
    this.pipeline = pipeline;
  }

  render(): boolean {
    if (!this.pipeline) return false;
    this.pipeline.render();
    return true;
  }

  dispose(): void {
    this.pipeline?.dispose();
    this.pipeline = null;
    this.key = '';
  }
}
