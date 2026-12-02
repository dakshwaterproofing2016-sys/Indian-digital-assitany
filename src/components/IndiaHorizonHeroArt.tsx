import React, { useEffect, useRef } from 'react';

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  let value = 0;
  let amp = 0.52;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    value += amp * noise2(x * freq, y * freq);
    freq *= 2.05;
    amp *= 0.48;
  }
  return value;
}

export const IndiaHorizonHeroArt: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderArt = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(360, Math.round(rect.width || window.innerWidth || 430));
      const cssH = Math.max(220, Math.round(rect.height || 260));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const cx = cssW / 2;
      // Wide responsive Earth curvature that gracefully spans phone, tablet & full-screen laptop
      const earthRadius = Math.max(360, cssW * 0.72);
      const horizonTopY = cssH * 0.25; // Top arc crests ~25% down behind INDIA logo/crest
      const earthCenterY = horizonTopY + earthRadius;

      // 1. Deep-Space Starfield Across Full Width
      const starCount = Math.min(140, Math.max(55, Math.round(cssW * 0.11)));
      for (let i = 0; i < starCount; i++) {
        const sx = hash2(i, 1.7) * cssW;
        const sy = hash2(i, 5.3) * (cssH * 0.65);
        const sr = 0.65 + hash2(i, 8.9) * 1.3;
        const sa = 0.32 + hash2(i, 3.1) * 0.62;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${sa.toFixed(2)})`;
        ctx.fill();
      }

      const drawSparkle = (x: number, y: number, r: number, alpha: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.shadowColor = '#7DD3FC';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.quadraticCurveTo(0, 0, 0, r);
        ctx.quadraticCurveTo(0, 0, -r, 0);
        ctx.quadraticCurveTo(0, 0, 0, -r);
        ctx.fill();
        ctx.restore();
      };
      drawSparkle(cx - Math.min(160, cssW * 0.34), cssH * 0.22, 6.2, 0.94);
      drawSparkle(cx + Math.min(165, cssW * 0.35), cssH * 0.20, 6.2, 0.94);
      drawSparkle(cx - Math.min(105, cssW * 0.22), cssH * 0.12, 4.0, 0.78);
      drawSparkle(cx + Math.min(115, cssW * 0.24), cssH * 0.13, 4.2, 0.8);
      if (cssW > 640) {
        drawSparkle(cssW * 0.12, cssH * 0.32, 4.8, 0.78);
        drawSparkle(cssW * 0.88, cssH * 0.30, 4.8, 0.78);
      }

      // 2. Radiant Atmospheric Cobalt/Cyan Corona Behind Earth Limb
      const outerHalo = ctx.createRadialGradient(
        cx,
        earthCenterY,
        earthRadius - 8,
        cx,
        earthCenterY,
        earthRadius + 92
      );
      outerHalo.addColorStop(0.0, 'rgba(236, 254, 255, 0.95)');
      outerHalo.addColorStop(0.16, 'rgba(56, 189, 248, 0.68)');
      outerHalo.addColorStop(0.42, 'rgba(37, 99, 235, 0.34)');
      outerHalo.addColorStop(0.76, 'rgba(15, 23, 42, 0.08)');
      outerHalo.addColorStop(1.0, 'rgba(2, 7, 24, 0)');
      ctx.beginPath();
      ctx.arc(cx, earthCenterY, earthRadius + 92, Math.PI * 1.02, Math.PI * 1.98);
      ctx.fillStyle = outerHalo;
      ctx.fill();

      // 3. Procedural Pixel-Shaded Curved Earth Surface (Oceans, Continents, Swirling Clouds, Rim Glow)
      const texScale = 0.5;
      const texW = Math.max(220, Math.round(cssW * texScale));
      const texH = Math.max(130, Math.round(cssH * texScale));
      const texCanvas = document.createElement('canvas');
      texCanvas.width = texW;
      texCanvas.height = texH;
      const tCtx = texCanvas.getContext('2d');

      if (tCtx) {
        const img = tCtx.createImageData(texW, texH);
        const data = img.data;
        const tCx = texW / 2;
        const tR = earthRadius * texScale;
        const tCy = earthCenterY * texScale;
        const crownY = horizonTopY * texScale;

        for (let py = 0; py < texH; py++) {
          for (let px = 0; px < texW; px++) {
            const dx = px - tCx;
            const dy = py - tCy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > tR) continue;

            const nx = dx / tR;
            const ny = dy / tR;
            const nz = Math.sqrt(Math.max(0.001, 1 - nx * nx - ny * ny));

            const lon = Math.atan2(nx, nz) * 2.5;
            const lat = Math.asin(Math.max(-1, Math.min(1, ny))) * 2.5;

            const landNoise = fbm2(lon * 1.7 + 2.2, lat * 1.9 + 1.0);
            const cloudNoise = fbm2(lon * 2.7 - 1.1 + Math.sin(lat * 2) * 0.4, lat * 3.1 + 3.2);

            const crownGlow =
              Math.exp(-((px - tCx) * (px - tCx)) / (Math.max(70, texW * 0.28) ** 2)) *
              Math.exp(-((py - crownY) * (py - crownY)) / (Math.max(48, texH * 0.42) ** 2));
            const limbRatio = dist / tR;
            const rim = Math.pow(Math.max(0, limbRatio), 5.2);

            // Deep midnight cobalt & luminous sapphire ocean
            let r = 4 + crownGlow * 28;
            let g = 24 + crownGlow * 105;
            let b = 88 + crownGlow * 138;

            if (landNoise > 0.51) {
              const landMask = Math.min(1, (landNoise - 0.51) * 4.2);
              r += landMask * (10 + crownGlow * 22);
              g += landMask * (48 + crownGlow * 62);
              b += landMask * (94 + crownGlow * 42);
            }

            if (cloudNoise > 0.48) {
              const cloudMask =
                Math.pow(Math.min(1, (cloudNoise - 0.48) * 3.0), 1.45) * (0.42 + crownGlow * 0.48);
              r += cloudMask * 165;
              g += cloudMask * 212;
              b += cloudMask * 246;
            }

            // Sharp electric cyan-white Fresnel limb
            r += rim * 155;
            g += rim * 215;
            b += rim * 255;

            const lowerFade = py > texH * 0.56 ? Math.max(0, 1 - (py - texH * 0.56) / (texH * 0.44)) : 1;
            const idx = (py * texW + px) * 4;
            data[idx] = Math.min(255, Math.round(r));
            data[idx + 1] = Math.min(255, Math.round(g));
            data[idx + 2] = Math.min(255, Math.round(b));
            data[idx + 3] = Math.round(255 * lowerFade);
          }
        }
        tCtx.putImageData(img, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(texCanvas, 0, 0, cssW, cssH);
        ctx.restore();
      }

      // 4. Illuminated Digital City/Data Lights on Earth Hemisphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, earthCenterY, earthRadius, 0, Math.PI * 2);
      ctx.clip();

      for (let i = 0; i < 28; i++) {
        const angleSpread = (hash2(i, 7.1) - 0.5) * 1.15;
        const radialOffset = 0.84 + hash2(i, 3.8) * 0.13;
        const lx = cx + Math.sin(angleSpread) * earthRadius * radialOffset;
        const ly = earthCenterY - Math.cos(angleSpread) * earthRadius * radialOffset;
        if (ly < cssH * 0.86) {
          ctx.beginPath();
          ctx.arc(lx, ly, 1.3 + hash2(i, 6.2) * 0.8, 0, Math.PI * 2);
          ctx.fillStyle = i % 3 === 0 ? 'rgba(253, 224, 71, 0.72)' : 'rgba(224, 242, 254, 0.78)';
          ctx.fill();
        }
      }
      ctx.restore();

      // 5. Crisp Luminous Cyan-White Horizon Rim Arc
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, earthCenterY, earthRadius, Math.PI * 1.12, Math.PI * 1.88);
      ctx.strokeStyle = 'rgba(236, 254, 255, 0.98)';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 22;
      ctx.stroke();
      ctx.restore();
    };

    renderArt();
    const ro = new ResizeObserver(() => renderArt());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative w-full h-[230px] sm:h-[258px] lg:h-[275px] overflow-hidden select-none flex items-start justify-center"
    >
      {/* Full-Bleed Responsive Earth Horizon Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
      />

      {/* Luminous Holographic India Map Straddling the Earth Horizon Crest */}
      <svg
        viewBox="0 0 420 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 h-full w-auto max-w-full block"
      >
        <defs>
          <radialGradient id="indiaCrownBloom" cx="50%" cy="35%" r="30%">
            <stop offset="0%" stopColor="#CFFAFE" stopOpacity="0.92" />
            <stop offset="48%" stopColor="#22D3EE" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="indiaMapElectric" x1="210" y1="12" x2="210" y2="150" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F0FDFA" stopOpacity="1" />
            <stop offset="28%" stopColor="#67E8F9" stopOpacity="0.98" />
            <stop offset="70%" stopColor="#06B6D4" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.92" />
          </linearGradient>

          <filter id="indiaNeonMapGlow" x="-45%" y="-45%" width="190%" height="190%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <ellipse cx="210" cy="82" rx="98" ry="62" fill="url(#indiaCrownBloom)" />

        {/* Large Luminous India Silhouette Centered Over Earth Crown */}
        <g filter="url(#indiaNeonMapGlow)">
          <path
            d="M 199 14
               L 210 10 L 222 14 L 227 22 L 223 30 L 233 36
               L 230 45 L 242 52 L 256 59 L 269 52
               L 280 56 L 285 63 L 276 71 L 270 71 L 267 81
               L 260 82 L 253 73 L 245 83 L 238 95
               L 229 112 L 221 132 L 211 150 L 202 139
               L 196 121 L 189 103 L 178 91 L 164 84
               L 154 76 L 162 69 L 153 63 L 162 54
               L 176 49 L 184 38 L 190 26 Z"
            fill="url(#indiaMapElectric)"
            stroke="#ECFEFF"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </g>

        {/* Illuminated Network Hubs & Data Mesh Across India */}
        <g stroke="#ECFEFF" strokeWidth="0.9" strokeOpacity="0.85">
          <path d="M 208 41 L 189 63 L 210 92 L 234 70 Z" />
          <path d="M 189 63 L 169 74 L 204 114 L 211 143" />
          <path d="M 208 41 L 234 70 L 269 63" />
          <path d="M 210 92 L 222 114 L 204 114" />
          <path d="M 200 25 L 208 41 L 227 48" />
        </g>
        <g>
          <circle cx="208" cy="41" r="2.9" fill="#FFFFFF" />
          <circle cx="189" cy="63" r="2.5" fill="#CFFAFE" />
          <circle cx="169" cy="74" r="2.6" fill="#67E8F9" />
          <circle cx="234" cy="70" r="2.7" fill="#FFFFFF" />
          <circle cx="269" cy="63" r="2.3" fill="#A5F3FC" />
          <circle cx="210" cy="92" r="2.8" fill="#FFFFFF" />
          <circle cx="204" cy="114" r="2.4" fill="#A5F3FC" />
          <circle cx="222" cy="114" r="2.3" fill="#67E8F9" />
          <circle cx="211" cy="143" r="2.7" fill="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
};
