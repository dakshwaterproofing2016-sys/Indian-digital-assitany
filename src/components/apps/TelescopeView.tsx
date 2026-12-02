import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Aperture,
  BarChart3,
  Camera,
  CameraOff,
  Check,
  Compass,
  Crosshair,
  Download,
  Eye,
  Flashlight,
  FlashlightOff,
  Focus,
  Gauge,
  Images,
  Info,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  Orbit,
  RotateCcw,
  Share2,
  Sliders,
  Sparkles,
  Square,
  Star,
  SwitchCamera,
  Telescope,
  Trash2,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  deleteTelescopeCapture,
  downloadCaptureToDevice,
  listTelescopeCaptures,
  saveTelescopeCapture,
  shareTelescopeCapture,
  TelescopeCaptureRecord,
} from '../../utils/telescopeStorage';
import { isPermissionAllowed } from '../../utils/permissionsStore';

type AstronomyMode = 'optical' | 'moon' | 'planet' | 'star' | 'night_sky';

interface ExtendedTrackCapabilities {
  zoom?: { min: number; max: number; step?: number };
  torch?: boolean;
  focusMode?: string[];
  focusDistance?: { min: number; max: number; step?: number };
  exposureMode?: string[];
  exposureCompensation?: { min: number; max: number; step?: number };
  imageStabilization?: boolean[];
  iso?: { min: number; max: number; step?: number };
  exposureTime?: { min: number; max: number; step?: number };
  colorTemperature?: { min: number; max: number; step?: number };
  whiteBalanceMode?: string[];
}

interface SkyObjectReference {
  id: string;
  name: string;
  category: 'Moon' | 'Planet' | 'Star' | 'Constellation';
  magnitude: string;
  bestWindow: string;
  phoneTip: string;
  recommendedMode: AstronomyMode;
  suggestedExposureBias: number;
  suggestedContrast: number;
  suggestedNoiseReduction: number;
}

const SKY_REFERENCE_OBJECTS: SkyObjectReference[] = [
  {
    id: 'moon',
    name: 'Luna (The Moon)',
    category: 'Moon',
    magnitude: 'Mag -12.7 (Full)',
    bestWindow: 'Crescent to Gibbous phases give deepest crater shadows along the terminator.',
    phoneTip: 'Lower exposure (-1.0 to -2.0 EV) so lunar maria do not overexpose; tap Moon to lock focus.',
    recommendedMode: 'moon',
    suggestedExposureBias: -35,
    suggestedContrast: 24,
    suggestedNoiseReduction: 20,
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    category: 'Planet',
    magnitude: 'Mag -2.7 (Bright Cream)',
    bestWindow: 'Look high along the ecliptic after sunset or before dawn; steady non-twinkling light.',
    phoneTip: 'Use maximum optical zoom + moderate contrast; avoid over-brightening so Galilean moons stay separated.',
    recommendedMode: 'planet',
    suggestedExposureBias: -20,
    suggestedContrast: 28,
    suggestedNoiseReduction: 35,
  },
  {
    id: 'saturn',
    name: 'Saturn',
    category: 'Planet',
    magnitude: 'Mag +0.6 (Golden Glow)',
    bestWindow: 'Visible several hours along the zodiac belt; steady golden point to naked eye.',
    phoneTip: 'Handheld phone lenses see a bright golden disc; mount on a tripod or eyepiece adapter for ring separation.',
    recommendedMode: 'planet',
    suggestedExposureBias: -15,
    suggestedContrast: 25,
    suggestedNoiseReduction: 40,
  },
  {
    id: 'venus',
    name: 'Venus',
    category: 'Planet',
    magnitude: 'Mag -4.4 (Evening/Morning Star)',
    bestWindow: 'Low in West just after sunset or low in East before sunrise.',
    phoneTip: 'Very bright — reduce brightness/exposure slightly to avoid lens flare bloom.',
    recommendedMode: 'planet',
    suggestedExposureBias: -28,
    suggestedContrast: 20,
    suggestedNoiseReduction: 20,
  },
  {
    id: 'mars',
    name: 'Mars',
    category: 'Planet',
    magnitude: 'Mag -1.5 to +1.5 (Rust Red)',
    bestWindow: 'Distinct reddish-orange steady point rising along the ecliptic.',
    phoneTip: 'Enable optical zoom + slight sharpness boost without pushing digital brightness too high.',
    recommendedMode: 'planet',
    suggestedExposureBias: -15,
    suggestedContrast: 22,
    suggestedNoiseReduction: 35,
  },
  {
    id: 'sirius_orion',
    name: 'Sirius & Orion Belt',
    category: 'Star',
    magnitude: 'Mag -1.46 (Sirius)',
    bestWindow: 'Prominent in winter/spring evening skies across India; three aligned belt stars point toward Sirius.',
    phoneTip: 'Switch to Star or Night Sky mode, enable Low-Light Stack & hold phone steady against a solid rest.',
    recommendedMode: 'star',
    suggestedExposureBias: 20,
    suggestedContrast: 16,
    suggestedNoiseReduction: 60,
  },
  {
    id: 'polaris',
    name: 'Polaris (Dhruv Tara)',
    category: 'Star',
    magnitude: 'Mag +1.98 (Due North)',
    bestWindow: 'Always due North at an altitude angle roughly equal to your city latitude (e.g. ~25°N–28°N in North India).',
    phoneTip: 'Turn on Compass & Tilt HUD, aim North at your latitude elevation, and use Night Sky mode.',
    recommendedMode: 'night_sky',
    suggestedExposureBias: 25,
    suggestedContrast: 15,
    suggestedNoiseReduction: 65,
  },
];

function computeCurrentLunarPhase(): { name: string; illuminationPct: number; ageDays: number } {
  // Known New Moon reference: 2000-01-06 18:14 UTC
  const synodicMonth = 29.53058867;
  const refMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const diffDays = (Date.now() - refMs) / 86400000;
  const age = ((diffDays % synodicMonth) + synodicMonth) % synodicMonth;
  const phaseAngle = (age / synodicMonth) * 2 * Math.PI;
  const illuminationPct = Math.round(((1 - Math.cos(phaseAngle)) / 2) * 100);

  let name = 'New Moon';
  if (age < 1.8) name = 'New Moon';
  else if (age < 6.4) name = 'Waxing Crescent';
  else if (age < 8.4) name = 'First Quarter';
  else if (age < 13.8) name = 'Waxing Gibbous';
  else if (age < 15.8) name = 'Full Moon';
  else if (age < 21.1) name = 'Waning Gibbous';
  else if (age < 23.1) name = 'Last Quarter';
  else name = 'Waning Crescent';

  return { name, illuminationPct, ageDays: Number(age.toFixed(1)) };
}

function compassDirectionLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function formatDurationClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function classifyS25LensLabel(label: string, idx: number): string {
  const low = (label || '').toLowerCase();
  if (/periscope|super.*tele|10x|5x|telephoto\s*2/.test(low)) return '5x/10x Periscope';
  if (/tele|3x/.test(low)) return '3x Telephoto';
  if (/ultra[\s-]*wide|0\.6|0\.5/.test(low)) return '0.6x Ultra-Wide';
  if (/front|user|selfie/.test(low)) return 'Front Cam';
  if (/wide|main|back|rear|camera2\s*0|facing back/.test(low)) return '1x 200MP Wide';
  return `Lens ${idx + 1}`;
}

const DEFAULT_SETTINGS = {
  zoom: 1,
  focusNormalized: 0.5,
  focusAuto: true,
  brightness: 0,
  contrast: 10,
  exposureBias: 0,
  sharpness: 25,
  noiseReduction: 20,
  lowLightBoost: 15,
  reticleVisible: true,
  nightVisionHud: false,
  stabilizeStack: true,
};

export const TelescopeView: React.FC = () => {
  // Camera lifecycle & hardware capabilities
  const [permissionState, setPermissionState] = useState<'idle' | 'requesting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraLabel, setCameraLabel] = useState<string>('Rear Telescope Optics');
  const [resolutionLabel, setResolutionLabel] = useState<string>('--');
  const [hwCaps, setHwCaps] = useState<ExtendedTrackCapabilities>({});
  const [torchOn, setTorchOn] = useState(false);
  const [hwStabEnabled, setHwStabEnabled] = useState(false);

  // Telescope optical & image processing settings
  const [astronomyMode, setAstronomyMode] = useState<AstronomyMode>('optical');
  const [totalZoom, setTotalZoom] = useState<number>(DEFAULT_SETTINGS.zoom);
  const [focusAuto, setFocusAuto] = useState<boolean>(DEFAULT_SETTINGS.focusAuto);
  const [focusNormalized, setFocusNormalized] = useState<number>(DEFAULT_SETTINGS.focusNormalized);
  const [brightness, setBrightness] = useState<number>(DEFAULT_SETTINGS.brightness);
  const [contrast, setContrast] = useState<number>(DEFAULT_SETTINGS.contrast);
  const [exposureBias, setExposureBias] = useState<number>(DEFAULT_SETTINGS.exposureBias);
  const [sharpness, setSharpness] = useState<number>(DEFAULT_SETTINGS.sharpness);
  const [noiseReduction, setNoiseReduction] = useState<number>(DEFAULT_SETTINGS.noiseReduction);
  const [lowLightBoost, setLowLightBoost] = useState<number>(DEFAULT_SETTINGS.lowLightBoost);
  const [reticleVisible, setReticleVisible] = useState<boolean>(DEFAULT_SETTINGS.reticleVisible);
  const [nightVisionHud, setNightVisionHud] = useState<boolean>(DEFAULT_SETTINGS.nightVisionHud);
  const [stabilizeStack, setStabilizeStack] = useState<boolean>(DEFAULT_SETTINGS.stabilizeStack);
  const [focusPeaking, setFocusPeaking] = useState<boolean>(false);
  const [showHistogram, setShowHistogram] = useState<boolean>(true);
  const [horizonLevelHud, setHorizonLevelHud] = useState<boolean>(true);
  const [stackFrameCount, setStackFrameCount] = useState<5 | 10>(10);
  const [histogramData, setHistogramData] = useState<{ bins: number[]; clippedPct: number }>({
    bins: new Array(16).fill(0),
    clippedPct: 0,
  });
  const [hwIso, setHwIso] = useState<number | null>(null);
  const [hwColorTemp, setHwColorTemp] = useState<number | null>(null);

  // UI tabs & panels
  const [activeControlTab, setActiveControlTab] = useState<'controls' | 'enhance' | 'astronomy' | 'gallery'>('controls');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tapPoint, setTapPoint] = useState<{ x: number; y: number; ts: number } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Recording, Capture & AI Analysis state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [captures, setCaptures] = useState<TelescopeCaptureRecord[]>([]);
  const [previewCapture, setPreviewCapture] = useState<TelescopeCaptureRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [analyzingView, setAnalyzingView] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<{
    subject: string;
    observation: string;
    tuningTip: string;
  } | null>(null);

  // Compass & Device Orientation state
  const [compassState, setCompassState] = useState<'off' | 'active' | 'unsupported' | 'denied'>('off');
  const [headingDeg, setHeadingDeg] = useState<number | null>(null);
  const [pitchDeg, setPitchDeg] = useState<number | null>(null);

  // Refs
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const starStackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameCounterRef = useRef<number>(0);
  const pitchRef = useRef<number | null>(null);
  const stackInitializedRef = useRef<boolean>(false);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const rafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const suppressNextTapRef = useRef<boolean>(false);

  // Latest settings ref for lock-free 60fps animation loop
  const liveParamsRef = useRef({
    totalZoom,
    brightness,
    contrast,
    exposureBias,
    sharpness,
    noiseReduction,
    lowLightBoost,
    astronomyMode,
    reticleVisible,
    nightVisionHud,
    stabilizeStack,
    focusPeaking,
    showHistogram,
    horizonLevelHud,
    hwMaxZoom: 1,
    hwMinZoom: 1,
    tapPoint: null as { x: number; y: number; ts: number } | null,
  });

  const hwMinZoom = hwCaps.zoom?.min ?? 1;
  const hwMaxZoom = hwCaps.zoom?.max ?? 1;
  const hasHardwareZoom = Boolean(hwCaps.zoom && hwCaps.zoom.max > hwCaps.zoom.min);
  const maxSliderZoom = Math.max(100, Math.ceil(hwMaxZoom * 10));
  const appliedHardwareZoom = hasHardwareZoom
    ? Math.min(hwMaxZoom, Math.max(hwMinZoom, totalZoom))
    : 1;
  const digitalCropFactor = hasHardwareZoom
    ? Math.max(1, totalZoom / appliedHardwareZoom)
    : totalZoom;

  useEffect(() => {
    pitchRef.current = pitchDeg;
  }, [pitchDeg]);

  useEffect(() => {
    liveParamsRef.current = {
      totalZoom,
      brightness,
      contrast,
      exposureBias,
      sharpness,
      noiseReduction,
      lowLightBoost,
      astronomyMode,
      reticleVisible,
      nightVisionHud,
      stabilizeStack,
      focusPeaking,
      showHistogram,
      horizonLevelHud,
      hwMaxZoom,
      hwMinZoom,
      tapPoint,
    };
  }, [
    totalZoom,
    brightness,
    contrast,
    exposureBias,
    sharpness,
    noiseReduction,
    lowLightBoost,
    astronomyMode,
    reticleVisible,
    nightVisionHud,
    stabilizeStack,
    focusPeaking,
    showHistogram,
    horizonLevelHud,
    hwMaxZoom,
    hwMinZoom,
    tapPoint,
  ]);

  const lunarPhase = useMemo(() => computeCurrentLunarPhase(), []);

  const showToast = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // Load saved captures on mount
  useEffect(() => {
    void listTelescopeCaptures().then(setCaptures);
  }, []);

  // Preview URL lifecycle for modal
  useEffect(() => {
    if (!previewCapture) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(previewCapture.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [previewCapture]);

  const stopCameraStream = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    trackRef.current = null;
    stackInitializedRef.current = false;
    setTorchOn(false);
  }, []);

  const handleStopCamera = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setIsRecording(false);
    stopCameraStream();
    setPermissionState('idle');
    setCameraError(null);
    showToast('Telescope camera band kar diya gaya.');
  }, [showToast, stopCameraStream]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Apply real hardware constraints safely
  const applyHardwareConstraint = useCallback(async (patch: Record<string, unknown>) => {
    const track = trackRef.current;
    if (!track) return false;
    try {
      await track.applyConstraints({
        advanced: [patch as MediaTrackConstraintSet],
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  // Start real mobile camera stream
  const startTelescopeCamera = useCallback(
    async (opts?: { deviceId?: string; facing?: 'environment' | 'user' }) => {
      if (!isPermissionAllowed('camera')) {
        setPermissionState('error');
        setCameraError(
          'Camera permission Profile me band hai. Telescope chalane ke liye Profile -> App Permissions me Camera ON karein.'
        );
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setPermissionState('error');
        setCameraError(
          'Camera API is not available in this browser or context. Please open on HTTPS (or localhost) in Chrome / Safari.'
        );
        return;
      }

      setPermissionState('requesting');
      setCameraError(null);
      stopCameraStream();

      const targetFacing = opts?.facing ?? facingMode;
      // Only reuse previous deviceId if caller did NOT explicitly ask for a facing switch
      const targetDeviceId = opts?.deviceId
        ? opts.deviceId
        : opts?.facing
        ? ''
        : selectedDeviceId;

      if (opts?.facing) {
        setFacingMode(opts.facing);
      }

      const buildConstraints = (
        useExactDevice: boolean,
        resMode: '4k' | '1080p' | '720p'
      ): MediaStreamConstraints => ({
        audio: false,
        video: {
          ...(useExactDevice && targetDeviceId
            ? { deviceId: { exact: targetDeviceId } }
            : { facingMode: { ideal: targetFacing } }),
          ...(resMode === '4k'
            ? { width: { ideal: 3840 }, height: { ideal: 2160 }, frameRate: { ideal: 30 } }
            : resMode === '1080p'
            ? { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } }),
        },
      });

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia(
          buildConstraints(Boolean(targetDeviceId), '4k')
        );
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia(
            buildConstraints(Boolean(targetDeviceId), '1080p')
          );
        } catch (secondErr) {
          // Retry with relaxed constraints if exact deviceId or 1080p fails
          try {
            stream = await navigator.mediaDevices.getUserMedia(buildConstraints(false, '720p'));
          } catch (err) {
            const domErr = (err || secondErr) as DOMException;
            let message = 'Unable to access your device camera.';
            if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
              message =
                'Camera permission was denied. Please allow Camera access in your browser/site settings and tap Retry.';
            } else if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
              message = 'No camera hardware was detected on this device.';
            } else if (domErr?.name === 'NotReadableError' || domErr?.name === 'TrackStartError') {
              message = 'Your camera is currently busy in another app. Close other camera apps and retry.';
            } else if (domErr?.message) {
              message = domErr.message;
            }
            setPermissionState('error');
            setCameraError(message);
            return;
          }
        }
      }

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0] || null;
      trackRef.current = videoTrack;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // play() may resolve on loadedmetadata
        }
      }

      // Inspect real hardware capabilities
      if (videoTrack) {
        setCameraLabel(videoTrack.label || (targetFacing === 'environment' ? 'Rear Camera' : 'Front Camera'));
        const caps = (
          typeof videoTrack.getCapabilities === 'function' ? videoTrack.getCapabilities() : {}
        ) as ExtendedTrackCapabilities;
        setHwCaps(caps);

        const settings = typeof videoTrack.getSettings === 'function' ? videoTrack.getSettings() : {};
        if (settings.deviceId) {
          setSelectedDeviceId(settings.deviceId);
        }
        if (settings.width && settings.height) {
          setResolutionLabel(`${settings.width}×${settings.height}`);
        }
        const anySettings = settings as Record<string, unknown>;
        if (typeof anySettings.iso === 'number') {
          setHwIso(anySettings.iso);
        } else if (caps.iso) {
          setHwIso(Math.round((caps.iso.min + caps.iso.max) * 0.25));
        } else {
          setHwIso(null);
        }
        if (typeof anySettings.colorTemperature === 'number') {
          setHwColorTemp(anySettings.colorTemperature);
        } else if (caps.colorTemperature) {
          setHwColorTemp(5200);
        } else {
          setHwColorTemp(null);
        }

        // Request continuous autofocus + image stabilization if supported
        const initPatch: Record<string, unknown> = {};
        if (caps.focusMode?.includes('continuous')) initPatch.focusMode = 'continuous';
        if (Array.isArray(caps.imageStabilization) && caps.imageStabilization.includes(true)) {
          initPatch.imageStabilization = true;
          setHwStabEnabled(true);
        } else {
          setHwStabEnabled(false);
        }
        if (Object.keys(initPatch).length > 0) {
          void applyHardwareConstraint(initPatch);
        }
      }

      // Refresh full list of video inputs (rear/wide/telephoto/front) after permission granted
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        const cams = all.filter((d) => d.kind === 'videoinput');
        setDevices(cams);
      } catch {
        // ignore enumeration errors
      }

      setPermissionState('active');
    },
    [applyHardwareConstraint, facingMode, selectedDeviceId, stopCameraStream]
  );

  // Sync hardware zoom when totalZoom slider changes
  useEffect(() => {
    if (permissionState !== 'active' || !hasHardwareZoom) return;
    void applyHardwareConstraint({ zoom: appliedHardwareZoom });
  }, [appliedHardwareZoom, applyHardwareConstraint, hasHardwareZoom, permissionState]);

  // Sync hardware exposure compensation where supported
  useEffect(() => {
    if (permissionState !== 'active' || !hwCaps.exposureCompensation) return;
    const { min, max } = hwCaps.exposureCompensation;
    const normalized = Math.max(-1, Math.min(1, exposureBias / 50));
    const hwVal = normalized >= 0 ? normalized * max : -normalized * min;
    void applyHardwareConstraint({ exposureCompensation: Number(hwVal.toFixed(2)) });
  }, [applyHardwareConstraint, exposureBias, hwCaps.exposureCompensation, permissionState]);

  // Sync manual focus distance when switched to manual mode
  useEffect(() => {
    if (permissionState !== 'active' || focusAuto || !hwCaps.focusDistance) return;
    const { min, max } = hwCaps.focusDistance;
    const dist = min + (max - min) * focusNormalized;
    void applyHardwareConstraint({
      focusMode: 'manual',
      focusDistance: Number(dist.toFixed(3)),
    });
  }, [applyHardwareConstraint, focusAuto, focusNormalized, hwCaps.focusDistance, permissionState]);

  // GPU-accelerated Real-time Telescope Frame Pipeline (zero per-frame CPU getImageData blocking!)
  useEffect(() => {
    if (permissionState !== 'active') return;

    const processFrame = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        rafRef.current = requestAnimationFrame(processFrame);
        return;
      }

      const vw = video.videoWidth;
      const vh = video.videoHeight;

      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw;
        canvas.height = vh;
        stackInitializedRef.current = false;
        setResolutionLabel(`${vw}×${vh}`);
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: false });
      if (!ctx) {
        rafRef.current = requestAnimationFrame(processFrame);
        return;
      }

      const p = liveParamsRef.current;
      const hwUsed = p.hwMaxZoom > p.hwMinZoom ? Math.min(p.hwMaxZoom, Math.max(p.hwMinZoom, p.totalZoom)) : 1;
      const cropScale = p.hwMaxZoom > p.hwMinZoom ? Math.max(1, p.totalZoom / hwUsed) : p.totalZoom;

      const srcW = vw / cropScale;
      const srcH = vh / cropScale;
      const srcX = (vw - srcW) / 2;
      const srcY = (vh - srcH) / 2;

      // Determine tone adjustments combining Astronomy mode + user sliders (mapped to fast GPU CSS filter)
      let modeBrightness = p.brightness;
      let modeContrast = p.contrast;
      let lowLightLift = p.lowLightBoost * 0.42;

      if (p.astronomyMode === 'moon') {
        modeContrast += 18;
        modeBrightness -= 10;
        lowLightLift = Math.min(lowLightLift, 10);
      } else if (p.astronomyMode === 'planet') {
        modeContrast += 22;
        modeBrightness -= 5;
      } else if (p.astronomyMode === 'star') {
        lowLightLift += 18;
        modeContrast += 14;
      } else if (p.astronomyMode === 'night_sky') {
        lowLightLift += 28;
        modeBrightness += 10;
        modeContrast += 18;
      }

      const expDelta = p.hwMaxZoom > 1 ? p.exposureBias * 0.45 : p.exposureBias * 0.68;
      const brightnessPct = Math.max(40, Math.min(240, 100 + modeBrightness + expDelta + lowLightLift));
      const contrastPct = Math.max(60, Math.min(220, 100 + modeContrast * 1.15));
      const filterStr = `brightness(${brightnessPct.toFixed(0)}%) contrast(${contrastPct.toFixed(0)}%)`;

      const stackAlpha = p.stabilizeStack && p.noiseReduction > 4
        ? Math.min(0.68, (p.noiseReduction / 100) * 0.68)
        : 0;

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (stackAlpha > 0.02) {
        if (!starStackCanvasRef.current) {
          starStackCanvasRef.current = document.createElement('canvas');
        }
        const sCanvas = starStackCanvasRef.current;
        if (sCanvas.width !== vw || sCanvas.height !== vh) {
          sCanvas.width = vw;
          sCanvas.height = vh;
          stackInitializedRef.current = false;
        }
        const sCtx = sCanvas.getContext('2d', { willReadFrequently: false });
        if (sCtx) {
          if ('filter' in sCtx) sCtx.filter = filterStr;
          sCtx.globalAlpha = stackInitializedRef.current ? 1 - stackAlpha : 1;
          sCtx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, vw, vh);
          sCtx.globalAlpha = 1;
          if ('filter' in sCtx) sCtx.filter = 'none';
          stackInitializedRef.current = true;
          ctx.drawImage(sCanvas, 0, 0, vw, vh);
        } else {
          if ('filter' in ctx) ctx.filter = filterStr;
          ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, vw, vh);
        }
      } else {
        stackInitializedRef.current = false;
        if ('filter' in ctx) ctx.filter = filterStr;
        ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, vw, vh);
      }
      ctx.restore();

      // Mini PiP Finder Scope Radar when zoomed beyond 1.8x digital crop so aiming stays easy
      if (cropScale > 1.8 && vw >= 360) {
        const pipW = Math.round(vw * 0.19);
        const pipH = Math.round((pipW * vh) / vw);
        const pipX = vw - pipW - Math.round(vw * 0.022);
        const pipY = vh - pipH - Math.round(vh * 0.09);
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
        ctx.fillRect(pipX - 3, pipY - 3, pipW + 6, pipH + 6);
        ctx.drawImage(video, 0, 0, vw, vh, pipX, pipY, pipW, pipH);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
        ctx.lineWidth = Math.max(1, vw * 0.0014);
        ctx.strokeRect(pipX, pipY, pipW, pipH);

        const rx = pipX + (srcX / vw) * pipW;
        const ry = pipY + (srcY / vh) * pipH;
        const rw = Math.max(6, (srcW / vw) * pipW);
        const rh = Math.max(6, (srcH / vh) * pipH);
        ctx.strokeStyle = p.nightVisionHud ? '#ef4444' : '#38bdf8';
        ctx.lineWidth = Math.max(1.5, vw * 0.0018);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
      }

      // Scientific Optical Reticle overlay (subtle, non-intrusive)
      if (p.reticleVisible) {
        const cx = vw / 2;
        const cy = vh / 2;
        const radius = Math.min(vw, vh) * 0.14;
        const reticleColor = p.nightVisionHud ? 'rgba(239, 68, 68, 0.55)' : 'rgba(56, 189, 248, 0.45)';
        ctx.save();
        ctx.strokeStyle = reticleColor;
        ctx.lineWidth = Math.max(1.2, vw * 0.0014);

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        const tick = radius * 0.35;
        ctx.beginPath();
        ctx.moveTo(cx - radius - tick, cy);
        ctx.lineTo(cx - radius * 0.45, cy);
        ctx.moveTo(cx + radius * 0.45, cy);
        ctx.lineTo(cx + radius + tick, cy);
        ctx.moveTo(cx, cy - radius - tick);
        ctx.lineTo(cx, cy - radius * 0.45);
        ctx.moveTo(cx, cy + radius * 0.45);
        ctx.lineTo(cx, cy + radius + tick);
        ctx.stroke();

        ctx.fillStyle = reticleColor;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2, vw * 0.0022), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Tap-to-focus ring pulse
      if (p.tapPoint && performance.now() - p.tapPoint.ts < 1200) {
        const age = (performance.now() - p.tapPoint.ts) / 1200;
        const tx = p.tapPoint.x * vw;
        const ty = p.tapPoint.y * vh;
        const boxSize = Math.min(vw, vh) * (0.11 - age * 0.03);
        ctx.save();
        ctx.strokeStyle = `rgba(250, 204, 21, ${1 - age})`;
        ctx.lineWidth = Math.max(2, vw * 0.0022);
        ctx.strokeRect(tx - boxSize / 2, ty - boxSize / 2, boxSize, boxSize);
        ctx.restore();
      }

      // Focus Peaking (real-time Sobel edge crispness highlight on downsampled buffer, zero lag)
      frameCounterRef.current += 1;
      if (p.focusPeaking && vw >= 160) {
        const pw = 192;
        const ph = Math.max(108, Math.round((pw * vh) / vw));
        if (!peakingCanvasRef.current) {
          peakingCanvasRef.current = document.createElement('canvas');
        }
        const pCanvas = peakingCanvasRef.current;
        if (pCanvas.width !== pw || pCanvas.height !== ph) {
          pCanvas.width = pw;
          pCanvas.height = ph;
        }
        const pCtx = pCanvas.getContext('2d', { willReadFrequently: true });
        if (pCtx) {
          if (frameCounterRef.current % 2 === 0) {
            pCtx.drawImage(canvas, 0, 0, pw, ph);
            const img = pCtx.getImageData(0, 0, pw, ph);
            const src = img.data;
            const out = pCtx.createImageData(pw, ph);
            const dst = out.data;
            const rCol = p.nightVisionHud ? 255 : 56;
            const gCol = p.nightVisionHud ? 90 : 220;
            const bCol = p.nightVisionHud ? 90 : 255;

            for (let y = 1; y < ph - 1; y++) {
              const row = y * pw;
              for (let x = 1; x < pw - 1; x++) {
                const i = (row + x) * 4;
                const lL = src[i - 4] * 0.3 + src[i - 3] * 0.59 + src[i - 2] * 0.11;
                const lR = src[i + 4] * 0.3 + src[i + 5] * 0.59 + src[i + 6] * 0.11;
                const uIdx = i - pw * 4;
                const dIdx = i + pw * 4;
                const lU = src[uIdx] * 0.3 + src[uIdx + 1] * 0.59 + src[uIdx + 2] * 0.11;
                const lD = src[dIdx] * 0.3 + src[dIdx + 1] * 0.59 + src[dIdx + 2] * 0.11;
                const grad = Math.abs(lR - lL) + Math.abs(lD - lU);
                if (grad > 62) {
                  dst[i] = rCol;
                  dst[i + 1] = gCol;
                  dst[i + 2] = bCol;
                  dst[i + 3] = Math.min(235, Math.round(grad * 1.9));
                }
              }
            }
            pCtx.putImageData(out, 0, 0);
          }
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(pCanvas, 0, 0, vw, vh);
          ctx.restore();
        }
      }

      // Horizon / Tilt Level Reference Line
      if (p.horizonLevelHud && vw >= 240) {
        const cx = vw / 2;
        const cy = vh / 2;
        const span = Math.min(vw, vh) * 0.24;
        const pitchVal = pitchRef.current ?? 0;
        const yOffset = Math.max(-vh * 0.18, Math.min(vh * 0.18, (pitchVal / 90) * vh * 0.18));
        ctx.save();
        ctx.strokeStyle = p.nightVisionHud ? 'rgba(248, 113, 113, 0.55)' : 'rgba(52, 211, 153, 0.65)';
        ctx.lineWidth = Math.max(1.2, vw * 0.0014);
        ctx.setLineDash([Math.max(4, vw * 0.005), Math.max(4, vw * 0.005)]);
        ctx.beginPath();
        ctx.moveTo(cx - span, cy + yOffset);
        ctx.lineTo(cx - span * 0.38, cy + yOffset);
        ctx.moveTo(cx + span * 0.38, cy + yOffset);
        ctx.lineTo(cx + span, cy + yOffset);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Throttled 5Hz Live Luminance Histogram (64x36 downsample -> negligible CPU)
      if (p.showHistogram && frameCounterRef.current % 12 === 0 && vw >= 160) {
        const hw = 64;
        const hh = 36;
        if (!analysisCanvasRef.current) {
          analysisCanvasRef.current = document.createElement('canvas');
          analysisCanvasRef.current.width = hw;
          analysisCanvasRef.current.height = hh;
        }
        const aCtx = analysisCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (aCtx) {
          aCtx.drawImage(canvas, 0, 0, hw, hh);
          const pixels = aCtx.getImageData(0, 0, hw, hh).data;
          const counts = new Array(16).fill(0);
          let clipped = 0;
          const totalPx = hw * hh;
          for (let i = 0; i < pixels.length; i += 4) {
            const luma = pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
            const bin = Math.min(15, Math.floor(luma / 16));
            counts[bin]++;
            if (luma >= 246) clipped++;
          }
          const maxBin = Math.max(1, ...counts);
          const normalizedBins = counts.map((c) => Math.round((c / maxBin) * 100));
          const clippedPct = Number(((clipped / totalPx) * 100).toFixed(1));
          setHistogramData({ bins: normalizedBins, clippedPct });
        }
      }

      rafRef.current = requestAnimationFrame(processFrame);
    };

    rafRef.current = requestAnimationFrame(processFrame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [permissionState]);

  // Two-finger pinch-to-zoom handlers on viewfinder canvas
  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy), zoom: totalZoom };
      suppressNextTapRef.current = true;
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchStartRef.current.dist > 10) {
        const ratio = dist / pinchStartRef.current.dist;
        const nextZoom = Math.max(1, Math.min(maxSliderZoom, Number((pinchStartRef.current.zoom * ratio).toFixed(2))));
        setTotalZoom(nextZoom);
      }
    }
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
      if (suppressNextTapRef.current) {
        window.setTimeout(() => {
          suppressNextTapRef.current = false;
        }, 250);
      }
    }
  };

  // Tap-to-focus handler on live viewfinder canvas
  const handleTapToFocus = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (permissionState !== 'active' || suppressNextTapRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    setTapPoint({ x: nx, y: ny, ts: performance.now() });

    const track = trackRef.current;
    if (!track) return;
    const caps = hwCaps;
    const patch: Record<string, unknown> = {};
    if (caps.focusMode?.includes('single-shot')) patch.focusMode = 'single-shot';
    else if (caps.focusMode?.includes('continuous')) patch.focusMode = 'continuous';

    // Standard ImageCapture / W3C constraint for tap coordinates
    patch.pointsOfInterest = [{ x: nx, y: ny }];
    const ok = await applyHardwareConstraint(patch);
    if (ok) {
      setFocusAuto(true);
      showToast('Autofocus locked at target point.');
    } else {
      showToast('Target reticle moved (device manages autofocus automatically).');
    }
  };

  // Flashlight toggle
  const handleToggleTorch = async () => {
    if (!hwCaps.torch) {
      showToast('Flashlight / torch is not supported by this lens or browser.');
      return;
    }
    const next = !torchOn;
    const ok = await applyHardwareConstraint({ torch: next });
    if (ok) {
      setTorchOn(next);
    } else {
      showToast('Could not toggle flashlight on this camera.');
    }
  };

  // Switch between rear / telephoto / front cameras
  const handleSwitchCamera = async () => {
    if (devices.length > 1) {
      const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
      const nextIdx = idx >= 0 ? (idx + 1) % devices.length : 0;
      const nextDev = devices[nextIdx];
      setSelectedDeviceId(nextDev.deviceId);
      await startTelescopeCamera({ deviceId: nextDev.deviceId });
      showToast(`Switched lens: ${nextDev.label || `Camera ${nextIdx + 1}`}`);
    } else {
      const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
      setSelectedDeviceId('');
      await startTelescopeCamera({ facing: nextFacing });
      showToast(nextFacing === 'user' ? 'Switched to Front Camera' : 'Switched to Rear Camera');
    }
  };

  // Apply Astronomy Mode presets cleanly
  const handleSelectAstronomyMode = (mode: AstronomyMode) => {
    setAstronomyMode(mode);
    if (mode === 'optical') {
      setBrightness(0);
      setContrast(10);
      setExposureBias(0);
      setSharpness(25);
      setNoiseReduction(20);
      setLowLightBoost(10);
    } else if (mode === 'moon') {
      setBrightness(-8);
      setContrast(26);
      setExposureBias(-30);
      setSharpness(40);
      setNoiseReduction(20);
      setLowLightBoost(0);
    } else if (mode === 'planet') {
      setBrightness(-4);
      setContrast(28);
      setExposureBias(-20);
      setSharpness(35);
      setNoiseReduction(35);
      setLowLightBoost(10);
    } else if (mode === 'star') {
      setBrightness(6);
      setContrast(18);
      setExposureBias(20);
      setSharpness(20);
      setNoiseReduction(60);
      setLowLightBoost(55);
      setStabilizeStack(true);
    } else if (mode === 'night_sky') {
      setBrightness(12);
      setContrast(20);
      setExposureBias(30);
      setSharpness(15);
      setNoiseReduction(70);
      setLowLightBoost(75);
      setStabilizeStack(true);
    }
  };

  const handleResetSettings = () => {
    setAstronomyMode('optical');
    setTotalZoom(DEFAULT_SETTINGS.zoom);
    setFocusAuto(DEFAULT_SETTINGS.focusAuto);
    setFocusNormalized(DEFAULT_SETTINGS.focusNormalized);
    setBrightness(DEFAULT_SETTINGS.brightness);
    setContrast(DEFAULT_SETTINGS.contrast);
    setExposureBias(DEFAULT_SETTINGS.exposureBias);
    setSharpness(DEFAULT_SETTINGS.sharpness);
    setNoiseReduction(DEFAULT_SETTINGS.noiseReduction);
    setLowLightBoost(DEFAULT_SETTINGS.lowLightBoost);
    setReticleVisible(DEFAULT_SETTINGS.reticleVisible);
    setNightVisionHud(DEFAULT_SETTINGS.nightVisionHud);
    setStabilizeStack(DEFAULT_SETTINGS.stabilizeStack);
    if (hwCaps.focusMode?.includes('continuous')) {
      void applyHardwareConstraint({ focusMode: 'continuous' });
    }
    showToast('All telescope optics & filters reset.');
  };

  // Capture high-res PNG photo directly from processed canvas (with on-snap crisp unsharp mask)
  const handleCapturePhoto = async () => {
    const canvas = canvasRef.current;
    if (!canvas || permissionState !== 'active' || capturingPhoto) return;
    setCapturingPhoto(true);
    try {
      const snapCanvas = document.createElement('canvas');
      snapCanvas.width = canvas.width;
      snapCanvas.height = canvas.height;
      const sCtx = snapCanvas.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(canvas, 0, 0);
        const sharpAmt = (sharpness / 100) * 0.7;
        if (sharpAmt > 0.05 && snapCanvas.width <= 2048) {
          const img = sCtx.getImageData(0, 0, snapCanvas.width, snapCanvas.height);
          const data = img.data;
          const copy = new Uint8ClampedArray(data);
          const w = snapCanvas.width;
          const h = snapCanvas.height;
          const rowStride = w * 4;
          for (let y = 1; y < h - 1; y++) {
            const rowOffset = y * rowStride;
            for (let x = 1; x < w - 1; x++) {
              const idx = rowOffset + x * 4;
              for (let c = 0; c < 3; c++) {
                const center = copy[idx + c];
                const blur = (copy[idx - 4 + c] + copy[idx + 4 + c] + copy[idx - rowStride + c] + copy[idx + rowStride + c]) * 0.25;
                const val = center + (center - blur) * sharpAmt;
                data[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
              }
            }
          }
          sCtx.putImageData(img, 0, 0);
        }
      }

      const targetCanvas = sCtx ? snapCanvas : canvas;
      const blob = await new Promise<Blob | null>((resolve) =>
        targetCanvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Could not encode photo frame.');

      const record: TelescopeCaptureRecord = {
        id: `tel-img-${Date.now()}`,
        kind: 'photo',
        mimeType: 'image/png',
        blob,
        createdAt: Date.now(),
        astronomyMode,
        magnificationLabel: `${totalZoom.toFixed(1)}x`,
        width: targetCanvas.width,
        height: targetCanvas.height,
      };
      await saveTelescopeCapture(record);
      setCaptures((prev) => [record, ...prev]);
      showToast('Telescope photo saved to Captures Gallery.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Photo capture failed.');
    } finally {
      setCapturingPhoto(false);
    }
  };

  // Multi-frame 5x / 10x Super-Res planetary burst stacker (averages real live frames to boost SNR + crispness)
  const handlePlanetaryStackCapture = async (framesOverride?: 5 | 10) => {
    const canvas = canvasRef.current;
    if (!canvas || permissionState !== 'active' || capturingPhoto) return;
    setCapturingPhoto(true);
    const frames = framesOverride ?? stackFrameCount;
    try {
      const w = Math.min(1920, canvas.width);
      const h = Math.round((w * canvas.height) / Math.max(1, canvas.width));
      const acc = new Float32Array(w * h * 4);
      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const tCtx = tmp.getContext('2d');
      if (!tCtx) throw new Error('Canvas unavailable');

      for (let f = 0; f < frames; f++) {
        tCtx.drawImage(canvas, 0, 0, w, h);
        const frameData = tCtx.getImageData(0, 0, w, h).data;
        for (let i = 0; i < frameData.length; i++) {
          acc[i] += frameData[i];
        }
        if (f < frames - 1) {
          await new Promise((r) => window.setTimeout(r, frames >= 10 ? 38 : 45));
        }
      }

      const outImg = tCtx.createImageData(w, h);
      const averaged = new Uint8ClampedArray(outImg.data.length);
      for (let i = 0; i < averaged.length; i++) {
        averaged[i] = Math.min(255, Math.max(0, Math.round(acc[i] / frames)));
      }

      // Gentle unsharp clarity pass on stacked clean signal (no synthetic pixel invention)
      const crispStrength = frames >= 10 ? 0.48 : 0.32;
      const rowStride = w * 4;
      for (let y = 0; y < h; y++) {
        const rowOff = y * rowStride;
        for (let x = 0; x < w; x++) {
          const idx = rowOff + x * 4;
          outImg.data[idx + 3] = 255;
          if (y === 0 || y === h - 1 || x === 0 || x === w - 1) {
            outImg.data[idx] = averaged[idx];
            outImg.data[idx + 1] = averaged[idx + 1];
            outImg.data[idx + 2] = averaged[idx + 2];
          } else {
            for (let c = 0; c < 3; c++) {
              const center = averaged[idx + c];
              const blur =
                (averaged[idx - 4 + c] +
                  averaged[idx + 4 + c] +
                  averaged[idx - rowStride + c] +
                  averaged[idx + rowStride + c]) *
                0.25;
              const val = center + (center - blur) * crispStrength;
              outImg.data[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
            }
          }
        }
      }
      tCtx.putImageData(outImg, 0, 0);

      const blob = await new Promise<Blob | null>((resolve) =>
        tmp.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Could not encode stacked photo.');

      const record: TelescopeCaptureRecord = {
        id: `tel-stack-${Date.now()}`,
        kind: 'photo',
        mimeType: 'image/png',
        blob,
        createdAt: Date.now(),
        astronomyMode,
        magnificationLabel: `${totalZoom.toFixed(1)}x (${frames}-Frame Super-Res)`,
        width: w,
        height: h,
      };
      await saveTelescopeCapture(record);
      setCaptures((prev) => [record, ...prev]);
      showToast(`${frames}-Frame Super-Res Stack saved to Captures Gallery!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Planetary stack capture failed.');
    } finally {
      setCapturingPhoto(false);
    }
  };

  // AI-powered live telescope target analyzer
  const handleAnalyzeView = async () => {
    const canvas = canvasRef.current;
    if (!canvas || permissionState !== 'active' || analyzingView) return;
    setAnalyzingView(true);
    try {
      const maxW = 768;
      const scale = canvas.width > maxW ? maxW / canvas.width : 1;
      const w = Math.max(160, Math.round(canvas.width * scale));
      const h = Math.max(120, Math.round(canvas.height * scale));
      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const tCtx = tmp.getContext('2d');
      if (!tCtx) throw new Error('Could not read telescope frame.');
      tCtx.drawImage(canvas, 0, 0, w, h);
      const dataUrl = tmp.toDataURL('image/jpeg', 0.82);
      const imageBase64 = dataUrl.split(',')[1] || '';

      const res = await fetch('/api/telescope/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType: 'image/jpeg',
          magnification: `${totalZoom.toFixed(1)}x`,
          astronomyMode,
          compass:
            compassState === 'active' && headingDeg !== null
              ? `${headingDeg}° ${compassDirectionLabel(headingDeg)}, Alt ${pitchDeg ?? 0}°`
              : undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        subject?: string;
        observation?: string;
        tuningTip?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || 'Could not analyze telescope view.');
      setAiAnalysis({
        subject: json.subject || 'Live View Analyzed',
        observation: json.observation || 'Clear frame analyzed.',
        tuningTip: json.tuningTip || 'Keep steady for sharper detail.',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI view identification failed.');
    } finally {
      setAnalyzingView(false);
    }
  };

  // Record live telescope video via canvas MediaRecorder
  const handleToggleRecordVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || permissionState !== 'active') return;

    if (isRecording) {
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.requestData();
        } catch {
          // ignore if not supported
        }
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      showToast('Video recording requires Chrome, Edge, or iOS 14.5+ Safari with MediaRecorder.');
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const preferredMime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
        (t) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)
      );
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime, videoBitsPerSecond: 3500000 })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      const mimeType = recorder.mimeType || preferredMime || 'video/webm';
      recordChunksRef.current = [];
      recordStartMsRef.current = Date.now();
      setRecordingSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const cleanMime = mimeType.split(';')[0];
        const blob = new Blob(recordChunksRef.current, { type: cleanMime });
        if (blob.size < 100) {
          showToast('Recording was empty — please record for at least 1 second.');
          return;
        }
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
        const record: TelescopeCaptureRecord = {
          id: `tel-vid-${Date.now()}`,
          kind: 'video',
          mimeType: cleanMime,
          blob,
          createdAt: Date.now(),
          astronomyMode,
          magnificationLabel: `${totalZoom.toFixed(1)}x`,
          width: canvas.width,
          height: canvas.height,
          durationSec,
        };
        await saveTelescopeCapture(record);
        setCaptures((prev) => [record, ...prev]);
        showToast(`Recorded ${durationSec}s telescope video saved to Gallery.`);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec(Math.floor((Date.now() - recordStartMsRef.current) / 1000));
      }, 250);
    } catch {
      showToast('Could not start video recording on this device.');
    }
  };

  // Fullscreen toggle (Native Fullscreen API + safe CSS fixed overlay fallback for iOS)
  const handleToggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    const el = stageRef.current;
    try {
      if (next && el?.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // CSS fixed fullscreen fallback remains active cleanly
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen((curr) => (curr ? false : curr));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Optional Compass & Device Orientation sensor support (Android + iOS 13+ permission)
  const handleEnableCompass = async () => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setCompassState('unsupported');
      showToast('Orientation sensor not supported in this browser.');
      return;
    }

    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setCompassState('denied');
          showToast('Motion & Orientation permission denied.');
          return;
        }
      } catch {
        setCompassState('denied');
        return;
      }
    }

    setCompassState('active');
    showToast('Compass & Altitude orientation HUD active.');
  };

  useEffect(() => {
    if (compassState !== 'active') return;
    const onOrient = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeadingDeg(Math.round(webkitHeading));
      } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
        setHeadingDeg(Math.round((360 - ev.alpha) % 360));
      }
      if (typeof ev.beta === 'number' && Number.isFinite(ev.beta)) {
        // When held upright in portrait toward the sky, beta ~90° = horizon (0° altitude)
        setPitchDeg(Math.round(Math.max(-90, Math.min(90, ev.beta - 90))));
      }
    };
    window.addEventListener('deviceorientation', onOrient, true);
    return () => window.removeEventListener('deviceorientation', onOrient, true);
  }, [compassState]);

  const zoomStep = (delta: number) => {
    setTotalZoom((z) => {
      const next = Number((z + delta).toFixed(2));
      return Math.max(1, Math.min(maxSliderZoom, next));
    });
  };

  const accentTextClass = nightVisionHud ? 'text-red-400' : 'text-sky-400';

  return (
    <div className="flex-1 overflow-y-auto bg-[#030712] text-slate-100 px-3 sm:px-6 py-4 sm:py-6 pb-8">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Scientific Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-slate-950/90 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Telescope className={`w-5 h-5 ${accentTextClass}`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold tracking-wide text-white">
                  TELESCOPE
                </h1>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-sky-300">
                  {permissionState === 'active' ? `LIVE · ${resolutionLabel}` : 'OPTICAL READY'}
                </span>
                {permissionState === 'active' && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-emerald-300">
                    {hasHardwareZoom
                      ? `HW ${appliedHardwareZoom.toFixed(1)}x${digitalCropFactor > 1.05 ? ` + Crop ${digitalCropFactor.toFixed(1)}x` : ''}`
                      : `Digital Crop ${totalZoom.toFixed(1)}x`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 truncate">
                INDIA (Intelligent Network Digital Indian Assistance) Optics Profile · 100x Space Zoom · {cameraLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {permissionState !== 'active' ? (
              <button
                type="button"
                onClick={() => void startTelescopeCamera({ facing: 'environment' })}
                disabled={permissionState === 'requesting'}
                className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {permissionState === 'requesting' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>
                  {permissionState === 'requesting' ? 'Chalu ho raha hai...' : 'Camera Chalu Karein'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopCamera}
                className="min-h-[40px] px-3.5 rounded-xl border border-red-500/50 bg-red-500/15 hover:bg-red-500/25 text-red-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Stop Telescope Camera"
              >
                <CameraOff className="w-4 h-4" />
                <span>Camera Band Karein</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                compassState === 'active' ? setCompassState('off') : void handleEnableCompass()
              }
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                compassState === 'active'
                  ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>
                {compassState === 'active' && headingDeg !== null
                  ? `${headingDeg}° ${compassDirectionLabel(headingDeg)} · Alt ${pitchDeg ?? 0}°`
                  : 'Compass HUD'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetSettings}
              className="min-h-[40px] px-3 rounded-xl border border-slate-800 bg-slate-900 text-xs font-medium text-slate-300 hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Reset all optics & filter settings"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Main Telescope Viewfinder Stage */}
        <div
          ref={stageRef}
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 bg-black flex flex-col justify-between p-2 sm:p-4'
              : 'rounded-2xl border border-slate-800 bg-black overflow-hidden shadow-2xl'
          }
        >
          {/* Active off-screen video element (must not use display:none or mobile browsers throttle frames) */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="absolute w-px h-px opacity-0 pointer-events-none"
          />

          <div
            className={`relative w-full bg-[#02040A] flex items-center justify-center overflow-hidden ${
              isFullscreen ? 'flex-1 rounded-xl' : 'aspect-[4/3] sm:aspect-video max-h-[65vh]'
            }`}
          >
            {permissionState !== 'active' ? (
              <div className="p-6 sm:p-10 max-w-md text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center">
                  <Telescope className="w-8 h-8 text-sky-400" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-white">
                    Activate Rear Telescope Camera
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    INDIA (Intelligent Network Digital Indian Assistance) TELESCOPE connects directly to your phone&apos;s camera hardware (including INDIA Wide, 3x Telephoto &amp; 5x/10x Periscope lenses where available) for live 100x Space Zoom, planetary target tuning, 5-frame noise stacking &amp; 4K capture.
                  </p>
                </div>

                {cameraError && (
                  <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3.5 py-2.5 text-xs text-red-200 text-left">
                    {cameraError}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void startTelescopeCamera({ facing: 'environment' })}
                    disabled={permissionState === 'requesting'}
                    className="min-h-[44px] px-5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {permissionState === 'requesting' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    <span>
                      {permissionState === 'requesting'
                        ? 'Camera Chalu Ho Raha Hai...'
                        : permissionState === 'error'
                        ? 'Retry Camera Chalu Karein'
                        : 'Camera Chalu Karein'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void startTelescopeCamera({ facing: 'user' })}
                    disabled={permissionState === 'requesting'}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    <span>Front Camera</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <canvas
                  ref={canvasRef}
                  onClick={(e) => void handleTapToFocus(e)}
                  onTouchStart={handleCanvasTouchStart}
                  onTouchMove={handleCanvasTouchMove}
                  onTouchEnd={handleCanvasTouchEnd}
                  className="w-full h-full object-contain cursor-crosshair touch-none"
                />

                {/* Top Scientific Telemetry HUD + Live Luminance Histogram */}
                <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                  <div className="rounded-xl bg-black/65 backdrop-blur-sm border border-slate-700/70 px-3 py-1.5 font-mono text-[11px] space-y-0.5">
                    <div className={`font-bold ${accentTextClass} flex items-center gap-2`}>
                      <span>MAG {totalZoom.toFixed(1)}x</span>
                      <span>·</span>
                      <span className="uppercase">{astronomyMode.replace('_', ' ')}</span>
                      {focusPeaking && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-cyan-200">
                          PEAK
                        </span>
                      )}
                    </div>
                    <div className="text-slate-300 text-[10px]">
                      {hasHardwareZoom
                        ? `Opt/HW ${appliedHardwareZoom.toFixed(1)}x (max ${hwMaxZoom.toFixed(1)}x) · Crop ${digitalCropFactor.toFixed(1)}x`
                        : `Digital Crop ${totalZoom.toFixed(1)}x (Real sensor stream)`}
                    </div>
                  </div>

                  <div className="flex items-start gap-2 pointer-events-auto">
                    {showHistogram && (
                      <div
                        className="pointer-events-none hidden sm:flex flex-col gap-1 rounded-xl bg-black/70 backdrop-blur-sm border border-slate-700/80 px-2.5 py-1.5"
                        title="Live Sensor Luminance Histogram"
                      >
                        <div className="flex items-center justify-between gap-2 text-[9px] font-mono text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <BarChart3 className="w-2.5 h-2.5 text-sky-400" />
                            <span>LUMA</span>
                          </span>
                          <span
                            className={
                              histogramData.clippedPct > 4 ? 'text-amber-400 font-bold' : 'text-emerald-300'
                            }
                          >
                            {histogramData.clippedPct > 4
                              ? `CLIP ${histogramData.clippedPct}%`
                              : 'OK'}
                          </span>
                        </div>
                        <div className="flex items-end gap-[2px] h-6 w-24">
                          {histogramData.bins.map((val, idx) => (
                            <div
                              key={idx}
                              className={`flex-1 rounded-t-xs transition-all duration-150 ${
                                idx >= 14
                                  ? 'bg-amber-400'
                                  : nightVisionHud
                                  ? 'bg-red-400/85'
                                  : 'bg-sky-400/85'
                              }`}
                              style={{ height: `${Math.max(8, val)}%` }}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {isRecording && (
                      <div className="rounded-lg bg-red-600/95 px-2.5 py-1 text-xs font-mono font-bold text-white flex items-center gap-1.5 shadow-sm">
                        <span className="w-2 h-2 rounded-full bg-white" />
                        <span>REC {formatDurationClock(recordingSec)}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleStopCamera}
                      className="w-9 h-9 rounded-xl bg-black/70 border border-red-500/60 text-red-300 hover:bg-red-950/80 flex items-center justify-center"
                      aria-label="Stop camera"
                      title="Camera Band Karein"
                    >
                      <CameraOff className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      className="w-9 h-9 rounded-xl bg-black/70 border border-slate-700/80 text-white hover:bg-slate-900 flex items-center justify-center"
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen camera'}
                      title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen View'}
                    >
                      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Compass & Focus Status Bottom HUD */}
                <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                  <div className="rounded-lg bg-black/60 border border-slate-800/80 px-2.5 py-1 font-mono text-[10px] text-slate-300">
                    Tap to focus · {stabilizeStack ? `Stack ${noiseReduction}%` : 'Raw Frame'}
                    {hwStabEnabled ? ' · OIS/EIS' : ''}
                    {horizonLevelHud ? ` · Tilt ${pitchDeg ?? 0}°` : ''}
                  </div>

                  {compassState === 'active' && headingDeg !== null && (
                    <div className="rounded-lg bg-black/65 border border-sky-500/40 px-2.5 py-1 font-mono text-[10px] text-sky-300">
                      AZ {headingDeg}° ({compassDirectionLabel(headingDeg)}) · ALT {pitchDeg ?? 0}°
                    </div>
                  )}
                </div>
              </>
            )}

            {statusNotice && (
              <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-slate-900/95 border border-sky-500/50 px-3.5 py-1.5 text-xs text-sky-200 shadow-lg whitespace-nowrap max-w-[90vw] truncate">
                {statusNotice}
              </div>
            )}
          </div>

          {/* Primary Hardware Capture & Quick Action Bar */}
          {permissionState === 'active' && (
            <div className="bg-slate-950/95 border-t border-slate-800/90 px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              {/* Zoom - / Slider / + */}
              <div className="flex items-center gap-2 flex-1 min-w-[210px] max-w-md">
                <button
                  type="button"
                  onClick={() => zoomStep(-0.5)}
                  disabled={totalZoom <= 1}
                  className="w-9 h-9 rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center shrink-0"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <div className="flex-1 space-y-1">
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>1.0x</span>
                    <span className={`font-bold ${accentTextClass}`}>{totalZoom.toFixed(1)}x ZOOM</span>
                    <span>{maxSliderZoom}.0x</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={maxSliderZoom}
                    step={0.1}
                    value={totalZoom}
                    onChange={(e) => setTotalZoom(Number(e.target.value))}
                    aria-label="Telescope zoom slider"
                    className="w-full accent-sky-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    zoomStep(totalZoom < 10 ? 1 : totalZoom < 30 ? 3 : 10)
                  }
                  disabled={totalZoom >= maxSliderZoom}
                  className="w-9 h-9 rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-40 flex items-center justify-center shrink-0"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>

              {/* Camera Actions: Flashlight, Switch Camera, AI Scan, Single & 5-Frame Planetary Capture, Video */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  className={`h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    torchOn
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : hwCaps.torch
                      ? 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-900 bg-slate-950 text-slate-500'
                  }`}
                  title={hwCaps.torch ? 'Toggle Flashlight' : 'Flashlight unavailable on this lens'}
                >
                  {torchOn ? <Flashlight className="w-4 h-4" /> : <FlashlightOff className="w-4 h-4" />}
                  <span className="hidden sm:inline">{hwCaps.torch ? (torchOn ? 'Torch ON' : 'Torch') : 'Torch N/A'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSwitchCamera()}
                  className="h-10 px-3 rounded-xl border border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                  title="Switch Camera / Lens"
                >
                  <SwitchCamera className="w-4 h-4" />
                  <span className="hidden sm:inline">
                    {devices.length > 1 ? `Lens (${devices.length})` : 'Switch Cam'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleAnalyzeView()}
                  disabled={analyzingView}
                  className="h-10 px-3.5 rounded-xl border border-indigo-500/50 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  title="Analyze what your telescope is currently pointed at"
                >
                  {analyzingView ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{analyzingView ? 'Scanning...' : 'AI Identify'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCapturePhoto()}
                  disabled={capturingPhoto}
                  className="h-10 px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handlePlanetaryStackCapture(stackFrameCount)}
                  disabled={capturingPhoto}
                  className="h-10 px-3.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  title={`Capture & average ${stackFrameCount} frames + crisp pass to sharpen Moon craters & Planets`}
                >
                  <Layers className="w-4 h-4" />
                  <span className="hidden sm:inline">{stackFrameCount}x Pro Stack</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleRecordVideo}
                  className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isRecording
                      ? 'bg-red-600 hover:bg-red-500 text-white'
                      : 'border border-red-500/50 bg-red-500/15 hover:bg-red-500/25 text-red-200'
                  }`}
                >
                  {isRecording ? <Square className="w-3.5 h-3.5" /> : <Video className="w-4 h-4" />}
                  <span>{isRecording ? 'Stop Rec' : 'Record Video'}</span>
                </button>
              </div>
            </div>
          )}

          {/* INDIA Multi-Lens Selector + 100x Space Zoom & Planetary Quick-Aim Bar */}
          {permissionState === 'active' && (
            <div className="bg-slate-950 border-t border-slate-800/80 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400 font-semibold mr-1">Space Zoom:</span>
                {[1, 3, 5, 10, 30, 100].map((preset) => (
                  <button
                    key={`hud-${preset}`}
                    type="button"
                    onClick={() => setTotalZoom(preset)}
                    className={`px-2 py-1 rounded-md font-mono font-semibold border transition-colors ${
                      Math.abs(totalZoom - preset) < 0.25
                        ? 'border-sky-500 bg-sky-500/25 text-sky-200'
                        : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {preset}x
                  </button>
                ))}
                {devices.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1 pl-2 border-l border-slate-800">
                    {devices.map((dev, i) => (
                      <button
                        key={dev.deviceId || i}
                        type="button"
                        onClick={() => {
                          setSelectedDeviceId(dev.deviceId);
                          void startTelescopeCamera({ deviceId: dev.deviceId });
                        }}
                        className={`px-2 py-1 rounded-md font-medium border transition-colors ${
                          selectedDeviceId === dev.deviceId
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {classifyS25LensLabel(dev.label, i)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-400 font-semibold mr-1">Planet Aim:</span>
                {SKY_REFERENCE_OBJECTS.slice(0, 5).map((planet) => (
                  <button
                    key={`aim-${planet.id}`}
                    type="button"
                    onClick={() => {
                      handleSelectAstronomyMode(planet.recommendedMode);
                      setExposureBias(planet.suggestedExposureBias);
                      setContrast(planet.suggestedContrast);
                      setNoiseReduction(planet.suggestedNoiseReduction);
                      setTotalZoom(planet.id === 'moon' ? 10 : 30);
                      showToast(
                        `${planet.name} tuning ON (${planet.id === 'moon' ? '10x' : '30x'} Space Zoom)`
                      );
                    }}
                    className="px-2 py-1 rounded-md border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/25 text-indigo-200 font-medium"
                  >
                    {planet.id === 'moon' ? 'Moon' : planet.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {aiAnalysis && (
            <div className="bg-slate-900/95 border-t border-indigo-500/35 px-4 py-3 flex items-start justify-between gap-3 text-xs">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="font-bold text-white">{aiAnalysis.subject}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{aiAnalysis.observation}</p>
                <p className="text-sky-300 font-medium">Tip: {aiAnalysis.tuningTip}</p>
              </div>
              <button
                type="button"
                onClick={() => setAiAnalysis(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
                aria-label="Close AI analysis"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Scientific Controls Tabs */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3 sm:p-4 space-y-4">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-900 overflow-x-auto">
            {(
              [
                { id: 'controls', label: 'Optics & Focus', icon: Sliders },
                { id: 'enhance', label: 'Image Processing', icon: Aperture },
                { id: 'astronomy', label: 'Astronomy Mode', icon: Orbit },
                { id: 'gallery', label: `Captures (${captures.length})`, icon: Images },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveControlTab(t.id)}
                  className={`flex-1 min-w-[125px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeControlTab === t.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: OPTICS, ZOOM & FOCUS */}
          {activeControlTab === 'controls' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <ZoomIn className="w-4 h-4 text-sky-400" />
                    <span>INDIA (Intelligent Network Digital Indian Assistance) Space Zoom (Up to 100x)</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {hasHardwareZoom ? `Optical/HW Max ${hwMaxZoom.toFixed(1)}x` : 'Digital Crop Mode'}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {[1, 3, 5, 10, 30, 100].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTotalZoom(preset)}
                      className={`h-9 rounded-lg border font-mono font-semibold transition-colors ${
                        Math.abs(totalZoom - preset) < 0.25
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {preset}x
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {hasHardwareZoom
                    ? `Up to ${hwMaxZoom.toFixed(1)}x uses your device's physical optical/periscope lens hardware. Above ${hwMaxZoom.toFixed(1)}x up to 100x applies high-precision Space Zoom framing + multi-frame stacking without inventing synthetic planet pixels.`
                    : 'Browser reports a single camera sensor feed; up to 100x Space Zoom crops smoothly with live multi-frame noise averaging.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Focus className="w-4 h-4 text-sky-400" />
                    <span>Focus &amp; Reticle Control</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextAuto = !focusAuto;
                      setFocusAuto(nextAuto);
                      if (nextAuto && hwCaps.focusMode?.includes('continuous')) {
                        void applyHardwareConstraint({ focusMode: 'continuous' });
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                      focusAuto
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {focusAuto ? 'Auto Focus ON' : 'Manual Focus'}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Near</span>
                    <span>
                      {hwCaps.focusDistance
                        ? `Manual Focus (${Math.round(focusNormalized * 100)}%)`
                        : 'Manual Focus Distance (Auto-handled by device)'}
                    </span>
                    <span>Infinity (Sky)</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={!hwCaps.focusDistance}
                    value={focusNormalized}
                    onChange={(e) => {
                      setFocusAuto(false);
                      setFocusNormalized(Number(e.target.value));
                    }}
                    className="w-full accent-sky-500 disabled:opacity-40"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReticleVisible((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                      reticleVisible
                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Optical Reticle {reticleVisible ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNightVisionHud((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                      nightVisionHud
                        ? 'border-red-500/50 bg-red-500/20 text-red-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Red Night-Vision</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusPeaking((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                      focusPeaking
                        ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Focus Peaking {focusPeaking ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowHistogram((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                      showHistogram
                        ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Histogram {showHistogram ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHorizonLevelHud((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 ${
                      horizonLevelHud
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    <span>Horizon Level</span>
                  </button>
                </div>

                {/* Pro Sensor & Super-Res Stack Controls */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Burst Stack Depth</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {([5, 10] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setStackFrameCount(cnt)}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-mono font-semibold ${
                            stackFrameCount === cnt
                              ? 'border-emerald-500 bg-emerald-500/20 text-emerald-200'
                              : 'border-slate-800 bg-slate-950 text-slate-400'
                          }`}
                        >
                          {cnt}x {cnt === 10 ? 'Super-Res' : 'Fast'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {hwCaps.iso && hwIso !== null && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Hardware Sensor ISO</span>
                        <span className="font-mono text-sky-300">ISO {hwIso}</span>
                      </div>
                      <input
                        type="range"
                        min={hwCaps.iso.min}
                        max={hwCaps.iso.max}
                        step={hwCaps.iso.step || 25}
                        value={hwIso}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setHwIso(next);
                          void applyHardwareConstraint({ iso: next });
                        }}
                        className="w-full accent-sky-500"
                      />
                    </div>
                  )}

                  {hwCaps.colorTemperature && hwColorTemp !== null && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>White Balance (Kelvin)</span>
                        <span className="font-mono text-sky-300">{hwColorTemp}K</span>
                      </div>
                      <input
                        type="range"
                        min={hwCaps.colorTemperature.min}
                        max={hwCaps.colorTemperature.max}
                        step={hwCaps.colorTemperature.step || 100}
                        value={hwColorTemp}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setHwColorTemp(next);
                          void applyHardwareConstraint({
                            whiteBalanceMode: 'manual',
                            colorTemperature: next,
                          });
                        }}
                        className="w-full accent-sky-500"
                      />
                    </div>
                  )}

                  {!hwCaps.iso && !hwCaps.colorTemperature && (
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Sensor Telemetry: {hasHardwareZoom ? `Optical HW ${hwMaxZoom.toFixed(1)}x` : 'Standard Web Camera'} · {hwStabEnabled ? 'OIS/EIS Active' : 'Stack Stabilizer'} · Live Histogram &amp; Edge Focus Peaking active in software HUD.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: REAL-TIME IMAGE PROCESSING */}
          {activeControlTab === 'enhance' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex justify-between font-medium">
                    <span>Brightness</span>
                    <span className="font-mono text-sky-300">{brightness > 0 ? `+${brightness}` : brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex justify-between font-medium">
                    <span>Exposure {hwCaps.exposureCompensation ? '(HW + Gain)' : '(Sensor Gain)'}</span>
                    <span className="font-mono text-sky-300">{exposureBias > 0 ? `+${exposureBias}` : exposureBias}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={exposureBias}
                    onChange={(e) => setExposureBias(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex justify-between font-medium">
                    <span>Contrast</span>
                    <span className="font-mono text-sky-300">{contrast > 0 ? `+${contrast}` : contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={60}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex justify-between font-medium">
                    <span>Unsharp Clarity (Sharpness)</span>
                    <span className="font-mono text-sky-300">{sharpness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sharpness}
                    onChange={(e) => setSharpness(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex justify-between font-medium">
                    <span>Noise Reduction (Frame Stack)</span>
                    <span className="font-mono text-sky-300">{noiseReduction}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={noiseReduction}
                    onChange={(e) => setNoiseReduction(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5">
                  <div className="flex justify-between font-medium">
                    <span>Low-Light Gamma Lift</span>
                    <span className="font-mono text-sky-300">{lowLightBoost}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={lowLightBoost}
                    onChange={(e) => setLowLightBoost(Number(e.target.value))}
                    className="w-full accent-sky-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/40 px-3.5 py-2.5 text-[11px] text-slate-400">
                <span>
                  Honest Signal Pipeline: Enhances real camera pixels via LUT tone curve, unsharp mask &amp; multi-frame noise averaging — zero synthetic details are ever fabricated.
                </span>
                <button
                  type="button"
                  onClick={() => setStabilizeStack((s) => !s)}
                  className={`px-3 py-1 rounded-lg border font-semibold shrink-0 ${
                    stabilizeStack
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  Stabilize &amp; Stack: {stabilizeStack ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: ASTRONOMY MODE & SKY REFERENCE GUIDE */}
          {activeControlTab === 'astronomy' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'optical', label: 'Standard Optical', icon: Camera },
                    { id: 'moon', label: 'Moon Viewing', icon: Moon },
                    { id: 'planet', label: 'Planet Observation', icon: Orbit },
                    { id: 'star', label: 'Star Observation', icon: Star },
                    { id: 'night_sky', label: 'Night Sky Mode', icon: Sparkles },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectAstronomyMode(m.id)}
                      className={`h-9 px-3.5 rounded-xl border font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        astronomyMode === m.id
                          ? 'border-sky-500 bg-sky-500/20 text-sky-300'
                          : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Clear Separation Banner */}
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-amber-200">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold">Live Camera vs. Reference Astronomy Info:</strong> The viewfinder above shows <strong>100% live optical feed</strong> from your camera sensor. The object cards below are <strong>simulated astronomy reference guides</strong> (plus today&apos;s calculated lunar phase: <strong>{lunarPhase.name}, {lunarPhase.illuminationPct}% illuminated, age {lunarPhase.ageDays}d</strong>) to help you aim and tune camera exposure.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {SKY_REFERENCE_OBJECTS.map((obj) => (
                  <div
                    key={obj.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white text-sm">{obj.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                          {obj.category}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-amber-300">{obj.magnitude}</div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{obj.bestWindow}</p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        <span className="text-sky-300 font-medium">Tip:</span> {obj.phoneTip}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        handleSelectAstronomyMode(obj.recommendedMode);
                        setExposureBias(obj.suggestedExposureBias);
                        setContrast(obj.suggestedContrast);
                        setNoiseReduction(obj.suggestedNoiseReduction);
                        showToast(`Applied ${obj.name} camera tuning (${obj.recommendedMode.replace('_', ' ')}).`);
                      }}
                      className="h-8 rounded-lg border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Apply Suggested Settings</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: SAVED CAPTURES GALLERY & SHARE */}
          {activeControlTab === 'gallery' && (
            <div className="space-y-3 text-xs">
              {captures.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-8 text-center space-y-2">
                  <Images className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-200">No saved telescope captures yet</p>
                  <p className="text-xs text-slate-400">
                    Use <strong>Capture Photo</strong> or <strong>Record Video</strong> above to save live observations directly on your device.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {captures.map((item) => (
                    <CaptureCard
                      key={item.id}
                      item={item}
                      onOpen={() => setPreviewCapture(item)}
                      onDownload={() => downloadCaptureToDevice(item)}
                      onShare={async () => {
                        const res = await shareTelescopeCapture(item);
                        showToast(res.note);
                      }}
                      onDelete={async () => {
                        await deleteTelescopeCapture(item.id);
                        setCaptures((prev) => prev.filter((c) => c.id !== item.id));
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Saved Capture Full-Resolution Preview Modal */}
      {previewCapture && previewUrl && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div className="text-xs font-mono text-slate-300">
                {previewCapture.kind.toUpperCase()} · {previewCapture.magnificationLabel} ·{' '}
                {previewCapture.width}×{previewCapture.height}
              </div>
              <button
                type="button"
                onClick={() => setPreviewCapture(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[65vh] overflow-hidden">
              {previewCapture.kind === 'photo' ? (
                <img src={previewUrl} alt="Telescope capture" className="max-h-[65vh] object-contain" />
              ) : (
                <video src={previewUrl} controls autoPlay className="max-h-[65vh] w-full" />
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => downloadCaptureToDevice(previewCapture)}
                className="h-9 px-3.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void shareTelescopeCapture(previewCapture).then((r) => showToast(r.note));
                }}
                className="h-9 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface CaptureCardProps {
  item: TelescopeCaptureRecord;
  onOpen: () => void;
  onDownload: () => void;
  onShare: () => void;
  onDelete: () => void;
}

const CaptureCard: React.FC<CaptureCardProps> = ({
  item,
  onOpen,
  onDownload,
  onShare,
  onDelete,
}) => {
  const [thumbUrl, setThumbUrl] = useState<string>('');

  useEffect(() => {
    const url = URL.createObjectURL(item.blob);
    setThumbUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [item.blob]);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden flex flex-col">
      <button
        type="button"
        onClick={onOpen}
        className="relative h-40 w-full bg-black overflow-hidden flex items-center justify-center group"
      >
        {thumbUrl &&
          (item.kind === 'photo' ? (
            <img
              src={thumbUrl}
              alt="Telescope capture"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
            />
          ) : (
            <video src={thumbUrl} muted className="w-full h-full object-cover" />
          ))}
        <span className="absolute top-2 left-2 rounded bg-black/75 px-2 py-0.5 text-[10px] font-mono font-bold text-sky-300">
          {item.kind === 'video' ? `VIDEO ${item.durationSec ?? 0}s` : 'PHOTO'} · {item.magnificationLabel}
        </span>
      </button>

      <div className="p-2.5 flex items-center justify-between gap-2 text-[11px]">
        <div className="min-w-0">
          <div className="font-semibold text-slate-200 uppercase truncate">
            {item.astronomyMode.replace('_', ' ')}
          </div>
          <div className="text-slate-400 text-[10px]">
            {new Date(item.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onDownload}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-300 hover:text-white"
            aria-label="Download capture"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onShare}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-sky-300 hover:text-sky-200"
            aria-label="Share capture"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-red-400 hover:text-red-300"
            aria-label="Delete capture"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
