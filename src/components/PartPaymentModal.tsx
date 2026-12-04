import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { PaymentInput } from '../context/AppDataContext';
import type { CurrencyCode, LoanComputedMetrics } from '../types';
import { formatCurrency, formatCurrencyExact, getTodayIso, simulatePrepayment } from '../utils/finance';

interface PartPaymentModalProps {
  metric: LoanComputedMetrics | null;
  initialMode?: 'part-payment' | 'closure';
  currency: CurrencyCode;
  onClose: () => void;
  onSubmitPartPayment: (input: PaymentInput) => Promise<void>;
  onCloseLoanAccount: (loanId: string) => Promise<void>;
}

export function PartPaymentModal({
  metric,
  initialMode = 'part-payment',
  currency,
  onClose,
  onSubmitPartPayment,
  onCloseLoanAccount,
}: PartPaymentModalProps) {
  const [mode, setMode] = useState<'part-payment' | 'closure'>(initialMode);
  const [amount, setAmount] = useState('50000');
  const [paidDate, setPaidDate] = useState(getTodayIso());
  const [method, setMethod] = useState('NetBanking');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (metric) {
      setMode(initialMode);
      setPaidDate(getTodayIso());
      if (initialMode === 'closure') {
        setAmount(String(Math.round(metric.remainingBalance)));
      } else {
        setAmount(String(Math.min(Math.round(metric.remainingBalance), Math.max(10000, Math.round(metric.monthlyEmi * 2)))));
      }
      setReferenceNo('');
      setNotes('');
    }
  }, [metric, initialMode]);

  const numericAmount = Math.max(0, Number(amount) || 0);

  const savingsPreview = useMemo(() => {
    if (!metric || metric.remainingBalance <= 0) return null;
    const lump = mode === 'closure' ? metric.remainingBalance : Math.min(metric.remainingBalance, numericAmount);
    return simulatePrepayment(
      metric.remainingBalance,
      metric.loan.interestRate,
      Math.max(1, metric.remainingInstallmentsCount),
      getTodayIso(),
      metric.loan.emiDueDay,
      0,
      0,
      lump
    );
  }, [metric, mode, numericAmount]);

  if (!metric) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0 && mode === 'part-payment') return;
    setSaving(true);
    try {
      const effectivePay =
        mode === 'closure'
          ? Math.max(0.01, numericAmount || metric.remainingBalance)
          : Math.min(metric.remainingBalance, numericAmount);

      await onSubmitPartPayment({
        loanId: metric.loan.id,
        paymentType: mode === 'closure' ? 'Loan Closure' : 'Part-Payment',
        installmentNumber: 0,
        dueDate: paidDate,
        paidDate,
        amountPaid: Number(effectivePay.toFixed(2)),
        principalComponent: Number(effectivePay.toFixed(2)),
        interestComponent: 0,
        extraPrepayment: Number(effectivePay.toFixed(2)),
        paymentMethod: method,
        referenceNo: referenceNo.trim(),
        notes:
          notes.trim() ||
          (mode === 'closure' ? 'Full loan foreclosure settlement' : 'Principal part-payment / prepayment'),
      });

      if (mode === 'closure' || effectivePay >= metric.remainingBalance - 1) {
        await onCloseLoanAccount(metric.loan.id);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
              Advanced Repayment Management
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {metric.loan.name} · Remaining Balance: {formatCurrencyExact(metric.remainingBalance, currency)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('part-payment');
              setAmount(String(Math.min(Math.round(metric.remainingBalance), Math.max(10000, Math.round(metric.monthlyEmi * 2)))));
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'part-payment'
                ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Part-Payment / Prepayment
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('closure');
              setAmount(String(Math.round(metric.remainingBalance)));
            }}
            className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors ${
              mode === 'closure'
                ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Full Loan Closure
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {mode === 'closure' ? 'Settlement Amount' : 'Prepayment Amount'}
              </label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Date
              </label>
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          {savingsPreview && (
            <div className="p-3.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F2744] dark:text-blue-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Projected Repayment Impact
              </div>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">Interest Saved</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(savingsPreview.interestSaved, currency)}
                </span>
              </div>
              <div className="flex justify-between font-mono tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">Tenure Reduced</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {savingsPreview.monthsSaved} month{savingsPreview.monthsSaved === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="NetBanking">NetBanking</option>
                <option value="NEFT / RTGS">NEFT / RTGS</option>
                <option value="UPI">UPI</option>
                <option value="Bank Cheque">Bank Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reference / UTR No.
              </label>
              <input
                type="text"
                maxLength={80}
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={mode === 'closure' ? 'Closure NOC requested' : 'Part-payment note'}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg disabled:opacity-60"
            >
              {saving
                ? 'Processing...'
                : mode === 'closure'
                ? 'Confirm & Close Loan'
                : 'Record Part-Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
