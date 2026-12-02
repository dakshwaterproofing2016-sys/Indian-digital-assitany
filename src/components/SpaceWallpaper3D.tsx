import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SpaceTheme } from '../types/aether';

interface SpaceWallpaper3DProps {
  enabled: boolean;
  theme: 'light' | 'dark';
  speed: 'calm' | 'warp';
  spaceTheme?: SpaceTheme;
  voiceLevel?: number;
}

interface AsteroidState {
  radius: number;
  angle: number;
  speed: number;
  yOffset: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotX: number;
  rotY: number;
  spinX: number;
  spinY: number;
}

interface LanternState {
  x: number;
  y: number;
  z: number;
  riseSpeed: number;
  swayAmp: number;
  phase: number;
  scale: number;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPlanetBandsTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.0, '#0c1b47');
    grad.addColorStop(0.14, '#1b3e82');
    grad.addColorStop(0.28, '#2869a8');
    grad.addColorStop(0.38, '#53a6d8');
    grad.addColorStop(0.46, '#2e5597');
    grad.addColorStop(0.54, '#e3a65b');
    grad.addColorStop(0.62, '#4177b8');
    grad.addColorStop(0.75, '#1d3b78');
    grad.addColorStop(0.88, '#2b4d96');
    grad.addColorStop(1.0, '#091538');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * canvas.height;
      const bandH = 3 + ((i * 7) % 10);
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(125, 211, 252, 0.16)'
          : i % 3 === 1
          ? 'rgba(251, 191, 36, 0.12)'
          : 'rgba(15, 23, 42, 0.2)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= canvas.width; x += 24) {
        const wave = Math.sin((x / canvas.width) * Math.PI * 4 + i * 0.9) * 3.5;
        ctx.lineTo(x, y + wave);
      }
      ctx.lineTo(canvas.width, y + bandH);
      ctx.lineTo(0, y + bandH);
      ctx.closePath();
      ctx.fill();
    }

    const storm = ctx.createRadialGradient(310, 140, 2, 310, 140, 26);
    storm.addColorStop(0, 'rgba(255, 237, 213, 0.72)');
    storm.addColorStop(0.45, 'rgba(245, 158, 11, 0.38)');
    storm.addColorStop(1, 'rgba(30, 58, 138, 0)');
    ctx.fillStyle = storm;
    ctx.beginPath();
    ctx.ellipse(310, 140, 28, 15, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createPlanetaryRingTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let x = 0; x < canvas.width; x++) {
      const t = x / canvas.width;
      const outerFade = Math.sin(Math.pow(t, 0.85) * Math.PI);
      const division1 = Math.abs(t - 0.58) < 0.035 ? 0.14 : 1.0;
      const division2 = Math.abs(t - 0.28) < 0.018 ? 0.28 : 1.0;
      const ripple = 0.72 + 0.28 * Math.sin(t * 140) * Math.cos(t * 47);
      const alpha = Math.max(0, Math.min(1, outerFade * division1 * division2 * ripple * 0.88));

      const r = Math.round(135 + 85 * Math.sin(t * 9.0 + 0.5));
      const g = Math.round(175 + 55 * Math.cos(t * 5.0));
      const b = Math.round(230 + 25 * Math.sin(t * 4.0));
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      ctx.fillRect(x, 0, 1, canvas.height);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createMoonSurfaceTexture(maxAniso: number, baseHex: string, craterHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 48; i++) {
      const cx = ((i * 73) % 236) + 10;
      const cy = ((i * 41) % 108) + 10;
      const r = 3 + (i % 10);
      ctx.fillStyle = craterHex;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSolarPanelTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f2759';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2;
    for (let x = 0; x <= canvas.width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export const SpaceWallpaper3D: React.FC<SpaceWallpaper3DProps> = ({
  enabled,
  theme,
  speed,
  spaceTheme = 'cosmic_space',
  voiceLevel = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const liveConfigRef = useRef({ enabled, theme, speed, spaceTheme, voiceLevel });

  useEffect(() => {
    liveConfigRef.current = { enabled, theme, speed, spaceTheme, voiceLevel };
  }, [enabled, theme, speed, spaceTheme, voiceLevel]);

  useEffect(() => {
    if (!enabled) return;
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let disposed = false;

    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const disposables: {
      geometries: THREE.BufferGeometry[];
      materials: THREE.Material[];
      textures: THREE.Texture[];
    } = {
      geometries: [],
      materials: [],
      textures: [],
    };

    try {
      const isSoftwareGl = detectSoftwareWebGL();
      const hwCores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
      const isCompactOrLowPower = window.innerWidth < 1024 || hwCores <= 4 || isSoftwareGl;
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const targetPixelRatio = isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, isCompactOrLowPower ? 1.25 : 1.5);

      renderer = new THREE.WebGLRenderer({
        antialias: !isCompactOrLowPower,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(targetPixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);

      const canvas = renderer.domElement;
      canvas.setAttribute('data-testid', 'space-wallpaper-canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(canvas);

      const maxAniso = isCompactOrLowPower ? 2 : Math.min(4, renderer.capabilities.getMaxAnisotropy() || 1);

      const scene = new THREE.Scene();
      const darkBgColor = new THREE.Color(0x030612);
      const lightBgColor = new THREE.Color(0xeef3fb);
      const diwaliBgColor = new THREE.Color(0x0c0617);
      const monsoonBgColor = new THREE.Color(0x040b1c);
      scene.background = (liveConfigRef.current.theme === 'light' ? lightBgColor : darkBgColor).clone();
      scene.fog = new THREE.FogExp2(liveConfigRef.current.theme === 'light' ? 0xeef3fb : 0x030612, 0.0068);

      if (!isCompactOrLowPower) {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTexture;
        disposables.textures.push(envTexture);
        pmremGenerator.dispose();
      }

      const camera = new THREE.PerspectiveCamera(
        56,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.1,
        360
      );
      camera.position.set(0, 0.8, 18);

      const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.78);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xffe4b5, 2.5);
      sunLight.position.set(-28, 16, 18);
      scene.add(sunLight);

      const rimLight = new THREE.PointLight(0x818cf8, 34, 90, 1.4);
      rimLight.position.set(22, -10, -16);
      scene.add(rimLight);

      // 1. Swirling Galactic Nebula SkyDome (lightweight geometry + 2-octave FBM)
      const nebulaGeo = new THREE.SphereGeometry(185, 32, 20);
      disposables.geometries.push(nebulaGeo);

      const nebulaMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uLightMix: { value: liveConfigRef.current.theme === 'light' ? 1.0 : 0.0 },
          uWarmMix: { value: 0 },
          uVoiceEnergy: { value: 0 },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vWorldDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uLightMix;
          uniform float uWarmMix;
          uniform float uVoiceEnergy;
          varying vec3 vWorldDir;

          float hash3(vec3 p) {
            p = fract(p * vec3(443.897, 441.423, 437.195));
            p += dot(p, p.yzx + 19.19);
            return fract((p.x + p.y) * p.z);
          }

          float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float n000 = hash3(i);
            float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
            float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
            float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
            float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
            float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
            float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
            float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
            float nx00 = mix(n000, n100, f.x);
            float nx10 = mix(n010, n110, f.x);
            float nx01 = mix(n001, n101, f.x);
            float nx11 = mix(n011, n111, f.x);
            return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
          }

          float fbm(vec3 p) {
            float v = 0.0;
            float a = 0.55;
            for (int i = 0; i < 2; i++) {
              v += a * noise3(p);
              p = p * 2.04 + vec3(1.7, -1.2, 0.9);
              a *= 0.45;
            }
            return v;
          }

          void main() {
            vec3 dir = normalize(vWorldDir);
            vec3 drift = vec3(uTime * 0.025, -uTime * 0.015, uTime * 0.018);

            float cloudA = fbm(dir * 2.4 + drift);
            float cloudB = fbm(dir * 4.5 - drift * 1.4 + vec3(4.1));
            float galaxyBand = exp(-pow((dir.y * 0.85 + dir.x * 0.35) * 3.1, 2.0));

            vec3 darkVoid = vec3(0.012, 0.022, 0.068);
            vec3 deepIndigo = vec3(0.06, 0.11, 0.30);
            vec3 cosmicCyan = vec3(0.05, 0.36, 0.58);
            vec3 nebulaViolet = vec3(0.28, 0.10, 0.44);
            vec3 solarGold = vec3(0.55, 0.32, 0.14);

            vec3 col = mix(darkVoid, deepIndigo, smoothstep(0.25, 0.85, cloudA));
            col += cosmicCyan * galaxyBand * smoothstep(0.35, 0.85, cloudB) * (0.65 + uVoiceEnergy * 0.55);
            col += nebulaViolet * smoothstep(0.42, 0.92, cloudA * cloudB * 1.65) * 0.72;
            col += solarGold * galaxyBand * smoothstep(0.58, 0.95, cloudA) * (0.25 + uWarmMix * 0.65 + uVoiceEnergy * 0.35);

            vec3 daylightSky = mix(
              vec3(0.94, 0.96, 0.99),
              vec3(0.84, 0.90, 0.98),
              smoothstep(0.20, 0.85, cloudA)
            );
            daylightSky += vec3(0.06, 0.03, -0.02) * galaxyBand * smoothstep(0.35, 0.85, cloudB);
            col = mix(col, daylightSky, uLightMix);

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      disposables.materials.push(nebulaMat);
      scene.add(new THREE.Mesh(nebulaGeo, nebulaMat));

      // 2. Continuous Flowing 3D Starfield (adaptive count for silky laptop/tablet/phone FPS)
      const starCount = isCompactOrLowPower ? 950 : 1400;
      const starPositions = new Float32Array(starCount * 3);
      const starColors = new Float32Array(starCount * 3);
      const starSizes = new Float32Array(starCount);
      const starPhases = new Float32Array(starCount);

      const starPalette = [
        new THREE.Color('#ffffff'),
        new THREE.Color('#bae6fd'),
        new THREE.Color('#e0e7ff'),
        new THREE.Color('#fde68a'),
        new THREE.Color('#ddd6fe'),
      ];

      for (let i = 0; i < starCount; i++) {
        const spread = 135;
        starPositions[i * 3] = (Math.random() - 0.5) * spread;
        starPositions[i * 3 + 1] = (Math.random() - 0.5) * spread * 0.85;
        starPositions[i * 3 + 2] = Math.random() * 150 - 125;

        const c = starPalette[i % starPalette.length];
        starColors[i * 3] = c.r;
        starColors[i * 3 + 1] = c.g;
        starColors[i * 3 + 2] = c.b;

        starSizes[i] = 1.6 + Math.pow(Math.random(), 2.5) * 4.8;
        starPhases[i] = Math.random() * Math.PI * 2;
      }

      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
      starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
      starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
      disposables.geometries.push(starGeo);

      const starMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTravel: { value: 0 },
          uTime: { value: 0 },
          uPixelRatio: { value: renderer.getPixelRatio() },
          uVoiceBoost: { value: 0 },
        },
        vertexShader: `
          attribute vec3 aColor;
          attribute float aSize;
          attribute float aPhase;
          uniform float uTravel;
          uniform float uTime;
          uniform float uPixelRatio;
          uniform float uVoiceBoost;
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            vec3 pos = position;
            float wrappedZ = mod(pos.z + uTravel + 125.0, 150.0) - 125.0;
            pos.z = wrappedZ;

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            float dist = max(1.0, -mvPosition.z);
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + aPhase);
            float depthFade = smoothstep(-125.0, -90.0, wrappedZ) * (1.0 - smoothstep(14.0, 24.0, wrappedZ));

            vColor = aColor;
            vAlpha = min(1.0, (twinkle + uVoiceBoost * 0.35) * depthFade);
            float pulseScale = 1.0 + uVoiceBoost * 0.45;
            gl_PointSize = clamp((aSize * 28.0 * pulseScale * uPixelRatio) / dist, 1.0, 18.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float core = exp(-d * d * 18.0);
            float halo = smoothstep(0.5, 0.0, d) * 0.45;
            gl_FragColor = vec4(vColor, (core + halo) * vAlpha);
          }
        `,
      });
      disposables.materials.push(starMat);

      const starField = new THREE.Points(starGeo, starMat);
      starField.frustumCulled = false;
      scene.add(starField);

      // 3. Fast Midground Cosmic Dust
      const dustCount = isCompactOrLowPower ? 180 : 280;
      const dustPositions = new Float32Array(dustCount * 3);
      const dustColors = new Float32Array(dustCount * 3);
      const dustSizes = new Float32Array(dustCount);
      const dustPhases = new Float32Array(dustCount);

      for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3] = (Math.random() - 0.5) * 65;
        dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 45;
        dustPositions[i * 3 + 2] = Math.random() * 90 - 70;
        const isWarm = i % 4 === 0;
        dustColors[i * 3] = isWarm ? 0.99 : 0.45;
        dustColors[i * 3 + 1] = isWarm ? 0.82 : 0.85;
        dustColors[i * 3 + 2] = isWarm ? 0.55 : 0.99;
        dustSizes[i] = 2.4 + Math.random() * 3.8;
        dustPhases[i] = Math.random() * Math.PI * 2;
      }

      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
      dustGeo.setAttribute('aColor', new THREE.BufferAttribute(dustColors, 3));
      dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
      dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));
      disposables.geometries.push(dustGeo);

      const dustMat = starMat.clone();
      dustMat.uniforms = {
        uTravel: { value: 0 },
        uTime: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uVoiceBoost: { value: 0 },
      };
      disposables.materials.push(dustMat);
      const dustField = new THREE.Points(dustGeo, dustMat);
      dustField.frustumCulled = false;
      scene.add(dustField);

      // 4. GROUP A: Cosmic Space Assembly (Ringed Exoplanet + Orbital Probe + Asteroids)
      const cosmicGroup = new THREE.Group();
      scene.add(cosmicGroup);

      const planetSystem = new THREE.Group();
      planetSystem.position.set(11.5, 4.4, -22);
      planetSystem.rotation.z = -0.22;
      planetSystem.rotation.x = 0.28;
      cosmicGroup.add(planetSystem);

      const planetTex = createPlanetBandsTexture(maxAniso);
      disposables.textures.push(planetTex);

      const planetGeo = new THREE.SphereGeometry(4.1, 48, 36);
      disposables.geometries.push(planetGeo);
      const planetMat = new THREE.MeshPhysicalMaterial({
        map: planetTex,
        roughness: 0.62,
        metalness: 0.06,
        clearcoat: 0.28,
        clearcoatRoughness: 0.45,
      });
      disposables.materials.push(planetMat);
      const planetMesh = new THREE.Mesh(planetGeo, planetMat);
      planetSystem.add(planetMesh);

      const atmoGeo = new THREE.SphereGeometry(4.36, 42, 32);
      disposables.geometries.push(atmoGeo);
      const atmoMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        uniforms: { uVoiceBoost: { value: 0 } },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uVoiceBoost;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float rim = pow(1.0 - max(0.0, dot(vViewDir, vNormal)), 3.2);
            vec3 glowCol = mix(vec3(0.22, 0.68, 0.98), vec3(0.55, 0.45, 0.98), 0.35 + uVoiceBoost * 0.4);
            gl_FragColor = vec4(glowCol, rim * (0.72 + uVoiceBoost * 0.35));
          }
        `,
      });
      disposables.materials.push(atmoMat);
      planetSystem.add(new THREE.Mesh(atmoGeo, atmoMat));

      const ringTex = createPlanetaryRingTexture(maxAniso);
      disposables.textures.push(ringTex);

      const buildRingMesh = (innerR: number, outerR: number, opacity: number) => {
        const ringGeo = new THREE.RingGeometry(innerR, outerR, 96, 1);
        const posAttr = ringGeo.attributes.position;
        const uvAttr = ringGeo.attributes.uv;
        for (let i = 0; i < posAttr.count; i++) {
          _vec3.fromBufferAttribute(posAttr, i);
          const radialT = (_vec3.length() - innerR) / Math.max(0.001, outerR - innerR);
          uvAttr.setXY(i, radialT, 0.5);
        }
        disposables.geometries.push(ringGeo);

        const ringMat = new THREE.MeshStandardMaterial({
          map: ringTex,
          transparent: true,
          opacity,
          side: THREE.DoubleSide,
          depthWrite: false,
          roughness: 0.75,
          metalness: 0.12,
        });
        disposables.materials.push(ringMat);
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI * 0.48;
        return ring;
      };

      const innerRing = buildRingMesh(5.1, 7.6, 0.85);
      const outerRing = buildRingMesh(7.9, 9.6, 0.52);
      planetSystem.add(innerRing);
      planetSystem.add(outerRing);

      const moonTexA = createMoonSurfaceTexture(maxAniso, '#cbd5e1', '#64748b');
      const moonTexB = createMoonSurfaceTexture(maxAniso, '#fde68a', '#b45309');
      disposables.textures.push(moonTexA, moonTexB);

      const moonGeoA = new THREE.SphereGeometry(0.46, 24, 18);
      const moonGeoB = new THREE.SphereGeometry(0.32, 20, 16);
      disposables.geometries.push(moonGeoA, moonGeoB);

      const moonMatA = new THREE.MeshStandardMaterial({ map: moonTexA, roughness: 0.82, metalness: 0.08 });
      const moonMatB = new THREE.MeshStandardMaterial({ map: moonTexB, roughness: 0.72, metalness: 0.15 });
      disposables.materials.push(moonMatA, moonMatB);

      const moonPivotA = new THREE.Group();
      const moonMeshA = new THREE.Mesh(moonGeoA, moonMatA);
      moonMeshA.position.set(10.8, 0.4, 0);
      moonPivotA.add(moonMeshA);
      planetSystem.add(moonPivotA);

      const moonPivotB = new THREE.Group();
      moonPivotB.rotation.z = 0.45;
      const moonMeshB = new THREE.Mesh(moonGeoB, moonMatB);
      moonMeshB.position.set(-7.6, -0.5, 4.2);
      moonPivotB.add(moonMeshB);
      planetSystem.add(moonPivotB);

      // Composite Deep-Space Probe
      const probeGroup = new THREE.Group();
      probeGroup.scale.setScalar(0.85);
      cosmicGroup.add(probeGroup);

      const busGeo = new THREE.CylinderGeometry(0.45, 0.48, 0.95, 8);
      const dishPoints = [
        new THREE.Vector2(0.01, 0),
        new THREE.Vector2(0.24, 0.04),
        new THREE.Vector2(0.52, 0.15),
        new THREE.Vector2(0.68, 0.31),
      ];
      const dishGeo = new THREE.LatheGeometry(dishPoints, 28);
      const feedMastGeo = new THREE.CylinderGeometry(0.025, 0.04, 0.55, 8);
      const solarTex = createSolarPanelTexture(maxAniso);
      const wingGeo = new THREE.BoxGeometry(1.75, 0.04, 0.62);
      const strutGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8);
      const nozzleGeo = new THREE.CylinderGeometry(0.18, 0.28, 0.28, 16);
      const plumeGeo = new THREE.ConeGeometry(0.18, 0.75, 16);
      disposables.geometries.push(busGeo, dishGeo, feedMastGeo, wingGeo, strutGeo, nozzleGeo, plumeGeo);
      disposables.textures.push(solarTex);

      const goldFoilMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.92, roughness: 0.24 });
      const titaniumMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.88,
        roughness: 0.2,
        side: THREE.DoubleSide,
      });
      const wingMat = new THREE.MeshPhysicalMaterial({ map: solarTex, metalness: 0.52, roughness: 0.22, clearcoat: 0.65 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.9, roughness: 0.35 });
      const plumeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.materials.push(goldFoilMat, titaniumMat, wingMat, darkSteelMat, plumeMat);

      probeGroup.add(new THREE.Mesh(busGeo, goldFoilMat));
      const dishMesh = new THREE.Mesh(dishGeo, titaniumMat);
      dishMesh.position.y = 0.48;
      probeGroup.add(dishMesh);
      const feedMast = new THREE.Mesh(feedMastGeo, titaniumMat);
      feedMast.position.y = 0.72;
      probeGroup.add(feedMast);
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.set(-1.42, 0.05, 0);
      leftWing.rotation.x = 0.32;
      probeGroup.add(leftWing);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(1.42, 0.05, 0);
      rightWing.rotation.x = 0.32;
      probeGroup.add(rightWing);
      const wingStrut = new THREE.Mesh(strutGeo, titaniumMat);
      wingStrut.rotation.z = Math.PI / 2;
      wingStrut.scale.y = 2.4;
      probeGroup.add(wingStrut);
      const nozzleMesh = new THREE.Mesh(nozzleGeo, darkSteelMat);
      nozzleMesh.position.y = -0.56;
      probeGroup.add(nozzleMesh);
      const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
      plumeMesh.position.y = -1.04;
      plumeMesh.rotation.x = Math.PI;
      probeGroup.add(plumeMesh);

      // Instanced Asteroid Belt
      const asteroidCount = 55;
      const asteroidGeo = new THREE.DodecahedronGeometry(0.24, 0);
      const asteroidMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, metalness: 0.22 });
      disposables.geometries.push(asteroidGeo);
      disposables.materials.push(asteroidMat);
      const asteroidMesh = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
      asteroidMesh.frustumCulled = false;
      const asteroidStates: AsteroidState[] = [];
      const tempTint = new THREE.Color();

      for (let i = 0; i < asteroidCount; i++) {
        asteroidStates.push({
          radius: 16 + Math.random() * 24,
          angle: (i / asteroidCount) * Math.PI * 2 + Math.random() * 0.4,
          speed: 0.025 + Math.random() * 0.045,
          yOffset: (Math.random() - 0.5) * 14,
          scaleX: 0.55 + Math.random() * 1.15,
          scaleY: 0.5 + Math.random() * 0.95,
          scaleZ: 0.6 + Math.random() * 1.1,
          rotX: Math.random() * Math.PI,
          rotY: Math.random() * Math.PI,
          spinX: (Math.random() - 0.5) * 0.65,
          spinY: (Math.random() - 0.5) * 0.75,
        });
        tempTint.setHSL(0.6 + (Math.random() - 0.5) * 0.12, 0.18, 0.48 + Math.random() * 0.25);
        asteroidMesh.setColorAt(i, tempTint);
      }
      if (asteroidMesh.instanceColor) asteroidMesh.instanceColor.needsUpdate = true;
      asteroidMesh.computeBoundingSphere();
      cosmicGroup.add(asteroidMesh);

      // 5. GROUP B: Solar System Tour Assembly
      const solarGroup = new THREE.Group();
      solarGroup.position.set(2, 1.2, -20);
      solarGroup.rotation.x = 0.24;
      solarGroup.visible = false;
      scene.add(solarGroup);

      const sunCoreGeo = new THREE.SphereGeometry(2.6, 36, 28);
      const sunCoronaGeo = new THREE.SphereGeometry(3.25, 32, 24);
      disposables.geometries.push(sunCoreGeo, sunCoronaGeo);
      const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const sunCoronaMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uVoiceBoost: { value: 0 } },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uVoiceBoost;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float rim = pow(1.0 - max(0.0, dot(vViewDir, vNormal)), 2.2);
            gl_FragColor = vec4(vec3(1.0, 0.58, 0.12), rim * (0.8 + uVoiceBoost * 0.4));
          }
        `,
      });
      disposables.materials.push(sunCoreMat, sunCoronaMat);
      solarGroup.add(new THREE.Mesh(sunCoreGeo, sunCoreMat));
      solarGroup.add(new THREE.Mesh(sunCoronaGeo, sunCoronaMat));

      const solarPlanets: Array<{ pivot: THREE.Group; speed: number; mesh: THREE.Mesh }> = [];
      const planetSpecs = [
        { dist: 4.8, size: 0.45, color: 0xf97316, speed: 0.55 },
        { dist: 7.4, size: 0.72, color: 0x38bdf8, speed: 0.36 },
        { dist: 10.2, size: 0.58, color: 0xef4444, speed: 0.26 },
        { dist: 14.0, size: 1.15, color: 0xeab308, speed: 0.16, ringed: true },
      ];
      planetSpecs.forEach((sp) => {
        const orbitLineGeo = new THREE.RingGeometry(sp.dist - 0.03, sp.dist + 0.03, 72);
        const orbitLineMat = new THREE.MeshBasicMaterial({
          color: 0x64748b,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        });
        disposables.geometries.push(orbitLineGeo);
        disposables.materials.push(orbitLineMat);
        const orbitRing = new THREE.Mesh(orbitLineGeo, orbitLineMat);
        orbitRing.rotation.x = Math.PI / 2;
        solarGroup.add(orbitRing);

        const pivot = new THREE.Group();
        pivot.rotation.y = Math.random() * Math.PI * 2;
        const pGeo = new THREE.SphereGeometry(sp.size, 24, 18);
        const pMat = new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.65, metalness: 0.15 });
        disposables.geometries.push(pGeo);
        disposables.materials.push(pMat);
        const pMesh = new THREE.Mesh(pGeo, pMat);
        pMesh.position.set(sp.dist, 0, 0);
        if (sp.ringed) {
          const rMesh = buildRingMesh(1.45, 2.25, 0.75);
          pMesh.add(rMesh);
        }
        pivot.add(pMesh);
        solarGroup.add(pivot);
        solarPlanets.push({ pivot, speed: sp.speed, mesh: pMesh });
      });

      // 6. GROUP C: Monsoon Starry Rain
      const monsoonGroup = new THREE.Group();
      monsoonGroup.visible = false;
      scene.add(monsoonGroup);

      const rainCount = 700;
      const rainPositions = new Float32Array(rainCount * 3);
      const rainSeeds = new Float32Array(rainCount);
      for (let i = 0; i < rainCount; i++) {
        rainPositions[i * 3] = (Math.random() - 0.5) * 44;
        rainPositions[i * 3 + 1] = Math.random() * 34 - 17;
        rainPositions[i * 3 + 2] = Math.random() * 30 - 16;
        rainSeeds[i] = 0.7 + Math.random() * 0.8;
      }
      const rainGeo = new THREE.BufferGeometry();
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
      rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(rainSeeds, 1));
      disposables.geometries.push(rainGeo);

      const rainMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
        vertexShader: `
          attribute float aSeed;
          uniform float uTime;
          uniform float uPixelRatio;
          varying float vAlpha;
          void main() {
            vec3 pos = position;
            pos.y = mod(pos.y - uTime * 18.0 * aSeed + 17.0, 34.0) - 17.0;
            pos.x += sin(uTime * 0.4) * 1.2;
            vec4 mv = modelViewMatrix * vec4(pos, 1.0);
            float dist = max(1.0, -mv.z);
            vAlpha = 0.45 + 0.35 * aSeed;
            gl_PointSize = clamp((10.0 * uPixelRatio) / dist, 2.0, 9.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - vec2(0.5);
            if (abs(uv.x) > 0.14) discard;
            float fade = 1.0 - abs(uv.y) * 2.0;
            gl_FragColor = vec4(0.65, 0.86, 1.0, max(0.0, fade) * vAlpha);
          }
        `,
      });
      disposables.materials.push(rainMat);
      const rainPoints = new THREE.Points(rainGeo, rainMat);
      rainPoints.frustumCulled = false;
      monsoonGroup.add(rainPoints);

      // 7. GROUP D: Diwali Festival Floating Diyas / Sky Lanterns
      const diwaliGroup = new THREE.Group();
      diwaliGroup.visible = false;
      scene.add(diwaliGroup);

      const lanternCount = 65;
      const lanternGeo = new THREE.CylinderGeometry(0.32, 0.22, 0.52, 8);
      const lanternMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.9,
      });
      disposables.geometries.push(lanternGeo);
      disposables.materials.push(lanternMat);
      const lanternInstanced = new THREE.InstancedMesh(lanternGeo, lanternMat, lanternCount);
      lanternInstanced.frustumCulled = false;
      const lanternStates: LanternState[] = [];
      for (let i = 0; i < lanternCount; i++) {
        lanternStates.push({
          x: (Math.random() - 0.5) * 40,
          y: Math.random() * 34 - 17,
          z: -28 + Math.random() * 34,
          riseSpeed: 1.0 + Math.random() * 1.5,
          swayAmp: 0.4 + Math.random() * 0.7,
          phase: Math.random() * Math.PI * 2,
          scale: 0.55 + Math.random() * 0.85,
        });
        tempTint.setHSL(0.07 + Math.random() * 0.06, 0.95, 0.58 + Math.random() * 0.18);
        lanternInstanced.setColorAt(i, tempTint);
      }
      if (lanternInstanced.instanceColor) lanternInstanced.instanceColor.needsUpdate = true;
      lanternInstanced.computeBoundingSphere();
      diwaliGroup.add(lanternInstanced);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const handleResize = () => {
        if (!renderer || disposed) return;
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        const compactNow = w < 1024 || hwCores <= 4 || isSoftwareGl;
        const pr = isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, compactNow ? 1.25 : 1.5);
        renderer.setPixelRatio(pr);
        starMat.uniforms.uPixelRatio.value = pr;
        dustMat.uniforms.uPixelRatio.value = pr;
        rainMat.uniforms.uPixelRatio.value = pr;
      };

      const handlePointerMove = (e: PointerEvent) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        pointerTarget.x = nx;
        pointerTarget.y = -ny;
      };

      let pageVisible = typeof document !== 'undefined' ? !document.hidden : true;
      const handleVisibilityChange = () => {
        pageVisible = !document.hidden;
        if (pageVisible) {
          clock.getDelta();
        }
      };

      window.addEventListener('resize', handleResize);
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      document.addEventListener('visibilitychange', handleVisibilityChange);

      const clock = new THREE.Clock();
      let starTravel = 0;
      let dustTravel = 0;
      let elapsedSim = 0;
      let smoothVoice = 0;

      function afterDraw(cb: () => void) {
        if (!renderer || disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed || !renderer) return;

        const rawDelta = Math.min(0.1, clock.getDelta());
        const cfg = liveConfigRef.current;

        if (cfg.enabled && pageVisible) {
          smoothVoice = THREE.MathUtils.damp(
            smoothVoice,
            Math.max(0, Math.min(1, cfg.voiceLevel || 0)),
            6.5,
            rawDelta
          );

          const speedMult = (cfg.speed === 'warp' ? 2.85 : 1.0) * (1.0 + smoothVoice * 0.9);
          elapsedSim += rawDelta * speedMult;

          const activeSpaceTheme = cfg.spaceTheme || 'cosmic_space';
          cosmicGroup.visible = false;
          solarGroup.visible = activeSpaceTheme === 'solar_system';
          monsoonGroup.visible = activeSpaceTheme === 'monsoon_night';
          diwaliGroup.visible = activeSpaceTheme === 'diwali_sky';

          starTravel += rawDelta * 3.8 * speedMult;
          dustTravel += rawDelta * 10.5 * speedMult;

          starMat.uniforms.uTravel.value = starTravel;
          starMat.uniforms.uTime.value = elapsedSim;
          starMat.uniforms.uVoiceBoost.value = smoothVoice;
          dustMat.uniforms.uTravel.value = dustTravel;
          dustMat.uniforms.uTime.value = elapsedSim;
          dustMat.uniforms.uVoiceBoost.value = smoothVoice;

          nebulaMat.uniforms.uTime.value = elapsedSim;
          nebulaMat.uniforms.uVoiceEnergy.value = smoothVoice;
          nebulaMat.uniforms.uWarmMix.value = THREE.MathUtils.damp(
            nebulaMat.uniforms.uWarmMix.value,
            activeSpaceTheme === 'diwali_sky' || activeSpaceTheme === 'solar_system' ? 1.0 : 0.0,
            3.5,
            rawDelta
          );
          nebulaMat.uniforms.uLightMix.value = THREE.MathUtils.damp(
            nebulaMat.uniforms.uLightMix.value,
            cfg.theme === 'light' ? 1.0 : 0.0,
            4.0,
            rawDelta
          );

          const targetBg =
            cfg.theme === 'light'
              ? lightBgColor
              : activeSpaceTheme === 'diwali_sky'
              ? diwaliBgColor
              : activeSpaceTheme === 'monsoon_night'
              ? monsoonBgColor
              : darkBgColor;

          if (scene.background instanceof THREE.Color) {
            scene.background.lerp(targetBg, 1 - Math.exp(-3.5 * rawDelta));
            if (scene.fog instanceof THREE.FogExp2) {
              scene.fog.color.copy(scene.background);
            }
          }

          if (cosmicGroup.visible) {
            planetMesh.rotation.y += rawDelta * 0.14 * speedMult;
            atmoMat.uniforms.uVoiceBoost.value = smoothVoice;
            innerRing.rotation.z += rawDelta * 0.055 * speedMult;
            outerRing.rotation.z -= rawDelta * 0.032 * speedMult;
            moonPivotA.rotation.y += rawDelta * 0.34 * speedMult;
            moonMeshA.rotation.y += rawDelta * 0.6 * speedMult;
            moonPivotB.rotation.y -= rawDelta * 0.48 * speedMult;
            moonMeshB.rotation.y += rawDelta * 0.7 * speedMult;

            const orbitAngle = elapsedSim * 0.17;
            probeGroup.position.set(
              -11.5 + Math.cos(orbitAngle) * 5.2,
              -2.6 + Math.sin(orbitAngle * 1.4) * 2.2,
              -16.0 + Math.sin(orbitAngle) * 4.5
            );
            probeGroup.rotation.y += rawDelta * 0.42 * speedMult;
            probeGroup.rotation.z = Math.sin(elapsedSim * 0.5) * 0.25 + 0.35;
            probeGroup.rotation.x = Math.cos(elapsedSim * 0.35) * 0.18 + 0.22;
            const thrusterPulse = 0.88 + 0.24 * Math.sin(elapsedSim * 14.0) + smoothVoice * 0.45;
            plumeMesh.scale.set(1, thrusterPulse, 1);

            for (let i = 0; i < asteroidCount; i++) {
              const st = asteroidStates[i];
              st.angle += rawDelta * st.speed * speedMult;
              st.rotX += rawDelta * st.spinX * speedMult;
              st.rotY += rawDelta * st.spinY * speedMult;

              _vec3.set(
                Math.cos(st.angle) * st.radius,
                st.yOffset + Math.sin(st.angle * 2.0) * 1.4,
                Math.sin(st.angle) * st.radius - 16.0
              );
              _euler.set(st.rotX, st.rotY, 0);
              _quat.setFromEuler(_euler);
              _scale.set(st.scaleX, st.scaleY, st.scaleZ);
              _mat4.compose(_vec3, _quat, _scale);
              asteroidMesh.setMatrixAt(i, _mat4);
            }
            asteroidMesh.instanceMatrix.needsUpdate = true;
          }

          if (solarGroup.visible) {
            sunCoronaMat.uniforms.uVoiceBoost.value = smoothVoice;
            for (let i = 0; i < solarPlanets.length; i++) {
              const sp = solarPlanets[i];
              sp.pivot.rotation.y += rawDelta * sp.speed * speedMult;
              sp.mesh.rotation.y += rawDelta * 0.4 * speedMult;
            }
          }

          if (monsoonGroup.visible) {
            rainMat.uniforms.uTime.value = elapsedSim;
          }

          if (diwaliGroup.visible) {
            for (let i = 0; i < lanternCount; i++) {
              const l = lanternStates[i];
              l.y += rawDelta * l.riseSpeed * speedMult;
              if (l.y > 17) l.y = -17;
              const swayX = l.x + Math.sin(elapsedSim * 0.9 + l.phase) * l.swayAmp;
              _vec3.set(swayX, l.y, l.z);
              _euler.set(0, elapsedSim * 0.4 + l.phase, Math.sin(elapsedSim + l.phase) * 0.08);
              _quat.setFromEuler(_euler);
              const pulseS = l.scale * (1.0 + smoothVoice * 0.3);
              _scale.set(pulseS, pulseS, pulseS);
              _mat4.compose(_vec3, _quat, _scale);
              lanternInstanced.setMatrixAt(i, _mat4);
            }
            lanternInstanced.instanceMatrix.needsUpdate = true;
          }

          pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, pointerTarget.x, 3.2, rawDelta);
          pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, pointerTarget.y, 3.2, rawDelta);

          const camDriftX = Math.sin(elapsedSim * 0.18) * 1.45 + pointerCurrent.x * 1.35;
          const camDriftY = Math.cos(elapsedSim * 0.14) * 0.95 + pointerCurrent.y * 0.85;
          camera.position.set(camDriftX, 0.6 + camDriftY, 18.0 + Math.sin(elapsedSim * 0.11) * 1.1);
          camera.lookAt(pointerCurrent.x * 0.6, pointerCurrent.y * 0.4, -18.0);
          camera.rotation.z += Math.sin(elapsedSim * 0.12) * 0.025;

          renderer.render(scene, camera);
        }

        if (prefersReducedMotion) {
          return;
        }
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('pointermove', handlePointerMove);
        document.removeEventListener('visibilitychange', handleVisibilityChange);

        disposables.geometries.forEach((g) => g.dispose());
        disposables.materials.forEach((m) => m.dispose());
        disposables.textures.forEach((t) => t.dispose());
        renderer?.dispose();
        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    } catch {
      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      };
    }
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={mountRef}
      data-testid="space-wallpaper-root"
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#EEF3FB] dark:bg-[#030612]"
    />
  );
};
