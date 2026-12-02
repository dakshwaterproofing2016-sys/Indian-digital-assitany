import React, { useMemo, useState } from 'react';
import { Calculator, Droplets, Flame, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { resilientJsonFetch } from '../../utils/resilientFetch';

interface FoodItem {
  id: string;
  name: string;
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

const INDIAN_FOODS: FoodItem[] = [
  { id: 'roti', name: 'Wheat Roti (Phulka)', serving: '1 medium', kcal: 85, protein: 3, carbs: 17, fat: 0.6 },
  { id: 'paratha', name: 'Aloo / Plain Paratha', serving: '1 piece', kcal: 210, protein: 4.5, carbs: 28, fat: 8.5 },
  { id: 'rice', name: 'Steamed Rice', serving: '1 katori (150g)', kcal: 175, protein: 3.5, carbs: 38, fat: 0.4 },
  { id: 'dal', name: 'Dal Tadka / Moong Dal', serving: '1 bowl', kcal: 165, protein: 9, carbs: 22, fat: 4.5 },
  { id: 'paneer', name: 'Paneer Bhurji / Sabzi', serving: '100g', kcal: 265, protein: 16, carbs: 6, fat: 19 },
  { id: 'rajma', name: 'Rajma / Chole Curry', serving: '1 bowl', kcal: 220, protein: 11, carbs: 32, fat: 5.5 },
  { id: 'poha', name: 'Kanda Poha', serving: '1 plate', kcal: 250, protein: 5, carbs: 42, fat: 6.5 },
  { id: 'dosa', name: 'Masala Dosa + Sambar', serving: '1 dosa', kcal: 340, protein: 8, carbs: 52, fat: 11 },
  { id: 'idli', name: 'Steamed Idli + Sambar', serving: '2 pieces', kcal: 190, protein: 6.5, carbs: 36, fat: 2 },
  { id: 'egg', name: 'Boiled Egg / Omelette', serving: '2 eggs', kcal: 155, protein: 12.6, carbs: 1.2, fat: 10.8 },
  { id: 'chicken', name: 'Grilled Chicken Breast', serving: '150g', kcal: 245, protein: 45, carbs: 0, fat: 5.5 },
  { id: 'curd', name: 'Fresh Dahi (Curd)', serving: '1 bowl (150g)', kcal: 98, protein: 5.5, carbs: 7, fat: 5 },
  { id: 'sprouts', name: 'Moong Sprouts Chaat', serving: '1 bowl', kcal: 135, protein: 9.5, carbs: 21, fat: 1 },
  { id: 'chai', name: 'Adrak Chai (Milk + Sugar)', serving: '1 cup', kcal: 95, protein: 2.5, carbs: 14, fat: 3 },
  { id: 'banana', name: 'Banana', serving: '1 medium', kcal: 105, protein: 1.3, carbs: 27, fat: 0.3 },
  { id: 'whey', name: 'Milk / Protein Shake', serving: '250ml / 1 scoop', kcal: 180, protein: 24, carbs: 12, fat: 3 },
];

interface LoggedEntry {
  uid: string;
  foodId: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

const STORAGE_KEY = 'india_diet_tracker_v1';

interface DietFitnessStudioProps {
  language?: string;
}

export const DietFitnessStudio: React.FC<DietFitnessStudioProps> = ({ language = 'hinglish' }) => {
  const [tab, setTab] = useState<'tracker' | 'bmi' | 'planner'>('tracker');
  const [foodSearch, setFoodSearch] = useState('');

  const todayKey = new Date().toISOString().slice(0, 10);
  const [logged, setLogged] = useState<LoggedEntry[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { date?: string; items?: LoggedEntry[] };
        if (parsed.date === todayKey && Array.isArray(parsed.items)) return parsed.items;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [waterGlasses, setWaterGlasses] = useState(4);

  // BMI / BMR State
  const [age, setAge] = useState(25);
  const [weightKg, setWeightKg] = useState(68);
  const [heightCm, setHeightCm] = useState(172);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [activityFactor, setActivityFactor] = useState(1.45);

  // AI Planner
  const [goal, setGoal] = useState('Fat Loss & High Energy');
  const [dietType, setDietType] = useState('Indian Vegetarian');
  const [planMarkdown, setPlanMarkdown] = useState('');
  const [planBusy, setPlanBusy] = useState(false);

  const persistLog = (items: LoggedEntry[]) => {
    setLogged(items);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: todayKey, items }));
    } catch {
      // ignore
    }
  };

  const totals = useMemo(
    () =>
      logged.reduce(
        (acc, item) => ({
          kcal: acc.kcal + item.kcal,
          protein: acc.protein + item.protein,
          carbs: acc.carbs + item.carbs,
          fat: acc.fat + item.fat,
        }),
        { kcal: 0, protein: 0, carbs: 0, fat: 0 }
      ),
    [logged]
  );

  const bmi = Number((weightKg / Math.pow(Math.max(100, heightCm) / 100, 2)).toFixed(1));
  const bmr = Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + (gender === 'male' ? 5 : -161));
  const tdee = Math.round(bmr * activityFactor);
  const targetProtein = Math.round(weightKg * 1.4);

  const filteredFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    if (!q) return INDIAN_FOODS;
    return INDIAN_FOODS.filter((f) => f.name.toLowerCase().includes(q));
  }, [foodSearch]);

  const handleGeneratePlan = async () => {
    setPlanBusy(true);
    try {
      const data = await resilientJsonFetch<{ planMarkdown: string }>(
        '/api/features/diet-plan',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goal,
            dietType,
            targetCalories: tdee,
            targetProtein,
            language,
          }),
        },
        1,
        25000
      );
      setPlanMarkdown(data.planMarkdown || '');
    } finally {
      setPlanBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'tracker' as const, label: 'Calorie & Protein Log', icon: Flame },
          { id: 'bmi' as const, label: 'BMI & Target Calc', icon: Calculator },
          { id: 'planner' as const, label: 'AI Diet & Workout', icon: Sparkles },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all min-h-[38px] ${
                tab === t.id
                  ? 'india-glow-cta text-white'
                  : 'india-cosmic-card bg-white dark:bg-[#081534]/90 text-slate-700 dark:text-sky-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'tracker' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-3 text-center">
              <div className="text-[11px] text-slate-500 dark:text-sky-200/75">Calories</div>
              <div className="text-lg font-bold text-cyan-400 tabular-nums">{Math.round(totals.kcal)}</div>
              <div className="text-[10px] text-slate-400">/ {tdee} kcal</div>
            </div>
            <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-3 text-center">
              <div className="text-[11px] text-slate-500 dark:text-sky-200/75">Protein</div>
              <div className="text-lg font-bold text-emerald-400 tabular-nums">{totals.protein.toFixed(1)}g</div>
              <div className="text-[10px] text-slate-400">Goal {targetProtein}g</div>
            </div>
            <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-3 text-center">
              <div className="text-[11px] text-slate-500 dark:text-sky-200/75">Carbs</div>
              <div className="text-lg font-bold text-amber-400 tabular-nums">{totals.carbs.toFixed(0)}g</div>
            </div>
            <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-3 text-center">
              <div className="text-[11px] text-slate-500 dark:text-sky-200/75">Fat</div>
              <div className="text-lg font-bold text-rose-400 tabular-nums">{totals.fat.toFixed(1)}g</div>
            </div>
            <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-3 flex flex-col items-center justify-center col-span-2 sm:col-span-1">
              <div className="text-[11px] text-slate-500 dark:text-sky-200/75 inline-flex items-center gap-1">
                <Droplets className="w-3 h-3 text-sky-400" />
                <span>Water</span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setWaterGlasses((g) => Math.max(0, g - 1))}
                  className="w-6 h-6 rounded-full bg-slate-100 dark:bg-[#0D1E49] text-xs font-bold"
                >
                  -
                </button>
                <span className="text-sm font-bold text-sky-400 tabular-nums">{waterGlasses}/8</span>
                <button
                  type="button"
                  onClick={() => setWaterGlasses((g) => Math.min(20, g + 1))}
                  className="w-6 h-6 rounded-full bg-sky-500 text-white text-xs font-bold"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-3">
              <input
                type="text"
                value={foodSearch}
                onChange={(e) => setFoodSearch(e.target.value)}
                placeholder="Search Indian home food (Roti, Dal, Paneer, Dosa, Egg...)"
                className="w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[300px] overflow-y-auto">
                {filteredFoods.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() =>
                      persistLog([
                        {
                          uid: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                          foodId: food.id,
                          name: food.name,
                          kcal: food.kcal,
                          protein: food.protein,
                          carbs: food.carbs,
                          fat: food.fat,
                        },
                        ...logged,
                      ])
                    }
                    className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/20 bg-slate-50/70 dark:bg-[#0B1B42]/80 px-3 py-2 text-left hover:border-cyan-400 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{food.name}</div>
                      <div className="text-[10px] text-slate-500 dark:text-sky-200/75 tabular-nums">
                        {food.serving} · {food.kcal} kcal · {food.protein}g P
                      </div>
                    </div>
                    <Plus className="w-4 h-4 text-cyan-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">Today&apos;s Food Log ({logged.length})</span>
                {logged.length > 0 && (
                  <button
                    type="button"
                    onClick={() => persistLog([])}
                    className="text-[11px] font-semibold text-rose-400 hover:underline"
                  >
                    Clear Day
                  </button>
                )}
              </div>
              {logged.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-sky-200/75 py-8 text-center">
                  Tap `+` on any food item to log today&apos;s meals automatically.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[290px] overflow-y-auto">
                  {logged.map((item) => (
                    <div
                      key={item.uid}
                      className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/80 dark:bg-[#0C1D4B] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">{item.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-sky-200/75 tabular-nums">
                          {item.kcal} kcal · {item.protein}g protein
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => persistLog(logged.filter((x) => x.uid !== item.uid))}
                        className="text-slate-400 hover:text-rose-400"
                        aria-label="Delete food entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'bmi' && (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-sky-200">Age</label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(Math.max(10, Number(e.target.value)))}
                className="mt-1 w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-sky-200">Weight (kg)</label>
              <input
                type="number"
                value={weightKg}
                onChange={(e) => setWeightKg(Math.max(25, Number(e.target.value)))}
                className="mt-1 w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-sky-200">Height (cm)</label>
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(Math.max(100, Number(e.target.value)))}
                className="mt-1 w-full h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-sky-200">Gender</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'male' | 'female')}
                className="mt-1 w-full h-10 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-medium text-slate-600 dark:text-sky-200">Activity</label>
              <select
                value={activityFactor}
                onChange={(e) => setActivityFactor(Number(e.target.value))}
                className="mt-1 w-full h-10 px-2.5 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
              >
                <option value={1.2}>Sedentary</option>
                <option value={1.375}>Light Walk</option>
                <option value={1.45}>Moderate (3-4d)</option>
                <option value={1.65}>Active Athlete</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-100 dark:bg-[#0C1D4B] p-3.5 text-center">
              <div className="text-xs text-slate-500 dark:text-sky-200/75">BMI Score</div>
              <div className="text-2xl font-bold text-cyan-400 tabular-nums mt-0.5">{bmi}</div>
              <div className="text-[11px] font-semibold text-emerald-400">
                {bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy Range' : bmi < 30 ? 'Overweight' : 'Obese'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-[#0C1D4B] p-3.5 text-center">
              <div className="text-xs text-slate-500 dark:text-sky-200/75">Maintenance (TDEE)</div>
              <div className="text-2xl font-bold text-amber-400 tabular-nums mt-0.5">{tdee} kcal</div>
              <div className="text-[11px] text-slate-400">Fat loss target: {Math.max(1200, tdee - 400)} kcal</div>
            </div>
            <div className="rounded-xl bg-slate-100 dark:bg-[#0C1D4B] p-3.5 text-center">
              <div className="text-xs text-slate-500 dark:text-sky-200/75">Daily Protein Goal</div>
              <div className="text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">{targetProtein}g</div>
              <div className="text-[11px] text-slate-400">BMR: {bmr} kcal/day</div>
            </div>
          </div>
        </div>
      )}

      {tab === 'planner' && (
        <div className="india-cosmic-card rounded-2xl bg-white dark:bg-[#071536]/90 p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
            >
              <option>Fat Loss &amp; High Energy</option>
              <option>Lean Muscle Gain</option>
              <option>Student Exam Stamina</option>
              <option>Diabetes-Friendly Balanced Diet</option>
            </select>
            <select
              value={dietType}
              onChange={(e) => setDietType(e.target.value)}
              className="h-10 px-3 rounded-xl border border-sky-400/25 bg-slate-50 dark:bg-[#040E27] text-xs"
            >
              <option>Indian Vegetarian</option>
              <option>Eggetarian</option>
              <option>Non-Vegetarian</option>
              <option>Pure Satvik Veg</option>
            </select>
            <button
              type="button"
              disabled={planBusy}
              onClick={() => void handleGeneratePlan()}
              className="h-10 px-4 rounded-full india-glow-cta text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-2"
            >
              {planBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{planBusy ? 'Planning...' : 'Generate Desi Plan'}</span>
            </button>
          </div>

          {planMarkdown ? (
            <div className="rounded-xl border border-sky-400/20 bg-slate-50/70 dark:bg-[#040E27]/80 p-4 max-h-[380px] overflow-y-auto">
              <MarkdownRenderer content={planMarkdown} />
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-sky-200/75 py-6 text-center">
              Generates an everyday affordable Indian meal plan &amp; 20-min home workout matched to your {tdee} kcal / {targetProtein}g protein target.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
