/**
 * Placeholder procedural SFX behind the data-driven `sfx` hook ids. Roadmap
 * phase 1 swaps these for CC0 samples (Kenney); the ids stay the same.
 */
interface Voice {
  type: OscillatorType | 'noise';
  f0: number;
  f1: number;
  dur: number;
  gain: number;
  filter?: number;
}

const VOICES: Record<string, Voice[]> = {
  whoosh: [{ type: 'noise', f0: 400, f1: 2400, dur: 0.45, gain: 0.25, filter: 1200 }],
  whoosh_down: [{ type: 'noise', f0: 1600, f1: 300, dur: 0.35, gain: 0.2, filter: 900 }],
  grab: [{ type: 'square', f0: 140, f1: 90, dur: 0.12, gain: 0.12 }],
  throw: [{ type: 'noise', f0: 600, f1: 2000, dur: 0.25, gain: 0.25, filter: 1500 }],
  impact_heavy: [
    { type: 'sine', f0: 90, f1: 35, dur: 0.4, gain: 0.6 },
    { type: 'noise', f0: 800, f1: 200, dur: 0.25, gain: 0.3, filter: 700 },
  ],
  charge: [{ type: 'sawtooth', f0: 180, f1: 520, dur: 0.9, gain: 0.05 }],
  blast: [
    { type: 'sawtooth', f0: 900, f1: 120, dur: 0.22, gain: 0.12 },
    { type: 'noise', f0: 3000, f1: 500, dur: 0.15, gain: 0.15, filter: 2500 },
  ],
  explode: [
    { type: 'sine', f0: 120, f1: 30, dur: 0.5, gain: 0.6 },
    { type: 'noise', f0: 1500, f1: 200, dur: 0.45, gain: 0.35, filter: 1000 },
  ],
  leap: [{ type: 'noise', f0: 300, f1: 1200, dur: 0.3, gain: 0.2, filter: 800 }],
  dive: [{ type: 'sawtooth', f0: 500, f1: 120, dur: 0.4, gain: 0.08 }],
  slam: [
    { type: 'sine', f0: 70, f1: 25, dur: 0.8, gain: 0.8 },
    { type: 'noise', f0: 900, f1: 100, dur: 0.7, gain: 0.45, filter: 600 },
  ],
  dash: [{ type: 'noise', f0: 2500, f1: 600, dur: 0.25, gain: 0.25, filter: 3000 }],
  hit: [
    { type: 'square', f0: 220, f1: 60, dur: 0.18, gain: 0.2 },
    { type: 'noise', f0: 2000, f1: 400, dur: 0.15, gain: 0.25, filter: 1800 },
  ],
  deny: [{ type: 'square', f0: 160, f1: 150, dur: 0.08, gain: 0.06 }],
};

export class Sfx {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private master: GainNode | null = null;
  volume = 0.6;

  /** Must be called from a user gesture (Safari). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  /** `distance` attenuates remote events. */
  play(id: string, distance = 0): void {
    const ctx = this.ctx;
    const voices = VOICES[id];
    if (!ctx || !voices || !this.master || ctx.state !== 'running') return;
    const att = 1 / (1 + distance * 0.05);
    const t = ctx.currentTime;
    for (const v of voices) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(v.gain * att, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + v.dur);
      let src: AudioScheduledSourceNode;
      if (v.type === 'noise') {
        const b = ctx.createBufferSource();
        b.buffer = this.noise;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(v.f0, t);
        f.frequency.exponentialRampToValueAtTime(v.f1, t + v.dur);
        f.Q.value = 0.8;
        b.connect(f).connect(g);
        src = b;
      } else {
        const o = ctx.createOscillator();
        o.type = v.type;
        o.frequency.setValueAtTime(v.f0, t);
        o.frequency.exponentialRampToValueAtTime(v.f1, t + v.dur);
        o.connect(g);
        src = o;
      }
      g.connect(this.master);
      src.start(t);
      src.stop(t + v.dur + 0.05);
    }
  }
}
