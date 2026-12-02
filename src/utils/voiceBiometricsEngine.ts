export type VoiceAuthState =
  | 'OWNER_VERIFIED'
  | 'UNKNOWN_SPEAKER'
  | 'VERIFICATION_FAILED';

export interface AntiSpoofAnalysis {
  liveHumanScore: number; // 0..1 higher = more consistent with live human speech
  replayRiskScore: number; // 0..1 higher = speaker playback / room echo indicators
  syntheticRiskScore: number; // 0..1 higher = synthetic / vocoder TTS indicators
  highFreqRatio: number; // ratio of >7.2kHz energy to voice core when sampleRate >= 22050
  combEchoPeak: number; // secondary autocorrelation echo peak (3ms..18ms)
  pitchJitterRatio: number; // natural vocal fold micro-perturbation
  spectralFlatness: number; // Wiener entropy flatness
  spoofSuspected: boolean;
  flags: string[];
}

export interface ExtractedVoiceSample {
  durationSec: number;
  activeSpeechSec: number;
  speechRatio: number;
  sampleRate: number;
  rmsDb: number;
  snrDb: number;
  clippingRatio: number;
  spectralEnvelope: number[]; // 24 L2-normalized Mel/Bark band weights
  bandStdDev: number[];
  pitchMeanHz: number;
  pitchStdHz: number;
  voicedRatio: number;
  spectralCentroidHz: number;
  spectralRolloff85Hz: number;
  zeroCrossingRate: number;
  antiSpoof: AntiSpoofAnalysis;
  qualityOk: boolean;
  qualityIssues: string[];
}

export interface OwnerVoiceTemplate {
  version: 1;
  ownerLabel: string;
  createdAt: number;
  updatedAt: number;
  sampleCount: number;
  consentAcceptedAt: number;
  enrollmentLanguages: string[];
  meanSpectralEnvelope: number[];
  stdSpectralEnvelope: number[];
  meanPitchHz: number;
  stdPitchHz: number;
  meanCentroidHz: number;
  meanRolloffHz: number;
  meanZcr: number;
  strictness: 'balanced' | 'strict';
  recoveryPassHash: string; // salted SHA-256 hex for step-up auth when App PIN isn't set
  recoverySalt: string;
}

export interface EncryptedVoiceVaultRecord {
  version: 1;
  ivBase64: string;
  ciphertextBase64: string;
  updatedAt: number;
  ownerLabel: string;
  sampleCount: number;
  strictness: 'balanced' | 'strict';
}

export interface VoiceVerificationResult {
  state: VoiceAuthState;
  confidence: number; // 0..1
  thresholdUsed: number;
  spectralSimilarity: number; // 0..1
  pitchScore: number; // 0..1
  livenessScore: number; // 0..1
  pitchDeltaHz: number;
  antiSpoof: AntiSpoofAnalysis;
  qualityIssues: string[];
  reason: string;
  verifiedAt: number;
}

export interface VoiceAuditLogEntry {
  id: string;
  timestamp: number;
  state: VoiceAuthState;
  confidence: number;
  livenessScore: number;
  commandPreview: string;
  actionTaken: 'executed' | 'blocked' | 'confirmation_required' | 'test_run';
  detail: string;
}

export interface VoiceSecuritySettings {
  assistantEnabled: boolean;
  voiceLockEnabled: boolean;
  foregroundWakeWordEnabled: boolean;
  strictness: 'balanced' | 'strict';
  continuousConversation: boolean;
  cloudTranscriptionConsent: boolean;
  preferredLanguage: 'auto' | 'hi-IN' | 'en-IN';
}

export interface EnrollmentPassagePrompt {
  id: 'step1' | 'step2' | 'step3';
  stepNumber: 1 | 2 | 3;
  title: string;
  lang: string;
  text: string;
  hint: string;
}

export const ENROLLMENT_PROMPTS: EnrollmentPassagePrompt[] = [
  {
    id: 'step1',
    stepNumber: 1,
    title: 'Test 1 – First Voice Sample',
    lang: 'English',
    text: 'Hello INDIA. My name is the registered user of this personal AI assistant. I want to use INDIA to learn new things, explore science and make my daily tasks easier.',
    hint: 'Read the complete passage aloud clearly at a natural speaking pace.',
  },
  {
    id: 'step2',
    stepNumber: 2,
    title: 'Test 2 – Second Voice Sample',
    lang: 'English',
    text: 'Technology is changing the world. Artificial intelligence helps people solve problems, discover information and learn new skills. INDIA is my personal AI assistant.',
    hint: 'Speak normally at standard phone distance without rushing.',
  },
  {
    id: 'step3',
    stepNumber: 3,
    title: 'Test 3 – Third Voice Sample',
    lang: 'English',
    text: 'Today I am registering my voice with INDIA. My voice profile will help INDIA verify my identity before accepting my personal voice commands. Privacy and security are important.',
    hint: 'Final mandatory passage to lock your encrypted speaker template.',
  },
];

export const DEFAULT_VOICE_SECURITY_SETTINGS: VoiceSecuritySettings = {
  assistantEnabled: true,
  voiceLockEnabled: true,
  foregroundWakeWordEnabled: false,
  strictness: 'balanced',
  continuousConversation: true,
  cloudTranscriptionConsent: false,
  preferredLanguage: 'auto',
};

const SETTINGS_STORAGE_KEY = 'india_voice_security_settings_v1';
const AUDIT_STORAGE_KEY = 'india_voice_audit_log_v1';
const VAULT_META_FALLBACK_KEY = 'india_encrypted_voice_vault_v1';
const IDB_NAME = 'india_voice_security_vault_db';
const IDB_STORE = 'secure_keys_and_templates';
const AES_KEY_RECORD_ID = 'owner_aes_gcm_key_v1';
const TEMPLATE_RECORD_ID = 'owner_encrypted_template_v1';

// 24 Bark-spaced filterbank center frequencies spanning 95 Hz .. 7600 Hz
const BARK_BANDS_HZ: Array<[number, number]> = [
  [80, 150],
  [150, 230],
  [230, 320],
  [320, 420],
  [420, 530],
  [530, 650],
  [650, 790],
  [790, 950],
  [950, 1130],
  [1130, 1340],
  [1340, 1580],
  [1580, 1850],
  [1850, 2150],
  [2150, 2490],
  [2490, 2870],
  [2870, 3300],
  [3300, 3780],
  [3780, 4320],
  [4320, 4920],
  [4920, 5580],
  [5580, 6250],
  [6250, 6900],
  [6900, 7450],
  [7450, 7950],
];

// Resample arbitrary browser AudioContext sampleRate to canonical 16 kHz for acoustic consistency
export function resampleLinear(
  samples: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (!samples.length || fromRate <= 0 || toRate <= 0 || fromRate === toRate) {
    return samples;
  }
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[Math.min(idx, samples.length - 1)];
    const s1 = samples[Math.min(idx + 1, samples.length - 1)];
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

// In-place radix-2 Cooley-Tukey FFT on real/imag Float64Arrays of power-of-2 length N
function fftRadix2(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepRe = Math.cos(angle);
    const wStepIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }
}

function estimatePitchHz(frame: Float32Array, sampleRate: number): number | null {
  const minLag = Math.floor(sampleRate / 360); // max ~360 Hz human voice
  const maxLag = Math.min(frame.length - 1, Math.floor(sampleRate / 70)); // min ~70 Hz
  if (maxLag <= minLag + 4) return null;

  let energy0 = 0;
  for (let i = 0; i < frame.length; i++) energy0 += frame[i] * frame[i];
  if (energy0 < 1e-6) return null;

  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let normA = 0;
    let normB = 0;
    const limit = frame.length - lag;
    for (let i = 0; i < limit; i++) {
      const a = frame[i];
      const b = frame[i + lag];
      cross += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    const r = denom > 1e-8 ? cross / denom : 0;
    if (r > bestCorr) {
      bestCorr = r;
      bestLag = lag;
    }
  }

  if (bestLag > 0 && bestCorr >= 0.42) {
    return sampleRate / bestLag;
  }
  return null;
}

function estimateCombEchoPeak(frame: Float32Array, sampleRate: number): number {
  // Check secondary echo reflections in 3ms..18ms range (typical small loudspeaker / playback cabinet comb resonance)
  const lagStart = Math.max(12, Math.floor(sampleRate * 0.003));
  const lagEnd = Math.min(frame.length - 2, Math.floor(sampleRate * 0.018));
  if (lagEnd <= lagStart + 4) return 0;

  let energy = 0;
  for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
  if (energy < 1e-6) return 0;

  // Compute envelope of normalized short-lag autocorrelation variance
  const corrs: number[] = [];
  for (let lag = lagStart; lag <= lagEnd; lag++) {
    let sum = 0;
    const len = frame.length - lag;
    for (let i = 0; i < len; i++) sum += frame[i] * frame[i + lag];
    corrs.push(Math.abs(sum / energy));
  }
  let mean = 0;
  for (const c of corrs) mean += c;
  mean /= Math.max(1, corrs.length);

  let maxSpike = 0;
  for (let i = 1; i < corrs.length - 1; i++) {
    if (corrs[i] > corrs[i - 1] && corrs[i] > corrs[i + 1]) {
      const prominence = corrs[i] - mean;
      if (prominence > maxSpike) maxSpike = prominence;
    }
  }
  return Math.min(1, maxSpike * 2.2);
}

export function extractVoiceBiometrics(
  rawSamples: Float32Array,
  originalSampleRate: number
): ExtractedVoiceSample {
  const durationSec = rawSamples.length / Math.max(1, originalSampleRate);

  // Measure high-frequency (>7.2kHz vs 300-4000Hz) on original rate before 16kHz downsample if >= 22kHz
  let highFreqRatio = 0.08;
  if (originalSampleRate >= 22050 && rawSamples.length >= 2048) {
    const fftSizeHF = 1024;
    const midOffset = Math.max(0, Math.floor(rawSamples.length / 2) - fftSizeHF / 2);
    const reHF = new Float64Array(fftSizeHF);
    const imHF = new Float64Array(fftSizeHF);
    for (let i = 0; i < fftSizeHF; i++) {
      const win = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (fftSizeHF - 1));
      reHF[i] = (rawSamples[midOffset + i] || 0) * win;
    }
    fftRadix2(reHF, imHF);
    let voiceCoreEnergy = 1e-9;
    let upperBandEnergy = 0;
    const binHz = originalSampleRate / fftSizeHF;
    for (let k = 1; k < fftSizeHF / 2; k++) {
      const hz = k * binHz;
      const pwr = reHF[k] * reHF[k] + imHF[k] * imHF[k];
      if (hz >= 300 && hz <= 4000) voiceCoreEnergy += pwr;
      if (hz >= 7200 && hz <= Math.min(11500, originalSampleRate * 0.48)) upperBandEnergy += pwr;
    }
    highFreqRatio = Math.min(1, upperBandEnergy / voiceCoreEnergy);
  }

  // Canonical 16kHz PCM for unified template matching across phones/laptops
  const sr = 16000;
  const samples = resampleLinear(rawSamples, originalSampleRate, sr);

  // Remove DC offset and measure global RMS / clipping
  let meanDc = 0;
  let clippedCount = 0;
  for (let i = 0; i < samples.length; i++) {
    meanDc += samples[i];
    if (Math.abs(samples[i]) >= 0.985) clippedCount++;
  }
  meanDc /= Math.max(1, samples.length);
  const centered = new Float32Array(samples.length);
  let totalSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] - meanDc;
    centered[i] = v;
    totalSq += v * v;
  }

  const globalRms = Math.sqrt(totalSq / Math.max(1, centered.length));
  const rmsDb = 20 * Math.log10(Math.max(1e-6, globalRms));
  const clippingRatio = clippedCount / Math.max(1, samples.length);

  const frameSize = 512; // 32ms at 16kHz (power of 2 for FFT)
  const hopSize = 256;   // 16ms hop
  const numFrames = Math.max(0, Math.floor((centered.length - frameSize) / hopSize) + 1);

  const frameRms: number[] = [];
  for (let f = 0; f < numFrames; f++) {
    const start = f * hopSize;
    let sq = 0;
    for (let i = 0; i < frameSize; i++) {
      const v = centered[start + i];
      sq += v * v;
    }
    frameRms.push(Math.sqrt(sq / frameSize));
  }

  // Estimate noise floor from 15th percentile of frame RMS
  const sortedRms = [...frameRms].sort((a, b) => a - b);
  const noiseFloorRms = Math.max(1e-5, sortedRms[Math.floor(sortedRms.length * 0.15)] || 0.002);
  const peakActiveRms = sortedRms[Math.floor(sortedRms.length * 0.85)] || globalRms;
  const snrDb = 20 * Math.log10(Math.max(1e-5, peakActiveRms) / noiseFloorRms);

  // Active speech gate (cap below peakActiveRms so continuous pause-free speech/TTS is still inspected)
  const speechGate = Math.max(0.009, Math.min(noiseFloorRms * 1.5, peakActiveRms * 0.55));

  const bandTotals = new Float64Array(BARK_BANDS_HZ.length);
  const bandFrameValues: number[][] = Array.from({ length: BARK_BANDS_HZ.length }, () => []);
  const pitches: number[] = [];
  const centroids: number[] = [];
  const rolloffs: number[] = [];
  const flatnesses: number[] = [];
  const zcrs: number[] = [];
  const echoPeaks: number[] = [];

  const re = new Float64Array(frameSize);
  const im = new Float64Array(frameSize);
  const binHz = sr / frameSize;

  let activeFrames = 0;
  for (let f = 0; f < numFrames; f++) {
    if (frameRms[f] < speechGate) continue;
    activeFrames++;
    const start = f * hopSize;
    const frameSlice = centered.subarray(start, start + frameSize);

    // Zero crossing rate
    let zc = 0;
    for (let i = 1; i < frameSize; i++) {
      if ((frameSlice[i] >= 0 && frameSlice[i - 1] < 0) || (frameSlice[i] < 0 && frameSlice[i - 1] >= 0)) {
        zc++;
      }
    }
    zcrs.push(zc / frameSize);

    // Pitch + comb echo check
    const pitch = estimatePitchHz(frameSlice, sr);
    if (pitch !== null) pitches.push(pitch);
    if (activeFrames % 3 === 1) {
      echoPeaks.push(estimateCombEchoPeak(frameSlice, sr));
    }

    // Pre-emphasis + Hamming window FFT
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < frameSize; i++) {
      const prev = i > 0 ? frameSlice[i - 1] : frameSlice[0];
      const preEmph = frameSlice[i] - 0.95 * prev;
      const win = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (frameSize - 1));
      re[i] = preEmph * win;
    }
    fftRadix2(re, im);

    const mag = new Float64Array(frameSize / 2);
    let totalMag = 1e-9;
    let weightedFreq = 0;
    let logSum = 0;
    let arithSum = 0;
    let binCount = 0;

    for (let k = 1; k < frameSize / 2; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      mag[k] = m;
      const hz = k * binHz;
      totalMag += m;
      weightedFreq += hz * m;
      if (hz >= 120 && hz <= 7600) {
        logSum += Math.log(Math.max(1e-7, m * m));
        arithSum += m * m;
        binCount++;
      }
    }

    centroids.push(weightedFreq / totalMag);

    // 85% Spectral rolloff
    let cumMag = 0;
    let rolloffHz = 3500;
    const targetMag = totalMag * 0.85;
    for (let k = 1; k < frameSize / 2; k++) {
      cumMag += mag[k];
      if (cumMag >= targetMag) {
        rolloffHz = k * binHz;
        break;
      }
    }
    rolloffs.push(rolloffHz);

    // Spectral flatness (geometric mean / arithmetic mean)
    if (binCount > 0 && arithSum > 1e-9) {
      const geom = Math.exp(logSum / binCount);
      const arith = arithSum / binCount;
      flatnesses.push(Math.min(1, geom / arith));
    }

    // Bark band log-energies normalized per frame to reduce microphone volume sensitivity
    const rawBands = new Float64Array(BARK_BANDS_HZ.length);
    let frameBandNormSq = 1e-9;
    for (let b = 0; b < BARK_BANDS_HZ.length; b++) {
      const [fLo, fHi] = BARK_BANDS_HZ[b];
      const kLo = Math.max(1, Math.floor(fLo / binHz));
      const kHi = Math.min(frameSize / 2 - 1, Math.ceil(fHi / binHz));
      let eSum = 1e-7;
      for (let k = kLo; k <= kHi; k++) {
        eSum += mag[k] * mag[k];
      }
      const logE = Math.log10(1 + eSum * 12);
      rawBands[b] = logE;
      frameBandNormSq += logE * logE;
    }
    const frameNorm = Math.sqrt(frameBandNormSq);
    for (let b = 0; b < BARK_BANDS_HZ.length; b++) {
      const val = rawBands[b] / frameNorm;
      bandTotals[b] += val;
      bandFrameValues[b].push(val);
    }
  }

  const activeSpeechSec = (activeFrames * hopSize) / sr;
  const speechRatio = numFrames > 0 ? activeFrames / numFrames : 0;

  // Mean spectral envelope L2 normalized
  const spectralEnvelope: number[] = [];
  const bandStdDev: number[] = [];
  let envNormSq = 1e-9;
  for (let b = 0; b < BARK_BANDS_HZ.length; b++) {
    const meanB = activeFrames > 0 ? bandTotals[b] / activeFrames : 0;
    spectralEnvelope.push(meanB);
    envNormSq += meanB * meanB;

    const vals = bandFrameValues[b];
    if (vals.length > 1) {
      let variance = 0;
      for (const v of vals) variance += (v - meanB) * (v - meanB);
      bandStdDev.push(Math.sqrt(variance / vals.length));
    } else {
      bandStdDev.push(0.05);
    }
  }
  const envNorm = Math.sqrt(envNormSq);
  for (let b = 0; b < spectralEnvelope.length; b++) {
    spectralEnvelope[b] /= envNorm;
  }

  // Pitch stats & micro-jitter
  let pitchMeanHz = 0;
  let pitchStdHz = 0;
  let pitchJitterRatio = 0;
  if (pitches.length > 0) {
    pitchMeanHz = pitches.reduce((a, b) => a + b, 0) / pitches.length;
    if (pitches.length > 1) {
      let pVar = 0;
      let diffSum = 0;
      for (let i = 0; i < pitches.length; i++) {
        pVar += (pitches[i] - pitchMeanHz) * (pitches[i] - pitchMeanHz);
        if (i > 0) diffSum += Math.abs(pitches[i] - pitches[i - 1]);
      }
      pitchStdHz = Math.sqrt(pVar / pitches.length);
      pitchJitterRatio = diffSum / ((pitches.length - 1) * Math.max(1, pitchMeanHz));
    }
  }
  const voicedRatio = activeFrames > 0 ? pitches.length / activeFrames : 0;

  const mean = (arr: number[], fallback: number) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;

  const spectralCentroidHz = mean(centroids, 1200);
  const spectralRolloff85Hz = mean(rolloffs, 3200);
  const spectralFlatness = mean(flatnesses, 0.25);
  const zeroCrossingRate = mean(zcrs, 0.08);
  const combEchoPeak = mean(echoPeaks, 0);

  // Anti-Spoofing / Presentation Attack Detection (PAD) heuristics
  const spoofFlags: string[] = [];
  let replayRiskScore = 0;
  let syntheticRiskScore = 0;

  // 1. Replay detection: tiny loudspeaker cutoff + comb echo + background clipping
  if (originalSampleRate >= 22050 && highFreqRatio < 0.0012 && voicedRatio > 0.25) {
    replayRiskScore += 0.42;
    spoofFlags.push('Severe >7.2kHz acoustic rolloff (consistent with small-speaker / telephony playback)');
  }
  if (combEchoPeak > 0.56 && activeFrames >= 12) {
    replayRiskScore += 0.34;
    spoofFlags.push('Secondary comb-filter room reflection detected');
  }
  if (clippingRatio > 0.025) {
    replayRiskScore += 0.22;
    spoofFlags.push('Playback loudspeaker saturation/clipping peaks');
  }

  // 2. Synthetic speech detection: zero vocal micro-jitter or unnatural vocoder flatness
  if (pitches.length >= 6 && pitchJitterRatio < 0.0045 && pitchStdHz < 2.5) {
    syntheticRiskScore += 0.55;
    spoofFlags.push('Near-zero vocal fold pitch micro-jitter (characteristic of synthetic/TTS waveforms)');
  }
  if (spectralFlatness > 0.58 && voicedRatio > 0.35) {
    syntheticRiskScore += 0.34;
    spoofFlags.push('High vocoder spectral flatness in voiced frames');
  }
  if (bandStdDev.reduce((a, b) => a + b, 0) / bandStdDev.length < 0.014 && activeFrames >= 15) {
    syntheticRiskScore += 0.25;
    spoofFlags.push('Unnaturally rigid spectral formant envelope');
  }

  replayRiskScore = Math.min(1, replayRiskScore);
  syntheticRiskScore = Math.min(1, syntheticRiskScore);
  const maxSpoofRisk = Math.max(replayRiskScore, syntheticRiskScore);
  const liveHumanScore = Math.max(0, Math.min(1, 1 - maxSpoofRisk * 0.92));
  const spoofSuspected = replayRiskScore >= 0.55 || syntheticRiskScore >= 0.55;

  // Quality checks
  const qualityIssues: string[] = [];
  if (durationSec < 1.0) qualityIssues.push('Recording too short (< 1.0s)');
  if (activeSpeechSec < 0.55 || activeFrames < 8) {
    qualityIssues.push('Not enough clear speech detected — please speak closer to microphone');
  }
  if (snrDb < 6.5) {
    qualityIssues.push(`High background noise (SNR ${snrDb.toFixed(1)} dB)`);
  }
  if (voicedRatio < 0.14 && activeFrames >= 10) {
    qualityIssues.push('Predominantly unvoiced noise / non-speech audio');
  }
  if (clippingRatio > 0.06) {
    qualityIssues.push('Audio clipped/distorted — move slightly back from mic');
  }

  return {
    durationSec,
    activeSpeechSec,
    speechRatio,
    sampleRate: originalSampleRate,
    rmsDb,
    snrDb,
    clippingRatio,
    spectralEnvelope,
    bandStdDev,
    pitchMeanHz,
    pitchStdHz,
    voicedRatio,
    spectralCentroidHz,
    spectralRolloff85Hz,
    zeroCrossingRate,
    antiSpoof: {
      liveHumanScore,
      replayRiskScore,
      syntheticRiskScore,
      highFreqRatio,
      combEchoPeak,
      pitchJitterRatio,
      spectralFlatness,
      spoofSuspected,
      flags: spoofFlags,
    },
    qualityOk: qualityIssues.length === 0,
    qualityIssues,
  };
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na * nb);
  return denom > 1e-9 ? Math.max(0, Math.min(1, dot / denom)) : 0;
}

export async function sha256SaltedHex(secret: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}::${secret}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-subtle environments
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < data.length; i++) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= data[i] + ((h2 << 6) + (h2 >>> 2));
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function generateRandomSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function buildOwnerVoiceTemplate(params: {
  samples: ExtractedVoiceSample[];
  ownerLabel: string;
  enrollmentLanguages: string[];
  strictness: 'balanced' | 'strict';
  recoveryPasscode: string;
}): Promise<OwnerVoiceTemplate> {
  const validSamples = params.samples.filter((s) => s.qualityOk);
  if (validSamples.length < 3) {
    throw new Error('At least 3 clear voice calibration sentences are required.');
  }

  const bandCount = validSamples[0].spectralEnvelope.length;
  const meanEnv = new Array<number>(bandCount).fill(0);
  for (const s of validSamples) {
    for (let b = 0; b < bandCount; b++) {
      meanEnv[b] += s.spectralEnvelope[b];
    }
  }
  let normSq = 1e-9;
  for (let b = 0; b < bandCount; b++) {
    meanEnv[b] /= validSamples.length;
    normSq += meanEnv[b] * meanEnv[b];
  }
  const norm = Math.sqrt(normSq);
  for (let b = 0; b < bandCount; b++) {
    meanEnv[b] /= norm;
  }

  // Ensure speaker consistency across enrollment samples (blocks mixing two speakers)
  for (const s of validSamples) {
    const selfSim = cosineSimilarity(s.spectralEnvelope, meanEnv);
    if (selfSim < 0.72) {
      throw new Error(
        `Voice samples did not match consistently (${Math.round(selfSim * 100)}%). Only one owner should speak all calibration sentences.`
      );
    }
  }

  const stdEnv = new Array<number>(bandCount).fill(0);
  for (const s of validSamples) {
    for (let b = 0; b < bandCount; b++) {
      const diff = s.spectralEnvelope[b] - meanEnv[b];
      stdEnv[b] += diff * diff;
    }
  }
  for (let b = 0; b < bandCount; b++) {
    stdEnv[b] = Math.max(0.015, Math.sqrt(stdEnv[b] / validSamples.length));
  }

  const voicedSamples = validSamples.filter((s) => s.pitchMeanHz > 0);
  const meanPitchHz = voicedSamples.length
    ? voicedSamples.reduce((acc, s) => acc + s.pitchMeanHz, 0) / voicedSamples.length
    : 145;
  const stdPitchHz =
    voicedSamples.length > 1
      ? Math.max(
          8,
          Math.sqrt(
            voicedSamples.reduce((acc, s) => acc + Math.pow(s.pitchMeanHz - meanPitchHz, 2), 0) /
              voicedSamples.length
          )
        )
      : 18;

  const recoverySalt = generateRandomSalt();
  const recoveryPassHash = params.recoveryPasscode.trim()
    ? await sha256SaltedHex(params.recoveryPasscode.trim(), recoverySalt)
    : '';

  return {
    version: 1,
    ownerLabel: params.ownerLabel.trim() || 'INDIA Owner',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    sampleCount: validSamples.length,
    consentAcceptedAt: Date.now(),
    enrollmentLanguages: params.enrollmentLanguages,
    meanSpectralEnvelope: meanEnv,
    stdSpectralEnvelope: stdEnv,
    meanPitchHz,
    stdPitchHz,
    meanCentroidHz: validSamples.reduce((a, s) => a + s.spectralCentroidHz, 0) / validSamples.length,
    meanRolloffHz: validSamples.reduce((a, s) => a + s.spectralRolloff85Hz, 0) / validSamples.length,
    meanZcr: validSamples.reduce((a, s) => a + s.zeroCrossingRate, 0) / validSamples.length,
    strictness: params.strictness,
    recoveryPassHash,
    recoverySalt,
  };
}

export function verifySpeakerAgainstOwner(
  sample: ExtractedVoiceSample,
  template: OwnerVoiceTemplate,
  strictnessOverride?: 'balanced' | 'strict'
): VoiceVerificationResult {
  const mode = strictnessOverride || template.strictness || 'balanced';
  const threshold = mode === 'strict' ? 0.85 : 0.78;
  const unknownCutoff = threshold - 0.11;

  // Spectral similarity combines cosine correlation + variance-weighted Mahalanobis score
  const cosSim = cosineSimilarity(sample.spectralEnvelope, template.meanSpectralEnvelope);
  let zDistSum = 0;
  for (let b = 0; b < template.meanSpectralEnvelope.length; b++) {
    const z = Math.abs(sample.spectralEnvelope[b] - template.meanSpectralEnvelope[b]) / Math.max(0.02, template.stdSpectralEnvelope[b]);
    zDistSum += Math.min(4.5, z);
  }
  const meanZ = zDistSum / Math.max(1, template.meanSpectralEnvelope.length);
  const mahalanobisScore = Math.exp(-0.32 * meanZ);
  const spectralSimilarity = cosSim * 0.62 + mahalanobisScore * 0.38;

  // Pitch + Centroid alignment
  const pitchDeltaHz =
    sample.pitchMeanHz > 0 && template.meanPitchHz > 0
      ? Math.abs(sample.pitchMeanHz - template.meanPitchHz)
      : 35;
  const pitchScore =
    sample.pitchMeanHz > 0
      ? Math.exp(-Math.pow(pitchDeltaHz / Math.max(24, template.stdPitchHz * 1.9), 2))
      : 0.45;
  const centroidDiffRatio =
    Math.abs(sample.spectralCentroidHz - template.meanCentroidHz) /
    Math.max(400, template.meanCentroidHz);
  const timbreScore = Math.max(0, 1 - centroidDiffRatio * 0.9);

  const acousticConfidence =
    spectralSimilarity * 0.62 + pitchScore * 0.24 + timbreScore * 0.14;
  const livenessScore = sample.antiSpoof.liveHumanScore;
  const combinedConfidence = Math.max(
    0,
    Math.min(0.99, acousticConfidence * 0.84 + livenessScore * 0.16)
  );

  // 1. Signal quality or presentation-attack gate -> VERIFICATION_FAILED
  if (!sample.qualityOk) {
    return {
      state: 'VERIFICATION_FAILED',
      confidence: Number(combinedConfidence.toFixed(3)),
      thresholdUsed: threshold,
      spectralSimilarity: Number(spectralSimilarity.toFixed(3)),
      pitchScore: Number(pitchScore.toFixed(3)),
      livenessScore: Number(livenessScore.toFixed(3)),
      pitchDeltaHz: Math.round(pitchDeltaHz),
      antiSpoof: sample.antiSpoof,
      qualityIssues: sample.qualityIssues,
      reason: sample.qualityIssues.join('; '),
      verifiedAt: Date.now(),
    };
  }

  if (sample.antiSpoof.spoofSuspected) {
    return {
      state: 'VERIFICATION_FAILED',
      confidence: Number((combinedConfidence * 0.65).toFixed(3)),
      thresholdUsed: threshold,
      spectralSimilarity: Number(spectralSimilarity.toFixed(3)),
      pitchScore: Number(pitchScore.toFixed(3)),
      livenessScore: Number(livenessScore.toFixed(3)),
      pitchDeltaHz: Math.round(pitchDeltaHz),
      antiSpoof: sample.antiSpoof,
      qualityIssues: [],
      reason: `Anti-spoofing protection triggered: ${sample.antiSpoof.flags[0] || 'Possible replay or synthetic voice detected'}`,
      verifiedAt: Date.now(),
    };
  }

  // 2. Clear match -> OWNER_VERIFIED
  if (combinedConfidence >= threshold && spectralSimilarity >= 0.72) {
    return {
      state: 'OWNER_VERIFIED',
      confidence: Number(combinedConfidence.toFixed(3)),
      thresholdUsed: threshold,
      spectralSimilarity: Number(spectralSimilarity.toFixed(3)),
      pitchScore: Number(pitchScore.toFixed(3)),
      livenessScore: Number(livenessScore.toFixed(3)),
      pitchDeltaHz: Math.round(pitchDeltaHz),
      antiSpoof: sample.antiSpoof,
      qualityIssues: [],
      reason: `Voice profile matched (${Math.round(combinedConfidence * 100)}% vs ${Math.round(threshold * 100)}% threshold).`,
      verifiedAt: Date.now(),
    };
  }

  // 3. Clearly different speaker -> UNKNOWN_SPEAKER
  if (combinedConfidence < unknownCutoff || spectralSimilarity < 0.62) {
    return {
      state: 'UNKNOWN_SPEAKER',
      confidence: Number(combinedConfidence.toFixed(3)),
      thresholdUsed: threshold,
      spectralSimilarity: Number(spectralSimilarity.toFixed(3)),
      pitchScore: Number(pitchScore.toFixed(3)),
      livenessScore: Number(livenessScore.toFixed(3)),
      pitchDeltaHz: Math.round(pitchDeltaHz),
      antiSpoof: sample.antiSpoof,
      qualityIssues: [],
      reason: `Voice characteristics did not match registered owner (${Math.round(combinedConfidence * 100)}%). Command rejected.`,
      verifiedAt: Date.now(),
    };
  }

  // 4. Borderline low confidence -> VERIFICATION_FAILED (ask owner to retry)
  return {
    state: 'VERIFICATION_FAILED',
    confidence: Number(combinedConfidence.toFixed(3)),
    thresholdUsed: threshold,
    spectralSimilarity: Number(spectralSimilarity.toFixed(3)),
    pitchScore: Number(pitchScore.toFixed(3)),
    livenessScore: Number(livenessScore.toFixed(3)),
    pitchDeltaHz: Math.round(pitchDeltaHz),
    antiSpoof: sample.antiSpoof,
    qualityIssues: [],
    reason: `Confidence borderline (${Math.round(combinedConfidence * 100)}%, threshold ${Math.round(threshold * 100)}%). Please speak clearly to re-verify.`,
    verifiedAt: Date.now(),
  };
}

// ============================================================================
// Web Crypto AES-256-GCM Encrypted Voice Template Vault (IndexedDB Non-Extractable Key)
// ============================================================================
function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open voice vault DB'));
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const store = tx.objectStore(IDB_STORE);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error || new Error('Vault read failed'));
  });
}

function idbPut(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Vault write failed'));
  });
}

function idbDelete(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Vault delete failed'));
  });
}

async function getOrCreateHardwareVaultKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await idbGet<CryptoKey>(db, AES_KEY_RECORD_ID);
  if (existing) return existing;
  const generated = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable key inside browser IndexedDB keystore
    ['encrypt', 'decrypt']
  );
  await idbPut(db, AES_KEY_RECORD_ID, generated);
  return generated;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function saveEncryptedOwnerTemplate(
  template: OwnerVoiceTemplate
): Promise<EncryptedVoiceVaultRecord> {
  if (typeof crypto === 'undefined' || !crypto.subtle || typeof indexedDB === 'undefined') {
    throw new Error('Secure Web Crypto / IndexedDB storage is required to encrypt voice templates.');
  }
  const db = await openVaultDb();
  try {
    const key = await getOrCreateHardwareVaultKey(db);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(template));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

    const record: EncryptedVoiceVaultRecord = {
      version: 1,
      ivBase64: bytesToBase64(iv),
      ciphertextBase64: bytesToBase64(new Uint8Array(cipherBuf)),
      updatedAt: template.updatedAt,
      ownerLabel: template.ownerLabel,
      sampleCount: template.sampleCount,
      strictness: template.strictness,
    };
    await idbPut(db, TEMPLATE_RECORD_ID, record);
    try {
      window.localStorage.setItem(
        VAULT_META_FALLBACK_KEY,
        JSON.stringify({
          enrolled: true,
          ownerLabel: record.ownerLabel,
          updatedAt: record.updatedAt,
          sampleCount: record.sampleCount,
        })
      );
      window.dispatchEvent(new CustomEvent('india-voice-template-changed'));
    } catch {
      // ignore localStorage errors
    }
    return record;
  } finally {
    db.close();
  }
}

export async function loadEncryptedOwnerTemplate(): Promise<OwnerVoiceTemplate | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle || typeof indexedDB === 'undefined') {
    return null;
  }
  const db = await openVaultDb();
  try {
    const record = await idbGet<EncryptedVoiceVaultRecord>(db, TEMPLATE_RECORD_ID);
    if (!record) return null;
    const key = await idbGet<CryptoKey>(db, AES_KEY_RECORD_ID);
    if (!key) return null;
    const iv = base64ToBytes(record.ivBase64);
    const cipherBytes = base64ToBytes(record.ciphertextBase64);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
      key,
      cipherBytes as Uint8Array<ArrayBuffer>
    );
    return JSON.parse(new TextDecoder().decode(plainBuf)) as OwnerVoiceTemplate;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function deleteEncryptedOwnerTemplate(): Promise<void> {
  if (typeof indexedDB !== 'undefined') {
    const db = await openVaultDb();
    try {
      await idbDelete(db, TEMPLATE_RECORD_ID);
      await idbDelete(db, AES_KEY_RECORD_ID);
    } finally {
      db.close();
    }
  }
  try {
    window.localStorage.removeItem(VAULT_META_FALLBACK_KEY);
    window.dispatchEvent(new CustomEvent('india-voice-template-changed'));
  } catch {
    // ignore
  }
}

export function readVoiceSecuritySettings(): VoiceSecuritySettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_SECURITY_SETTINGS };
    return { ...DEFAULT_VOICE_SECURITY_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_VOICE_SECURITY_SETTINGS };
  }
}

export function saveVoiceSecuritySettings(
  next: VoiceSecuritySettings
): VoiceSecuritySettings {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('india-voice-settings-changed', { detail: next }));
  } catch {
    // ignore
  }
  return next;
}

export function readVoiceAuditLog(): VoiceAuditLogEntry[] {
  try {
    const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendVoiceAuditLog(entry: Omit<VoiceAuditLogEntry, 'id' | 'timestamp'>): VoiceAuditLogEntry[] {
  const full: VoiceAuditLogEntry = {
    id: `va-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    ...entry,
  };
  const next = [full, ...readVoiceAuditLog()].slice(0, 40);
  try {
    window.localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

// ============================================================================
// Sensitive Action Classification & Wake-Word Parsing
// ============================================================================
export const SENSITIVE_VOICE_ACTION_TYPES = new Set<string>([
  'open_app_url',
  'voice_khata_entry',
  'clear_chat',
  'open_pin_setup',
  'set_permission',
  'toggle_privacy_lock',
  'delete_voice_profile',
  're_register_voice',
  'disable_voice_security',
  'change_phone_setting',
]);

export function isSensitiveCommandText(spoken: string): {
  sensitive: boolean;
  reason?: string;
} {
  const lower = spoken.toLowerCase();
  if (/\b(delete|wipe|erase|remove|reset|re-?register)\s+(?:my\s+)?voice\b/i.test(lower)) {
    return { sensitive: true, reason: 'Voice profile modification requires step-up authentication' };
  }
  if (/\b(disable|turn\s+off|band\s+karo)\s+(?:voice\s+(?:lock|security)|pin\s*lock|privacy)\b/i.test(lower)) {
    return { sensitive: true, reason: 'Disabling security requires confirmation + PIN/owner step-up' };
  }
  if (/\b(wi-?fi|bluetooth|hotspot|airplane|location|gps|flashlight|torch|do\s+not\s+disturb|dnd)\b/i.test(lower)) {
    return { sensitive: true, reason: 'Changing device settings requires explicit confirmation' };
  }
  if (/\b(open|launch|visit|kholo|chalao)\b.*\b(https?:\/\/|\.(com|in|org|net|app|io)\b)/i.test(lower)) {
    return { sensitive: true, reason: 'Opening external websites requires safety confirmation' };
  }
  if (/\b(udhaar|jama|payment|transfer|send\s+(?:a\s+)?(?:money|message|sms|text|whatsapp|email)|call\s+\w+|make\s+a\s+call|dial\s+\w+|phone\s+call)\b/i.test(lower)) {
    return {
      sensitive: true,
      reason: 'Calls, messages, and financial actions require explicit confirmation + owner authentication',
    };
  }
  return { sensitive: false };
}

export interface PassageCompletenessResult {
  complete: boolean;
  coverageRatio: number;
  matchedCount: number;
  expectedCount: number;
  missingWords: string[];
  reason: string;
}

function normalizePassageTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\ba\.?\s*i\.?\b/g, 'ai')
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

function fuzzyWordMatch(expectedWord: string, spokenTokens: string[]): boolean {
  if (spokenTokens.includes(expectedWord)) return true;
  if (expectedWord.length <= 3) return false;
  return spokenTokens.some((tok) => {
    if (Math.abs(tok.length - expectedWord.length) > 2) return false;
    let same = 0;
    const minL = Math.min(tok.length, expectedWord.length);
    for (let i = 0; i < minL; i++) {
      if (tok[i] === expectedWord[i]) same++;
    }
    return same / Math.max(tok.length, expectedWord.length) >= 0.72;
  });
}

export function verifyPassageCompleteness(
  expectedPassage: string,
  spokenTranscript: string,
  activeSpeechSec: number,
  speechRecognitionAvailable: boolean
): PassageCompletenessResult {
  const expectedTokens = normalizePassageTokens(expectedPassage);
  const contentExpected = expectedTokens.filter((w) => w.length >= 3);
  const spokenTokens = normalizePassageTokens(spokenTranscript);

  if (spokenTokens.length > 0) {
    const matchedWords: string[] = [];
    const missingWords: string[] = [];
    for (const w of contentExpected) {
      if (fuzzyWordMatch(w, spokenTokens)) matchedWords.push(w);
      else missingWords.push(w);
    }
    const coverageRatio =
      contentExpected.length > 0 ? matchedWords.length / contentExpected.length : 1;

    // Also verify ending words (last quarter of passage) so user doesn't stop halfway
    const tailSlice = contentExpected.slice(Math.max(0, Math.floor(contentExpected.length * 0.72)));
    const tailMatches = tailSlice.filter((w) => fuzzyWordMatch(w, spokenTokens)).length;
    const tailOk = tailSlice.length === 0 || tailMatches / tailSlice.length >= 0.45;

    if (coverageRatio < 0.65 || !tailOk || activeSpeechSec < 2.8) {
      const previewMissing = missingWords.slice(0, 6).join(', ');
      return {
        complete: false,
        coverageRatio: Number(coverageRatio.toFixed(2)),
        matchedCount: matchedWords.length,
        expectedCount: contentExpected.length,
        missingWords: missingWords.slice(0, 10),
        reason: !tailOk
          ? `Recording stopped before the end of the passage (${Math.round(coverageRatio * 100)}% read). Please read all the way to the last sentence.`
          : `Incomplete passage read (${Math.round(coverageRatio * 100)}% matched${previewMissing ? `; missed: ${previewMissing}` : ''}). Please retry and speak the complete passage clearly.`,
      };
    }

    return {
      complete: true,
      coverageRatio: Number(coverageRatio.toFixed(2)),
      matchedCount: matchedWords.length,
      expectedCount: contentExpected.length,
      missingWords: [],
      reason: `Complete passage verified (${matchedWords.length}/${contentExpected.length} keywords matched).`,
    };
  }

  // Fallback when browser SpeechRecognition yielded no words
  if (speechRecognitionAvailable && activeSpeechSec < 4.5) {
    return {
      complete: false,
      coverageRatio: 0,
      matchedCount: 0,
      expectedCount: contentExpected.length,
      missingWords: contentExpected.slice(0, 8),
      reason:
        'Could not hear clear spoken words for the full passage. Please read the entire passage aloud closer to the microphone.',
    };
  }

  // Browsers without Web Speech API: require sustained continuous speech matching a full ~30-word passage
  if (activeSpeechSec < 4.8) {
    return {
      complete: false,
      coverageRatio: Number((activeSpeechSec / 5.5).toFixed(2)),
      matchedCount: 0,
      expectedCount: contentExpected.length,
      missingWords: [],
      reason: `Recording too brief (${activeSpeechSec.toFixed(1)}s active speech) for a complete 3-sentence passage. Please read all sentences aloud (~5+ seconds) and retry.`,
    };
  }

  return {
    complete: true,
    coverageRatio: 1,
    matchedCount: contentExpected.length,
    expectedCount: contentExpected.length,
    missingWords: [],
    reason: `Sustained clear voice sample captured (${activeSpeechSec.toFixed(1)}s active speech).`,
  };
}

export function extractWakeWordCommand(transcript: string): {
  wakeDetected: boolean;
  commandText: string;
} {
  const trimmed = transcript.trim();
  if (!trimmed) return { wakeDetected: false, commandText: '' };

  const cleanTrailingPunct = (text: string): string =>
    text.replace(/^[\s,.:;!?-]+/, '').replace(/^[\s.!?]+$/, '').trim();

  // Direct start match (Latin & Devanagari)
  const directMatch = trimmed.match(
    /^(?:(?:hey|hi|ok|okay|namaste|hello|suno)\s+india|(?:हे|हाय|ओके|नमस्ते|सुनो)\s+इंडिया)[\s,.:;!?-]*(.*)$/i
  );
  if (directMatch) {
    return {
      wakeDetected: true,
      commandText: cleanTrailingPunct(directMatch[1] || ''),
    };
  }

  // Brief ambient lead-in before wake phrase (up to 25 chars e.g. "arey hey india aaj weather kaisa hai")
  const leadInMatch = trimmed.match(
    /^.{0,25}?\b((?:hey|hi|ok|okay|namaste|hello|suno)[\s,]+india)\b[\s,.:;!?-]*(.*)$/i
  );
  if (leadInMatch) {
    return {
      wakeDetected: true,
      commandText: cleanTrailingPunct(leadInMatch[2] || ''),
    };
  }

  // Devanagari wake phrase with optional short lead-in
  const devMatch = trimmed.match(
    /(?:हे|हाय|ओके|नमस्ते|सुनो)\s*इंडिया[\s,.:;!?।-]*(.*)$/u
  );
  if (devMatch) {
    return {
      wakeDetected: true,
      commandText: cleanTrailingPunct(devMatch[1] || ''),
    };
  }

  if (/^(?:india|इंडिया)[\s,.:;!?।-]+(.+)$/iu.test(trimmed)) {
    return {
      wakeDetected: true,
      commandText: cleanTrailingPunct(trimmed.replace(/^(?:india|इंडिया)[\s,.:;!?।-]+/iu, '')),
    };
  }

  return { wakeDetected: false, commandText: trimmed };
}

// ============================================================================
// Calibrated Test Signal Generators for Voice Security Test Center & Unit Tests
// ============================================================================
export function generateTestAudioSignal(
  kind: 'synthetic_tts' | 'background_noise' | 'simulated_replay' | 'distinct_speaker',
  durationSec = 1.6,
  sampleRate = 44100
): Float32Array {
  const len = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(len);

  if (kind === 'background_noise') {
    // Broadband fan + street rumble (low periodicity, low SNR)
    let b0 = 0;
    for (let i = 0; i < len; i++) {
      const white = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 2 - 1;
      b0 = 0.92 * b0 + 0.08 * white;
      out[i] = b0 * 0.14 + white * 0.05;
    }
    return out;
  }

  if (kind === 'synthetic_tts') {
    // Unnaturally zero-jitter phase-locked harmonic wave with mechanical word gaps (mimics vocoder TTS)
    const f0 = 152;
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const gate = Math.floor(t * 4) % 5 === 4 && (t * 4) % 1 > 0.45 ? 0.01 : 1;
      const sig =
        0.52 * Math.sin(2 * Math.PI * f0 * t) +
        0.34 * Math.sin(2 * Math.PI * f0 * 2 * t) +
        0.22 * Math.sin(2 * Math.PI * f0 * 3 * t) +
        0.16 * Math.sin(2 * Math.PI * f0 * 4 * t) +
        0.11 * Math.sin(2 * Math.PI * f0 * 5 * t);
      out[i] = sig * 0.28 * gate;
    }
    return out;
  }

  if (kind === 'simulated_replay') {
    // Low-pass filtered (~2.6kHz speaker rolloff) + 7ms speaker/room comb echo + slight clipping
    const f0 = 138;
    const echoLag = Math.floor(sampleRate * 0.007);
    const raw = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const drift = 1.8 * Math.sin(2 * Math.PI * 3.1 * t);
      const env = i > sampleRate * 0.15 && i < sampleRate * (durationSec - 0.1) ? 1 : 0.05;
      raw[i] =
        env *
        (0.55 * Math.sin(2 * Math.PI * (f0 + drift) * t) +
          0.35 * Math.sin(2 * Math.PI * 2 * (f0 + drift) * t) +
          0.25 * Math.sin(2 * Math.PI * 420 * t) +
          0.18 * Math.sin(2 * Math.PI * 1150 * t));
    }
    for (let i = 0; i < len; i++) {
      const echoed = raw[i] + (i >= echoLag ? 0.65 * raw[i - echoLag] : 0);
      out[i] = Math.max(-0.99, Math.min(0.99, echoed * 1.45));
    }
    return out;
  }

  // 'distinct_speaker': Higher pitch (~255 Hz) & bright high-formant profile with natural vibrato/breath
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const jitter = 4.2 * Math.sin(2 * Math.PI * 5.2 * t) + 1.8 * Math.cos(2 * Math.PI * 11 * t);
    const f0 = 258 + jitter;
    const gate = Math.sin(2 * Math.PI * 1.8 * t) > -0.35 ? 1 : 0.12;
    const breath = (((Math.sin(i * 78.233) * 19341.12) % 1) * 2 - 1) * 0.03;
    out[i] =
      gate *
        (0.32 * Math.sin(2 * Math.PI * f0 * t) +
          0.36 * Math.sin(2 * Math.PI * 760 * t) +
          0.28 * Math.sin(2 * Math.PI * 2450 * t) +
          0.18 * Math.sin(2 * Math.PI * 4100 * t) +
          0.09 * Math.sin(2 * Math.PI * 8400 * t)) +
      breath;
  }
  return out;
}
