import React, { useMemo, useState } from 'react';
import { ArrowDownRight, Download, Plus, Trash2 } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { LoanType, RateType } from '../types';
import {
  buildAmortizationSchedule,
  calculateEMI,
  formatCurrency,
  getTodayIso,
  simulateFixedVsFloating,
  simulatePrepayment,
} from '../utils/finance';
import { exportAmortizationCsv } from '../utils/exports';

type CalcTab = 'emi' | 'prepayment' | 'rates' | 'multiloan';

export function CalculatorsView() {
  const { loanMetrics, offers, currency, addLoanOffer, deleteLoanOffer } = useAppData();
  const [subTab, setSubTab] = useState<CalcTab>('emi');

  // C. Smart EMI Calculator state
  const [principal, setPrincipal] = useState(2500000);
  const [rate, setRate] = useState(8.75);
  const [tenureMonths, setTenureMonths] = useState(180);
  const [compareRateA, setCompareRateA] = useState(8.25);
  const [compareRateB, setCompareRateB] = useState(9.5);
  const [loanBPrincipal, setLoanBPrincipal] = useState(2500000);
  const [loanBRate, setLoanBRate] = useState(9.4);
  const [loanBTenure, setLoanBTenure] = useState(120);

  // H. Prepayment Planner state
  const [prepLoanId, setPrepLoanId] = useState<string>('custom');
  const [extraMonthly, setExtraMonthly] = useState(5000);
  const [annualLumpSum, setAnnualLumpSum] = useState(50000);
  const [oneTimeLumpSum, setOneTimeLumpSum] = useState(100000);

  // I. Offer Comparison + Fixed vs Floating state
  const [offerLender, setOfferLender] = useState('');
  const [offerLoanType, setOfferLoanType] = useState<LoanType>('Home');
  const [offerAmount, setOfferAmount] = useState('2500000');
  const [offerRate, setOfferRate] = useState('8.5');
  const [offerRateType, setOfferRateType] = useState<RateType>('Floating');
  const [offerTenure, setOfferTenure] = useState('180');
  const [offerFee, setOfferFee] = useState('10000');
  const [offerNotes, setOfferNotes] = useState('');

  const [fixedCompRate, setFixedCompRate] = useState(9.0);
  const [floatingStartRate, setFloatingStartRate] = useState(8.35);
  const [floatingShiftPct, setFloatingShiftPct] = useState(0.75);
  const [shiftAfterMonths, setShiftAfterMonths] = useState(24);

  // L. Multi-Loan Comparison priority mode
  const [priorityMode, setPriorityMode] = useState<'avalanche' | 'snowball'>('avalanche');

  // Smart EMI computations
  const emiValue = useMemo(() => calculateEMI(principal, rate, tenureMonths), [principal, rate, tenureMonths]);
  const schedule = useMemo(
    () => buildAmortizationSchedule(principal, rate, tenureMonths, getTodayIso(), 5),
    [principal, rate, tenureMonths]
  );
  const totalInterest = schedule.length > 0 ? schedule[schedule.length - 1].cumulativeInterest : 0;
  const totalRepayment = principal + totalInterest;

  const emiRateA = calculateEMI(principal, compareRateA, tenureMonths);
  const emiRateB = calculateEMI(principal, compareRateB, tenureMonths);
  const emiLoanB = calculateEMI(loanBPrincipal, loanBRate, loanBTenure);
  const totalRepayLoanB = emiLoanB * loanBTenure;

  // Prepayment computation
  const selectedPrepLoan = useMemo(
    () => loanMetrics.find((m) => m.loan.id === prepLoanId) || null,
    [loanMetrics, prepLoanId]
  );

  const prepaymentSim = useMemo(() => {
    const p = selectedPrepLoan ? selectedPrepLoan.remainingBalance : principal;
    const r = selectedPrepLoan ? selectedPrepLoan.loan.interestRate : rate;
    const t = selectedPrepLoan ? Math.max(1, selectedPrepLoan.remainingInstallmentsCount) : tenureMonths;
    const dueDay = selectedPrepLoan ? selectedPrepLoan.loan.emiDueDay : 5;
    return simulatePrepayment(p, r, t, getTodayIso(), dueDay, extraMonthly, annualLumpSum, oneTimeLumpSum);
  }, [selectedPrepLoan, principal, rate, tenureMonths, extraMonthly, annualLumpSum, oneTimeLumpSum]);

  // Fixed vs Floating computation
  const fixedVsFloating = useMemo(
    () =>
      simulateFixedVsFloating(
        principal,
        tenureMonths,
        fixedCompRate,
        floatingStartRate,
        floatingShiftPct,
        shiftAfterMonths
      ),
    [principal, tenureMonths, fixedCompRate, floatingStartRate, floatingShiftPct, shiftAfterMonths]
  );

  // Multi-loan comparison
  const activeLoans = useMemo(
    () => loanMetrics.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0),
    [loanMetrics]
  );

  const sortedPriorityLoans = useMemo(() => {
    const copy = [...activeLoans];
    if (priorityMode === 'avalanche') {
      return copy.sort((a, b) => b.loan.interestRate - a.loan.interestRate);
    }
    return copy.sort((a, b) => a.remainingBalance - b.remainingBalance);
  }, [activeLoans, priorityMode]);

  const highestRateLoan = useMemo(() => {
    if (activeLoans.length === 0) return null;
    return [...activeLoans].sort((a, b) => b.loan.interestRate - a.loan.interestRate)[0];
  }, [activeLoans]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Calculators &amp; Strategy Planners
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            EMI schedules, prepayment savings, lender offer comparisons, and multi-loan payoff priority.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {[
            { id: 'emi', label: 'Smart EMI & Schedule' },
            { id: 'prepayment', label: 'Prepayment Planner' },
            { id: 'rates', label: 'Rates & Offers' },
            { id: 'multiloan', label: 'Multi-Loan Compare' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as CalcTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* C. SMART EMI CALCULATOR */}
      {subTab === 'emi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Inputs */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Loan Parameters
              </h2>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Loan Principal</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatCurrency(principal, currency)}
                  </span>
                </div>
                <input
                  type="range"
                  min={50000}
                  max={20000000}
                  step={50000}
                  value={principal}
                  onChange={(e) => setPrincipal(Number(e.target.value))}
                  className="w-full accent-emerald-800"
                />
                <input
                  type="number"
                  min={1000}
                  value={principal}
                  onChange={(e) => setPrincipal(Math.max(1000, Number(e.target.value) || 0))}
                  className="mt-2 w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Interest Rate (% p.a.)</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{rate.toFixed(2)}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={24}
                  step={0.05}
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                  className="w-full accent-emerald-800"
                />
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.05}
                  value={rate}
                  onChange={(e) => setRate(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-2 w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Loan Tenure</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {tenureMonths} mo ({(tenureMonths / 12).toFixed(1)} yrs)
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={360}
                  step={6}
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(Number(e.target.value))}
                  className="w-full accent-emerald-800"
                />
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(Math.min(600, Math.max(1, Number(e.target.value) || 1)))}
                  className="mt-2 w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            {/* Results & Rate Comparison */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Monthly EMI</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-400 mt-1">
                      {formatCurrency(emiValue, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Total Interest</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                      {formatCurrency(totalInterest, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Total Repayment</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                      {formatCurrency(totalRepayment, currency)}
                    </div>
                  </div>
                </div>

                {/* Ratio Bar */}
                <div className="pt-5">
                  <div className="flex justify-between text-xs mb-2 font-mono tabular-nums">
                    <span>Principal ({((principal / Math.max(1, totalRepayment)) * 100).toFixed(1)}%)</span>
                    <span>Interest ({((totalInterest / Math.max(1, totalRepayment)) * 100).toFixed(1)}%)</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden flex">
                    <div
                      className="bg-emerald-700 h-full"
                      style={{ width: `${(principal / Math.max(1, totalRepayment)) * 100}%` }}
                    />
                    <div
                      className="bg-amber-500 h-full"
                      style={{ width: `${(totalInterest / Math.max(1, totalRepayment)) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Rate Comparison & Loan-vs-Loan Comparison */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Interest Rate &amp; Loan Offer Quick Comparison
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Lower Rate (%)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={compareRateA}
                      onChange={(e) => setCompareRateA(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded mb-2"
                    />
                    <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      EMI: {formatCurrency(emiRateA, currency)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <div className="text-slate-500 dark:text-slate-400 mb-1">Selected Base ({rate}%)</div>
                    <div className="text-sm font-mono font-bold text-slate-900 dark:text-white mt-3">
                      EMI: {formatCurrency(emiValue, currency)}
                    </div>
                    <div className="text-slate-500 font-mono mt-1">
                      Int: {formatCurrency(totalInterest, currency)}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Higher Rate (%)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={compareRateB}
                      onChange={(e) => setCompareRateB(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded mb-2"
                    />
                    <div className="font-mono font-bold text-red-600 dark:text-red-400">
                      EMI: {formatCurrency(emiRateB, currency)}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Compare With Alternative Loan Terms (Loan B)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
                    <div>
                      <label className="block text-slate-500 mb-1">Loan B Principal</label>
                      <input
                        type="number"
                        value={loanBPrincipal}
                        onChange={(e) => setLoanBPrincipal(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Rate (%)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={loanBRate}
                        onChange={(e) => setLoanBRate(Number(e.target.value) || 0)}
                        className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">Tenure (mo)</label>
                      <input
                        type="number"
                        value={loanBTenure}
                        onChange={(e) => setLoanBTenure(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-2.5 py-1.5 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-slate-500">EMI: <strong className="text-slate-900 dark:text-white">{formatCurrency(emiLoanB, currency)}</strong></div>
                      <div className="text-slate-500">Total: <strong className="text-slate-900 dark:text-white">{formatCurrency(totalRepayLoanB, currency)}</strong></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Amortization Schedule */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Full Amortization Schedule
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Month-by-month breakdown of principal, interest, and reducing balance ({schedule.length} installments)
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportAmortizationCsv('calculator-schedule', schedule, currency)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Export Schedule CSV
              </button>
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-white dark:bg-slate-900">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3 text-right">Opening</th>
                    <th className="py-2 px-3 text-right">EMI</th>
                    <th className="py-2 px-3 text-right">Principal</th>
                    <th className="py-2 px-3 text-right">Interest</th>
                    <th className="py-2 pl-3 text-right">Closing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
                  {schedule.map((row) => (
                    <tr key={row.installmentNumber} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-2 pr-3">{row.installmentNumber}</td>
                      <td className="py-2 px-3">{row.dueDate}</td>
                      <td className="py-2 px-3 text-right">{formatCurrency(row.openingBalance, currency)}</td>
                      <td className="py-2 px-3 text-right font-semibold">{formatCurrency(row.emi, currency)}</td>
                      <td className="py-2 px-3 text-right text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.principalPaid, currency)}
                      </td>
                      <td className="py-2 px-3 text-right text-amber-600 dark:text-amber-400">
                        {formatCurrency(row.interestPaid, currency)}
                      </td>
                      <td className="py-2 pl-3 text-right">{formatCurrency(row.closingBalance, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* H. PREPAYMENT PLANNER */}
      {subTab === 'prepayment' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Extra Repayment Inputs
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Loan
              </label>
              <select
                value={prepLoanId}
                onChange={(e) => setPrepLoanId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="custom">Custom Calculator Loan ({formatCurrency(principal, currency)} @ {rate}%)</option>
                {activeLoans.map((m) => (
                  <option key={m.loan.id} value={m.loan.id}>
                    {m.loan.name} ({formatCurrency(m.remainingBalance, currency)} rem · {m.loan.interestRate}%)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Extra Monthly Principal Payment
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={extraMonthly}
                onChange={(e) => setExtraMonthly(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Annual Lump Sum (Every 12th Month)
              </label>
              <input
                type="number"
                min={0}
                step={5000}
                value={annualLumpSum}
                onChange={(e) => setAnnualLumpSum(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Immediate One-Time Lump Sum
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                value={oneTimeLumpSum}
                onChange={(e) => setOneTimeLumpSum(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Potential Interest Saved</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                  {formatCurrency(prepaymentSim.interestSaved, currency)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Months Saved</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                  {prepaymentSim.monthsSaved} mo
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Early Debt-Free Date</div>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                  {prepaymentSim.earlyPayoffDate}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Normal Repayment vs. Early Repayment
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">Normal Schedule</div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>Remaining Tenure</span>
                    <span className="font-bold">{prepaymentSim.normalMonths} months</span>
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>Total Interest</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      {formatCurrency(prepaymentSim.normalTotalInterest, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>Payoff Date</span>
                    <span>{prepaymentSim.normalPayoffDate}</span>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-300">With Extra Prepayments</div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>New Tenure</span>
                    <span className="font-bold">{prepaymentSim.earlyMonths} months</span>
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>Total Interest</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(prepaymentSim.earlyTotalInterest, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between font-mono tabular-nums">
                    <span>New Payoff Date</span>
                    <span>{prepaymentSim.earlyPayoffDate}</span>
                  </div>
                </div>
              </div>

              {/* Interest Comparison Visual Bars */}
              <div className="space-y-2 pt-2">
                <div className="text-xs text-slate-500">Interest Cost Comparison</div>
                <div className="space-y-2 font-mono text-xs">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Normal Interest</span>
                      <span>{formatCurrency(prepaymentSim.normalTotalInterest, currency)}</span>
                    </div>
                    <div className="w-full h-3 bg-amber-500 rounded-xs" />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Early Repayment Interest</span>
                      <span>{formatCurrency(prepaymentSim.earlyTotalInterest, currency)}</span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-emerald-700"
                        style={{
                          width: `${
                            prepaymentSim.normalTotalInterest > 0
                              ? (prepaymentSim.earlyTotalInterest / prepaymentSim.normalTotalInterest) * 100
                              : 100
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* I. INTEREST RATE & OFFER COMPARISON */}
      {subTab === 'rates' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Add Lender Offer Form */}
            <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                Save Lender Offer to Compare
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!offerLender.trim()) return;
                  await addLoanOffer({
                    lenderName: offerLender.trim(),
                    loanType: offerLoanType,
                    amount: Number(offerAmount) || 100000,
                    interestRate: Number(offerRate) || 0,
                    rateType: offerRateType,
                    tenureMonths: Math.max(1, Number(offerTenure) || 12),
                    processingFee: Math.max(0, Number(offerFee) || 0),
                    notes: offerNotes.trim(),
                  });
                  setOfferLender('');
                  setOfferNotes('');
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Lender Name</label>
                  <input
                    type="text"
                    required
                    value={offerLender}
                    onChange={(e) => setOfferLender(e.target.value)}
                    placeholder="e.g., SBI / Axis / Chase"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Type</label>
                    <select
                      value={offerLoanType}
                      onChange={(e) => setOfferLoanType(e.target.value as LoanType)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      {(['Home', 'Personal', 'Vehicle', 'Education', 'Gold', 'Other'] as LoanType[]).map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Rate Type</label>
                    <select
                      value={offerRateType}
                      onChange={(e) => setOfferRateType(e.target.value as RateType)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Fixed">Fixed</option>
                      <option value="Floating">Floating</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Loan Amount</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Rate (%)</label>
                    <input
                      type="number"
                      required
                      step="0.01"
                      value={offerRate}
                      onChange={(e) => setOfferRate(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Tenure (mo)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={offerTenure}
                      onChange={(e) => setOfferTenure(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Processing Fee</label>
                    <input
                      type="number"
                      min={0}
                      value={offerFee}
                      onChange={(e) => setOfferFee(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  Save Offer
                </button>
              </form>
            </div>

            {/* Saved Offers Comparison Matrix */}
            <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                Saved Loan Offers Comparison
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Compare total interest, monthly EMI, and processing fee impact across lender quotes.
              </p>

              {offers.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No loan offers saved yet. Enter quotes on the left to compare total cost differences.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                        <th className="py-2 pr-3">Lender</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                        <th className="py-2 px-3 text-right">APR</th>
                        <th className="py-2 px-3 text-right">EMI</th>
                        <th className="py-2 px-3 text-right">Total Interest</th>
                        <th className="py-2 px-3 text-right">Total Cost (+Fee)</th>
                        <th className="py-2 pl-3 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
                      {offers
                        .map((o) => {
                          const emi = calculateEMI(o.amount, o.interestRate, o.tenureMonths);
                          const totalInt = emi * o.tenureMonths - o.amount;
                          const totalCost = emi * o.tenureMonths + o.processingFee;
                          return { o, emi, totalInt, totalCost };
                        })
                        .sort((a, b) => a.totalCost - b.totalCost)
                        .map(({ o, emi, totalInt, totalCost }, idx) => (
                          <tr key={o.id}>
                            <td className="py-3 pr-3 font-sans">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {o.lenderName} {idx === 0 && <span className="text-emerald-700 dark:text-emerald-400">· Lowest Cost</span>}
                              </div>
                              <div className="text-slate-500">{o.loanType} · {o.rateType} · {o.tenureMonths} mo</div>
                            </td>
                            <td className="py-3 px-3 text-right">{formatCurrency(o.amount, currency)}</td>
                            <td className="py-3 px-3 text-right">{o.interestRate.toFixed(2)}%</td>
                            <td className="py-3 px-3 text-right font-semibold">{formatCurrency(emi, currency)}</td>
                            <td className="py-3 px-3 text-right text-amber-600 dark:text-amber-400">
                              {formatCurrency(totalInt, currency)}
                            </td>
                            <td className="py-3 px-3 text-right font-bold">{formatCurrency(totalCost, currency)}</td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => deleteLoanOffer(o.id)}
                                aria-label="Delete offer"
                                className="p-1 text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Fixed vs Floating Interest Scenario Simulator */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Fixed vs. Floating Rate Scenario Simulator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              Stress-test how a floating benchmark rate hike or cut impacts your total interest vs. a fixed-rate lock ({formatCurrency(principal, currency)} over {tenureMonths} months).
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Fixed Rate (%)</label>
                <input
                  type="number"
                  step="0.05"
                  value={fixedCompRate}
                  onChange={(e) => setFixedCompRate(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Floating Start Rate (%)</label>
                <input
                  type="number"
                  step="0.05"
                  value={floatingStartRate}
                  onChange={(e) => setFloatingStartRate(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Rate Shift After (mo)</label>
                <input
                  type="number"
                  min={1}
                  max={tenureMonths}
                  value={shiftAfterMonths}
                  onChange={(e) => setShiftAfterMonths(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Rate Shift (+/- %)</label>
                <input
                  type="number"
                  step="0.25"
                  value={floatingShiftPct}
                  onChange={(e) => setFloatingShiftPct(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 mb-1">Fixed Scenario</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  EMI: {formatCurrency(fixedVsFloating.fixedEmi, currency)}
                </div>
                <div className="font-mono text-slate-600 dark:text-slate-300 mt-1">
                  Total Interest: {formatCurrency(fixedVsFloating.fixedTotalInterest, currency)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 mb-1">Floating Scenario (Shifts to {(floatingStartRate + floatingShiftPct).toFixed(2)}%)</div>
                <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(fixedVsFloating.floatingInitialEmi, currency)} → {formatCurrency(fixedVsFloating.floatingAdjustedEmi, currency)}
                </div>
                <div className="font-mono text-slate-600 dark:text-slate-300 mt-1">
                  Total Interest: {formatCurrency(fixedVsFloating.floatingTotalInterest, currency)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-slate-500 mb-1">Net Interest Difference</div>
                <div
                  className={`text-base font-bold font-mono tabular-nums ${
                    fixedVsFloating.interestDifference > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {fixedVsFloating.interestDifference > 0 ? '+' : ''}
                  {formatCurrency(fixedVsFloating.interestDifference, currency)}
                </div>
                <div className="text-slate-500 mt-1">
                  {fixedVsFloating.interestDifference > 0
                    ? 'Fixed rate saves more under this hike'
                    : 'Floating rate saves more under this scenario'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* L. MULTI-LOAN COMPARISON */}
      {subTab === 'multiloan' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Multi-Loan Comparison &amp; Repayment Priority
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {highestRateLoan
                  ? `Highest interest burden: ${highestRateLoan.loan.name} at ${highestRateLoan.loan.interestRate.toFixed(2)}% APR`
                  : 'Add active loans to rank repayment order.'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setPriorityMode('avalanche')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  priorityMode === 'avalanche'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Avalanche (Highest APR First)
              </button>
              <button
                type="button"
                onClick={() => setPriorityMode('snowball')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  priorityMode === 'snowball'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Snowball (Smallest Balance First)
              </button>
            </div>
          </div>

          {sortedPriorityLoans.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No active loans available to compare.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-2.5 pr-3">Priority Rank</th>
                    <th className="py-2.5 px-3">Loan &amp; Lender</th>
                    <th className="py-2.5 px-3 text-right">APR</th>
                    <th className="py-2.5 px-3 text-right">Outstanding Balance</th>
                    <th className="py-2.5 px-3 text-right">Monthly EMI</th>
                    <th className="py-2.5 px-3 text-right">Remaining Tenure</th>
                    <th className="py-2.5 pl-3 text-right">Est. Payoff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
                  {sortedPriorityLoans.map((m, index) => {
                    const isTopCost = highestRateLoan?.loan.id === m.loan.id;
                    return (
                      <tr key={m.loan.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3.5 pr-3 font-sans">
                          <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                            <ArrowDownRight className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                            Priority #{index + 1}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-sans">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {m.loan.name}
                            {isTopCost && (
                              <span className="ml-2 text-red-600 dark:text-red-400 font-semibold">
                                · Highest APR
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">{m.loan.loanType} · {m.loan.lenderName}</div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold">
                          {m.loan.interestRate.toFixed(2)}%
                        </td>
                        <td className="py-3.5 px-3 text-right font-bold text-slate-900 dark:text-white">
                          {formatCurrency(m.remainingBalance, currency)}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          {formatCurrency(m.monthlyEmi, currency)}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          {m.remainingInstallmentsCount} mo
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          {m.estimatedPayoffDate || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
