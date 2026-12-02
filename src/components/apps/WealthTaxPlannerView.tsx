import React, { useMemo, useState } from 'react';
import { Calculator, PiggyBank, TrendingUp } from 'lucide-react';

function calcNewRegimeTax(taxable: number): number {
  if (taxable <= 1200000) return 0; // Rebate u/s 87A up to 12L
  let tax = 0;
  const slabs: [number, number][] = [
    [400000, 0],
    [800000, 0.05],
    [1200000, 0.1],
    [1600000, 0.15],
    [2000000, 0.2],
    [2400000, 0.25],
    [Infinity, 0.3],
  ];
  let prev = 0;
  for (const [limit, rate] of slabs) {
    if (taxable > prev) {
      const slice = Math.min(taxable, limit) - prev;
      tax += slice * rate;
      prev = limit;
    }
  }
  return Math.round(tax * 1.04); // 4% cess
}

function calcOldRegimeTax(taxable: number): number {
  if (taxable <= 500000) return 0;
  let tax = 0;
  if (taxable > 250000) tax += (Math.min(taxable, 500000) - 250000) * 0.05;
  if (taxable > 500000) tax += (Math.min(taxable, 1000000) - 500000) * 0.2;
  if (taxable > 1000000) tax += (taxable - 1000000) * 0.3;
  return Math.round(tax * 1.04);
}

function formatInrCompact(val: number): string {
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  return `₹${val.toLocaleString('en-IN')}`;
}

export const WealthTaxPlannerView: React.FC = () => {
  const [tab, setTab] = useState<'tax' | 'sip' | 'emi'>('tax');

  // Tax states
  const [annualIncome, setAnnualIncome] = useState(1450000);
  const [deduction80c, setDeduction80c] = useState(150000);
  const [deduction80d, setDeduction80d] = useState(25000);
  const [hraOrHomeLoan, setHraOrHomeLoan] = useState(180000);

  // SIP states
  const [monthlySip, setMonthlySip] = useState(10000);
  const [sipYears, setSipYears] = useState(15);
  const [sipRate, setSipRate] = useState(12);
  const [stepUpPct, setStepUpPct] = useState(10);

  // EMI Prepayment states
  const [loanAmount, setLoanAmount] = useState(3500000);
  const [loanRate, setLoanRate] = useState(8.6);
  const [loanYears, setLoanYears] = useState(20);
  const [extraMonthly, setExtraMonthly] = useState(5000);

  const taxStats = useMemo(() => {
    const newTaxable = Math.max(0, annualIncome - 75000);
    const oldTaxable = Math.max(
      0,
      annualIncome - 50000 - Math.min(150000, deduction80c) - Math.min(100000, deduction80d) - hraOrHomeLoan
    );
    const newTax = calcNewRegimeTax(newTaxable);
    const oldTax = calcOldRegimeTax(oldTaxable);
    const better = newTax <= oldTax ? 'New Regime' : 'Old Regime';
    const bestTax = Math.min(newTax, oldTax);
    const netMonthlyTakeHome = Math.max(0, Math.round((annualIncome - bestTax) / 12));
    const savings = Math.abs(oldTax - newTax);
    return { newTaxable, oldTaxable, newTax, oldTax, better, savings, netMonthlyTakeHome };
  }, [annualIncome, deduction80c, deduction80d, hraOrHomeLoan]);

  const sipStats = useMemo(() => {
    const safeSip = Math.max(500, monthlySip || 500);
    const rows: { year: number; invested: number; value: number }[] = [];
    let totalInvested = 0;
    let totalValue = 0;
    let curMonthly = safeSip;
    const mRate = sipRate / 12 / 100;
    for (let y = 1; y <= sipYears; y++) {
      for (let m = 0; m < 12; m++) {
        totalInvested += curMonthly;
        totalValue = (totalValue + curMonthly) * (1 + mRate);
      }
      rows.push({ year: y, invested: Math.round(totalInvested), value: Math.round(totalValue) });
      curMonthly = curMonthly * (1 + stepUpPct / 100);
    }
    const final = rows[rows.length - 1] || { invested: 0, value: 0 };
    return {
      rows,
      invested: final.invested,
      corpus: final.value,
      gains: final.value - final.invested,
    };
  }, [monthlySip, sipYears, sipRate, stepUpPct]);

  const emiStats = useMemo(() => {
    const r = loanRate / 12 / 100;
    const n = loanYears * 12;
    const emi = r > 0 ? (loanAmount * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : loanAmount / n;
    const regularTotal = emi * n;
    const regularInterest = regularTotal - loanAmount;

    let bal = loanAmount;
    let months = 0;
    let prepayInterest = 0;
    while (bal > 1 && months < n * 2) {
      const interest = bal * r;
      prepayInterest += interest;
      const principalPaid = Math.min(bal, emi + extraMonthly - interest);
      if (principalPaid <= 0) break;
      bal -= principalPaid;
      months++;
    }
    return {
      emi: Math.round(emi),
      regularInterest: Math.round(regularInterest),
      prepayInterest: Math.round(prepayInterest),
      interestSaved: Math.max(0, Math.round(regularInterest - prepayInterest)),
      monthsSaved: Math.max(0, n - months),
    };
  }, [loanAmount, loanRate, loanYears, extraMonthly]);

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#101828] border border-slate-200 dark:border-slate-800">
        {[
          { id: 'tax' as const, label: 'Old vs New Tax', icon: Calculator },
          { id: 'sip' as const, label: 'SIP Step-Up Wealth', icon: TrendingUp },
          { id: 'emi' as const, label: 'EMI Prepay Savings', icon: PiggyBank },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 min-h-[38px] ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-emerald-500" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'tax' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3 text-xs">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Income &amp; Tax Deductions (FY 2025–26)
            </h3>

            <div className="flex flex-wrap gap-1.5">
              {[800000, 1200000, 1800000, 2400000, 3600000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAnnualIncome(amt)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    annualIncome === amt
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  ₹{amt / 100000}L
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-slate-500">Annual Gross Salary / Income (₹)</span>
              <input
                type="number"
                value={annualIncome}
                onChange={(e) => setAnnualIncome(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500">80C Investments (PPF/ELSS/LIC · Max 1.5L)</span>
              <input
                type="number"
                value={deduction80c}
                onChange={(e) => setDeduction80c(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500">80D Medical Insurance (₹)</span>
              <input
                type="number"
                value={deduction80d}
                onChange={(e) => setDeduction80d(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-500">HRA + Home Loan Interest (Old Regime)</span>
              <input
                type="number"
                value={hraOrHomeLoan}
                onChange={(e) => setHraOrHomeLoan(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4">
              <div className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                Best Recommendation: {taxStats.better}
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                Save ₹{taxStats.savings.toLocaleString('en-IN')} / year
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                Est. Net Monthly Take-Home: <strong>₹{taxStats.netMonthlyTakeHome.toLocaleString('en-IN')}/mo</strong>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span>New Tax Regime</span>
                  <span className="tabular-nums">₹{taxStats.newTax.toLocaleString('en-IN')}</span>
                </div>
                <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((taxStats.newTax / Math.max(1, taxStats.newTax, taxStats.oldTax)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between font-semibold mb-1">
                  <span>Old Tax Regime</span>
                  <span className="tabular-nums">₹{taxStats.oldTax.toLocaleString('en-IN')}</span>
                </div>
                <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((taxStats.oldTax / Math.max(1, taxStats.newTax, taxStats.oldTax)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'sip' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3 text-xs">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              SIP + Annual Step-Up Calculator
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {[2000, 5000, 10000, 25000, 50000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMonthlySip(val)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    monthlySip === val
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  ₹{val >= 1000 ? `${val / 1000}k` : val}
                </button>
              ))}
            </div>
            <label className="block space-y-1">
              <span className="text-slate-500">Monthly SIP (₹ · Min 500 calculated)</span>
              <input
                type="number"
                value={monthlySip}
                onChange={(e) => setMonthlySip(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-500">Years</span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={sipYears}
                  onChange={(e) => setSipYears(Math.min(40, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Return %</span>
                <input
                  type="number"
                  value={sipRate}
                  onChange={(e) => setSipRate(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Yearly Step-Up %</span>
                <input
                  type="number"
                  value={stepUpPct}
                  onChange={(e) => setStepUpPct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-slate-500">Invested</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {formatInrCompact(sipStats.invested)}
                </div>
              </div>
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3">
                <div className="text-emerald-600 dark:text-emerald-400">Est. Gains</div>
                <div className="font-bold text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums">
                  {formatInrCompact(sipStats.gains)}
                </div>
              </div>
              <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 p-3">
                <div className="text-blue-600 dark:text-blue-400">Final Wealth</div>
                <div className="font-bold text-blue-700 dark:text-blue-300 mt-0.5 tabular-nums">
                  {formatInrCompact(sipStats.corpus)}
                </div>
              </div>
            </div>

            <div className="flex items-end gap-1.5 h-32 pt-2">
              {sipStats.rows.map((r) => {
                const pct = Math.max(8, Math.round((r.value / Math.max(1, sipStats.corpus)) * 100));
                return (
                  <div key={r.year} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      title={`Year ${r.year}: ₹${r.value.toLocaleString('en-IN')}`}
                      className="w-full rounded-t bg-blue-600/85 hover:bg-blue-500 transition-all"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="text-[11px] text-slate-500 text-center tabular-nums">
              Year 1 to Year {sipYears} compounding · Exact: ₹{sipStats.corpus.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {tab === 'emi' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3 text-xs">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Loan EMI &amp; Prepayment Magic
            </h3>
            <label className="block space-y-1">
              <span className="text-slate-500">Loan Amount (₹)</span>
              <input
                type="number"
                value={loanAmount}
                onChange={(e) => setLoanAmount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-slate-500">Rate %</span>
                <input
                  type="number"
                  step="0.1"
                  value={loanRate}
                  onChange={(e) => setLoanRate(Math.max(0.5, Number(e.target.value) || 1))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Years</span>
                <input
                  type="number"
                  value={loanYears}
                  onChange={(e) => setLoanYears(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">Extra / Mo (₹)</span>
                <input
                  type="number"
                  value={extraMonthly}
                  onChange={(e) => setExtraMonthly(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101828] p-5 space-y-3 text-xs">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4">
              <div className="text-emerald-700 dark:text-emerald-300 font-semibold">
                Interest Saved with ₹{extraMonthly.toLocaleString('en-IN')}/mo Extra
              </div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                ₹{emiStats.interestSaved.toLocaleString('en-IN')}
              </div>
              <div className="text-slate-600 dark:text-slate-300 mt-1">
                Loan finishes <strong>{(emiStats.monthsSaved / 12).toFixed(1)} years</strong> ({emiStats.monthsSaved} months) early!
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-slate-500">Base Monthly EMI</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  ₹{emiStats.emi.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                <div className="text-slate-500">Total Base Interest</div>
                <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  ₹{emiStats.regularInterest.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
