import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const VIDEO_OUTPUT_DIR = '/tmp/india-videos';
const MAX_VIDEO_AGE_MS = 30 * 60 * 1000;
const MAX_STORED_VIDEOS = 25;

const CANDIDATE_FONTS = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
];

const UNICODE_FONTS = [
  '/usr/share/fonts/opentype/unifont/unifont.otf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
];

function resolveFontPath(needsUnicode = false): string | null {
  const list = needsUnicode ? [...UNICODE_FONTS, ...CANDIDATE_FONTS] : CANDIDATE_FONTS;
  for (const fp of list) {
    if (fs.existsSync(fp)) return fp;
  }
  return null;
}

export interface RenderSceneInput {
  caption: string;
  durationSec: number;
  visualQuery?: string;
  cameraMotion?:
    | 'zoom_in'
    | 'zoom_out'
    | 'pan_left'
    | 'pan_right'
    | 'crane_up'
    | 'orbit_drift'
    | string;
  accent?: string;
  photoDataUrl?: string | null;
  fallbackSvg?: string;
}

export interface RenderMp4Input {
  title: string;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  scenes: RenderSceneInput[];
  targetDurationSec?: number;
  grade?: string;
  transitionMode?: string;
  musicMood?: string;
  includeSubtitles?: boolean;
  voiceoverWavBase64?: string | null;
}

export interface RenderMp4Result {
  filename: string;
  mp4Url: string;
  sizeBytes: number;
  durationSec: number;
}

function dimensionsForAspect(aspect: '16:9' | '9:16' | '1:1'): { w: number; h: number } {
  if (aspect === '9:16') return { w: 720, h: 1280 };
  if (aspect === '1:1') return { w: 960, h: 960 };
  return { w: 1280, h: 720 };
}

function safeRenderText(raw: string, fallback: string, maxLen = 64): string {
  const cleanStr = (s: string) =>
    s
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/['":\\,%[\];=]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const cleaned = cleanStr(raw || '');
  if (cleaned.length >= 1) return cleaned.slice(0, maxLen);
  const fb = cleanStr(fallback || 'INDIA AI STUDIO');
  return (fb || 'INDIA AI STUDIO').slice(0, maxLen);
}

function wrapTwoLines(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (test.length > maxCharsPerLine && current) {
      lines.push(current);
      current = w;
      if (lines.length === 2) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < 2) lines.push(current);
  return lines;
}

function gradeFilterChain(grade?: string): string {
  switch (grade) {
    case 'vivid_hdr':
      return 'unsharp=5:5:0.45:5:5:0.0,eq=contrast=1.12:saturation=1.28:brightness=0.02';
    case 'golden_hour':
      return 'unsharp=5:5:0.42:5:5:0.0,eq=contrast=1.10:saturation=1.22:brightness=0.03,colorbalance=rs=0.08:gs=0.02:bs=-0.06';
    case 'cyber_neon':
      return 'unsharp=5:5:0.50:5:5:0.0,eq=contrast=1.16:saturation=1.32,colorbalance=rs=-0.05:gs=-0.01:bs=0.11';
    case 'royal_vintage':
      return 'unsharp=5:5:0.35:5:5:0.0,eq=contrast=1.08:saturation=0.94,colorbalance=rs=0.06:gs=0.02:bs=-0.05';
    case 'studio_noir':
      return 'hue=s=0,unsharp=5:5:0.5:5:5:0.0,eq=contrast=1.28:brightness=-0.02';
    case 'natural':
      return 'unsharp=5:5:0.35:5:5:0.0,eq=contrast=1.04:saturation=1.08';
    case 'cinema_teal':
    default:
      return 'unsharp=5:5:0.45:5:5:0.0,eq=contrast=1.12:saturation=1.18,colorbalance=rs=-0.04:gs=0.02:bs=0.08:rh=0.06:gh=0.02:bh=-0.05';
  }
}

function xfadeName(mode: string | undefined, idx: number): string {
  const autoList = ['dissolve', 'smoothleft', 'smoothright', 'wipeup', 'circleopen'];
  if (!mode || mode === 'auto') return autoList[idx % autoList.length];
  if (mode === 'cross_zoom') return 'dissolve';
  if (mode === 'slide_wipe') return idx % 2 === 0 ? 'smoothleft' : 'smoothright';
  if (mode === 'flash_cut') return 'fadewhite';
  if (mode === 'iris_reveal') return 'circleopen';
  return autoList[idx % autoList.length];
}

function isValidImageBuffer(buf: Buffer, ext: string): boolean {
  if (buf.length < 64) return false;
  if (ext === 'jpg' || ext === 'jpeg') return buf[0] === 0xff && buf[1] === 0xd8;
  if (ext === 'png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (ext === 'webp') return buf.slice(0, 4).toString('ascii') === 'RIFF';
  return true;
}

function buildFallbackSvg(w: number, h: number, accent: string, seedIdx: number): string {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : '#38BDF8';
  const cx = Math.round(w * (0.28 + (seedIdx % 4) * 0.16));
  const cy = Math.round(h * 0.36);
  const r = Math.round(Math.min(w, h) * 0.24);
  const hy1 = Math.round(h * 0.64);
  const hy2 = Math.round(h * 0.78);
  const stars = Array.from({ length: 18 }, (_, k) => {
    const sx = ((k * 173 + seedIdx * 97) % (w - 40)) + 20;
    const sy = ((k * 89 + seedIdx * 53) % Math.round(h * 0.55)) + 16;
    const sr = (k % 3) + 1;
    return `<circle cx="${sx}" cy="${sy}" r="${sr}" fill="#E0F2FE" opacity="${(0.35 + (k % 4) * 0.15).toFixed(2)}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="bg${seedIdx}" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="#020617"/>
        <stop offset="50%" stop-color="#0B1938"/>
        <stop offset="100%" stop-color="${safeAccent}" stop-opacity="0.72"/>
      </linearGradient>
      <radialGradient id="orb${seedIdx}" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.75"/>
        <stop offset="35%" stop-color="${safeAccent}" stop-opacity="0.58"/>
        <stop offset="100%" stop-color="${safeAccent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#bg${seedIdx})"/>
    ${stars}
    <circle cx="${cx}" cy="${cy}" r="${Math.round(r * 1.65)}" fill="url(#orb${seedIdx})"/>
    <path d="M0 ${hy1} Q ${Math.round(w * 0.25)} ${Math.round(h * 0.50)} ${Math.round(w * 0.52)} ${hy1} T ${w} ${Math.round(h * 0.58)} L ${w} ${h} L 0 ${h} Z" fill="#061129" opacity="0.88"/>
    <path d="M0 ${hy2} Q ${Math.round(w * 0.35)} ${Math.round(h * 0.68)} ${Math.round(w * 0.68)} ${hy2} T ${w} ${Math.round(h * 0.72)} L ${w} ${h} L 0 ${h} Z" fill="#020617" opacity="0.96"/>
    <rect x="0" y="${Math.round(h * 0.63)}" width="${w}" height="3" fill="${safeAccent}" opacity="0.35"/>
  </svg>`;
}

export async function cleanupOldVideos(): Promise<void> {
  try {
    await fsp.mkdir(VIDEO_OUTPUT_DIR, { recursive: true });
    const entries = await fsp.readdir(VIDEO_OUTPUT_DIR, { withFileTypes: true });
    const mp4Stats: Array<{ full: string; mtimeMs: number }> = [];
    const now = Date.now();

    for (const ent of entries) {
      const full = path.join(VIDEO_OUTPUT_DIR, ent.name);
      if (ent.isDirectory() && ent.name.startsWith('work-')) {
        const st = await fsp.stat(full).catch(() => null);
        if (st && now - st.mtimeMs > 10 * 60 * 1000) {
          await fsp.rm(full, { recursive: true, force: true }).catch(() => {});
        }
        continue;
      }
      if (ent.isFile() && ent.name.endsWith('.mp4')) {
        const st = await fsp.stat(full).catch(() => null);
        if (!st) continue;
        if (now - st.mtimeMs > MAX_VIDEO_AGE_MS) {
          await fsp.unlink(full).catch(() => {});
        } else {
          mp4Stats.push({ full, mtimeMs: st.mtimeMs });
        }
      }
    }

    if (mp4Stats.length > MAX_STORED_VIDEOS) {
      mp4Stats.sort((a, b) => a.mtimeMs - b.mtimeMs);
      const excess = mp4Stats.length - MAX_STORED_VIDEOS;
      for (let i = 0; i < excess; i++) {
        await fsp.unlink(mp4Stats[i].full).catch(() => {});
      }
    }
  } catch {
    // ignore cleanup errors
  }
}

export function getSafeMp4Path(filename: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.mp4$/.test(filename)) return null;
  const full = path.join(VIDEO_OUTPUT_DIR, filename);
  return fs.existsSync(full) ? full : null;
}

function buildMusicExpr(mood: string): string {
  if (mood === 'energetic') {
    return '0.32*(sin(2*PI*146.83*t)+0.7*sin(2*PI*220.0*t)+0.55*sin(2*PI*(293.66+44*floor(mod(t,4)))*t))*(0.55+0.45*abs(sin(PI*2*t)))';
  }
  if (mood === 'ambient') {
    return '0.30*(sin(2*PI*110.0*t)+0.65*sin(2*PI*164.81*t)+0.45*sin(2*PI*261.63*t))*(0.7+0.3*sin(0.5*PI*t))';
  }
  return '0.32*(sin(2*PI*(130.81+22*floor(mod(t/3,3)))*t)+0.7*sin(2*PI*196.0*t)+0.5*sin(2*PI*261.63*t)+0.35*sin(2*PI*329.63*t)*(0.5+0.5*sin(PI*t)))*(0.72+0.28*sin(PI*t))';
}

async function writeSceneFiles(
  scenes: RenderSceneInput[],
  workDir: string,
  W: number,
  H: number
): Promise<string[]> {
  const paths: string[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    let writtenPath: string | null = null;

    if (sc.photoDataUrl && sc.photoDataUrl.startsWith('data:image/')) {
      const match = sc.photoDataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (match) {
        let ext = match[1].toLowerCase().replace('svg+xml', 'svg').replace('jpeg', 'jpg');
        if (!['jpg', 'png', 'webp', 'svg'].includes(ext)) ext = 'jpg';
        const buf = Buffer.from(match[2], 'base64');
        if (ext === 'svg' || isValidImageBuffer(buf, ext)) {
          const p = path.join(workDir, `scene-${i}.${ext}`);
          await fsp.writeFile(p, buf);
          writtenPath = p;
        }
      }
    }

    if (!writtenPath) {
      const svgContent =
        sc.fallbackSvg && sc.fallbackSvg.includes('<svg')
          ? sc.fallbackSvg
          : buildFallbackSvg(W, H, sc.accent || '#38BDF8', i);
      const p = path.join(workDir, `scene-${i}.svg`);
      await fsp.writeFile(p, svgContent, 'utf8');
      writtenPath = p;
    }

    paths.push(writtenPath);
  }
  return paths;
}

async function renderCoreCinemaClip(opts: {
  scenePaths: string[];
  scenes: RenderSceneInput[];
  durations: number[];
  totalSec: number;
  title: string;
  aspect: '16:9' | '9:16' | '1:1';
  W: number;
  H: number;
  fps: number;
  crf: number;
  grade?: string;
  transitionMode?: string;
  musicMood?: string;
  includeSubtitles?: boolean;
  voiceoverWavPath?: string | null;
  outPath: string;
}): Promise<void> {
  const {
    scenePaths,
    scenes,
    durations,
    totalSec,
    title,
    aspect,
    W,
    H,
    fps,
    crf,
    grade,
    transitionMode,
    musicMood,
    includeSubtitles,
    voiceoverWavPath,
    outPath,
  } = opts;

  const fadeDur = scenes.length > 1 ? 0.5 : 0;
  const ffmpegArgs: string[] = ['-y'];
  for (const sp of scenePaths) {
    ffmpegArgs.push('-i', sp);
  }

  let hasVoiceover = false;
  const voiceInputIdx = scenes.length;
  if (voiceoverWavPath) {
    ffmpegArgs.push('-i', voiceoverWavPath);
    hasVoiceover = true;
  }

  const musicInputIdx = scenes.length + (hasVoiceover ? 1 : 0);
  const mood = musicMood || 'uplift';
  if (mood !== 'none') {
    ffmpegArgs.push(
      '-f',
      'lavfi',
      '-t',
      String(totalSec + 0.6),
      '-i',
      `aevalsrc=${buildMusicExpr(mood)}:s=44100:c=stereo`
    );
  } else if (!hasVoiceover) {
    ffmpegArgs.push(
      '-f',
      'lavfi',
      '-t',
      String(totalSec + 0.6),
      '-i',
      'anullsrc=channel_layout=stereo:sample_rate=44100'
    );
  }

  const filterParts: string[] = [];
  const overscanW = Math.round(W * 1.12) & ~1;
  const overscanH = Math.round(H * 1.12) & ~1;
  const gradeFilter = gradeFilterChain(grade);

  for (let i = 0; i < scenes.length; i++) {
    const clipDur = durations[i] + (i < scenes.length - 1 ? fadeDur : 0);
    const frames = Math.max(fps, Math.round(clipDur * fps));
    const motion =
      scenes[i].cameraMotion ||
      (['zoom_in', 'pan_right', 'crane_up', 'orbit_drift', 'zoom_out'][i % 5]);

    let zpExpr = `z='min(1.0+(on/${frames})*0.11,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    if (motion === 'zoom_out') {
      zpExpr = `z='max(1.0,1.12-(on/${frames})*0.11)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
    } else if (motion === 'pan_left') {
      zpExpr = `z='1.10':x='max(0,(iw-iw/zoom)*(1-on/${frames}))':y='ih/2-(ih/zoom/2)'`;
    } else if (motion === 'pan_right') {
      zpExpr = `z='1.10':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${frames}))':y='ih/2-(ih/zoom/2)'`;
    } else if (motion === 'crane_up') {
      zpExpr = `z='1.10':x='iw/2-(iw/zoom/2)':y='max(0,(ih-ih/zoom)*(1-on/${frames}))'`;
    } else if (motion === 'orbit_drift') {
      zpExpr = `z='min(1.02+(on/${frames})*0.09,1.12)':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${frames})*0.85)':y='max(0,(ih-ih/zoom)*(1-on/${frames})*0.85)'`;
    }

    filterParts.push(
      `[${i}:v]scale=${overscanW}:${overscanH}:force_original_aspect_ratio=increase,crop=${overscanW}:${overscanH},${gradeFilter},vignette=PI/5.2,` +
        `zoompan=${zpExpr}:d=${frames}:s=${W}x${H}:fps=${fps},setsar=1[v${i}]`
    );
  }

  let currentVideoLabel = 'v0';
  if (scenes.length > 1) {
    let accOffset = 0;
    for (let i = 0; i < scenes.length - 1; i++) {
      accOffset += durations[i];
      const nextLabel = i === scenes.length - 2 ? 'vx' : `vm${i}`;
      const tr = xfadeName(transitionMode, i);
      filterParts.push(
        `[${currentVideoLabel}][v${i + 1}]xfade=transition=${tr}:duration=${fadeDur}:offset=${accOffset.toFixed(2)}[${nextLabel}]`
      );
      currentVideoLabel = nextLabel;
    }
  } else {
    filterParts.push(`[v0]copy[vx]`);
    currentVideoLabel = 'vx';
  }

  const overlaySteps: string[] = [];
  overlaySteps.push(`fade=t=in:st=0:d=0.35`);
  overlaySteps.push(`fade=t=out:st=${Math.max(0.5, totalSec - 0.45).toFixed(2)}:d=0.45`);
  if (aspect !== '9:16') {
    const barH = aspect === '1:1' ? 32 : 28;
    overlaySteps.push(`drawbox=x=0:y=0:w=iw:h=${barH}:color=black:t=fill`);
    overlaySteps.push(`drawbox=x=0:y=ih-${barH}:w=iw:h=${barH}:color=black:t=fill`);
  }

  const titleText = safeRenderText(title, 'INDIA AI CINEMA', 44);
  const titleHasUnicode = /[^\x20-\x7E]/.test(titleText);
  const titleFont = resolveFontPath(titleHasUnicode);
  if (titleFont) {
    const titleSize = aspect === '9:16' ? 28 : 30;
    const topY = aspect === '9:16' ? 56 : 44;
    overlaySteps.push(
      `drawtext=fontfile=${titleFont}:text='${titleText}':fontcolor=white:fontsize=${titleSize}:` +
        `x='(w-text_w)/2':y=${topY}:box=1:boxcolor=black@0.68:boxborderw=14:enable='between(t,0.1,2.2)'`
    );
    if (totalSec >= 5) {
      const outroStart = (totalSec - 1.35).toFixed(2);
      const outroEnd = (totalSec - 0.1).toFixed(2);
      const outroSize = aspect === '9:16' ? 20 : 22;
      overlaySteps.push(
        `drawtext=fontfile=${titleFont}:text='INDIA STUDIO':fontcolor=0x93C5FD:fontsize=${outroSize}:` +
          `x='(w-text_w)/2':y=${topY}:box=1:boxcolor=black@0.68:boxborderw=12:enable='between(t,${outroStart},${outroEnd})'`
      );
    }
  }

  if (includeSubtitles !== false) {
    const subFontSize = aspect === '9:16' ? 24 : 26;
    const maxChars = aspect === '9:16' ? 28 : 48;
    let tCursor = 0;
    for (let i = 0; i < scenes.length; i++) {
      const scDur = durations[i];
      const scStart = (tCursor + (i === 0 ? 0.25 : 0.2)).toFixed(2);
      const scEnd = Math.max(Number(scStart) + 0.8, tCursor + scDur - 0.12).toFixed(2);
      tCursor += scDur;

      const cleanCap = safeRenderText(
        scenes[i].caption,
        scenes[i].visualQuery || `Scene ${i + 1}`,
        96
      );
      const capHasUnicode = /[^\x20-\x7E]/.test(cleanCap);
      const capFont = resolveFontPath(capHasUnicode);
      if (!capFont) continue;

      const lines = wrapTwoLines(cleanCap, capHasUnicode ? Math.max(20, maxChars - 8) : maxChars);
      lines.forEach((line, li) => {
        const bottomOffset = aspect === '9:16' ? 128 : 82;
        const yPos = bottomOffset - (lines.length - 1 - li) * (subFontSize + 10);
        overlaySteps.push(
          `drawtext=fontfile=${capFont}:text='${line}':fontcolor=white:fontsize=${subFontSize}:` +
            `x='(w-text_w)/2':y=h-${yPos}:box=1:boxcolor=black@0.72:boxborderw=11:enable='between(t,${scStart},${scEnd})'`
        );
      });
    }
  }

  if (overlaySteps.length > 0) {
    filterParts.push(`[${currentVideoLabel}]${overlaySteps.join(',')}[vout]`);
  } else {
    filterParts.push(`[${currentVideoLabel}]copy[vout]`);
  }

  const fadeOutSt = Math.max(0.4, totalSec - 0.55).toFixed(2);
  if (mood !== 'none') {
    const padVol = hasVoiceover ? '0.16' : '0.32';
    filterParts.push(`[${musicInputIdx}:a]lowpass=f=960,volume=${padVol}[mpad]`);
    if (hasVoiceover) {
      filterParts.push(
        `[${voiceInputIdx}:a]aresample=44100,volume=1.15[vo];` +
          `[vo][mpad]amix=inputs=2:duration=longest,atrim=0:${totalSec},afade=t=in:st=0:d=0.25,afade=t=out:st=${fadeOutSt}:d=0.55[aout]`
      );
    } else {
      filterParts.push(
        `[mpad]atrim=0:${totalSec},afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=0.55[aout]`
      );
    }
  } else if (hasVoiceover) {
    filterParts.push(
      `[${voiceInputIdx}:a]aresample=44100,atrim=0:${totalSec},afade=t=in:st=0:d=0.2,afade=t=out:st=${fadeOutSt}:d=0.5[aout]`
    );
  } else {
    filterParts.push(`[${musicInputIdx}:a]atrim=0:${totalSec}[aout]`);
  }

  ffmpegArgs.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    totalSec > 20 ? 'ultrafast' : 'veryfast',
    '-crf',
    String(crf),
    ...(totalSec > 20 ? ['-maxrate', '2000k', '-bufsize', '4000k'] : []),
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ac',
    '2',
    '-movflags',
    '+faststart',
    '-t',
    String(totalSec),
    outPath
  );

  await execFileAsync('ffmpeg', ffmpegArgs, { timeout: 115000, maxBuffer: 12 * 1024 * 1024 });
}

export async function renderScenesToMp4(input: RenderMp4Input): Promise<RenderMp4Result | null> {
  const scenes = Array.isArray(input.scenes) ? input.scenes.slice(0, 10) : [];
  if (scenes.length === 0) return null;

  await fsp.mkdir(VIDEO_OUTPUT_DIR, { recursive: true });
  void cleanupOldVideos();

  const aspect = input.aspectRatio || '16:9';
  const { w: W, h: H } = dimensionsForAspect(aspect);

  const jobId = `india-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const workDir = path.join(VIDEO_OUTPUT_DIR, `work-${jobId}`);
  const outFilename = `${jobId}.mp4`;
  const outPath = path.join(VIDEO_OUTPUT_DIR, outFilename);

  await fsp.mkdir(workDir, { recursive: true });

  try {
    const rawTotal = scenes.reduce((sum, s) => sum + Math.max(2, Number(s.durationSec) || 3), 0);
    const exactTotalSec = Math.max(
      4,
      Math.min(10800, Math.round(Number(input.targetDurationSec) || rawTotal))
    );

    const scenePaths = await writeSceneFiles(scenes, workDir, W, H);

    let voiceoverWavPath: string | null = null;
    if (input.voiceoverWavBase64 && input.voiceoverWavBase64.length > 100) {
      const wavBuf = Buffer.from(input.voiceoverWavBase64, 'base64');
      if (wavBuf.length > 256) {
        const p = path.join(workDir, 'voiceover.wav');
        await fsp.writeFile(p, wavBuf);
        voiceoverWavPath = p;
      }
    }

    // Tier 1: Direct full per-frame cinema render for durations up to 45 seconds
    if (exactTotalSec <= 45) {
      const durations = scenes.map((s) => Math.max(2, Number(s.durationSec) || 3));
      const sumDurations = durations.reduce((a, b) => a + b, 0);
      const scale = sumDurations > 0 ? exactTotalSec / sumDurations : 1;
      const scaledDurations = durations.map((d) => Number(Math.max(1.8, d * scale).toFixed(2)));
      const diff = Number(
        (exactTotalSec - scaledDurations.reduce((a, b) => a + b, 0)).toFixed(2)
      );
      scaledDurations[scaledDurations.length - 1] = Number(
        Math.max(1.8, scaledDurations[scaledDurations.length - 1] + diff).toFixed(2)
      );

      await renderCoreCinemaClip({
        scenePaths,
        scenes,
        durations: scaledDurations,
        totalSec: exactTotalSec,
        title: input.title,
        aspect,
        W,
        H,
        fps: exactTotalSec > 24 ? 24 : 30,
        crf: exactTotalSec > 30 ? 23 : 21,
        grade: input.grade,
        transitionMode: input.transitionMode,
        musicMood: input.musicMood,
        includeSubtitles: input.includeSubtitles,
        voiceoverWavPath,
        outPath,
      });
    } else {
      // Tier 2: Fast seamless cinema reel + stream-copy expansion to EXACT multi-minute / multi-hour duration (up to 3h)
      const chapterSec = Math.min(24, Math.max(16, scenes.length * 2.5));
      const perSceneChapter = Number((chapterSec / scenes.length).toFixed(2));
      const chapterDurations = scenes.map(() => perSceneChapter);
      const chapterPath = path.join(workDir, 'chapter.mp4');

      await renderCoreCinemaClip({
        scenePaths,
        scenes,
        durations: chapterDurations,
        totalSec: chapterSec,
        title: input.title,
        aspect,
        W,
        H,
        fps: 24,
        crf: 24,
        grade: input.grade,
        transitionMode: input.transitionMode,
        musicMood: 'none',
        includeSubtitles: input.includeSubtitles,
        voiceoverWavPath: null,
        outPath: chapterPath,
      });

      const mood = input.musicMood || 'uplift';
      const loopMusicSec = 12;
      const musicWavPath = path.join(workDir, 'music-loop.wav');
      if (mood !== 'none') {
        await execFileAsync(
          'ffmpeg',
          [
            '-y',
            '-f',
            'lavfi',
            '-t',
            String(loopMusicSec),
            '-i',
            `aevalsrc=${buildMusicExpr(mood)}:s=44100:c=stereo`,
            '-af',
            `lowpass=f=960,volume=${voiceoverWavPath ? '0.18' : '0.32'},afade=t=in:st=0:d=0.4,afade=t=out:st=${loopMusicSec - 0.5}:d=0.5`,
            musicWavPath,
          ],
          { timeout: 30000, maxBuffer: 4 * 1024 * 1024 }
        );
      }

      const masterArgs: string[] = [
        '-y',
        '-stream_loop',
        '-1',
        '-i',
        chapterPath,
      ];

      let hasMusic = false;
      if (mood !== 'none' && fs.existsSync(musicWavPath)) {
        masterArgs.push('-stream_loop', '-1', '-i', musicWavPath);
        hasMusic = true;
      } else if (!voiceoverWavPath) {
        masterArgs.push(
          '-f',
          'lavfi',
          '-t',
          String(exactTotalSec),
          '-i',
          'anullsrc=channel_layout=stereo:sample_rate=44100'
        );
        hasMusic = true;
      }

      if (voiceoverWavPath) {
        masterArgs.push('-i', voiceoverWavPath);
      }

      if (voiceoverWavPath && hasMusic) {
        masterArgs.push(
          '-filter_complex',
          `[2:a]aresample=44100,volume=1.15[vo];[1:a][vo]amix=inputs=2:duration=first:dropout_transition=2,atrim=0:${exactTotalSec}[aout]`,
          '-map',
          '0:v',
          '-map',
          '[aout]'
        );
      } else if (voiceoverWavPath) {
        masterArgs.push(
          '-filter_complex',
          `[1:a]aresample=44100,apad,atrim=0:${exactTotalSec}[aout]`,
          '-map',
          '0:v',
          '-map',
          '[aout]'
        );
      } else {
        masterArgs.push('-map', '0:v', '-map', '1:a');
      }

      masterArgs.push(
        '-t',
        String(exactTotalSec),
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-ac',
        '2',
        '-movflags',
        '+faststart',
        outPath
      );

      await execFileAsync('ffmpeg', masterArgs, { timeout: 115000, maxBuffer: 12 * 1024 * 1024 });
    }

    const stat = await fsp.stat(outPath);
    if (!stat.isFile() || stat.size < 1024) {
      await fsp.unlink(outPath).catch(() => {});
      return null;
    }

    return {
      filename: outFilename,
      mp4Url: `/api/media/video-file/${outFilename}`,
      sizeBytes: stat.size,
      durationSec: exactTotalSec,
    };
  } catch (err) {
    console.warn(
      '[videoRenderer] FFmpeg MP4 render failed, falling back to client:',
      err instanceof Error ? err.message : String(err)
    );
    await fsp.unlink(outPath).catch(() => {});
    return null;
  } finally {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

