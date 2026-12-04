import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { PaymentInput } from '../context/AppDataContext';
import type { CurrencyCode, ScheduledInstallment } from '../types';
import { formatCurrencyExact, getTodayIso } from '../utils/finance';

interface MarkPaidModalProps {
  installment: ScheduledInstallment | null;
  currency: CurrencyCode;
  onClose: () => void;
  onConfirm: (input: PaymentInput) => Promise<void>;
}

export function MarkPaidModal({ installment, currency, onClose, onConfirm }: MarkPaidModalProps) {
  const [paidDate, setPaidDate] = useState(getTodayIso());
  const [extraPrepayment, setExtraPrepayment] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('NACH Auto-Debit');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (installment) {
      setPaidDate(getTodayIso());
      setExtraPrepayment('0');
      setPaymentMethod('NACH Auto-Debit');
      setReferenceNo('');
      setNotes('');
    }
  }, [installment]);

  if (!installment) return null;

  const extra = Math.max(0, Number(extraPrepayment) || 0);
  const totalPaid = installment.emiAmount + extra;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm({
        loanId: installment.loanId,
        installmentNumber: installment.installmentNumber,
        dueDate: installment.dueDate,
        paidDate,
        amountPaid: Number(totalPaid.toFixed(2)),
        principalComponent: Number(installment.principalComponent.toFixed(2)),
        interestComponent: Number(installment.interestComponent.toFixed(2)),
        extraPrepayment: Number(extra.toFixed(2)),
        paymentMethod,
        referenceNo: referenceNo.trim(),
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Record EMI Payment
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {installment.loanName} · Installment #{installment.installmentNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Scheduled Due Date</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{installment.dueDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Regular EMI (Principal + Interest)</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatCurrencyExact(installment.emiAmount, currency)}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700">
              <span className="font-medium text-slate-700 dark:text-slate-200">Total Payment</span>
              <span className="font-mono font-bold text-emerald-800 dark:text-emerald-400">
                {formatCurrencyExact(totalPaid, currency)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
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
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Extra Prepayment
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={extraPrepayment}
                onChange={(e) => setExtraPrepayment(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="NACH Auto-Debit">NACH Auto-Debit</option>
                <option value="UPI AutoPay">UPI AutoPay</option>
                <option value="NetBanking">NetBanking</option>
                <option value="NEFT / IMPS">NEFT / IMPS</option>
                <option value="Card / Cheque">Card / Cheque</option>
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
              placeholder="Optional payment note"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? 'Recording...' : 'Mark as Paid'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
