export type CinemaColorGrade =
  | 'natural'
  | 'cinema_teal'
  | 'golden_hour'
  | 'cyber_neon'
  | 'vivid_hdr'
  | 'royal_vintage'
  | 'studio_noir';

export type CinemaTransition =
  | 'auto'
  | 'cross_zoom'
  | 'slide_wipe'
  | 'flash_cut'
  | 'iris_reveal';

export type CinemaAtmosphere =
  | 'none'
  | 'stars'
  | 'sunbeams'
  | 'rain'
  | 'embers'
  | 'snow'
  | 'bokeh';

export type MusicMood = 'uplift' | 'energetic' | 'ambient' | 'none';

export const CINEMA_GRADE_LABELS: Record<CinemaColorGrade, string> = {
  natural: 'Natural Studio',
  cinema_teal: 'Cinema Teal & Orange',
  golden_hour: 'Golden Hour Glow',
  cyber_neon: 'Cyberpunk Neon',
  vivid_hdr: 'Ultra Vivid HDR',
  royal_vintage: 'Royal Warm Film',
  studio_noir: 'Studio B&W Noir',
};

export function getGradeCanvasFilter(grade: CinemaColorGrade): string {
  switch (grade) {
    case 'cinema_teal':
      return 'contrast(1.18) saturate(1.25) brightness(0.97) hue-rotate(-6deg)';
    case 'golden_hour':
      return 'sepia(0.24) saturate(1.38) contrast(1.12) brightness(1.04)';
    case 'cyber_neon':
      return 'contrast(1.26) saturate(1.52) brightness(0.98) hue-rotate(8deg)';
    case 'vivid_hdr':
      return 'contrast(1.22) saturate(1.46) brightness(1.03)';
    case 'royal_vintage':
      return 'sepia(0.30) contrast(1.14) brightness(0.96) saturate(1.14)';
    case 'studio_noir':
      return 'grayscale(1) contrast(1.30) brightness(0.98)';
    default:
      return 'contrast(1.07) saturate(1.10)';
  }
}

export function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  W: number,
  H: number,
  zoom: number,
  panX: number,
  panY: number
): boolean {
  const mw =
    media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
  const mh =
    media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!mw || !mh) return false;
  if (media instanceof HTMLVideoElement && media.readyState < 2) return false;

  const baseScale = Math.max(W / mw, H / mh);
  const drawW = mw * baseScale * zoom;
  const drawH = mh * baseScale * zoom;
  const extraW = Math.max(0, drawW - W);
  const extraH = Math.max(0, drawH - H);
  const dx = (W - drawW) / 2 + panX * (extraW * 0.48);
  const dy = (H - drawH) / 2 + panY * (extraH * 0.48);
  ctx.drawImage(media, dx, dy, drawW, drawH);
  return true;
}

export function drawOpticalOverlay(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  options: {
    vignette?: boolean;
    lensFlare?: boolean;
    anamorphic?: boolean;
    letterbox?: boolean;
    accent?: string;
    timeSec?: number;
  }
) {
  const {
    vignette = true,
    lensFlare = true,
    anamorphic = true,
    letterbox = false,
    accent = '#38BDF8',
    timeSec = 0,
  } = options;

  if (lensFlare) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const fx = W * (0.76 + Math.sin(timeSec * 0.5) * 0.06);
    const fy = H * (0.18 + Math.cos(timeSec * 0.4) * 0.04);
    const flare = ctx.createRadialGradient(fx, fy, 4, fx, fy, Math.max(W, H) * 0.48);
    flare.addColorStop(0, 'rgba(255, 250, 235, 0.34)');
    flare.addColorStop(0.28, `${accent}44`);
    flare.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = flare;
    ctx.fillRect(0, 0, W, H);

    // Anamorphic horizontal cinema lens streak
    if (anamorphic) {
      const streakGrad = ctx.createLinearGradient(0, fy, W, fy);
      streakGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      streakGrad.addColorStop(0.45, `${accent}26`);
      streakGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.24)');
      streakGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = streakGrad;
      ctx.fillRect(0, fy - 3, W, 6);
    }
    ctx.restore();
  }

  if (vignette) {
    ctx.save();
    const vig = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.28,
      W / 2,
      H / 2,
      Math.max(W, H) * 0.78
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,6,23,0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (letterbox) {
    const barH = Math.round(H * 0.042);
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.fillRect(0, 0, W, barH);
    ctx.fillRect(0, H - barH, W, barH);
    ctx.restore();
  }
}

export function drawDynamicSceneTransition(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  prevMedia: HTMLImageElement | HTMLVideoElement | null,
  currMedia: HTMLImageElement | HTMLVideoElement | null,
  sceneElapsed: number,
  sceneIdx: number,
  zoom: number,
  panX: number,
  panY: number,
  transitionMode: CinemaTransition,
  grade: CinemaColorGrade,
  accent: string
): boolean {
  const transDur = 0.65;
  const resolved: Exclude<CinemaTransition, 'auto'> =
    transitionMode === 'auto'
      ? (['cross_zoom', 'slide_wipe', 'flash_cut', 'iris_reveal'] as const)[sceneIdx % 4]
      : transitionMode;

  let drew = false;
  const t01 = Math.min(1, sceneElapsed / transDur);
  const eased = t01 < 0.5 ? 2 * t01 * t01 : 1 - Math.pow(-2 * t01 + 2, 2) / 2;

  // Subtle organic camera float & rack-focus entry
  const floatX = Math.sin(sceneElapsed * 1.15 + sceneIdx) * 0.06;
  const floatY = Math.cos(sceneElapsed * 0.9 + sceneIdx) * 0.05;
  const entryBlurPx = sceneElapsed < 0.36 ? ((0.36 - sceneElapsed) / 0.36) * 2.5 : 0;
  const baseFilter = getGradeCanvasFilter(grade);
  const fullFilter = entryBlurPx > 0.2 ? `${baseFilter} blur(${entryBlurPx.toFixed(1)}px)` : baseFilter;

  ctx.save();
  ctx.filter = fullFilter;

  if (prevMedia && sceneElapsed < transDur) {
    if (resolved === 'slide_wipe') {
      drawCoverMedia(ctx, prevMedia, W, H, 1.12, -0.3, 0);
      if (currMedia) {
        ctx.save();
        ctx.beginPath();
        const wipeX = W * eased;
        ctx.rect(0, 0, wipeX, H);
        ctx.clip();
        drew = drawCoverMedia(ctx, currMedia, W, H, zoom, panX + floatX, panY + floatY);
        ctx.restore();

        ctx.save();
        ctx.filter = 'none';
        const edgeGrad = ctx.createLinearGradient(wipeX - 22, 0, wipeX + 8, 0);
        edgeGrad.addColorStop(0, 'rgba(255,255,255,0)');
        edgeGrad.addColorStop(0.7, `${accent}DD`);
        edgeGrad.addColorStop(1, '#FFFFFF');
        ctx.fillStyle = edgeGrad;
        ctx.fillRect(wipeX - 22, 0, 30, H);
        ctx.restore();
      }
      ctx.restore();
      return drew;
    }

    if (resolved === 'iris_reveal' && currMedia) {
      drawCoverMedia(ctx, prevMedia, W, H, 1.09, 0.2, 0);
      ctx.save();
      ctx.beginPath();
      const maxR = Math.hypot(W, H) * 0.56;
      ctx.arc(W / 2, H / 2, maxR * eased, 0, Math.PI * 2);
      ctx.clip();
      drew = drawCoverMedia(ctx, currMedia, W, H, zoom, panX + floatX, panY + floatY);
      ctx.restore();
      ctx.restore();
      return drew;
    }

    if (resolved === 'flash_cut' && currMedia) {
      if (t01 < 0.35) {
        drew = drawCoverMedia(ctx, prevMedia, W, H, 1.14, 0, 0);
      } else {
        drew = drawCoverMedia(ctx, currMedia, W, H, zoom, panX + floatX, panY + floatY);
      }
      ctx.restore();
      const flashAlpha = t01 < 0.35 ? t01 / 0.35 : (1 - t01) / 0.65;
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.max(0, flashAlpha * 0.68)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return drew;
    }

    ctx.globalAlpha = 1 - eased;
    drawCoverMedia(ctx, prevMedia, W, H, 1.1 + eased * 0.14, -0.3, 0);
    if (currMedia) {
      ctx.globalAlpha = eased;
      drew = drawCoverMedia(
        ctx,
        currMedia,
        W,
        H,
        zoom + (1 - eased) * 0.09,
        panX + floatX,
        panY + floatY
      );
    }
    ctx.restore();
    return drew;
  }

  if (currMedia) {
    drew = drawCoverMedia(ctx, currMedia, W, H, zoom, panX + floatX, panY + floatY);
  }
  ctx.restore();
  return drew;
}

export function drawCinemaIntroAndOutro(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  timeSec: number,
  totalSec: number,
  title: string,
  accent: string
) {
  // Opening Title Card (0.0s -> 1.9s)
  if (timeSec < 1.9 && title.trim()) {
    const fadeIn = Math.min(1, timeSec / 0.4);
    const fadeOut = timeSec > 1.35 ? Math.max(0, 1 - (timeSec - 1.35) / 0.55) : 1;
    const alpha = fadeIn * fadeOut;
    if (alpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
      ctx.fillRect(0, 0, W, H);

      const lineW = Math.min(W * 0.42, 320) * Math.min(1, timeSec / 0.55);
      ctx.fillStyle = accent;
      ctx.fillRect(W / 2 - lineW / 2, H * 0.41, lineW, 3);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accent;
      ctx.font = `700 ${Math.round(W * 0.015)}px Inter, system-ui, sans-serif`;
      ctx.fillText('INDIA STUDIO CINEMA', W / 2, H * 0.37);

      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 16;
      ctx.font = `800 ${Math.round(W * 0.044)}px Inter, system-ui, sans-serif`;
      ctx.fillText(title.slice(0, 38), W / 2, H * 0.48, W - 120);
      ctx.restore();
    }
  }

  // Closing End Card (last 1.4s)
  if (totalSec > 4 && timeSec > totalSec - 1.4) {
    const out01 = Math.min(1, (timeSec - (totalSec - 1.4)) / 0.85);
    ctx.save();
    ctx.globalAlpha = out01 * 0.72;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = out01;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.fillRect(W / 2 - 60, H * 0.44, 120, 3);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(W * 0.032)}px Inter, system-ui, sans-serif`;
    ctx.fillText(title.slice(0, 36), W / 2, H * 0.5, W - 120);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 ${Math.round(W * 0.016)}px Inter, system-ui, sans-serif`;
    ctx.fillText('CREATED WITH INDIA AI', W / 2, H * 0.56);
    ctx.restore();
  }
}

export function drawCinemaSubtitlePill(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  text: string,
  sceneElapsed: number,
  sceneDur: number,
  accent: string,
  isPortrait: boolean
) {
  const clean = text.trim();
  if (!clean) return;

  ctx.save();
  const fontSize = Math.round(W * (isPortrait ? 0.040 : 0.024));
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;

  const words = clean.split(/\s+/);
  const maxTextW = W - (isPortrait ? 80 : 180);
  const lines: string[][] = [];
  let currentLine: string[] = [];

  for (const w of words) {
    const test = [...currentLine, w].join(' ');
    if (ctx.measureText(test).width > maxTextW && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [w];
    } else {
      currentLine.push(w);
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);
  const visibleLines = lines.slice(0, 2);

  const lineHeights = fontSize * 1.38;
  const pillH = visibleLines.length * lineHeights + 20;
  const maxLineW = Math.max(...visibleLines.map((ln) => ctx.measureText(ln.join(' ')).width));
  const pillW = Math.min(W - 64, maxLineW + 44);
  const pillX = (W - pillW) / 2;
  const pillY = H - pillH - (isPortrait ? 44 : 36);

  ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 14);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const totalWords = visibleLines.reduce((acc, l) => acc + l.length, 0);
  const prog = Math.min(1, sceneElapsed / Math.max(0.8, sceneDur * 0.85));
  const activeWordIndex = Math.floor(prog * totalWords);

  let wordCounter = 0;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  visibleLines.forEach((lnWords, li) => {
    const lineWidth = ctx.measureText(lnWords.join(' ')).width;
    let cursorX = W / 2 - lineWidth / 2;
    const rowY = pillY + 10 + lineHeights * (li + 0.5);

    lnWords.forEach((word, wi) => {
      const token = wi < lnWords.length - 1 ? `${word} ` : word;
      if (wordCounter === activeWordIndex) {
        ctx.fillStyle = accent;
      } else if (wordCounter < activeWordIndex) {
        ctx.fillStyle = '#FFFFFF';
      } else {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      }
      ctx.fillText(token, cursorX, rowY);
      cursorX += ctx.measureText(token).width;
      wordCounter++;
    });
  });

  ctx.restore();
}

export function drawAtmosphericVfx(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  timeSec: number,
  atmosphere: CinemaAtmosphere,
  accent: string
) {
  if (atmosphere === 'none') return;
  ctx.save();

  if (atmosphere === 'sunbeams') {
    ctx.globalCompositeOperation = 'screen';
    for (let b = 0; b < 3; b++) {
      const sway = Math.sin(timeSec * 0.6 + b * 1.3) * 0.06;
      const sx = W * (0.65 + b * 0.14 + sway);
      const beam = ctx.createLinearGradient(sx, 0, sx - W * 0.45, H);
      beam.addColorStop(0, 'rgba(254, 240, 138, 0.24)');
      beam.addColorStop(0.55, 'rgba(253, 224, 71, 0.09)');
      beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sx - 40, 0);
      ctx.lineTo(sx + 90, 0);
      ctx.lineTo(sx - W * 0.25, H);
      ctx.lineTo(sx - W * 0.55, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (atmosphere === 'bokeh' || atmosphere === 'sunbeams') {
    ctx.globalCompositeOperation = 'screen';
    const orbCount = atmosphere === 'bokeh' ? 18 : 12;
    for (let i = 0; i < orbCount; i++) {
      const seed = (i * 97.3) % 100;
      const bx = ((seed * 13.7 + Math.sin(timeSec * 0.5 + i) * 35) % W + W) % W;
      const by = ((seed * 8.9 - timeSec * (12 + (i % 4) * 5)) % H + H) % H;
      const rad = 10 + (i % 5) * 9;
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, rad);
      g.addColorStop(0, `${accent}58`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const count = atmosphere === 'rain' ? 54 : 36;
  for (let i = 0; i < count; i++) {
    const seed = (i * 137.5) % 1000;
    const px = (seed * 7.3 + timeSec * (atmosphere === 'rain' ? 95 : 18)) % W;
    const speedY = atmosphere === 'rain' ? 520 : atmosphere === 'embers' ? -62 : 42;
    const py = (((seed * 3.1 + timeSec * speedY) % H) + H) % H;

    if (atmosphere === 'rain') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.44)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 6, py + 24);
      ctx.stroke();
    } else if (atmosphere === 'embers') {
      const r = 2 + (i % 3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 146, 60, 0.8)' : 'rgba(253, 224, 71, 0.74)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (atmosphere === 'stars') {
      const alpha = 0.35 + 0.55 * Math.abs(Math.sin(timeSec * 2.4 + i));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, (i % 3) + 1, 0, Math.PI * 2);
      ctx.fill();
    } else if (atmosphere === 'snow') {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.74)';
      ctx.beginPath();
      ctx.arc(px + Math.sin(timeSec + i) * 8, py, (i % 3) + 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawAudioWaveformBars(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number,
  accent: string,
  active: boolean
) {
  ctx.save();
  const barCount = 12;
  for (let i = 0; i < barCount; i++) {
    const h = active
      ? 5 + Math.abs(Math.sin(timeSec * 7.5 + i * 0.7)) * 16
      : 4;
    ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : accent;
    ctx.beginPath();
    ctx.roundRect(x + i * 5, y - h / 2, 3, h, 2);
    ctx.fill();
  }
  ctx.restore();
}

export function startCinematicMusicBed(
  ctx: AudioContext,
  masterGain: GainNode,
  mood: MusicMood
): { stop: () => void; duck: (speaking: boolean) => void } {
  if (mood === 'none') {
    return { stop: () => {}, duck: () => {} };
  }

  const chords =
    mood === 'energetic'
      ? [
          [261.63, 329.63, 392.0],
          [293.66, 369.99, 440.0],
          [246.94, 311.13, 392.0],
          [220.0, 261.63, 329.63],
        ]
      : mood === 'ambient'
      ? [
          [220.0, 261.63, 329.63],
          [196.0, 246.94, 293.66],
          [174.61, 220.0, 261.63],
          [196.0, 246.94, 329.63],
        ]
      : [
          [261.63, 329.63, 392.0],
          [220.0, 261.63, 329.63],
          [174.61, 220.0, 261.63],
          [196.0, 246.94, 392.0],
        ];

  const intervalMs = mood === 'energetic' ? 480 : mood === 'ambient' ? 1300 : 800;
  let step = 0;
  let stopped = false;

  const duckGain = ctx.createGain();
  duckGain.gain.value = 1.0;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mood === 'energetic' ? 2100 : 1350;
  filter.connect(duckGain);
  duckGain.connect(masterGain);

  const triggerStep = () => {
    if (stopped || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    const chord = chords[Math.floor(step / 2) % chords.length];

    if (step % 2 === 0) {
      // Warm wide triangle pad chord
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(mood === 'ambient' ? 0.032 : 0.036, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, now + (intervalMs / 1000) * 1.9);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        osc.stop(now + (intervalMs / 1000) * 1.95);
      });

      // Cinema warm sub-bass root + soft kick punch
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(mood === 'energetic' ? 110 : chord[0] / 2, now);
      bass.frequency.exponentialRampToValueAtTime(chord[0] / 2, now + 0.09);
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
      bg.gain.exponentialRampToValueAtTime(0.001, now + (intervalMs / 1000) * 1.6);
      bass.connect(bg);
      bg.connect(filter);
      bass.start(now);
      bass.stop(now + (intervalMs / 1000) * 1.65);
    }

    // Octave shimmer arpeggio pluck
    if (mood !== 'ambient' || step % 2 === 1) {
      const pluck = ctx.createOscillator();
      const pg = ctx.createGain();
      pluck.type = 'sine';
      pluck.frequency.value = chord[step % chord.length] * 2;
      pg.gain.setValueAtTime(0.001, now);
      pg.gain.exponentialRampToValueAtTime(0.026, now + 0.025);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      pluck.connect(pg);
      pg.connect(filter);
      pluck.start(now);
      pluck.stop(now + 0.45);
    }

    step++;
  };

  triggerStep();
  const timer = window.setInterval(triggerStep, intervalMs);

  return {
    duck: (speaking: boolean) => {
      if (stopped || ctx.state === 'closed') return;
      try {
        duckGain.gain.setTargetAtTime(speaking ? 0.48 : 1.0, ctx.currentTime, 0.2);
      } catch {
        // ignore
      }
    },
    stop: () => {
      stopped = true;
      window.clearInterval(timer);
      try {
        filter.disconnect();
        duckGain.disconnect();
      } catch {
        // ignore
      }
    },
  };
}
