import React, { useEffect, useRef, useState } from 'react';
import { Check, CloudSun, Copy, Droplets, Fuel, Loader2, Search, Wind } from 'lucide-react';
import { resilientJsonFetch } from '../../utils/resilientFetch';
import { MarkdownRenderer } from '../MarkdownRenderer';

interface CityPulseResponse {
  place: {
    name: string;
    state: string;
    country: string;
  };
  weather: {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      wind_speed_10m?: number;
      precipitation?: number;
      weather_code?: number;
    };
    daily?: {
      time?: string[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };
  aqi: {
    current?: {
      us_aqi?: number;
      pm2_5?: number;
      pm10?: number;
    };
  };
}

function describeWmoCode(code?: number): string {
  if (code === undefined || code === null) return 'Clear / Partly Cloudy';
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Fog / Haze';
  if (code <= 67) return 'Rain / Drizzle';
  if (code <= 77) return 'Cold / Snow';
  if (code <= 82) return 'Rain Showers';
  return 'Thunderstorm Alert';
}

export const CityPulseView: React.FC<{ language?: string }> = ({ language = 'hinglish' }) => {
  const [city, setCity] = useState('Patna');
  const [pulse, setPulse] = useState<CityPulseResponse | null>(null);
  const [ratesMd, setRatesMd] = useState('');
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [loadingRates, setLoadingRates] = useState(false);
  const [copiedRates, setCopiedRates] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const fetchCityPulse = async (targetCity: string) => {
    const clean = targetCity.trim();
    if (!clean) return;
    const seq = ++requestSeqRef.current;
    setLoadingWeather(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<CityPulseResponse>(
        `/api/features/city-pulse?city=${encodeURIComponent(clean)}`
      );
      if (seq === requestSeqRef.current) {
        setPulse(data);
      }
    } catch (err: any) {
      if (seq === requestSeqRef.current) {
        setError(err?.message || 'City weather load nahi ho paya.');
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoadingWeather(false);
      }
    }
  };

  const fetchMandiRates = async () => {
    setLoadingRates(true);
    setError(null);
    try {
      const data = await resilientJsonFetch<{ markdown: string }>('/api/features/mandi-rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city: pulse?.place.name || city, language }),
      });
      setRatesMd(data.markdown || '');
    } catch (err: any) {
      setError(err?.message || 'Mandi & Petrol rate load nahi ho paya.');
    } finally {
      setLoadingRates(false);
    }
  };

  useEffect(() => {
    void fetchCityPulse('Patna');
  }, []);

  const aqiVal = pulse?.aqi?.current?.us_aqi ?? null;
  const aqiLabel =
    aqiVal === null
      ? '—'
      : aqiVal <= 50
      ? 'Good (Saaf)'
      : aqiVal <= 100
      ? 'Moderate'
      : aqiVal <= 150
      ? 'Sensitive'
      : 'Poor / Unhealthy';

  const tempVal = pulse?.weather.current?.temperature_2m ?? 26;
  const rainToday = pulse?.weather.daily?.precipitation_probability_max?.[0] ?? 0;
  const healthAdvisory =
    aqiVal !== null && aqiVal > 150
      ? 'Hawa kharab hai — bahar jaate waqt N95 mask pehnein aur subah daudne se bachein.'
      : tempVal >= 40
      ? 'Tez garmi alert — dopahar 12-3 PM dhoop se bachein aur paani/ORS saath rakhein.'
      : rainToday >= 50
      ? 'Aaj baarish ki sambhavna adhik hai — chhata ya raincoat saath rakhein.'
      : 'Mausam aur hawa dono travel aur outdoor kaam ke liye sahi hai.';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <CloudSun className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Live Mausam, AQI &amp; Fuel/Mandi Pulse
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                7-day weather forecast, live PM2.5 AQI + Petrol/Diesel/Gold/Mandi Bhav
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchCityPulse(city);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City name (e.g. Delhi, Mumbai)"
              className="flex-1 min-w-0 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={loadingWeather}
              className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              {loadingWeather ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Check</span>
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['Patna', 'Delhi', 'Mumbai', 'Lucknow', 'Jaipur', 'Varanasi', 'Bengaluru'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCity(c);
                void fetchCityPulse(c);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium ${
                pulse?.place.name.toLowerCase() === c.toLowerCase()
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/40'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {pulse && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
              <div className="text-slate-500">
                {pulse.place.name} {pulse.place.state ? `· ${pulse.place.state}` : ''}
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {pulse.weather.current?.temperature_2m ?? '—'}°C
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {describeWmoCode(pulse.weather.current?.weather_code)} · Feels {pulse.weather.current?.apparent_temperature ?? '—'}°C
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
              <div className="text-slate-500 flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-sky-500" />
                <span>Humidity &amp; Wind</span>
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {pulse.weather.current?.relative_humidity_2m ?? '—'}%
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Wind: {pulse.weather.current?.wind_speed_10m ?? 0} km/h · Rain {pulse.weather.current?.precipitation ?? 0}mm
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4">
              <div className="text-slate-500 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5 text-teal-500" />
                <span>Air Quality (US AQI)</span>
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {aqiVal ?? '—'}
              </div>
              <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5 tabular-nums">
                {aqiLabel} · PM2.5: {pulse.aqi.current?.pm2_5 ?? '—'}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 flex flex-col justify-between">
              <div className="text-slate-500">Petrol · Gold · Mandi</div>
              <button
                type="button"
                disabled={loadingRates}
                onClick={() => void fetchMandiRates()}
                className="mt-2 h-10 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {loadingRates ? <Loader2 className="w-4 h-4 animate-spin" /> : <Fuel className="w-4 h-4" />}
                <span>Get Aaj Ka Bhav</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
            <strong className="text-slate-900 dark:text-white">Aaj Ki Salah: </strong>
            {healthAdvisory}
          </div>

          {pulse.weather.daily?.time && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                7-Day Forecast ({pulse.place.name})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
                {pulse.weather.daily.time.map((day, idx) => (
                  <div
                    key={day}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-center space-y-1"
                  >
                    <div className="font-semibold text-slate-600 dark:text-slate-300">
                      {new Date(`${day}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })}
                    </div>
                    <div className="font-bold text-slate-900 dark:text-white tabular-nums">
                      {pulse.weather.daily?.temperature_2m_max?.[idx]}° / {pulse.weather.daily?.temperature_2m_min?.[idx]}°
                    </div>
                    <div className="text-[11px] text-sky-600 dark:text-sky-400 tabular-nums">
                      Rain {pulse.weather.daily?.precipitation_probability_max?.[idx] ?? 0}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {ratesMd && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Live Mandi, Fuel &amp; Gold Report
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(ratesMd);
                  setCopiedRates(true);
                  window.setTimeout(() => setCopiedRates(false), 1600);
                } catch {
                  // ignore
                }
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              {copiedRates ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRates ? 'Copied' : 'Copy Bhav'}</span>
            </button>
          </div>
          <MarkdownRenderer content={ratesMd} />
        </div>
      )}
    </div>
  );
};
