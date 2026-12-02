// Pure instrumental ambient music & musical chime synthesizer via Web Audio API.
// Zero voice/TTS, zero external audio assets, works 100% offline.

export type WelcomeMusicVibe = 'surya' | 'yaman' | 'cosmic';

export interface MusicStatus {
  isPlaying: boolean;
  vibe: WelcomeMusicVibe;
}

const VIBE_CONFIGS: Record<
  WelcomeMusicVibe,
  {
    label: string;
    subtitle: string;
    tempoMs: number;
    droneFreqs: number[];
    scaleFreqs: number[];
    padFilterHz: number;
    oscType: OscillatorType;
  }
> = {
  surya: {
    label: 'Surya Lo-Fi',
    subtitle: 'Warm Rhodes & Soft Pluck',
    tempoMs: 520,
    droneFreqs: [130.81, 196.0], // C3 + G3 warm tanpura fifth
    scaleFreqs: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25], // Major pentatonic
    padFilterHz: 680,
    oscType: 'triangle',
  },
  yaman: {
    label: 'Raag Yaman Chill',
    subtitle: 'Evening Acoustic Santoor',
    tempoMs: 560,
    droneFreqs: [146.83, 220.0], // D3 + A3
    scaleFreqs: [293.66, 329.63, 369.99, 415.3, 440.0, 493.88, 554.37, 587.33], // Kalyan / Yaman motif
    padFilterHz: 780,
    oscType: 'sine',
  },
  cosmic: {
    label: 'Cosmic Calm',
    subtitle: 'Airy Chime & Pad',
    tempoMs: 640,
    droneFreqs: [110.0, 164.81, 220.0], // A2 + E3 + A3
    scaleFreqs: [220.0, 261.63, 329.63, 392.0, 493.88, 523.25, 659.25], // Am9 airy
    padFilterHz: 580,
    oscType: 'sine',
  },
};

export const WELCOME_MUSIC_VIBES: { id: WelcomeMusicVibe; label: string; subtitle: string }[] = [
  { id: 'surya', label: VIBE_CONFIGS.surya.label, subtitle: VIBE_CONFIGS.surya.subtitle },
  { id: 'yaman', label: VIBE_CONFIGS.yaman.label, subtitle: VIBE_CONFIGS.yaman.subtitle },
  { id: 'cosmic', label: VIBE_CONFIGS.cosmic.label, subtitle: VIBE_CONFIGS.cosmic.subtitle },
];

class WelcomeMusicController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private droneGain: GainNode | null = null;
  private stepTimer: number | null = null;
  private isPlaying = false;
  private vibe: WelcomeMusicVibe = 'surya';
  private stepIndex = 0;
  private listeners = new Set<(status: MusicStatus) => void>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private emit() {
    const status = this.getStatus();
    this.listeners.forEach((fn) => fn(status));
  }

  public getStatus(): MusicStatus {
    return {
      isPlaying: this.isPlaying,
      vibe: this.vibe,
    };
  }

  public subscribe(listener: (status: MusicStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private startDrone(ctx: AudioContext) {
    this.stopDrone();
    if (!this.masterGain) return;

    const cfg = VIBE_CONFIGS[this.vibe];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cfg.padFilterHz, ctx.currentTime);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    droneGain.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 1.1);

    filter.connect(droneGain);
    droneGain.connect(this.masterGain);
    this.droneGain = droneGain;

    cfg.droneFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      // Slight gentle detune for warm stereo-like shimmer
      osc.detune.setValueAtTime(idx % 2 === 0 ? -3 : 3, ctx.currentTime);
      osc.connect(filter);
      osc.start();
      this.droneOscs.push(osc);
    });
  }

  private stopDrone() {
    this.droneOscs.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore already stopped
      }
    });
    this.droneOscs = [];
    if (this.droneGain) {
      try {
        this.droneGain.disconnect();
      } catch {
        // ignore
      }
      this.droneGain = null;
    }
  }

  private triggerPluckNote(ctx: AudioContext, freq: number, durationSec = 1.4, volume = 0.22) {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const subOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    const cfg = VIBE_CONFIGS[this.vibe];
    osc.type = cfg.oscType;
    osc.frequency.setValueAtTime(freq, now);

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2600, freq * 4.2), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), now + durationSec);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + 0.028);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.18, now);

    osc.connect(filter);
    subOsc.connect(subGain);
    subGain.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    subOsc.start(now);
    osc.stop(now + durationSec + 0.05);
    subOsc.stop(now + durationSec + 0.05);
  }

  private scheduleLoop() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    const cfg = VIBE_CONFIGS[this.vibe];
    // Curated pleasant melodic contour indices
    const motif = [0, 2, 4, 3, 5, 4, 2, 6, 4, 3, 1, 2];

    const tick = () => {
      if (!this.isPlaying || !this.ctx) return;
      const idx = motif[this.stepIndex % motif.length];
      const freq = cfg.scaleFreqs[idx % cfg.scaleFreqs.length];
      // Every 4th beat add a gentle fifth harmony note slightly softened
      this.triggerPluckNote(this.ctx, freq, 1.55, 0.24);
      if (this.stepIndex % 4 === 0) {
        const harmonyFreq = cfg.scaleFreqs[(idx + 2) % cfg.scaleFreqs.length];
        window.setTimeout(() => {
          if (this.isPlaying && this.ctx) {
            this.triggerPluckNote(this.ctx, harmonyFreq, 1.25, 0.12);
          }
        }, 120);
      }
      this.stepIndex += 1;
    };

    tick();
    this.stepTimer = window.setInterval(tick, cfg.tempoMs);
  }

  public start(vibe?: WelcomeMusicVibe) {
    if (vibe) {
      this.vibe = vibe;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.isPlaying = true;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.exponentialRampToValueAtTime(0.18, now + 0.85);

    this.startDrone(ctx);
    this.scheduleLoop();
    this.emit();
  }

  public stop() {
    this.isPlaying = false;
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      window.setTimeout(() => {
        if (!this.isPlaying) {
          this.stopDrone();
        }
      }, 380);
    } else {
      this.stopDrone();
    }
    this.emit();
  }

  public toggle() {
    if (this.isPlaying) {
      this.stop();
    } else {
      this.start();
    }
  }

  public setVibe(nextVibe: WelcomeMusicVibe) {
    this.vibe = nextVibe;
    if (this.isPlaying && this.ctx) {
      this.stepIndex = 0;
      this.startDrone(this.ctx);
      this.scheduleLoop();
    }
    this.emit();
  }

  // Short gentle 2-note musical chime on quick-start action tap (purely instrumental)
  public playTapChime() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (!this.isPlaying) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.18, now);
    }
    const cfg = VIBE_CONFIGS[this.vibe];
    const base = cfg.scaleFreqs[0] || 261.63;
    const fifth = cfg.scaleFreqs[3] || 392.0;
    this.triggerPluckNote(ctx, base, 0.55, 0.16);
    window.setTimeout(() => {
      if (this.ctx) {
        this.triggerPluckNote(this.ctx, fifth, 0.75, 0.14);
      }
    }, 85);
  }
}

export const welcomeMusicEngine = new WelcomeMusicController();
