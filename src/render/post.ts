import * as THREE from 'three/webgpu';
import {
  dot,
  float,
  Fn,
  If,
  length,
  mix,
  pass,
  positionGeometry,
  renderOutput,
  rtt,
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

/** Resolution of soft particles: they are blurry anyway, and fights stack dozens per pixel. */
const SOFT_SCALE = 0.5;
const AO_SAMPLES = 6;
const BLOOM_SCALE = 0.33;

export interface PostOptions {
  motionBlur: boolean;
}

/**
 * The post pipeline (TSL, so it runs on WebGPU and the WebGL2 fallback).
 *
 *   scene (color + depth) and soft particles (half resolution, tested against that depth)
 *     → GTAO (high+; from depth, darkens the scene but not the particles)
 *     → composite, with radial motion blur on dashes and big impacts
 *     → bloom (medium+; threshold tuned so only emissive VFX and the sun glint bloom)
 *     → AgX tone mapping + sRGB (renderOutput)
 *     → grade (saturation, contrast, warm lift) + vignette
 *     → FXAA (medium, high) / SMAA (ultra)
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
  private readonly clearColor = new THREE.Color();
  private key = '';
  private readonly softScene = new THREE.Scene();
  private readonly depthCopy = new THREE.NodeMaterial();
  /** Every node of the current pipeline that owns render targets. */
  private owned: { dispose(): void }[] = [];

  constructor(
    private readonly renderer: THREE.WebGPURenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
    /** Soft particles; drawn into their own half-resolution target while post is on. */
    private readonly soft: THREE.Object3D,
  ) {
    this.softScene.matrixWorldAutoUpdate = true;
    // Copies the scene's depth first, so buildings hide the particles behind them.
    const depth = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.depthCopy);
    depth.frustumCulled = false;
    depth.renderOrder = -1;
    this.softScene.add(depth);
    this.depthCopy.vertexNode = vec4(positionGeometry.xy, 0, 1);
    this.depthCopy.depthFunc = THREE.AlwaysDepth;
    this.depthCopy.colorWrite = false;
  }

  /** (Re)builds the pipeline when the tier or relevant settings change. */
  configure(c: TierConfig, opts: PostOptions): void {
    // MSAA only helps when drawing straight to the screen. With post effects the edges are
    // smoothed there, and 4 samples per pixel in HDR cost hundreds of MB at iPad resolution.
    (this.renderer as unknown as { _samples: number })._samples = c.post === 'none' ? 4 : 0;
    const key = `${c.post}|${c.ao}|${c.aa}|${c.bloom}|${c.flare}|${opts.motionBlur}`;
    if (key === this.key) return;
    this.dispose();
    this.key = key;
    if (c.post === 'none') {
      this.scene.add(this.soft);
      return;
    }
    this.softScene.add(this.soft);
    this.softScene.fog = this.scene.fog;
    this.softScene.fogNode = this.scene.fogNode;

    const pipeline = new THREE.RenderPipeline(this.renderer);
    pipeline.outputColorTransform = false;
    const scenePass = this.own(pass(this.scene, this.camera, { samples: 0 }));
    const sceneTex = scenePass.getTextureNode('output');
    const depthTex = scenePass.getTextureNode('depth');
    this.depthCopy.depthNode = depthTex.sample(screenUV).r;
    this.depthCopy.needsUpdate = true;
    const softPass = this.own(pass(this.softScene, this.camera, { samples: 0 }));
    softPass.setResolutionScale(SOFT_SCALE);
    // This layer must start fully transparent. A pass clears with whatever colour the passes
    // around it left set, and under SMAA that was opaque black, which hid the whole scene.
    const draw = softPass.updateBefore.bind(softPass);
    softPass.updateBefore = (frame) => {
      const r = this.renderer;
      r.getClearColor(this.clearColor);
      const alpha = r.getClearAlpha();
      r.setClearColor(0x000000, 0);
      const done = draw(frame);
      r.setClearColor(this.clearColor, alpha);
      return done;
    };
    const softTex = softPass.getTextureNode('output');

    let aoTex: THREE.TextureNode | null = null;
    if (c.ao > 0) {
      // GTAO rebuilds normals from depth, which saves a render target.
      // The typings require a normal node, but GTAONode accepts null (it reconstructs from depth).
      const aoPass = this.own(ao(depthTex, null as unknown as THREE.Node, this.camera));
      aoPass.resolutionScale = c.ao;
      aoPass.samples.value = AO_SAMPLES;
      aoPass.radius.value = 0.6;
      aoPass.distanceExponent.value = 1.4;
      aoPass.thickness.value = 1.2;
      aoTex = aoPass.getTextureNode() as unknown as THREE.TextureNode;
    }
    /** The lit scene with occlusion, and the (premultiplied) particles over it. */
    const lit = (at: THREE.Node<'vec2'>): THREE.Node<'vec4'> => {
      const base = sceneTex.sample(at);
      const rgb = aoTex ? base.rgb.mul(mix(float(1), aoTex.sample(at).r, this.aoStrength)) : base.rgb;
      const p = softTex.sample(at);
      return vec4(rgb.mul(float(1).sub(p.a.clamp(0, 1))).add(p.rgb), base.a) as unknown as THREE.Node<'vec4'>;
    };
    const composite = Fn(() => {
      const out = lit(screenUV as unknown as THREE.Node<'vec2'>).toVar();
      if (opts.motionBlur) {
        // Taps toward the screen centre: a zoom blur that sells speed (dash, slam). Skipped
        // entirely while nothing moves fast.
        If(this.blur.greaterThan(0.002), () => {
          const dir = screenUV.sub(0.5).mul(this.blur.mul(0.06));
          for (let i = 1; i < 6; i++) out.addAssign(lit(screenUV.sub(dir.mul(i / 5)) as unknown as THREE.Node<'vec2'>));
          out.divAssign(6);
        });
      }
      return out;
    })() as unknown as THREE.Node<'vec4'>;
    // One full-resolution copy: bloom, lens flare and the final grade all read it.
    const comp = this.own(rtt(composite));
    let col = vec4(comp) as unknown as THREE.Node<'vec4'>;

    if (c.bloom) {
      // Threshold above the lit scene so concrete in the sun doesn't glow; emissive VFX are > 1.5.
      const b = this.own(bloom(col, 1, 0.3, 1.5));
      b.setResolutionScale(BLOOM_SCALE);
      b.strength = this.bloomStrength as unknown as typeof b.strength;
      col = col.add(b) as unknown as THREE.Node<'vec4'>;
      if (c.flare) {
        // High+: pseudo lens flare (three.js LensflareNode, after the official webgpu example):
        // warm ghosts and a halo from whatever blooms (the sun glint, explosions), softened by
        // a Gaussian blur at quarter resolution.
        const flare = this.own(lensflare((b as unknown as { getTextureNode(): THREE.TextureNode }).getTextureNode(), {
          ghostTint: vec3(1, 0.78, 0.55),
          threshold: float(0.55),
          ghostSamples: float(4),
          ghostSpacing: float(0.22),
          ghostAttenuationFactor: float(28),
          downSampleRatio: 4,
        }));
        const soft = this.own(gaussianBlur(flare.getTextureNode(), float(8)));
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
    if (c.aa !== 'none') {
      // Tone mapped colour fits in 8 bits; the default half floats double the bandwidth.
      const display8 = this.own(rtt(graded, null, null, { type: THREE.UnsignedByteType }));
      out = c.aa === 'smaa' ? this.own(smaa(display8)) : fxaa(display8);
    }
    pipeline.outputNode = out;
    this.pipeline = pipeline;
  }

  render(): boolean {
    if (!this.pipeline) return false;
    this.pipeline.render();
    return true;
  }

  private own<T extends object>(node: T): T {
    this.owned.push(node as unknown as { dispose(): void });
    return node;
  }

  /** `RenderPipeline.dispose` frees none of its nodes' textures: without this every quality change leaks them. */
  dispose(): void {
    for (const n of this.owned) n.dispose();
    this.owned = [];
    this.pipeline?.dispose();
    this.pipeline = null;
    this.key = '';
  }
}
