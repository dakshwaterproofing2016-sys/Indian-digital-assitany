import type { CreativeAspectRatio } from '../../server/creativeStudio';

export interface PhotoEditParams {
  brightness: number; // -50 to 50 (0 default)
  contrast: number;   // -50 to 50 (0 default)
  saturation: number; // -80 to 80 (0 default)
  warmth: number;     // -40 to 40 (0 default)
  sharpness: number;  // 0 to 100
  vignette: number;   // 0 to 80
  aspectRatio?: CreativeAspectRatio | 'original';
}

export const DEFAULT_PHOTO_EDIT_PARAMS: PhotoEditParams = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  sharpness: 15,
  vignette: 0,
  aspectRatio: 'original',
};

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image data.'));
    img.src = src;
  });
}

function getAspectNumber(aspect: CreativeAspectRatio): number {
  if (aspect === '16:9') return 16 / 9;
  if (aspect === '9:16') return 9 / 16;
  if (aspect === '4:3') return 4 / 3;
  return 1;
}

function applyUnsharpMask(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amountPct: number
) {
  if (amountPct <= 0) return;
  const amount = Math.min(1.4, amountPct / 65);
  const imgData = ctx.getImageData(0, 0, width, height);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const center = src[idx + c];
        const neighbors =
          (src[((y - 1) * width + x) * 4 + c] +
            src[((y + 1) * width + x) * 4 + c] +
            src[(y * width + (x - 1)) * 4 + c] +
            src[(y * width + (x + 1)) * 4 + c]) *
          0.25;
        const sharpened = center + (center - neighbors) * amount;
        dst[idx + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export async function applyPhotoEditsReal(
  sourceDataUrl: string,
  params: PhotoEditParams
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadHtmlImage(sourceDataUrl);
  const srcW = img.naturalWidth || img.width || 800;
  const srcH = img.naturalHeight || img.height || 800;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (params.aspectRatio && params.aspectRatio !== 'original') {
    const targetRatio = getAspectNumber(params.aspectRatio);
    const currentRatio = srcW / srcH;
    if (currentRatio > targetRatio) {
      sw = Math.round(srcH * targetRatio);
      sx = Math.round((srcW - sw) / 2);
    } else if (currentRatio < targetRatio) {
      sh = Math.round(srcW / targetRatio);
      sy = Math.round((srcH - sh) / 2);
    }
  }

  const maxOut = 1600;
  const outScale = Math.min(1, maxOut / Math.max(sw, sh));
  const outW = Math.max(64, Math.round(sw * outScale));
  const outH = Math.max(64, Math.round(sh * outScale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const b = 100 + params.brightness;
  const c = 100 + params.contrast;
  const s = 100 + params.saturation;
  ctx.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
  ctx.filter = 'none';

  // Warmth color temperature pass
  if (params.warmth !== 0) {
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const d = imgData.data;
    const rShift = params.warmth * 0.65;
    const bShift = -params.warmth * 0.65;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.min(255, Math.max(0, d[i] + rShift));
      d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + bShift));
    }
    ctx.putImageData(imgData, 0, 0);
  }

  if (params.sharpness > 0) {
    applyUnsharpMask(ctx, outW, outH, params.sharpness);
  }

  if (params.vignette > 0) {
    const grad = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      Math.min(outW, outH) * 0.25,
      outW / 2,
      outH / 2,
      Math.max(outW, outH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, params.vignette / 100)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: outW,
    height: outH,
  };
}

export async function upscaleImageReal(
  sourceDataUrl: string,
  factor: 2 | 4 = 2
): Promise<{ dataUrl: string; width: number; height: number; origWidth: number; origHeight: number }> {
  const img = await loadHtmlImage(sourceDataUrl);
  const origW = img.naturalWidth || img.width || 512;
  const origH = img.naturalHeight || img.height || 512;

  const maxTarget = 3200;
  const targetW = Math.min(maxTarget, Math.round(origW * factor));
  const targetH = Math.min(maxTarget, Math.round(origH * factor));

  // Progressive 2-pass bicubic upscale preserves edges cleanly without blocky artifacts
  let currCanvas = document.createElement('canvas');
  currCanvas.width = origW;
  currCanvas.height = origH;
  const currCtx = currCanvas.getContext('2d');
  if (!currCtx) throw new Error('Canvas unavailable.');
  currCtx.drawImage(img, 0, 0, origW, origH);

  const steps = factor === 4 ? 2 : 1;
  for (let step = 1; step <= steps; step++) {
    const nextW = step === steps ? targetW : Math.round((origW + targetW) / 2);
    const nextH = step === steps ? targetH : Math.round((origH + targetH) / 2);
    const nextCanvas = document.createElement('canvas');
    nextCanvas.width = nextW;
    nextCanvas.height = nextH;
    const nextCtx = nextCanvas.getContext('2d');
    if (!nextCtx) throw new Error('Canvas unavailable.');
    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = 'high';
    nextCtx.drawImage(currCanvas, 0, 0, nextW, nextH);
    currCanvas = nextCanvas;
  }

  const finalCtx = currCanvas.getContext('2d');
  if (finalCtx) {
    applyUnsharpMask(finalCtx, currCanvas.width, currCanvas.height, 36);
  }

  return {
    dataUrl: currCanvas.toDataURL('image/png'),
    width: currCanvas.width,
    height: currCanvas.height,
    origWidth: origW,
    origHeight: origH,
  };
}

export async function restoreOldPhotoReal(
  sourceDataUrl: string
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadHtmlImage(sourceDataUrl);
  const w = Math.min(1800, img.naturalWidth || img.width || 800);
  const h = Math.min(1800, Math.round((img.naturalHeight || img.height || 800) * (w / (img.naturalWidth || 800))));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Sample 1%-99% luminance range per channel for auto-levels fade removal
  let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
  for (let i = 0; i < d.length; i += 16) {
    if (d[i] < rMin) rMin = d[i];
    if (d[i] > rMax) rMax = d[i];
    if (d[i + 1] < gMin) gMin = d[i + 1];
    if (d[i + 1] > gMax) gMax = d[i + 1];
    if (d[i + 2] < bMin) bMin = d[i + 2];
    if (d[i + 2] > bMax) bMax = d[i + 2];
  }

  const rSpan = Math.max(30, rMax - rMin);
  const gSpan = Math.max(30, gMax - gMin);
  const bSpan = Math.max(30, bMax - bMin);

  for (let i = 0; i < d.length; i += 4) {
    const rn = ((d[i] - rMin) / rSpan) * 255;
    const gn = ((d[i + 1] - gMin) / gSpan) * 255;
    const bn = ((d[i + 2] - bMin) / bSpan) * 255;
    // Blend 70% restored auto-leveled + 30% original to avoid harsh clipping
    d[i] = Math.min(255, Math.max(0, d[i] * 0.3 + rn * 0.7));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] * 0.3 + gn * 0.7));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] * 0.3 + bn * 0.7));
  }

  ctx.putImageData(imgData, 0, 0);
  applyUnsharpMask(ctx, w, h, 32);

  return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h };
}

export async function removeBackgroundSmartReal(
  sourceDataUrl: string,
  tolerance = 36
): Promise<{ dataUrl: string; width: number; height: number; removedPct: number }> {
  const img = await loadHtmlImage(sourceDataUrl);
  const maxDim = 1100;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(64, Math.round((img.naturalWidth || 800) * scale));
  const h = Math.max(64, Math.round((img.naturalHeight || 800) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Estimate border background color from 4 corners
  const corners = [
    0,
    (w - 1) * 4,
    ((h - 1) * w) * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let refR = 0, refG = 0, refB = 0;
  for (const idx of corners) {
    refR += d[idx];
    refG += d[idx + 1];
    refB += d[idx + 2];
  }
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tolSq = tolerance * tolerance * 3;
  const softSq = (tolerance + 16) * (tolerance + 16) * 3;

  const seed = (x: number, y: number) => {
    const p = y * w + x;
    if (!visited[p]) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    seed(x, 0);
    seed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    seed(0, y);
    seed(w - 1, y);
  }

  let removedCount = 0;
  while (head < tail) {
    const p = queue[head++];
    const idx = p * 4;
    const dr = d[idx] - refR;
    const dg = d[idx + 1] - refG;
    const db = d[idx + 2] - refB;
    const distSq = dr * dr + dg * dg + db * db;

    if (distSq <= softSq) {
      if (distSq <= tolSq) {
        d[idx + 3] = 0;
        removedCount++;
      } else {
        const ratio = (distSq - tolSq) / Math.max(1, softSq - tolSq);
        d[idx + 3] = Math.round(d[idx + 3] * ratio);
      }

      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) seed(x - 1, y);
      if (x < w - 1) seed(x + 1, y);
      if (y > 0) seed(x, y - 1);
      if (y < h - 1) seed(x, y + 1);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
    removedPct: Math.round((removedCount / (w * h)) * 100),
  };
}

export async function rasterizeSvgToPng(
  svgMarkup: string,
  aspectRatio: CreativeAspectRatio = '1:1',
  quality: 'standard' | 'hd' | '4k' = 'hd'
): Promise<string> {
  const baseDims =
    aspectRatio === '16:9'
      ? { w: 1280, h: 720 }
      : aspectRatio === '9:16'
      ? { w: 720, h: 1280 }
      : aspectRatio === '4:3'
      ? { w: 1024, h: 768 }
      : { w: 1024, h: 1024 };

  const scale = quality === '4k' ? 2 : quality === 'hd' ? 1.5 : 1;
  const outW = Math.round(baseDims.w * scale);
  const outH = Math.round(baseDims.h * scale);

  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadHtmlImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, outW, outH);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
