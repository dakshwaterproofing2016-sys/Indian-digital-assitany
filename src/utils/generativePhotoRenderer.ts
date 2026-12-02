import { GenerativeSceneSpec } from '../types/aether';

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function safeHex(hex: string | undefined, fallback: string): string {
  return hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = safeHex(hex, '#38BDF8').slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function inferSceneSpecFromPrompt(prompt: string, accent = '#38BDF8'): GenerativeSceneSpec {
  const p = prompt.toLowerCase();
  const biome: GenerativeSceneSpec['biome'] =
    /\b(space|mars|moon|galaxy|planet|astronaut|rocket|cosmos|nebula|taare|chand)\b/.test(p)
      ? 'space'
      : /\b(taj|palace|jaipur|fort|temple|mandir|heritage|mahal|hawa)\b/.test(p)
      ? 'heritage'
      : /\b(mumbai|delhi|city|cyber|skyline|metro|street|building|tokyo|night city)\b/.test(p)
      ? 'cityscape'
      : /\b(ocean|sea|beach|island|ship|boat|samundar|wave|lake)\b/.test(p)
      ? 'ocean'
      : /\b(forest|jungle|tree|waterfall|green|garden|nature|rain)\b/.test(p)
      ? 'forest'
      : /\b(desert|sand|dune|rajasthan|camel|thar)\b/.test(p)
      ? 'desert'
      : /\b(mountain|himalaya|pahad|snow|peak|everest|ladakh|hill)\b/.test(p)
      ? 'mountain'
      : 'studio';

  const timeOfDay: GenerativeSceneSpec['timeOfDay'] =
    /\b(neon|cyber|night|raat|midnight|diwali|lantern|galaxy|space)\b/.test(p)
      ? 'neon_night'
      : /\b(sunrise|dawn|subah|morning)\b/.test(p)
      ? 'sunrise'
      : /\b(sunset|shaam|golden|dusk|evening)\b/.test(p)
      ? 'golden_hour'
      : /\b(twilight|purple|dream)\b/.test(p)
      ? 'twilight'
      : 'daylight';

  const atmosphere: GenerativeSceneSpec['atmosphere'] =
    /\b(rain|baarish|monsoon|storm)\b/.test(p)
      ? 'rain'
      : /\b(snow|barf|winter)\b/.test(p)
      ? 'snow'
      : /\b(diwali|diya|fire|lantern|lamp|spark)\b/.test(p)
      ? 'embers'
      : /\b(star|space|galaxy|night|cosmos)\b/.test(p)
      ? 'stars'
      : /\b(mist|fog|cloud|waterfall|morning)\b/.test(p)
      ? 'mist'
      : 'bokeh';

  const heroSubject: GenerativeSceneSpec['heroSubject'] =
    /\b(astronaut|spaceman|rocket)\b/.test(p)
      ? 'astronaut'
      : /\b(taj|palace|fort|temple|monument|mahal)\b/.test(p)
      ? 'monument'
      : /\b(diya|diwali|lantern|lamp)\b/.test(p)
      ? 'lanterns'
      : /\b(waterfall|jharna)\b/.test(p)
      ? 'waterfall'
      : /\b(car|bike|rickshaw|train|vehicle|ship)\b/.test(p)
      ? 'vehicle'
      : biome === 'cityscape'
      ? 'skyline'
      : biome === 'mountain'
      ? 'peak'
      : 'abstract';

  const palettes: Record<GenerativeSceneSpec['timeOfDay'], { pri: string; sec: string; acc: string }> = {
    sunrise: { pri: '#0F172A', sec: '#EA580C', acc: '#FDE047' },
    golden_hour: { pri: '#1E1B4B', sec: '#D97706', acc: '#FBBF24' },
    daylight: { pri: '#0C4A6E', sec: '#0284C7', acc: '#38BDF8' },
    twilight: { pri: '#090D24', sec: '#6D28D9', acc: '#F472B6' },
    neon_night: { pri: '#030712', sec: '#1E1B4B', acc: safeHex(accent, '#22D3EE') },
  };
  const pal = palettes[timeOfDay];

  return {
    biome,
    timeOfDay,
    atmosphere,
    primaryColor: pal.pri,
    secondaryColor: pal.sec,
    accentColor: safeHex(accent, pal.acc),
    heroSubject,
    waterReflection: biome === 'heritage' || biome === 'ocean' || biome === 'cityscape' || /\b(lake|river|reflection|water|pani)\b/.test(p),
  };
}

/**
 * Renders a rich, multi-layered atmospheric digital artwork directly onto an HTML5 Canvas
 * using layered atmospheric scattering, volumetric light shafts, architectural/nature geometry,
 * water reflections, particles, and film grain.
 */
export function renderSceneArtworkToCanvas(
  canvas: HTMLCanvasElement,
  spec: GenerativeSceneSpec,
  seedKey = 'india-studio'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width || 1024;
  const H = canvas.height || 1024;
  const rand = seededRand(hashStr(seedKey));

  const c1 = safeHex(spec.primaryColor, '#050816');
  const c2 = safeHex(spec.secondaryColor, '#1E293B');
  const acc = safeHex(spec.accentColor, '#38BDF8');

  const horizonY = spec.waterReflection ? H * 0.68 : H * 0.74;

  // 1. Multi-stop Atmospheric Sky Dome
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, c1);
  skyGrad.addColorStop(0.55, c2);
  skyGrad.addColorStop(1, hexToRgba(acc, spec.timeOfDay === 'neon_night' ? 0.42 : 0.72));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, horizonY + 4);

  // 2. Celestial Body / Volumetric Solar Bloom / Nebula
  const sunX = W * (0.28 + rand() * 0.44);
  const sunY =
    spec.biome === 'space'
      ? H * 0.34
      : spec.timeOfDay === 'golden_hour' || spec.timeOfDay === 'sunrise'
      ? horizonY - H * 0.11
      : H * 0.24;

  if (spec.biome === 'space') {
    // Deep nebula clouds
    for (let n = 0; n < 4; n++) {
      const nx = W * (0.2 + rand() * 0.6);
      const ny = H * (0.18 + rand() * 0.45);
      const nr = Math.max(W, H) * (0.28 + rand() * 0.2);
      const neb = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
      neb.addColorStop(0, hexToRgba(n % 2 === 0 ? acc : c2, 0.44));
      neb.addColorStop(0.5, hexToRgba(c2, 0.18));
      neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // Soft outer solar/moon glow
  const haloR = Math.min(W, H) * 0.46;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, haloR);
  halo.addColorStop(0, 'rgba(255, 252, 240, 0.92)');
  halo.addColorStop(0.18, hexToRgba(acc, 0.62));
  halo.addColorStop(0.55, hexToRgba(c2, 0.24));
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // Crisp glowing disc / ringed planet for space
  if (spec.biome === 'space') {
    const pr = Math.min(W, H) * 0.17;
    const planetGrad = ctx.createRadialGradient(sunX - pr * 0.35, sunY - pr * 0.35, pr * 0.1, sunX, sunY, pr);
    planetGrad.addColorStop(0, '#FFFFFF');
    planetGrad.addColorStop(0.28, acc);
    planetGrad.addColorStop(0.78, c2);
    planetGrad.addColorStop(1, '#020617');
    ctx.save();
    ctx.fillStyle = planetGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, pr, 0, Math.PI * 2);
    ctx.fill();

    // Tilted planetary ring
    ctx.strokeStyle = hexToRgba(acc, 0.68);
    ctx.lineWidth = Math.max(4, pr * 0.09);
    ctx.beginPath();
    ctx.ellipse(sunX, sunY, pr * 1.85, pr * 0.36, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    const discR = Math.min(W, H) * (spec.timeOfDay === 'neon_night' ? 0.065 : 0.085);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 232, 0.94)';
    ctx.shadowColor = acc;
    ctx.shadowBlur = 32;
    ctx.beginPath();
    ctx.arc(sunX, sunY, discR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Stars when twilight, neon_night, or space
  if (spec.timeOfDay === 'neon_night' || spec.timeOfDay === 'twilight' || spec.biome === 'space' || spec.atmosphere === 'stars') {
    const starCount = spec.biome === 'space' ? 220 : 110;
    ctx.save();
    for (let i = 0; i < starCount; i++) {
      const sx = rand() * W;
      const sy = rand() * horizonY * 0.92;
      const sr = 0.6 + rand() * 1.9;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.35 + rand() * 0.65).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Layered Atmospheric Clouds / Volumetric Light Shafts
  if (spec.biome !== 'space') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let ray = 0; ray < 4; ray++) {
      const rx = sunX + (ray - 1.5) * W * 0.14;
      const rayGrad = ctx.createLinearGradient(sunX, sunY, rx, horizonY);
      rayGrad.addColorStop(0, hexToRgba(acc, 0.14));
      rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(sunX - 18, sunY);
      ctx.lineTo(sunX + 18, sunY);
      ctx.lineTo(rx + W * 0.16, horizonY);
      ctx.lineTo(rx - W * 0.16, horizonY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 5. Layered Depth Silhouettes (Mountain / Heritage / Cityscape / Forest / Desert)
  const drawMountainLayer = (baseY: number, amp: number, fill: string, snowCap = false) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 12);
    const segs = 16;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= segs; i++) {
      const px = (i / segs) * W;
      const ridge =
        Math.sin(i * 0.9 + amp) * amp * 0.55 +
        Math.cos(i * 2.1 + seedKey.length) * amp * 0.3 +
        (rand() - 0.5) * amp * 0.25;
      const py = baseY - Math.abs(ridge);
      pts.push({ x: px, y: py });
      ctx.lineTo(px, py);
    }
    ctx.lineTo(W, horizonY + 12);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    if (snowCap) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }
    ctx.restore();
  };

  if (spec.biome === 'mountain' || spec.biome === 'forest' || spec.biome === 'desert') {
    drawMountainLayer(horizonY - H * 0.15, H * 0.2, hexToRgba(c2, 0.58), false);
    drawMountainLayer(horizonY - H * 0.08, H * 0.14, hexToRgba(c1, 0.84), spec.biome === 'mountain');
    drawMountainLayer(horizonY, H * 0.07, '#060A15', false);
  } else if (spec.biome === 'cityscape' || spec.heroSubject === 'skyline') {
    // Multi-depth urban skyline with glowing lit windows
    const layers = [
      { color: hexToRgba(c2, 0.62), maxH: H * 0.34, count: 18, lights: false },
      { color: '#080D1B', maxH: H * 0.26, count: 14, lights: true },
    ];
    layers.forEach((layer) => {
      const bw = W / layer.count;
      for (let i = 0; i < layer.count; i++) {
        const bh = H * 0.08 + rand() * layer.maxH;
        const bx = i * bw - 2;
        const by = horizonY - bh;
        ctx.fillStyle = layer.color;
        ctx.fillRect(bx, by, bw + 3, bh + 4);

        // Spire on select tall towers
        if (bh > layer.maxH * 0.72) {
          ctx.fillRect(bx + bw * 0.48, by - H * 0.04, 3, H * 0.04);
        }

        if (layer.lights) {
          const cols = 3;
          const rows = Math.max(2, Math.floor(bh / 18));
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (rand() > 0.45) {
                ctx.fillStyle = rand() > 0.25 ? hexToRgba(acc, 0.65) : 'rgba(253, 224, 71, 0.78)';
                ctx.fillRect(bx + 6 + c * (bw / 3.6), by + 8 + r * 14, 4, 6);
              }
            }
          }
        }
      }
    });
  } else if (spec.biome === 'heritage' || spec.heroSubject === 'monument') {
    // Classic grand domed monument silhouette + minarets
    drawMountainLayer(horizonY - H * 0.02, H * 0.06, hexToRgba(c2, 0.45), false);
    ctx.save();
    const cx = W * 0.5;
    const baseW = W * 0.42;
    const plinthY = horizonY;
    const mainH = H * 0.18;
    const grad = ctx.createLinearGradient(cx - baseW / 2, plinthY - mainH, cx + baseW / 2, plinthY);
    grad.addColorStop(0, '#E2E8F0');
    grad.addColorStop(0.55, '#94A3B8');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;

    // Plinth & Central facade
    ctx.fillRect(cx - baseW * 0.62, plinthY - H * 0.03, baseW * 1.24, H * 0.032);
    ctx.fillRect(cx - baseW * 0.42, plinthY - mainH, baseW * 0.84, mainH);

    // Central Onion Dome
    ctx.beginPath();
    ctx.arc(cx, plinthY - mainH - H * 0.035, baseW * 0.21, Math.PI, 0);
    ctx.lineTo(cx + baseW * 0.21, plinthY - mainH);
    ctx.lineTo(cx - baseW * 0.21, plinthY - mainH);
    ctx.closePath();
    ctx.fill();
    // Finial spire
    ctx.fillRect(cx - 2, plinthY - mainH - baseW * 0.25 - H * 0.035, 4, H * 0.055);

    // Central archway glow
    ctx.fillStyle = hexToRgba(acc, 0.52);
    ctx.beginPath();
    ctx.arc(cx, plinthY - mainH * 0.45, baseW * 0.11, Math.PI, 0);
    ctx.lineTo(cx + baseW * 0.11, plinthY);
    ctx.lineTo(cx - baseW * 0.11, plinthY);
    ctx.closePath();
    ctx.fill();

    // 4 Flanking minarets
    [-0.56, -0.45, 0.45, 0.56].forEach((offset) => {
      const mx = cx + baseW * offset;
      const mh = Math.abs(offset) > 0.5 ? mainH * 1.08 : mainH * 0.72;
      ctx.fillStyle = '#475569';
      ctx.fillRect(mx - 6, plinthY - mh, 12, mh);
      ctx.beginPath();
      ctx.arc(mx, plinthY - mh, 8, Math.PI, 0);
      ctx.fill();
    });
    ctx.restore();
  }

  // Astronaut silhouette when requested
  if (spec.heroSubject === 'astronaut') {
    ctx.save();
    const ax = W * 0.52;
    const ay = H * 0.54;
    const scale = Math.min(W, H) * 0.0022;
    ctx.translate(ax, ay);
    ctx.scale(scale, scale);
    ctx.rotate(-0.18);
    // Tether glow
    ctx.strokeStyle = hexToRgba(acc, 0.7);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-25, 10);
    ctx.bezierCurveTo(-110, 60, -140, 140, -200, 180);
    ctx.stroke();
    // Backpack & suit
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.roundRect(-24, -18, 48, 62, 14);
    ctx.fill();
    // Helmet & golden visor
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(0, -34, 24, 0, Math.PI * 2);
    ctx.fill();
    const visor = ctx.createLinearGradient(-14, -46, 16, -24);
    visor.addColorStop(0, '#FBBF24');
    visor.addColorStop(1, '#0F172A');
    ctx.fillStyle = visor;
    ctx.beginPath();
    ctx.ellipse(3, -34, 16, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. Reflective Water / Foreground Ground
  if (spec.waterReflection) {
    const waterGrad = ctx.createLinearGradient(0, horizonY, 0, H);
    waterGrad.addColorStop(0, hexToRgba(acc, 0.34));
    waterGrad.addColorStop(0.35, c2);
    waterGrad.addColorStop(1, '#020617');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, horizonY, W, H - horizonY);

    // Specular solar shimmer path on water ripples
    ctx.save();
    for (let y = horizonY + 4; y < H; y += 6) {
      const ratio = (y - horizonY) / (H - horizonY);
      const rw = (W * 0.08 + ratio * W * 0.24) * (0.65 + rand() * 0.65);
      ctx.fillStyle = hexToRgba(acc, Math.max(0.04, 0.36 - ratio * 0.28));
      ctx.fillRect(sunX - rw / 2 + (rand() - 0.5) * 16, y, rw, 2.2);
    }
    ctx.restore();
  } else {
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, H);
    groundGrad.addColorStop(0, '#090F1E');
    groundGrad.addColorStop(1, '#020617');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, W, H - horizonY);
  }

  // 7. Lanterns / Diyas / Atmospheric Particles
  if (spec.heroSubject === 'lanterns' || spec.atmosphere === 'embers') {
    const count = spec.heroSubject === 'lanterns' ? 28 : 42;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const lx = rand() * W;
      const ly = H * 0.18 + rand() * H * 0.68;
      const lr = spec.heroSubject === 'lanterns' ? 5 + rand() * 14 : 2 + rand() * 4;
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr * 2.6);
      lg.addColorStop(0, '#FFFBEB');
      lg.addColorStop(0.35, hexToRgba(acc, 0.78));
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, lr * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (spec.atmosphere === 'rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 120; i++) {
      const rx = rand() * W;
      const ry = rand() * H;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 26);
      ctx.stroke();
    }
    ctx.restore();
  } else if (spec.atmosphere === 'bokeh' || spec.atmosphere === 'mist') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 16; i++) {
      const bx = rand() * W;
      const by = rand() * H;
      const br = 18 + rand() * 52;
      const bg = ctx.createRadialGradient(bx, by, 2, bx, by, br);
      bg.addColorStop(0, hexToRgba(acc, 0.16));
      bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
