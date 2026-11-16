import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  RefreshCw,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { resilientJsonFetch } from '../utils/resilientFetch';
import { LanguagePreference, VoicePreset, WebSource } from '../types/aether';
import { MarkdownRenderer } from './MarkdownRenderer';

type SearchCategory = 'all' | 'news' | 'prices' | 'tech' | 'study';

interface SearchEngineViewProps {
  language: LanguagePreference;
  voice?: VoicePreset;
  onContinueInChat: (query: string, answer: string, sources: WebSource[]) => void;
}

interface SearchResultPayload {
  answer: string;
  webSources: WebSource[];
  searchQueries: string[];
  relatedQuestions?: string[];
  fallbackUsed?: boolean;
}

const RECENT_KEY = 'india_recent_searches_v1';

const CATEGORY_TABS: Array<{ id: SearchCategory; label: string }> = [
  { id: 'all', label: 'All Web' },
  { id: 'news', label: 'Latest News' },
  { id: 'prices', label: 'Prices & Deals' },
  { id: 'tech', label: 'Tech & AI' },
  { id: 'study', label: 'Study & Facts' },
];

const SUGGESTED_SEARCHES = [
  'Latest technology and AI breakthroughs today',
  'Live gold rate and USD to INR today',
  'India cricket team latest match update',
  'Best flagship smartphones comparison 2026',
];

function safeReadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function safeSaveRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // Ignore storage errors in restricted browsers
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
}

export const SearchEngineView: React.FC<SearchEngineViewProps> = ({
  language,
  voice = 'Kore',
  onContinueInChat,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResultPayload | null>(null);
  const [activeQuery, setActiveQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => safeReadRecentSearches());
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      window.speechSynthesis?.cancel();
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const stopSpeech = () => {
    audioPlayerRef.current?.pause();
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const runSearch = async (targetQuery: string, targetCategory: SearchCategory = category) => {
    const cleaned = targetQuery.trim();
    if (!cleaned) return;
    stopSpeech();
    setActiveQuery(cleaned);
    setQuery(cleaned);
    setLoading(true);
    setError(null);

    const updatedHistory = [cleaned, ...recentSearches.filter((q) => q.toLowerCase() !== cleaned.toLowerCase())].slice(0, 8);
    setRecentSearches(updatedHistory);
    safeSaveRecentSearches(updatedHistory);

    try {
      const data = await resilientJsonFetch<SearchResultPayload>(
        '/api/search',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: cleaned, language, category: targetCategory }),
        },
        1,
        35000
      );
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete live search.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query, category);
  };

  const handleCategoryChange = (nextCat: SearchCategory) => {
    setCategory(nextCat);
    if (activeQuery && !loading) {
      void runSearch(activeQuery, nextCat);
    }
  };

  const handleCopy = async () => {
    if (!result?.answer) return;
    try {
      await navigator.clipboard.writeText(result.answer);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleListen = async () => {
    if (speaking) {
      stopSpeech();
      return;
    }
    if (!result?.answer) return;
    setSpeaking(true);
    try {
      const data = await resilientJsonFetch<{ audioBase64: string; mimeType: string }>(
        '/api/tts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: result.answer, voiceName: voice }),
        },
        0,
        25000
      );
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(
            result.answer.replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|]/g, '').slice(0, 1200)
          );
          utt.onend = () => setSpeaking(false);
          utt.onerror = () => setSpeaking(false);
          window.speechSynthesis.speak(utt);
          return;
        } catch {
          // ignore
        }
      }
      setSpeaking(false);
    }
  };

  const startSpeechFallback = (): boolean => {
    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return false;
    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = language === 'hi' ? 'hi-IN' : language === 'en' ? 'en-IN' : navigator.language || 'en-IN';
      let finalText = '';
      rec.onstart = () => setListening(true);
      rec.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0]?.transcript || '';
          if (ev.results[i].isFinal) finalText += t;
          else interim += t;
        }
        const combined = (finalText || interim).trim();
        if (combined) setQuery(combined);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => {
        setListening(false);
        speechRecRef.current = null;
        if (finalText.trim()) {
          void runSearch(finalText.trim(), category);
        }
      };
      speechRecRef.current = rec;
      rec.start();
      return true;
    } catch {
      return false;
    }
  };

  const toggleVoiceSearch = async () => {
    if (listening) {
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      setListening(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (!startSpeechFallback()) {
        setError('Voice search is not supported in this browser tab. Type your query above.');
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType =
        ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: (recorder.mimeType || 'audio/webm').split(';')[0] });
        if (blob.size < 120) return;
        setTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const data = await resilientJsonFetch<{ text: string }>(
            '/api/transcribe',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: blob.type || 'audio/webm',
                language,
              }),
            },
            1,
            25000
          );
          const spokenText = (data?.text || '').trim();
          if (spokenText) {
            setQuery(spokenText);
            void runSearch(spokenText, category);
          }
        } catch {
          setError('Could not transcribe voice query. Please type or try again.');
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setListening(true);
    } catch {
      if (!startSpeechFallback()) {
        setError('Microphone permission blocked. Allow mic access or type your search.');
      }
    }
  };

  const clearHistory = () => {
    setRecentSearches([]);
    safeSaveRecentSearches([]);
  };

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 md:pb-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            INDIA Live Web Search
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Real-time web search synthesis with verified sources, voice search, and instant follow-up chat.
          </p>
        </div>

        <div className="space-y-3">
          <form onSubmit={handleSubmit} className="relative flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  transcribing
                    ? 'Converting voice to search...'
                    : listening
                    ? 'Listening... tap mic to search'
                    : 'Search live news, prices, cricket, facts, or anything...'
                }
                className="w-full h-12 pl-10 pr-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="absolute right-2 flex items-center gap-1">
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setError(null);
                    }}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 min-w-[36px] min-h-[36px] flex items-center justify-center"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleVoiceSearch()}
                  disabled={transcribing}
                  className={`p-2 rounded-lg transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center ${
                    listening
                      ? 'bg-red-600 text-white'
                      : 'text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  aria-label={listening ? 'Stop voice search' : 'Voice search'}
                  title="Voice search"
                >
                  {transcribing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="h-12 px-5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 min-h-[48px]"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? 'Searching...' : 'Search Live'}</span>
            </button>
          </form>

          {/* Interactive Search Focus Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleCategoryChange(tab.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {!result && !loading && !error && (
          <div className="space-y-6 pt-1">
            {recentSearches.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Recent Searches
                  </h2>
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-500 transition-colors min-h-[32px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {recentSearches.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => void runSearch(item, category)}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 transition-colors flex items-center justify-between gap-3 min-h-[44px]"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{item}</span>
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Try a live search
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTED_SEARCHES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => void runSearch(item, category)}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-3 min-h-[48px]"
                  >
                    <span className="truncate">{item}</span>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {loading && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Searching live web sources for “{activeQuery}”...</span>
            </div>
            <div className="space-y-2.5 animate-pulse">
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            <button
              type="button"
              onClick={() => void runSearch(activeQuery || query, category)}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Retry Search
            </button>
          </div>
        )}

        {result && !loading && (
          <div className="space-y-6">
            {result.webSources.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Verified Web Sources ({result.webSources.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {result.webSources.map((src, idx) => {
                    let hostname = src.uri;
                    try {
                      hostname = new URL(src.uri).hostname.replace(/^www\./, '');
                    } catch {
                      // ignore
                    }
                    return (
                      <a
                        key={`${src.uri}-${idx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 hover:border-blue-500/60 transition-colors flex flex-col justify-between gap-2 min-h-[78px]"
                      >
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          {src.title}
                        </p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 truncate">
                            <Globe className="w-3 h-3 shrink-0" />
                            <span className="truncate">{hostname}</span>
                          </span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </div>
                      </a>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-full sm:max-w-md">
                  <span>{result.fallbackUsed ? 'Live Web Reference' : 'Live Synthesis'}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span>{activeQuery}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleListen()}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                      speaking
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{speaking ? 'Stop' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void runSearch(activeQuery, category)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onContinueInChat(activeQuery, result.answer, result.webSources)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-white px-3 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Continue in Chat</span>
                  </button>
                </div>
              </div>

              <MarkdownRenderer content={result.answer} />
            </section>

            {result.relatedQuestions && result.relatedQuestions.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Related Searches
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {result.relatedQuestions.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => void runSearch(rel, category)}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2 min-h-[48px]"
                    >
                      <span className="line-clamp-2">{rel}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
