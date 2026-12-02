import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  FileText,
  Images,
  RefreshCw,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { AppPermissionsState } from '../utils/permissionsStore';

interface MediaUploadChooserModalProps {
  open: boolean;
  permissions: AppPermissionsState;
  onClose: () => void;
  onFilesPicked: (files: File[]) => Promise<void> | void;
  onOpenProfilePermissions: () => void;
}

export const MediaUploadChooserModal: React.FC<MediaUploadChooserModalProps> = ({
  open,
  permissions,
  onClose,
  onFilesPicked,
  onOpenProfilePermissions,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const docsInputRef = useRef<HTMLInputElement | null>(null);
  const camPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const camVideoInputRef = useRef<HTMLInputElement | null>(null);

  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [recordingVideo, setRecordingVideo] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopCameraStream = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecordingVideo(false);
    setRecordSeconds(0);
  };

  useEffect(() => {
    if (!open) {
      stopCameraStream();
      setLiveCameraOpen(false);
      setCameraError(null);
      setPermissionNotice(null);
    }
    return () => {
      stopCameraStream();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onTrigger = (ev: Event) => {
      const target = (ev as CustomEvent<{ mode?: 'camera-photo' | 'camera-video' | 'gallery' }>).detail?.mode;
      if (!target) return;
      if (target === 'camera-photo' || target === 'camera-video') {
        if (!permissions.camera) {
          setPermissionNotice('Camera permission Profile me band hai. Istemal karne ke liye Profile me Camera ON karein.');
          return;
        }
        void startLiveCamera(facingMode);
      } else if (target === 'gallery') {
        if (!permissions.gallery) {
          setPermissionNotice('Phone Gallery permission Profile me band hai. Istemal karne ke liye Profile me Gallery ON karein.');
          return;
        }
        galleryInputRef.current?.click();
      }
    };
    window.addEventListener('india-media-chooser-trigger', onTrigger);
    return () => window.removeEventListener('india-media-chooser-trigger', onTrigger);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, permissions.camera, permissions.gallery, facingMode]);

  const startLiveCamera = async (mode: 'environment' | 'user') => {
    if (!permissions.camera) {
      setPermissionNotice('Camera permission Profile me band hai. Istemal karne ke liye Profile me Camera ON karein.');
      return;
    }
    setPermissionNotice(null);
    setCameraError(null);
    stopCameraStream();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live browser camera unavailable — neeche Device Camera option use karein.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 40);
    } catch {
      setCameraError('Browser camera nahi khul paya. Phone ka native Camera button try karein.');
    }
  };

  const handleSnapLivePhoto = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `india-camera-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        stopCameraStream();
        setLiveCameraOpen(false);
        setAttaching(true);
        void Promise.resolve(onFilesPicked([file])).finally(() => {
          setAttaching(false);
          onClose();
        });
      },
      'image/jpeg',
      0.88
    );
  };

  const handleToggleLiveVideoRecord = async () => {
    if (recordingVideo && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setCameraError('Video recording browser me support nahi hai — Phone Camera button use karein.');
      return;
    }
    try {
      let recordStream = streamRef.current;
      if (permissions.microphone && navigator.mediaDevices?.getUserMedia) {
        try {
          const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const combined = new MediaStream([
            ...streamRef.current.getVideoTracks(),
            ...audioStream.getAudioTracks(),
          ]);
          recordStream = combined;
        } catch {
          // record video-only if audio fails
        }
      }
      const mimeType = MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4';
      const rec = new MediaRecorder(recordStream, mimeType ? { mimeType } : undefined);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setRecordingVideo(false);
        setRecordSeconds(0);
        recordStream.getAudioTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        if (blob.size > 500) {
          const ext = (mimeType || '').includes('mp4') ? 'mp4' : 'webm';
          const file = new File([blob], `india-video-${Date.now()}.${ext}`, {
            type: mimeType || 'video/webm',
          });
          stopCameraStream();
          setLiveCameraOpen(false);
          setAttaching(true);
          void Promise.resolve(onFilesPicked([file])).finally(() => {
            setAttaching(false);
            onClose();
          });
        }
      };
      recorderRef.current = rec;
      rec.start(250);
      setRecordingVideo(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setCameraError('Video recording start nahi ho payi.');
    }
  };

  if (!open) return null;

  const handleNativeInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length > 0) {
      setAttaching(true);
      try {
        await Promise.resolve(onFilesPicked(picked));
      } finally {
        setAttaching(false);
        onClose();
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-upload-chooser-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <input
        ref={camPhotoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeInput}
        className="hidden"
      />
      <input
        ref={camVideoInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={handleNativeInput}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        onChange={handleNativeInput}
        className="hidden"
      />
      <input
        ref={docsInputRef}
        type="file"
        multiple
        accept="application/pdf,text/*,.csv,.json,.md,.ts,.tsx,.js,.py"
        onChange={handleNativeInput}
        className="hidden"
      />

      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-cyan-400/35 bg-white dark:bg-[#05102C] text-slate-900 dark:text-white shadow-2xl p-4 sm:p-5 space-y-4">
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 id="media-upload-chooser-title" className="font-display text-base font-bold">
              Photo aur Video Upload Karein
            </h2>
            <p className="text-xs text-slate-500 dark:text-sky-200/75">
              Camera ya Phone ki Gallery me se koi ek option chunein
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload options"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-sky-400/25 flex items-center justify-center text-slate-500 dark:text-sky-200 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {attaching && (
          <div className="rounded-2xl border border-sky-400/35 bg-sky-50 dark:bg-[#081A45] p-3 text-xs text-sky-800 dark:text-sky-200 flex items-center gap-2.5">
            <span className="w-4 h-4 rounded-full border-2 border-sky-500 border-t-transparent animate-spin shrink-0" />
            <span>Photo / Video safe mode me attach ho raha hai...</span>
          </div>
        )}

        {permissionNotice && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>{permissionNotice}</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfilePermissions();
              }}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold shrink-0"
            >
              Profile
            </button>
          </div>
        )}

        {liveCameraOpen ? (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] border border-sky-400/30">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="w-full h-full object-cover"
              />
              {recordingVideo && (
                <div className="absolute top-3 left-3 rounded-lg bg-red-600/90 text-white px-2.5 py-1 text-xs font-semibold tabular-nums">
                  REC {recordSeconds}s
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  void startLiveCamera(next);
                }}
                aria-label="Flip camera"
                className="absolute top-3 right-3 w-10 h-10 rounded-full bg-slate-900/75 text-white flex items-center justify-center"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSnapLivePhoto}
                disabled={recordingVideo}
                className="h-11 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                <span>Photo Khinchein</span>
              </button>
              <button
                type="button"
                onClick={() => void handleToggleLiveVideoRecord()}
                className={`h-11 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-2 ${
                  recordingVideo ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {recordingVideo ? <Square className="w-4 h-4 fill-current" /> : <Video className="w-4 h-4" />}
                <span>{recordingVideo ? 'Stop Video' : 'Video Record'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                setLiveCameraOpen(false);
              }}
              className="w-full h-10 rounded-xl border border-slate-200 dark:border-sky-400/25 text-xs font-semibold text-slate-600 dark:text-sky-200"
            >
              Wapas Upload Options par jayein
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {cameraError && (
              <p className="text-xs text-rose-600 dark:text-rose-300 px-1">{cameraError}</p>
            )}

            {/* Option 1: Camera (Photo & Video) */}
            <div className="rounded-2xl border border-slate-200 dark:border-sky-400/25 divide-y divide-slate-200 dark:divide-sky-400/15 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  if (!permissions.camera) {
                    setPermissionNotice('Camera permission Profile me band hai. Istemal karne ke liye Profile me Camera ON karein.');
                    return;
                  }
                  camPhotoInputRef.current?.click();
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#0A1B45] transition-colors min-h-[58px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-sky-500/15 text-sky-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">Camera (Photo)</span>
                    <span className="block text-xs text-slate-500 dark:text-sky-200/70">
                      Seedhe phone camera se photo khinch kar upload karein
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!permissions.camera) {
                    setPermissionNotice('Camera permission Profile me band hai. Istemal karne ke liye Profile me Camera ON karein.');
                    return;
                  }
                  camVideoInputRef.current?.click();
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#0A1B45] transition-colors min-h-[58px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                    <Video className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">Camera (Video)</span>
                    <span className="block text-xs text-slate-500 dark:text-sky-200/70">
                      Seedhe camera se naya video record karke upload karein
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => void startLiveCamera(facingMode)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#0A1B45] transition-colors min-h-[48px]"
              >
                <span className="text-xs font-semibold text-sky-600 dark:text-cyan-300">
                  Ya App ke andar Live Camera Preview kholein
                </span>
                <ChevronRight className="w-4 h-4 text-sky-500 shrink-0" />
              </button>
            </div>

            {/* Option 2: Phone ki Gallery (Photo & Video) + Documents */}
            <div className="rounded-2xl border border-slate-200 dark:border-sky-400/25 divide-y divide-slate-200 dark:divide-sky-400/15 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  if (!permissions.gallery) {
                    setPermissionNotice('Phone Gallery permission Profile me band hai. Istemal karne ke liye Profile me Gallery ON karein.');
                    return;
                  }
                  galleryInputRef.current?.click();
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#0A1B45] transition-colors min-h-[58px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Images className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">Phone ki Gallery</span>
                    <span className="block text-xs text-slate-500 dark:text-sky-200/70">
                      Gallery se purane photos aur videos chunein
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!permissions.gallery) {
                    setPermissionNotice('Files/Gallery permission Profile me band hai. Profile me Gallery ON karein.');
                    return;
                  }
                  docsInputRef.current?.click();
                }}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#0A1B45] transition-colors min-h-[54px]"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">PDF &amp; Documents</span>
                    <span className="block text-xs text-slate-500 dark:text-sky-200/70">
                      PDF, text, CSV ya code file attach karein
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
