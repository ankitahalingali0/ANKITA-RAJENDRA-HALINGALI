import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Info, Save } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { formatCurrency } from '../utils/finance';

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

  const dtiRatio = numIncome > 0 ? (monthlyDebtEmis / numIncome) * 100 : 0;
  const totalOutflow = monthlyDebtEmis + totalLivingExpenses;
  const netMonthlySurplus = numIncome - totalOutflow;
  const savingsRate = numIncome > 0 ? (Math.max(0, netMonthlySurplus) / numIncome) * 100 : 0;

  const dtiStatus = useMemo(() => {
    if (numIncome <= 0) {
      return {
        label: 'Income Needed',
        tone: 'text-slate-600 dark:text-slate-300',
        desc: 'Enter your monthly net income to compute your Debt-to-Income ratio.',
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
      body: 'Lenders evaluate your total monthly EMI burden relative to gross or net monthly income. Keeping DTI below 35% preserves cash-flow resilience during emergencies.',
    },
    {
      title: 'Maintain a 3–6 Month EMI Emergency Buffer',
      body: 'Before making aggressive lump-sum prepayments, keep at least 3 months of essential living costs and loan EMIs in a liquid account so you never miss a due date.',
    },
    {
      title: 'Target High-Interest Unsecured Debt First',
      body: 'Personal loans and credit lines typically cost 11%–18% APR, whereas home loans sit lower. Directing surplus cash toward the highest-APR loan yields the highest guaranteed return.',
    },
    {
      title: 'Review Floating Rate Spreads Annually',
      body: 'If your floating loan rate sits more than 0.50% above prevailing market offers, request a rate conversion or explore a balance transfer after factoring in processing fees.',
    },
  ];

  const StatusIcon = dtiStatus.Icon;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Financial Health Tracker
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Monitor your monthly income, living expenses, debt-to-income ratio, and total debt obligations.
        </p>
      </div>

      {/* Top Health Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Total Debt Obligations</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(totalDebtObligations, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {formatCurrency(monthlyDebtEmis, currency)} / month EMIs
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Living Expenses</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(totalLivingExpenses, currency)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Excludes loan EMIs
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
            Savings capacity: {savingsRate.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Income & Expenses Editor + Cashflow Visualization */}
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

        {/* Cash Flow Distribution & Educational Tips */}
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Income Allocation &amp; Health Indicator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              {dtiStatus.desc}
            </p>

            {numIncome > 0 && (
              <div className="space-y-3">
                <div className="w-full h-4 bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden flex">
                  <div
                    className="bg-amber-500 h-full"
                    style={{ width: `${Math.min(100, (monthlyDebtEmis / numIncome) * 100)}%` }}
                    title="Loan EMIs"
                  />
                  <div
                    className="bg-slate-500 h-full"
                    style={{ width: `${Math.min(100, (totalLivingExpenses / numIncome) * 100)}%` }}
                    title="Living Expenses"
                  />
                  <div
                    className="bg-emerald-700 h-full"
                    style={{ width: `${Math.max(0, (netMonthlySurplus / numIncome) * 100)}%` }}
                    title="Surplus"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <span className="inline-block w-2 h-2 bg-amber-500 mr-1.5" />
                    EMIs: {((monthlyDebtEmis / numIncome) * 100).toFixed(1)}%
                  </div>
                  <div>
                    <span className="inline-block w-2 h-2 bg-slate-500 mr-1.5" />
                    Living: {((totalLivingExpenses / numIncome) * 100).toFixed(1)}%
                  </div>
                  <div>
                    <span className="inline-block w-2 h-2 bg-emerald-700 mr-1.5" />
                    Surplus: {Math.max(0, (netMonthlySurplus / numIncome) * 100).toFixed(1)}%
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Financial Literacy &amp; Debt Guidelines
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
    </div>
  );
}
