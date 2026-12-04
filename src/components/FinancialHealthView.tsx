import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Info, Save, ShieldAlert } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { computeFinancialHealthScore, formatCurrency } from '../utils/finance';

export function FinancialHealthView() {
  const { profile, loanMetrics, currency, saveFinancialHealth } = useAppData();

  const [income, setIncome] = useState('120000');
  const [housing, setHousing] = useState('18000');
  const [utilities, setUtilities] = useState('4500');
  const [groceries, setGroceries] = useState('9500');
  const [transport, setTransport] = useState('5000');
  const [other, setOther] = useState('5000');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Stress test inputs
  const [incomeShockPct, setIncomeShockPct] = useState(15);

  useEffect(() => {
    if (profile) {
      setIncome(String(profile.monthlyIncome ?? 0));
      setHousing(String(profile.housingExpense ?? 0));
      setUtilities(String(profile.utilitiesExpense ?? 0));
      setGroceries(String(profile.groceriesExpense ?? 0));
      setTransport(String(profile.transportExpense ?? 0));
      setOther(String(profile.otherExpense ?? 0));
    }
  }, [profile]);

  const numIncome = Math.max(0, Number(income) || 0);
  const numHousing = Math.max(0, Number(housing) || 0);
  const numUtilities = Math.max(0, Number(utilities) || 0);
  const numGroceries = Math.max(0, Number(groceries) || 0);
  const numTransport = Math.max(0, Number(transport) || 0);
  const numOther = Math.max(0, Number(other) || 0);
  const totalLivingExpenses = numHousing + numUtilities + numGroceries + numTransport + numOther;

  const activeLoans = useMemo(() => loanMetrics.filter((m) => m.loan.status === 'Active'), [loanMetrics]);
  const monthlyDebtEmis = activeLoans.reduce((s, m) => s + m.monthlyEmi, 0);
  const totalDebtObligations = activeLoans.reduce((s, m) => s + m.remainingBalance, 0);

  const liveProfile = useMemo(
    () =>
      profile
        ? {
            ...profile,
            monthlyIncome: numIncome,
            monthlyLivingExpenses: totalLivingExpenses,
          }
        : null,
    [profile, numIncome, totalLivingExpenses]
  );

  const healthScore = useMemo(
    () => computeFinancialHealthScore(loanMetrics, liveProfile),
    [loanMetrics, liveProfile]
  );

  const dtiRatio = healthScore.dtiRatio;
  const totalOutflow = monthlyDebtEmis + totalLivingExpenses;
  const netMonthlySurplus = numIncome - totalOutflow;
  const shockedIncome = numIncome * (1 - incomeShockPct / 100);
  const shockedDti = shockedIncome > 0 ? (monthlyDebtEmis / shockedIncome) * 100 : 0;

  const dtiStatus = useMemo(() => {
    if (numIncome <= 0) {
      return {
        label: 'Income Needed',
        tone: 'text-slate-600 dark:text-slate-300',
        desc: 'Enter your monthly net income to compute your Debt-to-Income ratio and financial health score.',
        Icon: Info,
      };
    }
    if (dtiRatio < 30) {
      return {
        label: 'Healthy (< 30%)',
        tone: 'text-emerald-700 dark:text-emerald-400',
        desc: 'Your debt obligations are comfortably covered with strong headroom for savings or prepayments.',
        Icon: CheckCircle2,
      };
    }
    if (dtiRatio <= 45) {
      return {
        label: 'Moderate (30%–45%)',
        tone: 'text-amber-600 dark:text-amber-400',
        desc: 'Debt service takes a noticeable share of income. Avoid taking new short-term debt and prioritize high-APR loans.',
        Icon: Info,
      };
    }
    return {
      label: 'High Strain (> 45%)',
      tone: 'text-red-600 dark:text-red-400',
      desc: 'Debt obligations exceed recommended thresholds. Focus on refinancing high-cost debt and trimming discretionary spending.',
      Icon: AlertTriangle,
    };
  }, [numIncome, dtiRatio]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await saveFinancialHealth({
        monthlyIncome: numIncome,
        monthlyLivingExpenses: totalLivingExpenses,
        housingExpense: numHousing,
        utilitiesExpense: numUtilities,
        groceriesExpense: numGroceries,
        transportExpense: numTransport,
        otherExpense: numOther,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const tips = [
    {
      title: 'Keep Debt-to-Income (DTI) under 35%',
      body: 'Lenders evaluate your total monthly EMI burden relative to net monthly income. Keeping DTI below 35% preserves cash-flow resilience.',
    },
    {
      title: 'Maintain a 3–6 Month EMI Emergency Buffer',
      body: 'Keep at least 3 months of living costs and loan EMIs liquid before making aggressive lump-sum prepayments.',
    },
    {
      title: 'Target High-Interest Loans Across Bank Types',
      body: 'Unsecured personal or higher-rate cooperative term loans typically cost more than secured home loans. Prioritize them first.',
    },
  ];

  const StatusIcon = dtiStatus.Icon;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Financial Risk Analysis &amp; Health Score
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Transparent financial health scoring, debt-to-income analysis, EMI burden stress testing, and expense tracking.
        </p>
      </div>

      {/* Top Risk & Score Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Financial Health Score</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {healthScore.totalScore} / 100
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <ShieldAlert className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            {healthScore.riskLevel}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Debt-to-Income (DTI)</div>
          <div className={`text-2xl font-bold font-mono tabular-nums ${dtiStatus.tone}`}>
            {dtiRatio.toFixed(1)}%
          </div>
          <div className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${dtiStatus.tone}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {dtiStatus.label}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">EMI Burden on Disposable</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {healthScore.emiBurdenAfterLiving.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Total Debt: {formatCurrency(totalDebtObligations, currency)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Monthly Net Surplus</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums ${
              netMonthlySurplus >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatCurrency(netMonthlySurplus, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Weighted APR: {healthScore.weightedAvgApr.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* Score Breakdown + Stress Test */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
            Health Score Pillar Breakdown
          </h2>
          <div className="space-y-4">
            {healthScore.pillars.map((p) => (
              <div key={p.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">{p.label}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {p.score}/{p.max} pts · {p.detail}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-emerald-700"
                    style={{ width: `${(p.score / p.max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
            Income Shock Stress Test
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulate how an unexpected income reduction affects your monthly EMI coverage.
          </p>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Simulated Income Drop</span>
              <span className="font-mono font-bold">-{incomeShockPct}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              step={5}
              value={incomeShockPct}
              onChange={(e) => setIncomeShockPct(Number(e.target.value))}
              className="w-full accent-emerald-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-4 pt-2 text-xs font-mono tabular-nums">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500 mb-1 font-sans">Shocked Monthly Income</div>
              <div className="text-base font-bold text-slate-900 dark:text-white">
                {formatCurrency(shockedIncome, currency)}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-slate-500 mb-1 font-sans">Stressed DTI Ratio</div>
              <div
                className={`text-base font-bold ${
                  shockedDti > 45 ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {shockedDti.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Income & Expenses Editor + Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Monthly Income &amp; Expenses
            </h2>
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Saved to profile
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Monthly Net Income ({currency})
            </label>
            <input
              type="number"
              min={0}
              value={income}
              onChange={(e) => setIncome(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Housing &amp; Rent (non-loan)
              </label>
              <input
                type="number"
                min={0}
                value={housing}
                onChange={(e) => setHousing(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Utilities &amp; Internet
              </label>
              <input
                type="number"
                min={0}
                value={utilities}
                onChange={(e) => setUtilities(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Groceries &amp; Food
              </label>
              <input
                type="number"
                min={0}
                value={groceries}
                onChange={(e) => setGroceries(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Transport &amp; Fuel
              </label>
              <input
                type="number"
                min={0}
                value={transport}
                onChange={(e) => setTransport(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Healthcare, Insurance &amp; Discretionary
              </label>
              <input
                type="number"
                min={0}
                value={other}
                onChange={(e) => setOther(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Cash Flow Profile'}
          </button>
        </form>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Risk Mitigation Guidelines
            </h2>
          </div>

          <div className="space-y-3.5">
            {tips.map((tip, idx) => (
              <div key={idx} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white mb-0.5">
                  {tip.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tip.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
