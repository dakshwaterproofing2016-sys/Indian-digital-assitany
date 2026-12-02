import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  Rocket,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DirectGeneratedApp } from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { recordStreakAction } from '../../utils/superFeaturesStore';

interface CommunityAppItem {
  id: string;
  title: string;
  tagline: string;
  category: string;
  html: string;
  author?: string;
  plays?: number;
  remixes?: number;
  updatedAt?: number;
}

const STARTER_GALLERY_APPS: CommunityAppItem[] = [
  {
    id: 'starter-emi',
    title: 'EMI & Loan Breakdown Master',
    tagline: 'Instant Home / Car / Bike EMI + total interest split calculator',
    category: 'Finance',
    html: `<!doctype html><html><body style="font-family:system-ui;background:#0b1120;color:#fff;padding:24px;margin:0"><h2 style="margin-top:0">EMI Calculator</h2><label>Loan (₹): <input id="p" type="number" value="500000" style="width:100%;padding:8px;margin:6px 0 12px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff"></label><label>Interest (% p.a): <input id="r" type="number" step="0.1" value="8.5" style="width:100%;padding:8px;margin:6px 0 12px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff"></label><label>Tenure (Months): <input id="n" type="number" value="60" style="width:100%;padding:8px;margin:6px 0 12px;border-radius:8px;border:1px solid #334155;background:#1e293b;color:#fff"></label><div id="out" style="margin-top:16px;padding:16px;background:#1e293b;border-radius:12px;font-size:18px;font-weight:700"></div><script>function calc(){var P=+p.value,r=(+r.value)/1200,n=+n.value;var emi=r>0?(P*r*Math.pow(1+r,n))/(Math.pow(1+r,n)-1):P/Math.max(1,n);var tot=emi*n;out.innerHTML='Monthly EMI: ₹'+Math.round(emi).toLocaleString('en-IN')+'<br><small style="color:#94a3b8">Total Interest: ₹'+Math.round(tot-P).toLocaleString('en-IN')+'</small>';}p.oninput=r.oninput=n.oninput=calc;calc();</script></body></html>`,
  },
  {
    id: 'starter-cricket',
    title: 'Gully Cricket Live Scoreboard',
    tagline: 'Tap buttons to track runs, wickets, overs & strike rate',
    category: 'Sports',
    html: `<!doctype html><html><body style="font-family:system-ui;background:#0f172a;color:#fff;padding:20px;text-align:center;margin:0"><h2 style="margin:0 0 8px">Gully Cricket Scoreboard</h2><div id="sc" style="font-size:44px;font-weight:800;margin:14px 0">0/0</div><div id="ov" style="color:#93c5fd;margin-bottom:18px">Overs: 0.0</div><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button onclick="add(0)" style="padding:12px 16px;border-radius:10px;border:0;background:#334155;color:#fff;font-weight:700">Dot</button><button onclick="add(1)" style="padding:12px 16px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-weight:700">+1</button><button onclick="add(4)" style="padding:12px 16px;border-radius:10px;border:0;background:#059669;color:#fff;font-weight:700">FOUR</button><button onclick="add(6)" style="padding:12px 16px;border-radius:10px;border:0;background:#d97706;color:#fff;font-weight:700">SIX!</button><button onclick="wk()" style="padding:12px 16px;border-radius:10px;border:0;background:#dc2626;color:#fff;font-weight:700">OUT</button></div><script>let r=0,w=0,b=0;function upd(){sc.textContent=r+'/'+w;ov.textContent='Overs: '+Math.floor(b/6)+'.'+(b%6);}function add(x){r+=x;b++;upd();}function wk(){w++;b++;upd();}</script></body></html>`,
  },
  {
    id: 'starter-pomodoro',
    title: 'Study & Focus 25-Min Timer',
    tagline: 'Clean distraction-free exam focus timer with reset',
    category: 'Study',
    html: `<!doctype html><html><body style="font-family:system-ui;background:#090e18;color:#fff;padding:24px;text-align:center;margin:0"><h2>Focus Timer</h2><div id="tm" style="font-size:52px;font-weight:800;margin:20px 0;font-variant-numeric:tabular-nums">25:00</div><button onclick="tog()" id="btn" style="padding:12px 24px;border-radius:12px;border:0;background:#2563eb;color:#fff;font-weight:700;font-size:15px">Start Focus</button> <button onclick="rst()" style="padding:12px 20px;border-radius:12px;border:1px solid #334155;background:transparent;color:#cbd5e1">Reset</button><script>let sec=1500,t=null;function draw(){tm.textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');}function tog(){if(t){clearInterval(t);t=null;btn.textContent='Resume';}else{btn.textContent='Pause';t=setInterval(()=>{if(sec>0){sec--;draw();}else{clearInterval(t);t=null;}},1000);}}function rst(){clearInterval(t);t=null;sec=1500;btn.textContent='Start Focus';draw();}</script></body></html>`,
  },
  {
    id: 'starter-ttt',
    title: 'Tic-Tac-Toe Zero-Kata Game',
    tagline: 'Instant 2-player pass-and-play classic board game',
    category: 'Game',
    html: `<!doctype html><html><body style="font-family:system-ui;background:#0b1120;color:#fff;padding:20px;text-align:center;margin:0"><h2 style="margin:0 0 8px">Zero-Kata (X / O)</h2><div id="st" style="color:#93c5fd;margin-bottom:12px;font-weight:600">Turn: X</div><div id="grid" style="display:grid;grid-template-columns:repeat(3,74px);gap:8px;justify-content:center"></div><button onclick="init()" style="margin-top:16px;padding:10px 20px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-weight:700">New Game</button><script>let b,turn,over;function init(){b=Array(9).fill('');turn='X';over=false;st.textContent='Turn: X';draw();}function draw(){grid.innerHTML=b.map((v,i)=>'<button onclick="mv('+i+')" style="height:74px;font-size:28px;font-weight:800;border-radius:12px;border:1px solid #334155;background:#1e293b;color:'+(v==='X'?'#60a5fa':'#fbbf24')+'">'+v+'</button>').join('');}function mv(i){if(over||b[i])return;b[i]=turn;const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];if(wins.some(([a,c,d])=>b[a]&&b[a]===b[c]&&b[a]===b[d])){over=true;st.textContent=turn+' Wins!';}else if(b.every(Boolean)){over=true;st.textContent='Draw!';}else{turn=turn==='X'?'O':'X';st.textContent='Turn: '+turn;}draw();}init();</script></body></html>`,
  },
  {
    id: 'starter-land',
    title: 'Desi Land & Unit Converter',
    tagline: 'Convert Bigha, Katha, Acre, Hectare & Square Feet accurately',
    category: 'Utility',
    html: `<!doctype html><html><body style="font-family:system-ui;background:#0b1120;color:#fff;padding:22px;margin:0"><h2 style="margin-top:0">Zameen / Area Converter</h2><input id="val" type="number" value="1" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#1e293b;color:#fff;margin-bottom:10px"><select id="u" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#1e293b;color:#fff"><option value="sqft">Square Feet (Sq.ft)</option><option value="bigha">Pucca Bigha (27,225 sq.ft)</option><option value="katha">Katha (1,361.25 sq.ft)</option><option value="acre">Acre (43,560 sq.ft)</option><option value="hectare">Hectare (107,639 sq.ft)</option></select><div id="res" style="margin-top:16px;padding:14px;background:#1e293b;border-radius:12px;line-height:1.7;font-size:14px"></div><script>const F={sqft:1,bigha:27225,katha:1361.25,acre:43560,hectare:107639};function go(){const s=(+val.value||0)*F[u.value];res.innerHTML='<b>Sq. Feet:</b> '+s.toFixed(1)+'<br><b>Katha:</b> '+(s/1361.25).toFixed(3)+'<br><b>Pucca Bigha:</b> '+(s/27225).toFixed(4)+'<br><b>Acre:</b> '+(s/43560).toFixed(4)+'<br><b>Hectare:</b> '+(s/107639).toFixed(4);}val.oninput=u.onchange=go;go();</script></body></html>`,
  },
  {
    id: 'starter-age',
    title: 'Exact Age & Birthday Tracker',
    tagline: 'Years, months, days aur agle birthday ke kitne din bache hain',
    category: 'Utility',
    html: `<!doctype html><html><body style="font-family:system-ui;background:#0b1120;color:#fff;padding:24px;margin:0"><h2 style="margin-top:0">Exact Age Calculator</h2><input id="dob" type="date" value="2000-08-15" style="width:100%;padding:10px;border-radius:10px;border:1px solid #334155;background:#1e293b;color:#fff"><div id="out" style="margin-top:16px;padding:16px;background:#1e293b;border-radius:12px;line-height:1.7"></div><script>function calc(){if(!dob.value)return;const d=new Date(dob.value),n=new Date();let y=n.getFullYear()-d.getFullYear(),m=n.getMonth()-d.getMonth(),dd=n.getDate()-d.getDate();if(dd<0){m--;dd+=30;}if(m<0){y--;m+=12;}const next=new Date(n.getFullYear(),d.getMonth(),d.getDate());if(next<n)next.setFullYear(n.getFullYear()+1);const daysLeft=Math.ceil((next-n)/86400000);out.innerHTML='<div style="font-size:20px;font-weight:700">'+y+' Years, '+m+' Months, '+dd+' Days</div><div style="color:#93c5fd;margin-top:6px">Next Birthday in '+daysLeft+' days!</div>';}dob.onchange=calc;calc();</script></body></html>`,
  },
];

interface CommunityAppsViewProps {
  onOpenInBuilder: (app: DirectGeneratedApp) => void;
  onLaunchAppUrl?: (url: string) => void;
}

export const CommunityAppsView: React.FC<CommunityAppsViewProps> = ({
  onOpenInBuilder,
  onLaunchAppUrl,
}) => {
  const [published, setPublished] = useState<CommunityAppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewApp, setPreviewApp] = useState<CommunityAppItem | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'trending' | 'remixed' | 'newest'>('trending');

  const loadCommunity = async () => {
    setLoading(true);
    try {
      const data = await resilientJsonFetch<{ apps?: CommunityAppItem[] }>('/api/apps/community');
      setPublished(Array.isArray(data?.apps) ? data.apps : []);
    } catch {
      setPublished([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCommunity();
  }, []);

  const recordAppEvent = async (id: string, event: 'play' | 'remix') => {
    setPublished((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              plays: event === 'play' ? (a.plays || 0) + 1 : a.plays,
              remixes: event === 'remix' ? (a.remixes || 0) + 1 : a.remixes,
            }
          : a
      )
    );
    if (id.startsWith('starter-')) return;
    try {
      await fetch(`/api/apps/shared/${encodeURIComponent(id)}/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event }),
      });
    } catch {
      // ignore offline analytics failure
    }
  };

  const deletePublished = async (id: string) => {
    try {
      await fetch(`/api/apps/shared/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setPublished((prev) => prev.filter((item) => item.id !== id));
      if (previewApp?.id === id) setPreviewApp(null);
    } catch {
      // ignore
    }
  };

  const copyShareUrl = (id: string) => {
    const shareUrl = `${window.location.origin}/?app=${encodeURIComponent(id)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const launchApp = (item: CommunityAppItem, asRemix = false) => {
    recordStreakAction('community_app');
    if (asRemix) {
      void recordAppEvent(item.id, 'remix');
    }
    onOpenInBuilder({
      id: asRemix ? `remix-${Date.now()}` : item.id,
      title: asRemix ? `${item.title} (My Remix)` : item.title,
      tagline: item.tagline,
      category: item.category,
      html: item.html,
      prompt: item.tagline,
    });
  };

  const openPlayPreview = (item: CommunityAppItem) => {
    void recordAppEvent(item.id, 'play');
    setPreviewApp(item);
  };

  const sortedPublished = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = published.filter((a) => {
      const catOk = category === 'All' || a.category === category;
      if (!catOk) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || (a.tagline || '').toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'remixed') {
        return (b.remixes || 0) - (a.remixes || 0) || (b.plays || 0) - (a.plays || 0);
      }
      if (sortBy === 'newest') {
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      }
      const scoreA = (a.plays || 0) + (a.remixes || 0) * 2;
      const scoreB = (b.plays || 0) + (b.remixes || 0) * 2;
      return scoreB - scoreA || (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [published, search, category, sortBy]);

  const filteredStarters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STARTER_GALLERY_APPS.filter((a) => {
      const catOk = category === 'All' || a.category === category;
      if (!catOk) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.tagline.toLowerCase().includes(q);
    });
  }, [search, category]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Rocket className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Community Mini-App Store &amp; Public Share Gallery</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Playable tools, games, aur App Studio me publish kiye gaye public `?app=` links.
            </p>
          </div>
          <button
            type="button"
            onClick={loadCommunity}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px] shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Gallery</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search mini-apps..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['trending', 'remixed', 'newest'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSortBy(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  sortBy === mode
                    ? 'india-glow-cta text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {mode === 'trending'
                  ? 'Trending Today'
                  : mode === 'remixed'
                  ? 'Most Remixed'
                  : 'Newest'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {['All', 'Finance', 'Sports', 'Study', 'Game', 'Utility'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  category === cat
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {previewApp && (
        <div className="rounded-2xl border border-blue-500/50 bg-white dark:bg-[#101828] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{previewApp.title}</div>
              <div className="text-xs text-slate-500">{previewApp.tagline}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => launchApp(previewApp, true)}
                className="rounded-xl bg-blue-600 text-white px-3 py-1.5 text-xs font-semibold"
              >
                Remix Apne Naam Se
              </button>
              {onLaunchAppUrl && !previewApp.id.startsWith('starter-') && (
                <button
                  type="button"
                  onClick={() =>
                    onLaunchAppUrl(`${window.location.origin}/?app=${encodeURIComponent(previewApp.id)}`)
                  }
                  className="rounded-xl border border-cyan-500/50 px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300"
                >
                  Open App Stage
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewApp(null)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs"
              >
                Close
              </button>
            </div>
          </div>
          <iframe
            title={previewApp.title}
            srcDoc={previewApp.html}
            sandbox="allow-scripts allow-forms"
            className="w-full h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950"
          />
        </div>
      )}

      {/* Published Apps */}
      <div className="space-y-3">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Globe className="w-4 h-4 text-emerald-500" />
          <span>Public Community Mini-Apps ({sortedPublished.length})</span>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-6 flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading published apps...</span>
          </div>
        ) : sortedPublished.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 text-xs text-slate-600 dark:text-slate-400">
            Abhi koi matching app public publish nahi hua hai. INDIA App Studio me koi bhi app banakar{' '}
            <strong>Publish Share Link</strong> dabayein to wo yahan turant live dikhne lagega!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {sortedPublished.map((app) => (
              <div
                key={app.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {app.category} · {app.plays || 0} plays · {app.remixes || 0} remixes
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                    {app.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-1">
                    {app.tagline || 'Published mini-app'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPlayPreview(app)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white py-2 px-3 text-xs font-semibold"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Play</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => launchApp(app, true)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    title="Remix Apne Naam Se"
                  >
                    Remix
                  </button>
                  <button
                    type="button"
                    onClick={() => copyShareUrl(app.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    {copiedId === app.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === app.id ? 'Copied' : 'Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePublished(app.id)}
                    title="Delete published app"
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ready-to-Play Templates */}
      <div className="space-y-3">
        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-blue-500" />
          <span>Ready-to-Launch Starter Apps ({filteredStarters.length})</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredStarters.map((app) => (
            <div
              key={app.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  {app.category}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{app.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{app.tagline}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openPlayPreview(app)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white py-2 text-xs font-semibold"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Try Live</span>
                </button>
                <button
                  type="button"
                  onClick={() => launchApp(app, true)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Remix
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
