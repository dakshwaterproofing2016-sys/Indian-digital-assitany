import React, { useRef, useState } from 'react';
import {
  Briefcase,
  Camera,
  CreditCard,
  Download,
  FileBadge2,
  Heart,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { recordStreakAction } from '../../utils/superFeaturesStore';

type BuilderDocType = 'resume' | 'biodata' | 'card';
type TemplateStyle = 'navy' | 'saffron' | 'emerald';

const STYLE_MAP: Record<TemplateStyle, { accentText: string; cardGrad: string; bar: string }> = {
  navy: {
    accentText: 'text-blue-700',
    cardGrad: 'from-[#0b1120] to-[#1e3a8a]',
    bar: 'bg-blue-600',
  },
  saffron: {
    accentText: 'text-amber-700',
    cardGrad: 'from-[#1f1206] to-[#b45309]',
    bar: 'bg-amber-600',
  },
  emerald: {
    accentText: 'text-emerald-700',
    cardGrad: 'from-[#062018] to-[#047857]',
    bar: 'bg-emerald-600',
  },
};

export const ResumeBiodataStudio: React.FC<{ language: string }> = ({ language }) => {
  const [docType, setDocType] = useState<BuilderDocType>('resume');
  const [templateStyle, setTemplateStyle] = useState<TemplateStyle>('navy');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [fullName, setFullName] = useState('Aarav Sharma');
  const [headline, setHeadline] = useState('Full-Stack Developer & Digital Product Builder');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [email, setEmail] = useState('aarav@example.in');
  const [city, setCity] = useState('Jaipur, Rajasthan');
  const [skillsText, setSkillsText] = useState('React, TypeScript, Tally & GST, MS Excel, Hindi & English');
  const [summary, setSummary] = useState(
    '3+ years experience building fast web apps, business automation dashboards, and customer-facing products.'
  );
  const [bulletsText, setBulletsText] = useState(
    'Built React & Node.js billing tool used by 40+ local stores\nReduced page load time by 55% across mobile devices\nFluent in Hindi, Hinglish & English communication'
  );
  const [dob, setDob] = useState('14 August 1998');
  const [education, setEducation] = useState('B.Tech (Computer Science)');
  const [familyDetails, setFamilyDetails] = useState('Father: Business · Mother: Homemaker · 1 Sister');

  const [rawNotes, setRawNotes] = useState('');
  const [polishing, setPolishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);

  const bullets = bulletsText
    .split('\n')
    .map((b) => b.trim())
    .filter(Boolean);
  const skills = skillsText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const styleCfg = STYLE_MAP[templateStyle];

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setPhotoUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleAiPolish = async () => {
    const sourceText = rawNotes.trim() || `${headline}\n${summary}\n${bulletsText}`;
    setPolishing(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{
        headline?: string;
        summary?: string;
        bullets?: string[];
        error?: string;
      }>('/api/features/polish-resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType,
          rawNotes: sourceText,
          targetRole: headline,
          language: language === 'hi' ? 'Hindi' : 'English',
        }),
      });
      if (!data?.summary) {
        throw new Error(data?.error || 'Could not polish content.');
      }
      if (data.headline) setHeadline(data.headline);
      if (data.summary) setSummary(data.summary);
      if (Array.isArray(data.bullets) && data.bullets.length > 0) {
        setBulletsText(data.bullets.join('\n'));
      }
      recordStreakAction('resume_maker');
    } catch (err: any) {
      setError(err?.message || 'AI polish failed.');
    } finally {
      setPolishing(false);
    }
  };

  const downloadHtmlPrintable = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${fullName} - ${docType}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:32px auto;padding:24px;color:#0f172a;line-height:1.55}
h1{margin:0;font-size:26px} .sub{color:#2563eb;font-weight:600;margin-top:4px} .meta{color:#475569;font-size:13px;margin:10px 0 20px;border-bottom:2px solid #e2e8f0;padding-bottom:12px}
h2{font-size:14px;text-transform:uppercase;letter-spacing:.06em;color:#334155;margin-top:20px} ul{padding-left:20px} .chip{display:inline-block;background:#f1f5f9;padding:4px 10px;border-radius:6px;font-size:12px;margin:3px 4px 0 0}</style></head>
<body>${photoUrl ? `<img src="${photoUrl}" style="width:76px;height:76px;border-radius:12px;object-fit:cover;float:right">` : ''}
<h1>${fullName}</h1><div class="sub">${headline}</div>
<div class="meta">${city} &bull; ${phone} &bull; ${email}</div>
<h2>${docType === 'biodata' ? 'Personal & Family Details' : 'Professional Summary'}</h2>
<p>${summary}</p>
${docType === 'biodata' ? `<p><strong>Date of Birth:</strong> ${dob}<br><strong>Education:</strong> ${education}<br><strong>Family:</strong> ${familyDetails}</p>` : ''}
<h2>${docType === 'biodata' ? 'Lifestyle & Highlights' : 'Key Achievements & Skills'}</h2>
<ul>${bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
${skills.length ? `<h2>Skills</h2><div>${skills.map((s) => `<span class="chip">${s}</span>`).join('')}</div>` : ''}
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${docType}.html`;
    a.click();
    URL.revokeObjectURL(url);
    recordStreakAction('resume_export');
  };

  const downloadVisitingCardPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1050;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, 1050, 600);
    if (templateStyle === 'saffron') {
      grad.addColorStop(0, '#1f1206');
      grad.addColorStop(1, '#b45309');
    } else if (templateStyle === 'emerald') {
      grad.addColorStop(0, '#062018');
      grad.addColorStop(1, '#047857');
    } else {
      grad.addColorStop(0, '#0b1120');
      grad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1050, 600);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(64, 72, 120, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(fullName, 64, 155);
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 28px system-ui, sans-serif';
    ctx.fillText(headline.slice(0, 48), 64, 210);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(summary.slice(0, 72), 64, 290);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(`Phone: ${phone}`, 64, 430);
    ctx.fillText(`Email: ${email}`, 64, 475);
    ctx.fillText(`City: ${city}`, 64, 520);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-visiting-card.png`;
    a.click();
    recordStreakAction('card_export');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileBadge2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>1-Click Resume, Shaadi Biodata &amp; Visiting Card Maker</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Photo lagayein, AI se polish karein, aur clean Print / Save PDF ya PNG Card download karein.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 gap-1">
            {[
              { id: 'resume', label: 'Job Resume', icon: Briefcase },
              { id: 'biodata', label: 'Biodata', icon: Heart },
              { id: 'card', label: 'Visiting Card', icon: CreditCard },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDocType(tab.id as BuilderDocType)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] ${
                    docType === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Style:</span>
            {(['navy', 'saffron', 'emerald'] as TemplateStyle[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTemplateStyle(st)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize border ${
                  templateStyle === st
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => photoRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{photoUrl ? 'Change Photo' : 'Add Photo'}</span>
            </button>
            {photoUrl && (
              <button
                type="button"
                onClick={() => setPhotoUrl(null)}
                className="text-xs text-red-500 hover:underline"
              >
                Remove
              </button>
            )}
            <input ref={photoRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3">
            <div className="rounded-xl border border-blue-200/80 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 p-3 space-y-2">
              <div className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                Rough Notes se AI Auto-Polish (Hinglish/Hindi chalega)
              </div>
              <textarea
                rows={2}
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="e.g., Maine 2 saal tally aur GST billing ka kaam kiya hai, BCom pass hoon..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={polishing}
                onClick={handleAiPolish}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold"
              >
                {polishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{polishing ? 'Polishing...' : 'Polish With AI'}</span>
              </button>
            </div>

            {error && <div className="text-xs text-red-600 dark:text-red-400">{error}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full Name"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Role / Title / Business"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City & State"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
              <input
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Skills (comma separated)"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {docType === 'biodata' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  placeholder="Date of Birth"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
                <input
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  placeholder="Education"
                  className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
                <input
                  value={familyDetails}
                  onChange={(e) => setFamilyDetails(e.target.value)}
                  placeholder="Family Details"
                  className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}

            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summary"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-white"
            />

            <textarea
              rows={4}
              value={bulletsText}
              onChange={(e) => setBulletsText(e.target.value)}
              placeholder="Key Points (har line ek point)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-3">
            {docType === 'card' ? (
              <div
                className={`rounded-2xl bg-gradient-to-br ${styleCfg.cardGrad} text-white p-6 aspect-[1.75/1] flex flex-col justify-between shadow-lg`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="w-12 h-1 bg-amber-400 mb-3" />
                    <div className="text-xl sm:text-2xl font-bold">{fullName}</div>
                    <div className="text-xs sm:text-sm text-amber-200 font-medium mt-0.5">{headline}</div>
                  </div>
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt={fullName}
                      className="w-16 h-16 rounded-xl object-cover border-2 border-white/30 shrink-0"
                    />
                  )}
                </div>
                <div className="text-xs text-slate-200 space-y-1">
                  <div>{phone} · {email}</div>
                  <div className="text-slate-300">{city}</div>
                </div>
              </div>
            ) : (
              <div
                data-print-sheet="true"
                className="rounded-2xl border border-slate-200 bg-white text-slate-900 p-5 sm:p-6 space-y-4 shadow-sm"
              >
                <div className={`h-1.5 w-full rounded-full ${styleCfg.bar}`} />
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">{fullName}</h3>
                    <div className={`text-sm font-semibold ${styleCfg.accentText}`}>{headline}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {city} · {phone} · {email}
                    </div>
                  </div>
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt={fullName}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                </div>
                {docType === 'biodata' && (
                  <div className="text-xs text-slate-700 space-y-1 bg-slate-50 p-3 rounded-xl">
                    <div><strong>DOB:</strong> {dob}</div>
                    <div><strong>Education:</strong> {education}</div>
                    <div><strong>Family:</strong> {familyDetails}</div>
                  </div>
                )}
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {docType === 'biodata' ? 'About' : 'Summary'}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">{summary}</p>
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {docType === 'biodata' ? 'Highlights' : 'Key Achievements & Experience'}
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                    {bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
                {skills.length > 0 && (
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Skills &amp; Languages
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {skills.map((sk) => (
                        <span
                          key={sk}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {docType === 'card' ? (
                <button
                  type="button"
                  onClick={downloadVisitingCardPng}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px]"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Visiting Card (.png)</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold min-h-[42px]"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print / Save Clean PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadHtmlPrintable}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 min-h-[42px]"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Ready File</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
