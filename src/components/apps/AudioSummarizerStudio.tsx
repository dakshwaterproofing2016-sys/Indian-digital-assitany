import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Check, Copy, Loader2, Mic, Share2, Square, Trash2, Upload } from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { isPermissionAllowed } from '../../utils/permissionsStore';

interface AudioSummaryResult {
  detectedLanguage: string;
  summaryBullets: string[];
  actionItems: string[];
  speakersTone: string;
  transcript: string;
}

export const AudioSummarizerStudio: React.FC = () => {
  const [fileName, setFileName] = useState('');
  const [mimeType, setMimeType] = useState('audio/mp3');
  const [audioBase64, setAudioBase64] = useState('');
  const [audioPreviewUrl, setAudioPreviewUrl] = useState('');
  const [language, setLanguage] = useState('hinglish');
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AudioSummaryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const previewUrlRef = useRef('');

  useEffect(() => {
    if (!recording) {
      setRecSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    return () => {
      try {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const setPreviewObjectUrl = (nextUrl: string) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = nextUrl;
    setAudioPreviewUrl(nextUrl);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 14 * 1024 * 1024) {
      setError('Audio file 14MB se chhoti rakhein.');
      return;
    }
    setFileName(file.name);
    setMimeType(file.type || 'audio/mp3');
    setPreviewObjectUrl(URL.createObjectURL(file));
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      setAudioBase64(b64);
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const toggleRecording = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!isPermissionAllowed('microphone')) {
      setError('Microphone permission Profile me band hai. Record karne ke liye Profile -> App Permissions me Microphone ON karein.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        setFileName('live-voice-note.webm');
        setMimeType(blob.type || 'audio/webm');
        setPreviewObjectUrl(URL.createObjectURL(blob));
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          setAudioBase64(b64);
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      setError(null);
    } catch {
      setError('Microphone permission allow karein recording ke liye.');
    }
  };

  const handleClearAudio = () => {
    setFileName('');
    setAudioBase64('');
    setPreviewObjectUrl('');
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSummarize = async () => {
    if (!audioBase64) {
      setError('Pehle audio file upload karein ya mic se record karein.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<AudioSummaryResult>('/api/features/audio-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType, language, fileName }),
      });
      setResult(data);
    } catch (err: any) {
      setError(err?.message || 'Audio summarize nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const formattedResultText = result
    ? `Summary (${result.detectedLanguage}):\n${result.summaryBullets
        .map((b) => `- ${b}`)
        .join('\n')}${
        result.actionItems.length > 0
          ? `\n\nAction Items:\n${result.actionItems.map((a) => `- ${a}`).join('\n')}`
          : ''
      }\n\nTranscript:\n${result.transcript}`
    : '';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-600/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
            <AudioLines className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Audio &amp; Voice Note Summarizer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              WhatsApp voice notes, lectures ya meeting recordings ka 5-point summary &amp; transcript
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
          onChange={handleFilePick}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4 text-blue-600" />
            <span>Upload Audio (.mp3/.wav/.m4a)</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleRecording()}
            className={`h-11 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
              recording
                ? 'bg-red-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4 text-rose-500" />}
            <span>{recording ? `Stop (${formatDuration(recSeconds)})` : 'Record Live Voice Note'}</span>
          </button>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-900 dark:text-white"
          >
            <option value="hinglish">Output: Hinglish</option>
            <option value="Hindi">Output: Hindi</option>
            <option value="English">Output: English</option>
          </select>

          <button
            type="button"
            disabled={loading || !audioBase64}
            onClick={() => void handleSummarize()}
            className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <AudioLines className="w-4 h-4" />}
            <span>Summarize Audio</span>
          </button>
        </div>

        {fileName && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                Ready: {fileName}
              </span>
              <button
                type="button"
                onClick={handleClearAudio}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600 font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
            {audioPreviewUrl && <audio controls src={audioPreviewUrl} className="w-full h-9" />}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-slate-500 dark:text-slate-400">
              Detected: <strong className="text-slate-900 dark:text-white">{result.detectedLanguage}</strong> · Tone:{' '}
              <strong className="text-slate-900 dark:text-white">{result.speakersTone}</strong>
            </div>
            <div className="flex items-center gap-2">
              {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                <button
                  type="button"
                  onClick={() => void navigator.share({ title: 'Audio Summary', text: formattedResultText }).catch(() => {})}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(formattedResultText);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1600);
                  } catch {
                    // ignore
                  }
                }}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy All'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-bold text-slate-900 dark:text-white text-sm">Key Summary Points</div>
            <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-200">
              {result.summaryBullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>

          {result.actionItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold text-emerald-700 dark:text-emerald-400 text-sm">Action Items</div>
              <ul className="list-disc pl-5 space-y-1 text-slate-700 dark:text-slate-200">
                {result.actionItems.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">Full Transcript</div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {result.transcript}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
