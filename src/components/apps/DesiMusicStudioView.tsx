import React, { useEffect, useRef, useState } from 'react';
import { Download, Music, Play, Radio, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';

const STEPS = 16;
const TRACKS = [
  { id: 'dha', label: 'Tabla Dha (Bass+Tin)' },
  { id: 'na', label: 'Tabla Na / Ta' },
  { id: 'ghe', label: 'Baya Ghe' },
  { id: 'kick', label: 'Deep Kick' },
  { id: 'clap', label: 'Desi Clap' },
  { id: 'sitar', label: 'Sitar Pluck (Sa-Pa)' },
] as const;

type TrackId = (typeof TRACKS)[number]['id'];

const TAAL_PRESETS: Record<string, { label: string; bpm: number; pattern: Record<TrackId, boolean[]> }> = {
  teentaal: {
    label: 'Teen Taal (Classical)',
    bpm: 96,
    pattern: {
      dha: [true, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      na: [false, false, true, false, false, false, true, false, true, false, true, false, false, false, true, false],
      ghe: [false, false, false, true, false, false, false, true, false, false, false, false, false, false, false, true],
      kick: [true, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false],
      clap: [true, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      sitar: [true, false, false, true, false, false, true, false, false, false, true, false, false, true, false, false],
    },
  },
  garba: {
    label: 'Garba / Dandiya',
    bpm: 118,
    pattern: {
      dha: [true, false, false, true, false, false, true, false, true, false, false, true, false, false, true, false],
      na: [false, true, false, false, true, false, false, true, false, true, false, false, true, false, false, true],
      ghe: [true, false, false, false, false, false, true, false, true, false, false, false, false, false, true, false],
      kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
      clap: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
      sitar: [true, false, true, false, false, true, false, false, true, false, true, false, false, true, false, false],
    },
  },
  lofi: {
    label: 'Desi Chill Lo-Fi',
    bpm: 80,
    pattern: {
      dha: [true, false, false, false, false, false, false, false, false, false, true, false, false, false, false, false],
      na: [false, false, false, true, false, false, true, false, false, false, false, false, true, false, false, false],
      ghe: [false, false, false, false, false, false, false, true, false, false, false, false, false, true, false, false],
      kick: [true, false, false, false, false, false, true, false, true, false, false, false, false, false, false, false],
      clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      sitar: [true, false, false, false, true, false, false, false, false, true, false, false, false, false, true, false],
    },
  },
  bhangra: {
    label: 'Bhangra Dhol',
    bpm: 128,
    pattern: {
      dha: [true, false, true, false, false, false, true, false, true, false, true, false, false, false, true, false],
      na: [false, true, false, true, true, false, false, true, false, true, false, true, true, false, false, true],
      ghe: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
      kick: [true, false, false, true, false, false, true, false, true, false, false, true, false, false, true, false],
      clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      sitar: [true, false, false, true, false, false, true, false, true, false, false, true, false, false, false, false],
    },
  },
};

export const DesiMusicStudioView: React.FC = () => {
  const [bpm, setBpm] = useState(TAAL_PRESETS.teentaal.bpm);
  const [playing, setPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [tanpuraOn, setTanpuraOn] = useState(false);
  const [tanpuraRoot, setTanpuraRoot] = useState(130.81);
  const [recording, setRecording] = useState(false);
  const [pattern, setPattern] = useState<Record<TrackId, boolean[]>>(TAAL_PRESETS.teentaal.pattern);
  const [muted, setMuted] = useState<Record<TrackId, boolean>>({
    dha: false,
    na: false,
    ghe: false,
    kick: false,
    clap: false,
    sitar: false,
  });

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const tanpuraNodesRef = useRef<OscillatorNode[]>([]);
  const stepTimerRef = useRef<number | null>(null);
  const stepIndexRef = useRef(0);
  const patternRef = useRef(pattern);
  const mutedRef = useRef(muted);
  patternRef.current = pattern;
  mutedRef.current = muted;

  const ensureAudio = (): AudioContext => {
    if (!ctxRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AC() as AudioContext;
      const master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
      const dest = ctx.createMediaStreamDestination();
      master.connect(dest);
      ctxRef.current = ctx;
      masterRef.current = master;
      destRef.current = dest;
    }
    if (ctxRef.current.state === 'suspended') {
      void ctxRef.current.resume();
    }
    return ctxRef.current;
  };

  const triggerSound = (id: TrackId) => {
    const ctx = ensureAudio();
    const out = masterRef.current!;
    const now = ctx.currentTime;

    if (id === 'na' || id === 'dha') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.16);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.23);
    }

    if (id === 'ghe' || id === 'dha') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(64, now + 0.28);
      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.35);
    }

    if (id === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
      gain.gain.setValueAtTime(0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    if (id === 'clap') {
      const bufferSize = ctx.sampleRate * 0.12;
      const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.03));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      src.connect(filter);
      filter.connect(out);
      src.start(now);
    }

    if (id === 'sitar') {
      const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      const freq = notes[Math.floor(Math.random() * notes.length)];
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.45);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.55);
    }
  };

  // Live Tanpura scale retuning while drone is active
  useEffect(() => {
    if (!tanpuraOn || !ctxRef.current || tanpuraNodesRef.current.length === 0) return;
    const ratios = [1, 1.5, 2];
    const now = ctxRef.current.currentTime;
    tanpuraNodesRef.current.forEach((osc, idx) => {
      try {
        osc.frequency.setTargetAtTime(tanpuraRoot * (ratios[idx] || 1), now, 0.04);
      } catch {
        // ignore
      }
    });
  }, [tanpuraRoot, tanpuraOn]);

  const toggleTanpura = () => {
    if (tanpuraOn) {
      tanpuraNodesRef.current.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      tanpuraNodesRef.current = [];
      setTanpuraOn(false);
      return;
    }
    const ctx = ensureAudio();
    const out = masterRef.current!;
    const ratios = [1, 1.5, 2];
    const oscs: OscillatorNode[] = ratios.map((r) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = tanpuraRoot * r;
      gain.gain.value = 0.07;
      osc.connect(gain);
      gain.connect(out);
      osc.start();
      return osc;
    });
    tanpuraNodesRef.current = oscs;
    setTanpuraOn(true);
  };

  useEffect(() => {
    if (!playing) {
      if (stepTimerRef.current) window.clearInterval(stepTimerRef.current);
      setCurrentStep(-1);
      return;
    }
    const stepMs = (60 / bpm / 4) * 1000;
    stepTimerRef.current = window.setInterval(() => {
      const s = stepIndexRef.current % STEPS;
      setCurrentStep(s);
      for (const tr of TRACKS) {
        if (!mutedRef.current[tr.id] && patternRef.current[tr.id]?.[s]) {
          triggerSound(tr.id);
        }
      }
      stepIndexRef.current = (s + 1) % STEPS;
    }, stepMs);
    return () => {
      if (stepTimerRef.current) window.clearInterval(stepTimerRef.current);
    };
  }, [playing, bpm]);

  useEffect(() => {
    return () => {
      if (stepTimerRef.current) window.clearInterval(stepTimerRef.current);
      tanpuraNodesRef.current.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      try {
        ctxRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggleRecording = () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    ensureAudio();
    if (!destRef.current) return;
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(destRef.current.stream);
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `india-desi-beat-${Date.now()}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    };
    recorderRef.current = rec;
    rec.start();
    setRecording(true);
    if (!playing) setPlaying(true);
  };

  const clearPattern = () => {
    const empty = {} as Record<TrackId, boolean[]>;
    TRACKS.forEach((t) => {
      empty[t.id] = Array(STEPS).fill(false);
    });
    setPattern(empty);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Music className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Desi Beat, Tabla &amp; Tanpura Studio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Teen Taal, Garba, Lo-Fi &amp; Bhangra presets + Tanpura riyaz drone + audio export
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                playing ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {playing ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{playing ? 'Stop Loop' : 'Play Beat Loop'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTanpura}
              className={`h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                tanpuraOn
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{tanpuraOn ? 'Tanpura ON' : 'Tanpura Riyaz'}</span>
            </button>
            <button
              type="button"
              onClick={toggleRecording}
              className={`h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border ${
                recording
                  ? 'border-red-500 bg-red-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {recording ? <Download className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5 text-red-500" />}
              <span>{recording ? 'Stop & Download' : 'Record Beat'}</span>
            </button>
          </div>
        </div>

        {/* Taal Quick Presets */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {Object.entries(TAAL_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setBpm(preset.bpm);
                setPattern(preset.pattern);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-200 font-medium"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={clearPattern}
            className="ml-auto px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Grid</span>
          </button>
        </div>

        {/* Live Touch Pads */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {TRACKS.map((tr) => (
            <button
              key={tr.id}
              type="button"
              onClick={() => triggerSound(tr.id)}
              className="h-16 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-blue-500 active:scale-95 transition-all p-2 text-xs font-bold text-slate-900 dark:text-white flex items-center justify-center text-center"
            >
              {tr.label}
            </button>
          ))}
        </div>

        {/* BPM & Scale */}
        <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
          <label className="inline-flex items-center gap-2">
            <span className="font-medium text-slate-600 dark:text-slate-300">Tempo (BPM):</span>
            <input
              type="range"
              min={60}
              max={150}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
            />
            <span className="font-mono font-bold tabular-nums">{bpm}</span>
          </label>
          <select
            value={tanpuraRoot}
            onChange={(e) => setTanpuraRoot(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-white"
          >
            <option value={130.81}>Scale: C (Safed 1)</option>
            <option value={138.59}>Scale: C# (Kali 1)</option>
            <option value={146.83}>Scale: D (Safed 2)</option>
            <option value={174.61}>Scale: F (Safed 4)</option>
            <option value={196.0}>Scale: G (Safed 5)</option>
          </select>
        </div>

        {/* 16-Step Sequencer with Sam / Taali beat guide */}
        <div className="overflow-x-auto pt-2">
          <div className="min-w-[600px] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <div className="w-36 text-[10px] font-semibold text-slate-400">Matra (Beat)</div>
              <div className="flex-1 grid grid-cols-16 gap-1">
                {Array.from({ length: STEPS }).map((_, idx) => {
                  const isDownbeat = idx % 4 === 0;
                  return (
                    <div
                      key={idx}
                      className={`text-center text-[10px] font-mono tabular-nums ${
                        currentStep === idx
                          ? 'text-amber-500 font-bold'
                          : isDownbeat
                          ? 'text-blue-600 dark:text-blue-400 font-bold'
                          : 'text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </div>
                  );
                })}
              </div>
            </div>

            {TRACKS.map((tr) => (
              <div key={tr.id} className="flex items-center gap-1.5">
                <div className="w-36 flex items-center justify-between gap-1 pr-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                    {tr.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => ({ ...m, [tr.id]: !m[tr.id] }))}
                    title={muted[tr.id] ? 'Unmute track' : 'Mute track'}
                    className={`p-1 rounded text-[10px] ${
                      muted[tr.id]
                        ? 'text-red-500 bg-red-50 dark:bg-red-950/30'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    {muted[tr.id] ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  </button>
                </div>
                <div className="flex-1 grid grid-cols-16 gap-1">
                  {pattern[tr.id].map((on, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setPattern((prev) => ({
                          ...prev,
                          [tr.id]: prev[tr.id].map((v, i) => (i === idx ? !v : v)),
                        }))
                      }
                      className={`h-7 rounded-md transition-colors ${
                        on
                          ? currentStep === idx
                            ? 'bg-amber-500 ring-2 ring-amber-300'
                            : muted[tr.id]
                            ? 'bg-slate-400 dark:bg-slate-600'
                            : 'bg-blue-600'
                          : currentStep === idx
                          ? 'bg-slate-300 dark:bg-slate-700'
                          : idx % 4 === 0
                          ? 'bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700'
                          : 'bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
