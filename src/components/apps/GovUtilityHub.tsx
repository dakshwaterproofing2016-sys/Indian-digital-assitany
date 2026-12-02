import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Landmark,
  Loader2,
  Shield,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import {
  CitizenProfile,
  DialectTone,
  LanguagePreference,
  UtilityRecord,
} from '../../types/aether';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';

interface GovUtilityHubProps {
  language: LanguagePreference;
  dialectTone?: DialectTone;
  onError: (msg: string | null) => void;
}

const CITIZEN_PROFILE_KEY = 'india_citizen_autofill_v1';
const UTILITY_HISTORY_KEY = 'india_utility_records_v1';

const DEFAULT_PROFILE: CitizenProfile = {
  fullName: '',
  fatherName: '',
  dob: '',
  mobile: '',
  email: '',
  address: '',
  city: '',
  state: 'Bihar',
  pinCode: '',
  panMasked: '',
  aadhaarLast4: '',
};

const GOV_PORTALS = [
  {
    name: 'DigiLocker',
    desc: 'Verified Aadhaar, PAN, DL, RC & Marksheets vault',
    url: 'https://www.digilocker.gov.in/',
    service: 'DigiLocker Document Access & Verification',
  },
  {
    name: 'IRCTC NextGen eTicketing',
    desc: 'Official Indian Railways train journey portal',
    url: 'https://www.irctc.co.in/nget/train-search',
    service: 'IRCTC Rail Ticket Journey',
  },
  {
    name: 'Passport Seva',
    desc: 'Fresh passport, renewal & Police Clearance forms',
    url: 'https://www.passportindia.gov.in/',
    service: 'Passport Fresh / Renewal Application',
  },
  {
    name: 'Parivahan Sewa',
    desc: 'Driving License, Learner License & Vehicle RC',
    url: 'https://parivahan.gov.in/',
    service: 'Driving License / Parivahan Form',
  },
  {
    name: 'PM-KISAN Samman Nidhi',
    desc: 'Farmer beneficiary status & e-KYC portal',
    url: 'https://pmkisan.gov.in/',
    service: 'PM-KISAN Registration / Grievance Application',
  },
  {
    name: 'Income Tax & PAN Portal',
    desc: 'PAN correction, Aadhaar linking & verification',
    url: 'https://www.incometax.gov.in/iec/foportal/',
    service: 'PAN Correction / Linking Form',
  },
  {
    name: 'Ayushman Bharat (ABHA)',
    desc: 'Digital Health ID & hospital records portal',
    url: 'https://abha.abdm.gov.in/',
    service: 'Ayushman Bharat / ABHA Health Card',
  },
  {
    name: 'UMANG Unified Portal',
    desc: 'EPFO, Ration Card, Certificate & Citizen services',
    url: 'https://web.umang.gov.in/',
    service: 'Caste / Residence / Birth Certificate Application',
  },
];

export const GovUtilityHub: React.FC<GovUtilityHubProps> = ({
  language,
  dialectTone = 'dost',
  onError,
}) => {
  const [tab, setTab] = useState<'irctc' | 'govt'>('irctc');

  // Citizen Local Autofill Vault (saved strictly in localStorage)
  const [profile, setProfile] = useState<CitizenProfile>(() => {
    try {
      const raw = localStorage.getItem(CITIZEN_PROFILE_KEY);
      return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });
  const [profileSaved, setProfileSaved] = useState(false);

  // Recent utility actions log (non-monetary)
  const [records, setRecords] = useState<UtilityRecord[]>(() => {
    try {
      const raw = localStorage.getItem(UTILITY_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? (parsed as UtilityRecord[]).filter((r) => (r.type as string) !== 'upi')
        : [];
    } catch {
      return [];
    }
  });

  // IRCTC Rail Planner State
  const [origin, setOrigin] = useState('Patna Jn (PNBE)');
  const [destination, setDestination] = useState('New Delhi (NDLS)');
  const [travelDate, setTravelDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [travelClass, setTravelClass] = useState('3A');
  const [quota, setQuota] = useState('GN');
  const [irctcExtra, setIrctcExtra] = useState('');
  const [irctcLoading, setIrctcLoading] = useState(false);
  const [irctcResult, setIrctcResult] = useState<{
    summary: string;
    irctcUrl: string;
    pnrUrl: string;
  } | null>(null);

  // Govt Portal & Form Auto-Drafter State
  const [selectedService, setSelectedService] = useState(GOV_PORTALS[0].service);
  const [govtPurpose, setGovtPurpose] = useState('');
  const [govtLoading, setGovtLoading] = useState(false);
  const [govtResult, setGovtResult] = useState<{
    portalName: string;
    portalUrl: string;
    requiredDocs: string[];
    fieldChecklist: string[];
    formattedDraft: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(UTILITY_HISTORY_KEY, JSON.stringify(records.slice(0, 20)));
    } catch {
      // ignore storage failure
    }
  }, [records]);

  const appendRecord = (rec: Omit<UtilityRecord, 'id' | 'createdAt'>) => {
    setRecords((prev) => [
      { ...rec, id: `util-${Date.now()}`, createdAt: Date.now() },
      ...prev,
    ].slice(0, 20));
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(CITIZEN_PROFILE_KEY, JSON.stringify(profile));
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2000);
    } catch {
      onError('Could not save profile to device storage.');
    }
  };

  const handlePlanIrctc = async (e: React.FormEvent) => {
    e.preventDefault();
    setIrctcLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{
        summary: string;
        irctcUrl: string;
        pnrUrl: string;
      }>('/api/utility/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'irctc_plan',
          origin,
          destination,
          travelDate,
          travelClass,
          quota,
          prompt: irctcExtra,
          language,
          dialectTone,
        }),
      });
      setIrctcResult(res);
      appendRecord({
        type: 'irctc',
        title: `${origin.split('(')[0].trim()} -> ${destination.split('(')[0].trim()}`,
        detail: `${travelDate} · ${travelClass} · ${quota}`,
        portalUrl: res.irctcUrl,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'IRCTC route planning failed.');
    } finally {
      setIrctcLoading(false);
    }
  };

  const handleDraftGovtForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setGovtLoading(true);
    onError(null);
    try {
      const res = await resilientJsonFetch<{
        portalName: string;
        portalUrl: string;
        requiredDocs: string[];
        fieldChecklist: string[];
        formattedDraft: string;
      }>('/api/utility/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'govt_form',
          portalService: selectedService,
          prompt: govtPurpose,
          profile: {
            fullName: profile.fullName,
            fatherName: profile.fatherName,
            city: profile.city,
            state: profile.state,
            pinCode: profile.pinCode,
            aadhaarLast4: profile.aadhaarLast4,
          },
          language,
          dialectTone,
        }),
      });
      setGovtResult(res);
      appendRecord({
        type: 'govt',
        title: selectedService,
        detail: res.portalName,
        portalUrl: res.portalUrl,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to generate government form draft.');
    } finally {
      setGovtLoading(false);
    }
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const downloadDraft = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Navigation Segmented Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('irctc')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'irctc'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <TrainFront className="w-3.5 h-3.5" />
            <span>IRCTC &amp; Rail</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('govt')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'govt'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>DigiLocker &amp; Govt Forms</span>
          </button>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-emerald-600" />
          <span>Rail &amp; Citizen Form drafts saved strictly on device</span>
        </div>
      </div>

      {/* TAB 1: IRCTC & RAIL */}
      {tab === 'irctc' && (
        <div className="space-y-4">
          <form
            onSubmit={handlePlanIrctc}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  IRCTC Smart Journey &amp; Live Train Assistant
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Find live trains, station codes &amp; Tatkal checklist, then launch official IRCTC directly.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="https://www.irctc.co.in/nget/train-search"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open IRCTC Official</span>
                </a>
                <a
                  href="https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <span>Check PNR Status</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">From Station / City</label>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">To Station / City</label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Travel Date</label>
                <input
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Class</label>
                <select
                  value={travelClass}
                  onChange={(e) => setTravelClass(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
                >
                  <option value="SL">Sleeper (SL)</option>
                  <option value="3A">AC 3 Tier (3A)</option>
                  <option value="3E">AC 3 Economy (3E)</option>
                  <option value="2A">AC 2 Tier (2A)</option>
                  <option value="CC">Vande Bharat / Chair Car (CC)</option>
                  <option value="1A">First AC (1A)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Quota</label>
                <select
                  value={quota}
                  onChange={(e) => setQuota(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
                >
                  <option value="GN">General (GN)</option>
                  <option value="TQ">Tatkal (TQ)</option>
                  <option value="LD">Ladies (LD)</option>
                  <option value="SS">Senior Citizen (SS)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={irctcExtra}
                onChange={(e) => setIrctcExtra(e.target.value)}
                placeholder="Optional: Rajdhani/Vande Bharat preferred, lower berth, connecting options..."
                className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={irctcLoading}
                className="h-10 rounded-xl bg-slate-900 dark:bg-blue-600 px-5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
              >
                {irctcLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <TrainFront className="w-3.5 h-3.5" />}
                <span>Find Live Trains &amp; Journey Plan</span>
              </button>
            </div>
          </form>

          {irctcResult && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <MarkdownRenderer content={irctcResult.summary} />
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                <a
                  href={irctcResult.irctcUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Official IRCTC Portal</span>
                </a>
                {profile.fullName && (
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        'passenger',
                        `Passenger: ${profile.fullName} | DOB: ${profile.dob || 'N/A'} | Mobile: ${profile.mobile || 'N/A'}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'passenger' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy Passenger Details for IRCTC</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DIGILOCKER & SARKARI FORM AUTO-DRAFTER */}
      {tab === 'govt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Official Portals + Form Drafter */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Official Citizen Portals &amp; DigiLocker
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GOV_PORTALS.map((portal) => (
                  <div
                    key={portal.name}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {portal.name}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {portal.desc}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedService(portal.service)}
                        className="mt-2 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Prepare Form with AI
                      </button>
                    </div>
                    <a
                      href={portal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${portal.name}`}
                      className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-blue-600 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleDraftGovtForm}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-blue-600" />
                <span>AI Government Form &amp; Application Auto-Filler</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Select Govt Service / Portal</label>
                  <select
                    value={selectedService}
                    onChange={(e) => setSelectedService(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
                  >
                    {GOV_PORTALS.map((p) => (
                      <option key={p.name} value={p.service}>
                        {p.service}
                      </option>
                    ))}
                    <option value="RTI Application (Right to Information)">RTI Application</option>
                    <option value="Ration Card Update / Addition">Ration Card Update / Addition</option>
                    <option value="Scholarship Portal Application">National Scholarship Form</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-slate-500 dark:text-slate-400">Reason / Custom Request</label>
                  <input
                    type="text"
                    value={govtPurpose}
                    onChange={(e) => setGovtPurpose(e.target.value)}
                    placeholder="e.g. Address change / New application"
                    className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={govtLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {govtLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>Generate Autofill Checklist &amp; Application</span>
              </button>
            </form>

            {govtResult && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {govtResult.portalName} — Ready Form Guide
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText('draft', govtResult.formattedDraft)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium"
                    >
                      {copiedId === 'draft' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>Copy Draft</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDraft('govt-application-draft.txt', govtResult.formattedDraft)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .txt</span>
                    </button>
                    <a
                      href={govtResult.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Official Portal</span>
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      DigiLocker Documents Needed
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {govtResult.requiredDocs.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Portal Field-by-Field Checklist
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {govtResult.fieldChecklist.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                  <div className="text-[11px] font-medium text-slate-500 mb-1.5">
                    Formatted Application / Form Draft
                  </div>
                  <pre className="whitespace-pre-wrap text-xs text-slate-800 dark:text-slate-200 font-sans leading-relaxed">
                    {govtResult.formattedDraft}
                  </pre>
                </div>
              </div>
            )}
          </div>

          {/* Right: On-Device Local Citizen Autofill Vault */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Local Citizen Autofill Profile
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Saved privately in your browser only. Sensitive numbers stay masked on-device.
                </p>
              </div>
              <Shield className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Full Name</label>
                <input
                  type="text"
                  value={profile.fullName}
                  onChange={(e) => setProfile((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="As on Aadhaar / Passport"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Father / Guardian Name</label>
                <input
                  type="text"
                  value={profile.fatherName}
                  onChange={(e) => setProfile((p) => ({ ...p, fatherName: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Date of Birth</label>
                <input
                  type="date"
                  value={profile.dob}
                  onChange={(e) => setProfile((p) => ({ ...p, dob: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">City / Town</label>
                <input
                  type="text"
                  value={profile.city}
                  onChange={(e) => setProfile((p) => ({ ...p, city: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">State</label>
                <input
                  type="text"
                  value={profile.state}
                  onChange={(e) => setProfile((p) => ({ ...p, state: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">PIN Code</label>
                <input
                  type="text"
                  maxLength={6}
                  value={profile.pinCode}
                  onChange={(e) => setProfile((p) => ({ ...p, pinCode: e.target.value.replace(/\D/g, '') }))}
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-slate-500 dark:text-slate-400">Aadhaar Last 4 Digits Only</label>
                <input
                  type="text"
                  maxLength={4}
                  value={profile.aadhaarLast4}
                  onChange={(e) => setProfile((p) => ({ ...p, aadhaarLast4: e.target.value.replace(/\D/g, '') }))}
                  placeholder="XXXX"
                  className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-slate-900 dark:bg-blue-600 text-xs font-semibold text-white hover:opacity-90 flex items-center justify-center gap-1.5"
            >
              {profileSaved ? <Check className="w-4 h-4" /> : null}
              <span>{profileSaved ? 'Saved Privately on Device' : 'Save Citizen Autofill Vault'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
