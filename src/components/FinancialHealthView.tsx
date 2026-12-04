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
        Icon: Info,
      };
    }
    if (dtiRatio < 30) {
      return {
        label: 'Healthy (< 30%)',
        tone: 'text-emerald-700 dark:text-emerald-400',
        Icon: CheckCircle2,
      };
    }
    if (dtiRatio <= 45) {
      return {
        label: 'Moderate (30%–45%)',
        tone: 'text-amber-600 dark:text-amber-400',
        Icon: Info,
      };
    }
    return {
      label: 'High Strain (> 45%)',
      tone: 'text-red-600 dark:text-red-400',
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
      body: 'Lenders evaluate total monthly EMIs against net monthly income. Keeping DTI under 35% preserves credit eligibility and cash-flow safety.',
    },
    {
      title: 'Maintain a 3–6 Month EMI Emergency Buffer',
      body: 'Keep 3 to 6 months of living expenses and loan EMIs in liquid reserves before committing excess funds to lump-sum prepayments.',
    },
    {
      title: 'Target High-Interest Loans Across Bank Types',
      body: 'Unsecured personal or cooperative business loans generally carry higher APR than secured home loans. Prioritize them first.',
    },
  ];

  const StatusIcon = dtiStatus.Icon;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Financial Health Score</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F2744] dark:text-blue-300">
            {healthScore.totalScore} / 100
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <ShieldAlert className="w-3.5 h-3.5 text-[#0F2744] dark:text-blue-300" />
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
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
                    className="h-full bg-[#0F2744] dark:bg-blue-500"
                    style={{ width: `${(p.score / p.max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
            Quick Income Sensitivity Check
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulate how an income change immediately impacts your DTI ratio.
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
              className="w-full accent-[#0F2744]"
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Cash Flow Profile'}
          </button>
        </form>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
            <BookOpen className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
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
