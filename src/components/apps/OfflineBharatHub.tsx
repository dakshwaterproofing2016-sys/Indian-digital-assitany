import React, { useMemo, useState } from 'react';
import {
  Calculator,
  HardDrive,
  HeartPulse,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  Volume2,
  WifiOff,
  Zap,
} from 'lucide-react';
import { BandwidthMode, LocalDirectoryContact } from '../../types/aether';
import {
  deleteCustomDirectoryContact,
  getOfflineEngineMetrics,
  saveCustomDirectoryContact,
  searchOfflineDirectory,
  solveOfflineQuery,
} from '../../utils/offlineEngine';
import {
  computeDaysUntilDate,
  readExpiryVaultItems,
} from '../../utils/dailySovereignHelpers';
import { MarkdownRenderer } from '../MarkdownRenderer';

interface OfflineBharatHubProps {
  bandwidthMode?: BandwidthMode;
  onChangeBandwidthMode?: (mode: BandwidthMode) => void;
}

const OFFLINE_FIRST_AID: Array<{ title: string; doList: string[]; avoid: string }> = [
  {
    title: 'Snake Bite (Saanp Kaatna)',
    doList: [
      'Patient ko bilkul shant rakhein aur kaati hui jagah ko hilne na dein.',
      'Turant 108/112 par call karke anti-venom hospital le jayein.',
    ],
    avoid: 'Chaku se na kaatein, muh se khoon na chusein, aur kas kar patti na bandhein.',
  },
  {
    title: 'Heatstroke / Loo Lagna',
    doList: [
      'Chhaon ya thandi jagah le jayein, geela kapda mathe/gardan par rakhein.',
      'Hosh me ho to ORS ya namak-chini ka paani thoda-thoda pilayein.',
    ],
    avoid: 'Behosh vyakti ko zabardasti paani na pilayein.',
  },
  {
    title: 'Burns (Jalna)',
    doList: [
      'Jale hisse ko 15-20 minute thande behte paani ke niche rakhein.',
      'Saaf suti kapde ya sterile gauze se halke se dhakein.',
    ],
    avoid: 'Toothpaste, barf, ya tel/ghee bilkul na lagayein.',
  },
  {
    title: 'Choking (Gale Me Kuch Phansna)',
    doList: [
      'Agar vyakti khans sake to zor se khansne ko kahein.',
      'Saans ruk rahi ho to peeche khade hokar pet (navel ke upar) inward-upward Heimlich thrusts dein.',
    ],
    avoid: 'Ungli daal kar andhera me khinchne ki koshish na karein.',
  },
  {
    title: 'Fracture / Haddi Tootna',
    doList: [
      'Tooti jagah ko lakdi/cardboard splint se bina hilaye support dein.',
      'Soojan par kapde me lapeti barf lagayein aur hospital jayein.',
    ],
    avoid: 'Haddi ko khud kheench kar sidha karne ki koshish na karein.',
  },
  {
    title: 'Electric Shock (Bijli Ka Jhatka)',
    doList: [
      'Sabse pehle main switch/MCB band karein ya sookhi lakdi/plastic se vyakti ko alag karein.',
      'Saans na chalne par CPR shuru karein aur 108/112 bulayein.',
    ],
    avoid: 'Geeli cheez ya nange haath se patient ko mat chhuein.',
  },
];

const OFFLINE_PHRASEBOOK: Array<{ en: string; hi: string; usage: string }> = [
  { en: 'Please call an ambulance immediately.', hi: 'Kripya turant ambulance (108) bulayein.', usage: 'Medical' },
  { en: 'Where is the nearest railway station?', hi: 'Sabse nazdeeki railway station kahan hai?', usage: 'Travel' },
  { en: 'Please take me to the nearest hospital.', hi: 'Mujhe sabse paas ke hospital le chaliye.', usage: 'Emergency' },
  { en: 'I have lost my wallet and documents.', hi: 'Mera purse aur zaroori kagaz kho gaye hain.', usage: 'Police' },
  { en: 'Please help, this is an emergency.', hi: 'Kripya madad karein, yeh aapatkalin sthiti hai.', usage: 'SOS' },
  { en: 'How much is the fare to the main bus stand?', hi: 'Main bus stand tak ka kiraya kitna hoga?', usage: 'Travel' },
];

const DIR_TABS: Array<{ id: LocalDirectoryContact['category'] | 'all'; label: string }> = [
  { id: 'all', label: 'All Directory' },
  { id: 'emergency', label: 'Emergency & Cyber' },
  { id: 'lpg_utility', label: 'LPG & Bijli' },
  { id: 'rail_station', label: 'Rail & Stations' },
  { id: 'kisan_govt', label: 'Kisan & Govt' },
  { id: 'saved', label: 'My Saved Contacts' },
];

export const OfflineBharatHub: React.FC<OfflineBharatHubProps> = ({
  bandwidthMode = 'auto',
  onChangeBandwidthMode,
}) => {
  const [subTab, setSubTab] = useState<'directory' | 'calc' | 'survival'>('directory');
  const [dirQuery, setDirQuery] = useState('');
  const [dirCategory, setDirCategory] = useState<LocalDirectoryContact['category'] | 'all'>('all');
  const [refreshTick, setRefreshTick] = useState(0);
  const offlineExpiries = useMemo(() => readExpiryVaultItems().slice(0, 6), [subTab]);

  const speakPhrase = (text: string, lang = 'hi-IN') => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    window.speechSynthesis.speak(u);
  };

  // Add custom local directory entry form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDetail, setNewDetail] = useState('');

  // Quick offline calc/unit solver state
  const [calcInput, setCalcInput] = useState('2 bigha in kattha');
  const [convVal, setConvVal] = useState('2');
  const [convFrom, setConvFrom] = useState('bigha');
  const [convTo, setConvTo] = useState('kattha');

  const metrics = useMemo(() => getOfflineEngineMetrics(), [refreshTick]);
  const dirResults = useMemo(
    () => searchOfflineDirectory(dirQuery, dirCategory),
    [dirQuery, dirCategory, refreshTick]
  );

  const calcResult = useMemo(() => {
    if (!calcInput.trim()) return null;
    return solveOfflineQuery(calcInput, []);
  }, [calcInput]);

  const unitQuickResult = useMemo(() => {
    const n = Number(convVal);
    if (!Number.isFinite(n)) return null;
    return solveOfflineQuery(`${n} ${convFrom} in ${convTo}`, []);
  }, [convVal, convFrom, convTo]);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    saveCustomDirectoryContact({
      name: newName,
      numberOrCode: newPhone,
      detail: newDetail || 'Saved local phone/shop contact',
      region: 'Saved Offline',
    });
    setNewName('');
    setNewPhone('');
    setNewDetail('');
    setDirCategory('saved');
    setRefreshTick((t) => t + 1);
  };

  return (
    <div className="space-y-5">
      {/* Header & Compressed Core Model Metrics */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <WifiOff className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Offline-First Bharat Engine (Lite Mode)
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Remote areas aur slow 2G/no-internet mein bhi compressed local engine Calculator, Desi Units, aur Local Directory turant chalata hai.
            </p>
          </div>

          {onChangeBandwidthMode && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'lite', label: '2G/3G Lite' },
                  { id: 'offline', label: 'Offline Only' },
                ] as Array<{ id: BandwidthMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeBandwidthMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    bandwidthMode === m.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quantitative Compressed Model Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Compressed Local Model</div>
              <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {metrics.compressedFootprintKb} KB
              </div>
            </div>
            <HardDrive className="w-5 h-5 text-blue-600 shrink-0" />
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Local Directory &amp; Topics</div>
              <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {metrics.directoryCount} Contacts · {metrics.eduTopicsCount} Guides
              </div>
            </div>
            <Zap className="w-5 h-5 text-emerald-600 shrink-0" />
          </div>
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Internet Required</div>
              <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                0 KB (Works Offline)
              </div>
            </div>
            <WifiOff className="w-5 h-5 text-amber-600 shrink-0" />
          </div>
        </div>
      </section>

      {/* Segmented Tool Selector */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-fit">
        <button
          type="button"
          onClick={() => setSubTab('directory')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${
            subTab === 'directory'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>Offline Local Directory</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('calc')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${
            subTab === 'calc'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          <span>Desi Unit &amp; Math Solver</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('survival')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${
            subTab === 'survival'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
          <span>Zero-Data Survival Pack</span>
        </button>
      </div>

      {/* PANEL 1: OFFLINE LOCAL DIRECTORY */}
      {subTab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dirQuery}
                  onChange={(e) => setDirQuery(e.target.value)}
                  placeholder="Search offline: e.g. Indane LPG, 1930 Cyber, Patna code, Kisan..."
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {DIR_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDirCategory(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    dirCategory === t.id
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {dirResults.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500">
                  No matching local directory entries found. Add custom contacts on the right!
                </div>
              ) : (
                dirResults.map((item) => {
                  const isPhone = /^[0-9+\-\s/]+$/.test(item.numberOrCode);
                  const dialTarget = item.numberOrCode.split('/')[0].replace(/[^0-9+]/g, '');
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          {item.detail}
                          {item.region ? ` · ${item.region}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isPhone && dialTarget ? (
                          <a
                            href={`tel:${dialTarget}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 tabular-nums whitespace-nowrap"
                          >
                            <PhoneCall className="w-3.5 h-3.5" />
                            <span>{item.numberOrCode}</span>
                          </a>
                        ) : (
                          <span className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                            {item.numberOrCode}
                          </span>
                        )}
                        {item.id.startsWith('cust-') && (
                          <button
                            type="button"
                            onClick={() => {
                              deleteCustomDirectoryContact(item.id);
                              setRefreshTick((t) => t + 1);
                            }}
                            className="p-1.5 text-slate-400 hover:text-red-500"
                            aria-label="Delete saved contact"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Form: Add Offline Local Shop / Ration / Doctor Contact */}
          <form
            onSubmit={handleAddContact}
            className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs"
          >
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-blue-600" />
              <span>Save Local Contact Offline</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              Save local medical store, ration dealer, tractor/pump mechanic, or gas agency number so it works even with zero signal.
            </p>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Name / Shop (e.g. Sharma Gas Agency)"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Phone Number or Code"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 tabular-nums text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={newDetail}
              onChange={(e) => setNewDetail(e.target.value)}
              placeholder="Notes (e.g. Main Road Market)"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Save in Phone Directory
            </button>
          </form>
        </div>
      )}

      {/* PANEL 2: INSTANT DESI UNIT & MATH SOLVER */}
      {subTab === 'calc' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* Quick Interactive Converter */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Desi Land, Grain Weight &amp; Standard Unit Converter
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="number"
                value={convVal}
                onChange={(e) => setConvVal(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 tabular-nums text-slate-900 dark:text-white"
              />
              <select
                value={convFrom}
                onChange={(e) => setConvFrom(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
              >
                <option value="bigha">Bigha (Land)</option>
                <option value="kattha">Kattha (Land)</option>
                <option value="acre">Acre</option>
                <option value="hectare">Hectare</option>
                <option value="sqft">Sq. Ft</option>
                <option value="quintal">Quintal (Grain)</option>
                <option value="mann">Mann / Maund (40kg)</option>
                <option value="kg">Kilogram (kg)</option>
                <option value="km">Kilometer (km)</option>
                <option value="miles">Miles</option>
                <option value="c">Celsius (°C)</option>
                <option value="f">Fahrenheit (°F)</option>
              </select>
              <select
                value={convTo}
                onChange={(e) => setConvTo(e.target.value)}
                className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-slate-900 dark:text-white"
              >
                <option value="kattha">Kattha</option>
                <option value="sqft">Sq. Ft</option>
                <option value="acre">Acre</option>
                <option value="bigha">Bigha</option>
                <option value="hectare">Hectare</option>
                <option value="kg">Kilogram (kg)</option>
                <option value="quintal">Quintal</option>
                <option value="mann">Mann (40kg)</option>
                <option value="miles">Miles</option>
                <option value="km">Kilometer (km)</option>
                <option value="f">Fahrenheit (°F)</option>
                <option value="c">Celsius (°C)</option>
              </select>
            </div>
            {unitQuickResult && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
                <MarkdownRenderer content={unitQuickResult.answer} />
              </div>
            )}
          </div>

          {/* Expression & Unit Solver */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Offline Calculator &amp; Percentage Solver
            </h3>
            <input
              type="text"
              value={calcInput}
              onChange={(e) => setCalcInput(e.target.value)}
              placeholder="e.g. 2500 ka 18% | sqrt(144) + 25 | 2 bigha in kattha"
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-slate-900 dark:text-white"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                '2500 ka 18%',
                'sqrt(144) + 25',
                '2 bigha in kattha',
                '5 quintal in mann',
                '10 km in miles',
                'indane lpg number',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setCalcInput(sample)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  {sample}
                </button>
              ))}
            </div>
            {calcResult && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mb-1">
                  {calcResult.title}
                </div>
                <MarkdownRenderer content={calcResult.answer} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 3: ZERO-DATA SURVIVAL PACK */}
      {subTab === 'survival' && (
        <div className="space-y-5">
          {/* Medical First Aid Guide */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <HeartPulse className="w-4 h-4 text-rose-500" />
                  <span>Offline Medical First-Aid Guide (0 KB Data)</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Network na hone par bhi immediate emergency steps. Serious injury mein turant 108 / 112 call karein.
                </p>
              </div>
              <a
                href="tel:108"
                className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Call 108 Ambulance</span>
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {OFFLINE_FIRST_AID.map((guide) => (
                <div
                  key={guide.title}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 p-3.5 space-y-2 text-xs"
                >
                  <div className="font-bold text-slate-900 dark:text-white text-sm">{guide.title}</div>
                  <ul className="space-y-1 text-slate-700 dark:text-slate-200 list-disc pl-4">
                    {guide.doList.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                  <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 pt-1">
                    Avoid: {guide.avoid}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Offline Hindi-English Travel & Emergency Phrasebook */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              Offline Travel &amp; Emergency Phrasebook (Hindi &lt;-&gt; English)
            </h3>
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {OFFLINE_PHRASEBOOK.map((ph, idx) => (
                <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{ph.hi}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {ph.en} · <span className="text-blue-600 dark:text-cyan-400">{ph.usage}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakPhrase(ph.hi, 'hi-IN')}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Speak</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Expiry Vault Offline Glance */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-2.5 text-xs">
            <div className="font-bold text-slate-900 dark:text-white">
              Saved Expiry &amp; Emergency Docs Glance ({offlineExpiries.length})
            </div>
            {offlineExpiries.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">
                Expiry Vault me save kiye gaye insurance/warranty/IDs yahan offline bhi turant dikhenge.
              </p>
            ) : (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {offlineExpiries.map((ex) => {
                  const d = computeDaysUntilDate(ex.expiryDate);
                  return (
                    <div key={ex.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{ex.title}</span>
                        <span className="text-slate-500 dark:text-slate-400"> · {ex.category} · {ex.expiryDate}</span>
                      </div>
                      <span
                        className={`font-bold tabular-nums ${
                          d <= 7 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {d < 0 ? `Expired` : `${d}d left`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
