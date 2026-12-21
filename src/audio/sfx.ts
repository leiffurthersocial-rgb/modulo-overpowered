import { LOOP_PAD, LOOP_SOUNDS, resolveSound, SOUNDS, type LoopDef, type LoopId, type SoundDef, type SoundLayer } from '../content/audio';

/**
 * Data-driven audio. Sound ids come from power/feedback data and UI code;
 * src/content/audio.ts maps each id to sample and synth layers.
 *
 * Mix: voice (distance gain → air-absorption lowpass → stereo pan) → sfx bus ┐
 *      reverb send ─────────────────────────────────────────────────────────┤
 *      UI bus ──────────────────────────────────────────────────────────────┼→ master → limiter
 *      ambience and music buses → duck gain (dips on big hits) ─────────────┘
 *
 * Per-id voice caps and retrigger gaps keep stacked casts from piling up and clipping.
 */
interface Playing {
  id: string;
  start: number;
  nodes: AudioScheduledSourceNode[];
}

interface Loop {
  def: LoopDef;
  gain: GainNode;
  pan: StereoPannerNode | null;
  src: AudioBufferSourceNode | null;
  level: number;
  rate: number;
  silentSince: number;
}

export interface Volumes {
  master: number;
  effects: number;
  ambience: number;
  music: number;
}

type Bus = 'sfx' | 'ui' | 'ambience' | 'music';
/** Bus trims, so 100 % on every slider is a balanced mix. */
const TRIM: Record<Bus, number> = { sfx: 0.85, ui: 0.6, ambience: 0.8, music: 1 };
/** Meters at which a sound has lost most of its treble. */
const MUFFLE_RANGE = 70;
const MUSIC_FADE = 1.2;

/** Curved slider: hearing is logarithmic, so half way should sound half as loud. */
export function sliderGain(v: number): number {
  return Math.max(0, Math.min(1, v)) ** 1.8;
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private master: GainNode | null = null;
  private world: BiquadFilterNode | null = null;
  private duckGain: GainNode | null = null;
  private reverb: GainNode | null = null;
  private buses: Record<Bus, GainNode> | null = null;
  private readonly buffers = new Map<string, AudioBuffer[]>();
  private readonly lastStart = new Map<string, number>();
  private readonly playing: Playing[] = [];
  private readonly loops = new Map<LoopId, Loop>();
  private urls: Record<string, string[]> = {};
  private baseUrl = '';
  private loading = false;
  private muffled = 0;
  private readonly volumes: Volumes = { master: 0.8, effects: 1, ambience: 0.7, music: 0.6 };
  // Music streams through one media element (decoding minutes of stereo would cost ~30 MB each).
  private musicEl: HTMLAudioElement | null = null;
  private musicGain: GainNode | null = null;
  private musicId = '';
  private musicWanted = '';
  private musicSwitchAt = 0;

  /** Sample URLs from the asset manifest; decoded after the first user gesture. */
  setSamples(baseUrl: string, urls: Record<string, string[]> | undefined): void {
    this.baseUrl = baseUrl;
    this.urls = urls ?? {};
    if (this.ctx) void this.loadSamples();
  }

  /** Must be called from a user gesture (Safari). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = (this.ctx = new Ctor());
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.15;
      limiter.connect(ctx.destination);
      const gain = (to: AudioNode, value = 1): GainNode => {
        const g = ctx.createGain();
        g.gain.value = value;
        g.connect(to);
        return g;
      };
      this.master = gain(limiter);
      this.duckGain = gain(this.master);
      // Slow motion and the pause menu close this filter over the whole game world.
      this.world = ctx.createBiquadFilter();
      this.world.type = 'lowpass';
      this.world.frequency.value = 20000;
      this.world.connect(this.master);
      this.buses = { sfx: gain(this.world), ui: gain(this.master), ambience: gain(this.duckGain), music: gain(this.duckGain) };
      const conv = ctx.createConvolver();
      conv.buffer = this.impulse(ctx, 1.7);
      conv.connect(this.buses.sfx);
      this.reverb = gain(conv);
      this.applyVolumes();
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.openMusic(ctx);
      void this.loadSamples();
      // iOS interrupts audio for calls and app switches; pick it up again when the player is back.
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          void ctx.suspend();
          this.musicEl?.pause();
        } else {
          void ctx.resume();
          this.playMusicEl();
        }
      });
      window.addEventListener('pointerdown', () => {
        if (ctx.state !== 'running' && !document.hidden) void ctx.resume();
      });
    } catch {
      this.ctx = null;
    }
  }

  /** Street-canyon impulse response: early slaps off the facades, then a short dark tail. */
  private impulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        // The tail gets darker as it decays, like air and concrete do.
        low += ((Math.random() * 2 - 1) - low) * (0.55 - 0.45 * t);
        d[i] = low * (1 - t) ** 3.2 * 0.5;
      }
      for (const [ms, g] of [[23, 0.5], [41, 0.35], [67, 0.28], [95, 0.18]] as const) {
        const at = Math.floor(((ms + c * 6) / 1000) * ctx.sampleRate);
        d[at] = (d[at] ?? 0) + g;
      }
    }
    return buf;
  }

  setVolumes(v: Volumes): void {
    Object.assign(this.volumes, v);
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.buses) return;
    const t = this.ctx.currentTime;
    const v = this.volumes;
    const set = (g: GainNode, value: number): void => void g.gain.setTargetAtTime(value, t, 0.03);
    set(this.master, sliderGain(v.master));
    set(this.buses.sfx, TRIM.sfx * sliderGain(v.effects));
    set(this.buses.ui, TRIM.ui * sliderGain(v.effects));
    set(this.buses.ambience, TRIM.ambience * sliderGain(v.ambience));
    set(this.buses.music, TRIM.music * sliderGain(v.music));
    if (v.music * v.master > 0) this.playMusicEl();
    else this.musicEl?.pause();
  }

  private async loadSamples(): Promise<void> {
    const ctx = this.ctx;
    const entries = Object.entries(this.urls).filter(([k]) => !k.startsWith('music_'));
    if (!ctx || this.loading || entries.length === 0) return;
    this.loading = true;
    if (this.musicWanted) this.music(this.musicWanted);
    await Promise.all(
      entries.map(async ([fam, list]) => {
        try {
          const bufs = await Promise.all(
            list.map(async (u) => {
              const r = await fetch(this.baseUrl + u);
              if (!r.ok) throw new Error(`${r.status} ${u}`);
              return ctx.decodeAudioData(await r.arrayBuffer());
            }),
          );
          this.buffers.set(fam, bufs);
        } catch (err) {
          console.warn('sfx sample failed', fam, err);
        }
      }),
    );
  }

  get loadedSamples(): number {
    return this.buffers.size;
  }

  /**
   * Plays a sound. `distance` (m) makes it quieter, duller and more reverberant; `pan` is
   * -1 (left) to 1 (right); `bank` picks a category's own version. Unknown ids are ignored.
   */
  play(name: string, distance = 0, pan = 0, bank?: string, rate = 1): void {
    const ctx = this.ctx;
    const id = resolveSound(name, bank);
    const def = SOUNDS.get(id);
    if (!ctx || !def || !this.buses || !this.reverb || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (t - (this.lastStart.get(id) ?? -1) < def.minGap) return;
    this.lastStart.set(id, t);
    this.enforceVoices(id, def, t);
    const near = 1 / (1 + distance * 0.045);
    const out = ctx.createGain();
    out.gain.value = near;
    let tail: AudioNode = out;
    if (distance > 12) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = Math.max(900, 16000 * (1 - Math.min(1, distance / MUFFLE_RANGE)) ** 2);
      tail = tail.connect(f);
    }
    if (Math.abs(pan) > 0.05 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      tail = tail.connect(p);
    }
    tail.connect(this.buses[def.bus]);
    if (def.bus === 'sfx') {
      const send = ctx.createGain();
      send.gain.value = Math.min(0.7, def.reverb + distance * 0.008);
      tail.connect(send).connect(this.reverb);
    }
    const voice: Playing = { id, start: t, nodes: [] };
    for (const l of def.layers) {
      const n = this.layer(ctx, l, rate, out, t);
      if (n) voice.nodes.push(n);
    }
    this.playing.push(voice);
    if (def.duck > 0) this.duck(def.duck * near);
  }

  private duck(amount: number): void {
    const g = this.duckGain?.gain;
    if (!g || !this.ctx || amount < 0.05) return;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1 - amount, t, 0.015);
    g.setTargetAtTime(1, t + 0.18, 0.35);
  }

  /** 0 = clear, 1 = under water: slow motion and menus. */
  setMuffle(k: number): void {
    if (!this.ctx || !this.world || Math.abs(k - this.muffled) < 0.02) return;
    this.muffled = k;
    this.world.frequency.setTargetAtTime(20000 * (700 / 20000) ** k, this.ctx.currentTime, 0.06);
  }

  /** Fades a continuous sound to `level` (0 stops it). Cheap to call every frame. */
  loop(id: LoopId, level: number, rate = 1, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.buses || ctx.state !== 'running') return;
    let l = this.loops.get(id);
    if (!l) {
      if (level <= 0.01) return;
      const def: LoopDef = LOOP_SOUNDS[id];
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      (p ? gain.connect(p) : gain).connect(this.buses[def.bus]);
      l = { def, gain, pan: p, src: null, level: 0, rate: 1, silentSince: 0 };
      this.loops.set(id, l);
    }
    const t = ctx.currentTime;
    if (level > 0.01 && !l.src) {
      const buf = this.buffers.get(l.def.sample)?.[0];
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = LOOP_PAD;
      src.loopEnd = Math.min(buf.duration, LOOP_PAD + l.def.length);
      src.connect(l.gain);
      src.start(t, LOOP_PAD + Math.random() * l.def.length * 0.9);
      l.src = src;
      l.rate = 0;
    }
    if (!l.src) return;
    if (Math.abs(level - l.level) > 0.01 || (level === 0 && l.level !== 0)) {
      // Quick on, slower off: casting feels immediate and nothing clicks when it stops.
      l.gain.gain.setTargetAtTime(level * l.def.gain, t, level > l.level ? 0.05 : 0.12);
      l.level = level;
    }
    if (Math.abs(rate - l.rate) > 0.01) {
      l.src.playbackRate.setTargetAtTime(rate * (l.def.rate ?? 1), t, 0.08);
      l.rate = rate;
    }
    if (l.pan && Math.abs(pan - l.pan.pan.value) > 0.03) l.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan)), t, 0.05);
    if (level > 0.01) l.silentSince = t;
    else if (t - l.silentSince > 1.5) {
      l.src.stop();
      l.src.disconnect();
      l.src = null;
    }
  }

  // ------------------------------------------------------------------ music
  private openMusic(ctx: AudioContext): void {
    const el = new Audio();
    el.loop = true;
    el.preload = 'none';
    const g = ctx.createGain();
    g.gain.value = 0;
    ctx.createMediaElementSource(el).connect(g).connect(this.buses!.music);
    this.musicEl = el;
    this.musicGain = g;
  }

  /** Fades to a track by id ('' = silence). Safe to call every frame. */
  music(id: string): void {
    this.musicWanted = id;
    const ctx = this.ctx;
    const el = this.musicEl;
    const g = this.musicGain?.gain;
    if (!ctx || !el || !g || id === this.musicId) return;
    const url = id ? this.urls[`music_${id}`]?.[0] : '';
    if (url === undefined) return;
    const t = ctx.currentTime;
    if (this.musicId && this.musicSwitchAt === 0) {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(0, t, MUSIC_FADE / 4);
      this.musicSwitchAt = t + MUSIC_FADE;
    }
    if (t < this.musicSwitchAt) return;
    this.musicSwitchAt = 0;
    this.musicId = id;
    if (!url) return void el.pause();
    el.src = this.baseUrl + url;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(1, t, 0.6);
    this.playMusicEl();
  }

  private playMusicEl(): void {
    const el = this.musicEl;
    if (!el || !this.musicId || !el.src || this.volumes.music * this.volumes.master <= 0) return;
    el.play().catch(() => {
      // Autoplay refused (no gesture yet): the next tap or key starts it.
      window.addEventListener('pointerdown', () => this.playMusicEl(), { once: true });
    });
  }

  private enforceVoices(id: string, def: SoundDef, t: number): void {
    // Drop finished voices (generous 3 s lifetime) and cut the oldest beyond the cap.
    for (let i = this.playing.length - 1; i >= 0; i--) if (t - this.playing[i]!.start > 3) this.playing.splice(i, 1);
    let count = 0;
    for (const p of this.playing) if (p.id === id) count++;
    while (count >= def.maxVoices) {
      const i = this.playing.findIndex((p) => p.id === id);
      if (i < 0) break;
      for (const n of this.playing[i]!.nodes) {
        try {
          n.stop(t + 0.02);
        } catch {
          /* already stopped */
        }
      }
      this.playing.splice(i, 1);
      count--;
    }
  }

  private layer(ctx: AudioContext, l: SoundLayer, rate: number, out: AudioNode, t0: number): AudioScheduledSourceNode | null {
    const t = t0 + l.delay;
    const g = ctx.createGain();
    g.connect(out);
    if ('sample' in l) {
      const bufs = this.buffers.get(l.sample);
      if (!bufs || bufs.length === 0) return null;
      const src = ctx.createBufferSource();
      src.buffer = bufs[Math.floor(Math.random() * bufs.length)]!;
      src.playbackRate.value = (l.rate[0] + Math.random() * (l.rate[1] - l.rate[0])) * rate;
      g.gain.value = l.gain;
      src.connect(g);
      src.start(t);
      return src;
    }
    g.gain.setValueAtTime(l.gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + l.dur);
    let src: AudioScheduledSourceNode;
    if (l.synth === 'noise') {
      const b = ctx.createBufferSource();
      b.buffer = this.noise;
      b.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(l.f0 * rate, t);
      f.frequency.exponentialRampToValueAtTime(l.f1 * rate, t + l.dur);
      f.Q.value = l.q;
      b.connect(f).connect(g);
      src = b;
    } else {
      const o = ctx.createOscillator();
      o.type = l.synth;
      o.frequency.setValueAtTime(l.f0 * rate, t);
      o.frequency.exponentialRampToValueAtTime(l.f1 * rate, t + l.dur);
      o.connect(g);
      src = o;
    }
    src.start(t);
    src.stop(t + l.dur + 0.05);
    return src;
  }
}
