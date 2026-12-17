import { SOUNDS, type SoundDef, type SoundLayer } from '../content/audio';

/**
 * Data-driven SFX player. Sound ids come from power/feedback data and UI code;
 * src/content/audio.ts maps each id to sample and synth layers.
 *
 * Mix chain: voice → bus gain (sfx | ui) → master → limiter (DynamicsCompressor)
 * → output. Per-id voice caps and retrigger gaps keep stacked casts from
 * piling up and clipping.
 */
interface Playing {
  id: string;
  start: number;
  nodes: AudioScheduledSourceNode[];
}

export class Sfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private master: GainNode | null = null;
  private buses: Record<'sfx' | 'ui', GainNode> | null = null;
  private readonly buffers = new Map<string, AudioBuffer[]>();
  private readonly lastStart = new Map<string, number>();
  private readonly playing: Playing[] = [];
  private urls: Record<string, string[]> = {};
  private baseUrl = '';
  private loading = false;
  volume = 0.7;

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
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(limiter);
      const sfx = ctx.createGain();
      sfx.gain.value = 0.85;
      const ui = ctx.createGain();
      ui.gain.value = 0.6;
      sfx.connect(this.master);
      ui.connect(this.master);
      this.buses = { sfx, ui };
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      void this.loadSamples();
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  private async loadSamples(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.loading) return;
    this.loading = true;
    await Promise.all(
      Object.entries(this.urls).map(async ([fam, list]) => {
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

  /** `distance` (m) attenuates remote events. Unknown ids are ignored. */
  play(id: string, distance = 0): void {
    const ctx = this.ctx;
    const def = SOUNDS.get(id);
    if (!ctx || !def || !this.buses || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (t - (this.lastStart.get(id) ?? -1) < def.minGap) return;
    this.lastStart.set(id, t);
    this.enforceVoices(id, def, t);
    const att = 1 / (1 + distance * 0.045);
    const out = this.buses[def.bus];
    const voice: Playing = { id, start: t, nodes: [] };
    for (const l of def.layers) {
      const n = this.layer(ctx, l, att, out, t);
      if (n) voice.nodes.push(n);
    }
    this.playing.push(voice);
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

  private layer(ctx: AudioContext, l: SoundLayer, att: number, out: AudioNode, t0: number): AudioScheduledSourceNode | null {
    const t = t0 + l.delay;
    const g = ctx.createGain();
    g.connect(out);
    if ('sample' in l) {
      const bufs = this.buffers.get(l.sample);
      if (!bufs || bufs.length === 0) return null;
      const src = ctx.createBufferSource();
      src.buffer = bufs[Math.floor(Math.random() * bufs.length)]!;
      src.playbackRate.value = l.rate[0] + Math.random() * (l.rate[1] - l.rate[0]);
      g.gain.value = l.gain * att;
      src.connect(g);
      src.start(t);
      return src;
    }
    g.gain.setValueAtTime(l.gain * att, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + l.dur);
    let src: AudioScheduledSourceNode;
    if (l.synth === 'noise') {
      const b = ctx.createBufferSource();
      b.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(l.f0, t);
      f.frequency.exponentialRampToValueAtTime(l.f1, t + l.dur);
      f.Q.value = l.q;
      b.connect(f).connect(g);
      src = b;
    } else {
      const o = ctx.createOscillator();
      o.type = l.synth;
      o.frequency.setValueAtTime(l.f0, t);
      o.frequency.exponentialRampToValueAtTime(l.f1, t + l.dur);
      o.connect(g);
      src = o;
    }
    src.start(t);
    src.stop(t + l.dur + 0.05);
    return src;
  }
}
