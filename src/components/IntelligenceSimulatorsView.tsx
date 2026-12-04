import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  HeartPulse,
  LifeBuoy,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import {
  calculateEMI,
  computeLifeEventSimulation,
  computeLoanEligibility,
  computeMissedEmiRecoveryPlan,
  computeRepaymentPriorityPlan,
  computeStressTest,
  formatCurrency,
  type LifeEventType,
} from '../utils/finance';
import { FinancialHealthView } from './FinancialHealthView';

type IntelligenceTab = 'stress' | 'priority' | 'life-event' | 'missed-emi' | 'eligibility' | 'health';

export function IntelligenceSimulatorsView() {
  const { loanMetrics, profile, currency } = useAppData();
  const [subTab, setSubTab] = useState<IntelligenceTab>('stress');

  const activeLoans = useMemo(
    () => loanMetrics.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0.5),
    [loanMetrics]
  );

  const income = profile?.monthlyIncome ?? 120000;
  const living = profile?.monthlyLivingExpenses ?? 42000;
  const totalEmi = activeLoans.reduce((s, m) => s + m.monthlyEmi, 0);

  // 1. Loan Stress Test state
  const [emergencyFund, setEmergencyFund] = useState(300000);
  const [incomeDropPct, setIncomeDropPct] = useState(25);
  const [floatingRateHikePct, setFloatingRateHikePct] = useState(1.5);
  const [expenseShock, setExpenseShock] = useState(10000);

  const stressResult = useMemo(
    () =>
      computeStressTest(
        loanMetrics,
        income,
        living,
        emergencyFund,
        incomeDropPct,
        floatingRateHikePct,
        expenseShock
      ),
    [loanMetrics, income, living, emergencyFund, incomeDropPct, floatingRateHikePct, expenseShock]
  );

  // 2. Smart Repayment Priority Engine state
  const [extraPriorityBudget, setExtraPriorityBudget] = useState(10000);
  const [selectedStrategy, setSelectedStrategy] = useState<'avalanche' | 'snowball' | 'risk-weighted'>('avalanche');

  const priorityComparisons = useMemo(
    () => computeRepaymentPriorityPlan(loanMetrics, extraPriorityBudget),
    [loanMetrics, extraPriorityBudget]
  );
  const activeStrategyDetail =
    priorityComparisons.find((p) => p.strategy === selectedStrategy) || priorityComparisons[0] || null;

  // 3. Financial Life Event Simulator state
  const [lifeEvent, setLifeEvent] = useState<LifeEventType>('job-loss');
  const [eventAmount, setEventAmount] = useState(250000);
  const [eventMonths, setEventMonths] = useState(4);
  const [savingsBuffer, setSavingsBuffer] = useState(350000);
  const [newLoanRate, setNewLoanRate] = useState(9.2);
  const [newLoanTenure, setNewLoanTenure] = useState(60);

  const lifeEventResult = useMemo(
    () =>
      computeLifeEventSimulation(
        loanMetrics,
        income,
        living,
        savingsBuffer,
        lifeEvent,
        eventAmount,
        eventMonths,
        newLoanRate,
        newLoanTenure
      ),
    [loanMetrics, income, living, savingsBuffer, lifeEvent, eventAmount, eventMonths, newLoanRate, newLoanTenure]
  );

  // 4. Missed EMI Recovery Planner state
  const [missedLoanId, setMissedLoanId] = useState<string>('first');
  const [missedCount, setMissedCount] = useState(2);
  const [penalMonthlyPct, setPenalMonthlyPct] = useState(2.0);
  const [flatBounceFee, setFlatBounceFee] = useState(590);

  const targetMissedLoan = useMemo(() => {
    if (missedLoanId !== 'first') {
      const found = activeLoans.find((m) => m.loan.id === missedLoanId);
      if (found) return found;
    }
    return activeLoans[0] || null;
  }, [activeLoans, missedLoanId]);

  const recoveryPlan = useMemo(() => {
    const emi = targetMissedLoan ? targetMissedLoan.monthlyEmi : 25000;
    const bal = targetMissedLoan ? targetMissedLoan.remainingBalance : 500000;
    const apr = targetMissedLoan ? targetMissedLoan.loan.interestRate : 10.5;
    return computeMissedEmiRecoveryPlan(emi, bal, apr, missedCount, penalMonthlyPct, flatBounceFee);
  }, [targetMissedLoan, missedCount, penalMonthlyPct, flatBounceFee]);

  // 5. Loan Eligibility Predictor & Floating Rate Hike Alert
  const [eligIncome, setEligIncome] = useState(income);
  const [eligMaxFoir, setEligMaxFoir] = useState(50);
  const [eligRate, setEligRate] = useState(8.75);
  const [eligTenure, setEligTenure] = useState(180);
  const [alertRateHikePct, setAlertRateHikePct] = useState(0.75);

  const eligibilityResult = useMemo(
    () => computeLoanEligibility(eligIncome, totalEmi, eligMaxFoir, eligRate, eligTenure),
    [eligIncome, totalEmi, eligMaxFoir, eligRate, eligTenure]
  );

  const floatingAlerts = useMemo(() => {
    return activeLoans
      .filter((m) => m.loan.rateType === 'Floating')
      .map((m) => {
        const remMo = Math.max(1, m.remainingInstallmentsCount || m.loan.tenureMonths);
        const newRate = m.loan.interestRate + alertRateHikePct;
        const newEmi = calculateEMI(m.remainingBalance, newRate, remMo);
        return {
          loan: m.loan,
          oldEmi: m.monthlyEmi,
          newEmi,
          delta: newEmi - m.monthlyEmi,
          newRate,
        };
      });
  }, [activeLoans, alertRateHikePct]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
            Financial Intelligence &amp; Risk Simulators
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Loan Stress Testing, Smart Repayment Priority Engine, Life Event Simulator, Missed EMI Recovery, and Eligibility Predictor.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto">
        {[
          { id: 'stress', label: 'Loan Stress Testing', Icon: ShieldAlert },
          { id: 'priority', label: 'Repayment Priority Engine', Icon: ArrowDownRight },
          { id: 'life-event', label: 'Life Event Simulator', Icon: Briefcase },
          { id: 'missed-emi', label: 'Missed EMI Recovery', Icon: LifeBuoy },
          { id: 'eligibility', label: 'Eligibility & Rate Alert', Icon: BadgeCheck },
          { id: 'health', label: 'Risk & Cashflow', Icon: Activity },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id as IntelligenceTab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === id
                ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* 1. LOAN STRESS TESTING */}
      {subTab === 'stress' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Stress Scenario Inputs
            </h2>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Income Reduction Shock</span>
                <span className="font-mono font-bold text-red-600">-{incomeDropPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={75}
                step={5}
                value={incomeDropPct}
                onChange={(e) => setIncomeDropPct(Number(e.target.value))}
                className="w-full accent-[#0F2744]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Floating Rate Hike Shock</span>
                <span className="font-mono font-bold text-amber-600">+{floatingRateHikePct.toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.25}
                value={floatingRateHikePct}
                onChange={(e) => setFloatingRateHikePct(Number(e.target.value))}
                className="w-full accent-[#0F2744]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Liquid Emergency Fund
                </label>
                <input
                  type="number"
                  min={0}
                  step={25000}
                  value={emergencyFund}
                  onChange={(e) => setEmergencyFund(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Monthly Expense Spike
                </label>
                <input
                  type="number"
                  min={0}
                  step={2500}
                  value={expenseShock}
                  onChange={(e) => setExpenseShock(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                    Stress Resilience Diagnostic
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tests combined impact of income loss + repo rate surge on monthly EMI solvency.
                  </p>
                </div>
                <span
                  className={`text-xs font-bold font-mono ${
                    stressResult.status === 'Resilient'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : stressResult.status === 'Strained'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {stressResult.status}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono tabular-nums">
                <div>
                  <span className="font-sans text-slate-500 block">Stressed Income</span>
                  <strong className="text-base text-slate-900 dark:text-white">
                    {formatCurrency(stressResult.stressedIncome, currency)}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-slate-500 block">Stressed EMI Total</span>
                  <strong className="text-base text-[#0F2744] dark:text-blue-300">
                    {formatCurrency(stressResult.stressedMonthlyEmi, currency)}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-slate-500 block">Stressed DTI</span>
                  <strong
                    className={`text-base ${
                      stressResult.stressedDtiPct > 45 ? 'text-red-600' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {stressResult.stressedDtiPct.toFixed(1)}%
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-slate-500 block">Cash Runway</span>
                  <strong className="text-base text-slate-900 dark:text-white">
                    {stressResult.emergencyRunwayMonths === null
                      ? 'Surplus (+)'
                      : `${stressResult.emergencyRunwayMonths.toFixed(1)} mo`}
                  </strong>
                </div>
              </div>

              {stressResult.impactedLoans.length > 0 && (
                <div className="overflow-x-auto pt-2">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3">Loan</th>
                        <th className="py-2 px-3">Rate Type</th>
                        <th className="py-2 px-3 text-right">Current EMI</th>
                        <th className="py-2 px-3 text-right">Stressed EMI</th>
                        <th className="py-2 pl-3 text-right">Monthly Jump</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                      {stressResult.impactedLoans.map((l) => (
                        <tr key={l.loanName}>
                          <td className="py-2 pr-3 font-sans font-semibold text-slate-900 dark:text-white">
                            {l.loanName}
                          </td>
                          <td className="py-2 px-3 font-sans text-slate-500">{l.rateType}</td>
                          <td className="py-2 px-3 text-right">{formatCurrency(l.baseEmi, currency)}</td>
                          <td className="py-2 px-3 text-right font-bold">{formatCurrency(l.stressedEmi, currency)}</td>
                          <td className={`py-2 pl-3 text-right font-bold ${l.delta > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                            {l.delta > 0 ? `+${formatCurrency(l.delta, currency)}` : 'Locked'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. SMART REPAYMENT PRIORITY ENGINE */}
      {subTab === 'priority' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                  Smart Repayment Priority Engine
                </h2>
                <p className="text-xs text-slate-500">
                  Compares Avalanche, Snowball, and Risk-Weighted payoff orders with rollover extra budget.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Extra Monthly Budget:</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={extraPriorityBudget}
                  onChange={(e) => setExtraPriorityBudget(Math.max(0, Number(e.target.value) || 0))}
                  className="w-32 px-3 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            {priorityComparisons.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                Add active loans to generate multi-strategy repayment rankings.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {priorityComparisons.map((strat) => {
                    const selected = activeStrategyDetail?.strategy === strat.strategy;
                    return (
                      <button
                        key={strat.strategy}
                        type="button"
                        onClick={() => setSelectedStrategy(strat.strategy)}
                        className={`text-left p-4 rounded-xl border transition-colors ${
                          selected
                            ? 'border-[#0F2744] bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#0F2744] dark:text-blue-200 mb-2">
                          {strat.label}
                        </div>
                        <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          Save {formatCurrency(strat.interestSavedVsBaseline, currency)}
                        </div>
                        <div className="text-xs font-mono text-slate-600 dark:text-slate-300 mt-1">
                          {strat.monthsToDebtFree} mo total · {strat.monthsSavedVsBaseline} mo saved
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeStrategyDetail && (
                  <div className="overflow-x-auto pt-2">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2.5 pr-3">Payoff Order</th>
                          <th className="py-2.5 px-3">Loan &amp; Bank</th>
                          <th className="py-2.5 px-3 text-right">APR</th>
                          <th className="py-2.5 px-3 text-right">Remaining</th>
                          <th className="py-2.5 px-3 text-right">Recommended Top-Up</th>
                          <th className="py-2.5 pl-3">Priority Rationale</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                        {activeStrategyDetail.rankedLoans.map((r) => (
                          <tr key={r.loanId}>
                            <td className="py-3 pr-3 font-sans font-bold text-[#0F2744] dark:text-blue-300">
                              Rank #{r.rank}
                            </td>
                            <td className="py-3 px-3 font-sans">
                              <div className="font-semibold text-slate-900 dark:text-white">{r.loanName}</div>
                              <div className="text-slate-500">{r.lenderName} ({r.bankCategory})</div>
                            </td>
                            <td className="py-3 px-3 text-right font-semibold">{r.interestRate.toFixed(2)}%</td>
                            <td className="py-3 px-3 text-right">{formatCurrency(r.remainingBalance, currency)}</td>
                            <td className="py-3 px-3 text-right font-bold text-emerald-700 dark:text-emerald-400">
                              {r.recommendedExtra > 0 ? `+${formatCurrency(r.recommendedExtra, currency)}/mo` : 'Min EMI'}
                            </td>
                            <td className="py-3 pl-3 font-sans text-slate-600 dark:text-slate-300">{r.rationale}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. FINANCIAL LIFE EVENT SIMULATOR */}
      {subTab === 'life-event' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Select Financial Life Event
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Event Scenario
              </label>
              <select
                value={lifeEvent}
                onChange={(e) => setLifeEvent(e.target.value as LifeEventType)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="job-loss">Temporary Job Loss / Income Pause</option>
                <option value="medical-emergency">Unexpected Medical / Family Expense</option>
                <option value="annual-bonus">Annual Bonus / Windfall Prepayment</option>
                <option value="salary-hike">Salary Increment / Promotion</option>
                <option value="new-loan">Taking a New Additional Loan</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Liquid Savings Reserve
                </label>
                <input
                  type="number"
                  min={0}
                  step={25000}
                  value={savingsBuffer}
                  onChange={(e) => setSavingsBuffer(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              {lifeEvent === 'job-loss' ? (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Income Pause (Months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={eventMonths}
                    onChange={(e) => setEventMonths(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {lifeEvent === 'salary-hike'
                      ? 'Monthly Raise Amount'
                      : lifeEvent === 'new-loan'
                      ? 'New Loan Principal'
                      : 'Event Cash Amount'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={eventAmount}
                    onChange={(e) => setEventAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              )}
            </div>

            {lifeEvent === 'new-loan' && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">New Loan Rate (%)</label>
                  <input
                    type="number"
                    step="0.25"
                    value={newLoanRate}
                    onChange={(e) => setNewLoanRate(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Tenure (Months)</label>
                  <input
                    type="number"
                    min={6}
                    value={newLoanTenure}
                    onChange={(e) => setNewLoanTenure(Math.max(1, Number(e.target.value) || 12))}
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <HeartPulse className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
              <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                Projected Financial Impact
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono tabular-nums">
              <div>
                <span className="font-sans text-slate-500 block">Baseline Surplus</span>
                <strong className="text-base text-slate-900 dark:text-white">
                  {formatCurrency(lifeEventResult.baselineSurplus, currency)}
                </strong>
              </div>
              <div>
                <span className="font-sans text-slate-500 block">Post-Event Surplus</span>
                <strong className={`text-base ${lifeEventResult.postEventSurplus < 0 ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {formatCurrency(lifeEventResult.postEventSurplus, currency)}
                </strong>
              </div>
              <div>
                <span className="font-sans text-slate-500 block">Post-Event DTI</span>
                <strong className="text-base text-[#0F2744] dark:text-blue-300">
                  {lifeEventResult.postEventDtiPct.toFixed(1)}%
                </strong>
              </div>
              <div>
                <span className="font-sans text-slate-500 block">Interest Impact</span>
                <strong className={`text-base ${lifeEventResult.interestImpact > 0 ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {lifeEventResult.interestImpact > 0 ? '+' : ''}
                  {formatCurrency(lifeEventResult.interestImpact, currency)}
                </strong>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
              {lifeEventResult.summary}
            </div>
          </div>
        </div>
      )}

      {/* 4. MISSED EMI RECOVERY PLANNER */}
      {subTab === 'missed-emi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Arrears &amp; Penalty Parameters
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Affected Loan Account
              </label>
              <select
                value={missedLoanId}
                onChange={(e) => setMissedLoanId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {activeLoans.length === 0 ? (
                  <option value="first">Sample Loan (25,000 EMI)</option>
                ) : (
                  activeLoans.map((m) => (
                    <option key={m.loan.id} value={m.loan.id}>
                      {m.loan.name} ({formatCurrency(m.monthlyEmi, currency)}/mo)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Missed EMIs</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={missedCount}
                  onChange={(e) => setMissedCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Penal % / mo</label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={penalMonthlyPct}
                  onChange={(e) => setPenalMonthlyPct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Bounce Fee</label>
                <input
                  type="number"
                  min={0}
                  value={flatBounceFee}
                  onChange={(e) => setFlatBounceFee(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Catch-Up &amp; Restructuring Options
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-mono tabular-nums">
              <div className="p-3.5 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900">
                <span className="font-sans text-red-700 dark:text-red-300 block mb-1">Total Arrears Due Now</span>
                <strong className="text-lg text-red-700 dark:text-red-300">
                  {formatCurrency(recoveryPlan.totalArrearsDue, currency)}
                </strong>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                  Incl. {formatCurrency(recoveryPlan.estimatedLatePenalty, currency)} penalties
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="font-sans text-slate-500 block mb-1">3-Month Catch-Up Top-Up</span>
                <strong className="text-lg text-[#0F2744] dark:text-blue-300">
                  +{formatCurrency(recoveryPlan.catchUp3MonthAddition, currency)}/mo
                </strong>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="font-sans text-slate-500 block mb-1">6-Month Catch-Up Top-Up</span>
                <strong className="text-lg text-[#0F2744] dark:text-blue-300">
                  +{formatCurrency(recoveryPlan.catchUp6MonthAddition, currency)}/mo
                </strong>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-xs font-bold text-[#0F2744] dark:text-white">
                Step-by-Step Recovery Protocol
              </div>
              {recoveryPlan.steps.map((step, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <CheckCircle2 className="w-4 h-4 text-[#0F2744] dark:text-blue-300 shrink-0 mt-0.5" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. LOAN ELIGIBILITY PREDICTOR & FLOATING RATE ALERT */}
      {subTab === 'eligibility' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Loan Eligibility Predictor (FOIR Based)
            </h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Net Monthly Income</label>
                <input
                  type="number"
                  min={0}
                  value={eligIncome}
                  onChange={(e) => setEligIncome(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Bank Max FOIR (%)</label>
                <input
                  type="number"
                  min={25}
                  max={70}
                  value={eligMaxFoir}
                  onChange={(e) => setEligMaxFoir(Number(e.target.value) || 50)}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Proposed Rate (%)</label>
                <input
                  type="number"
                  step="0.25"
                  value={eligRate}
                  onChange={(e) => setEligRate(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Tenure (Months)</label>
                <input
                  type="number"
                  min={6}
                  max={360}
                  value={eligTenure}
                  onChange={(e) => setEligTenure(Math.max(1, Number(e.target.value) || 12))}
                  className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-300">Eligibility Tier</span>
                <strong className="text-[#0F2744] dark:text-blue-300">{eligibilityResult.tier}</strong>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-300">Available EMI Headroom</span>
                <strong>{formatCurrency(eligibilityResult.availableEmiHeadroom, currency)}/mo</strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-blue-200 dark:border-blue-800">
                <span className="font-sans font-bold text-slate-900 dark:text-white">Max Eligible Principal</span>
                <strong className="text-base text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(eligibilityResult.maxEligibleLoanAmount, currency)}
                </strong>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
                <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                  Interest Rate Change Alert Analyzer
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>Repo Shift:</span>
                <input
                  type="number"
                  step="0.25"
                  value={alertRateHikePct}
                  onChange={(e) => setAlertRateHikePct(Number(e.target.value) || 0)}
                  className="w-20 px-2 py-1 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded"
                />
                <span>%</span>
              </div>
            </div>

            {floatingAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No active Floating-rate loans in your portfolio. Fixed-rate loans remain shielded from benchmark changes.
              </p>
            ) : (
              <div className="space-y-3">
                {floatingAlerts.map((item) => (
                  <div
                    key={item.loan.id}
                    className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{item.loan.name}</div>
                      <div className="text-slate-500 font-mono">
                        {item.loan.lenderName} · {item.loan.interestRate.toFixed(2)}% → {item.newRate.toFixed(2)}%
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {formatCurrency(item.newEmi, currency)}/mo
                      </div>
                      <div className={item.delta >= 0 ? 'text-red-600' : 'text-emerald-700'}>
                        {item.delta >= 0 ? '+' : ''}
                        {formatCurrency(item.delta, currency)}/mo
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. EMBEDDED FINANCIAL RISK & HEALTH */}
      {subTab === 'health' && <FinancialHealthView />}
    </div>
  );
}
