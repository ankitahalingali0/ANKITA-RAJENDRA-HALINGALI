import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAppData, type LoanInput } from '../context/AppDataContext';
import type { BankCategory, CurrencyCode, Loan, LoanStatus, LoanType, RateType } from '../types';
import { calculateEMI, formatCurrency, getTodayIso } from '../utils/finance';

interface LoanFormModalProps {
  open: boolean;
  editingLoan: Loan | null;
  prefillData?: Partial<LoanInput> | null;
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (input: LoanInput) => Promise<void>;
}

const LOAN_TYPES: LoanType[] = ['Personal', 'Home', 'Education', 'Vehicle', 'Gold', 'Business', 'Other'];
const BANK_CATEGORIES: BankCategory[] = ['National', 'Private', 'Cooperative', 'NBFC / Other'];
const RATE_TYPES: RateType[] = ['Fixed', 'Floating'];

export function LoanFormModal({
  open,
  editingLoan,
  prefillData,
  currency,
  onClose,
  onSave,
}: LoanFormModalProps) {
  const { banks } = useAppData();

  const [name, setName] = useState('');
  const [loanType, setLoanType] = useState<LoanType>('Home');
  const [bankCategory, setBankCategory] = useState<BankCategory>('National');
  const [lenderName, setLenderName] = useState('');
  const [lenderAccountNo, setLenderAccountNo] = useState('');
  const [principalAmount, setPrincipalAmount] = useState('1000000');
  const [interestRate, setInterestRate] = useState('8.75');
  const [rateType, setRateType] = useState<RateType>('Floating');
  const [tenureMonths, setTenureMonths] = useState('120');
  const [startDate, setStartDate] = useState(getTodayIso());
  const [emiDueDay, setEmiDueDay] = useState('5');
  const [status, setStatus] = useState<LoanStatus>('Active');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingLoan) {
      setName(editingLoan.name);
      setLoanType(editingLoan.loanType);
      setBankCategory(editingLoan.bankCategory || 'Private');
      setLenderName(editingLoan.lenderName);
      setLenderAccountNo(editingLoan.lenderAccountNo || '');
      setPrincipalAmount(String(editingLoan.principalAmount));
      setInterestRate(String(editingLoan.interestRate));
      setRateType(editingLoan.rateType);
      setTenureMonths(String(editingLoan.tenureMonths));
      setStartDate(editingLoan.startDate);
      setEmiDueDay(String(editingLoan.emiDueDay));
      setStatus(editingLoan.status);
      setNotes(editingLoan.notes || '');
    } else if (prefillData) {
      setName(prefillData.name || '');
      setLoanType(prefillData.loanType || 'Personal');
      setBankCategory(prefillData.bankCategory || 'National');
      setLenderName(prefillData.lenderName || '');
      setLenderAccountNo(prefillData.lenderAccountNo || '');
      setPrincipalAmount(String(prefillData.principalAmount || 500000));
      setInterestRate(String(prefillData.interestRate ?? 9.5));
      setRateType(prefillData.rateType || 'Fixed');
      setTenureMonths(String(prefillData.tenureMonths || 36));
      setStartDate(prefillData.startDate || getTodayIso());
      setEmiDueDay(String(prefillData.emiDueDay || 5));
      setStatus('Active');
      setNotes(prefillData.notes || '');
    } else {
      setName('');
      setLoanType('Personal');
      setBankCategory('National');
      setLenderName('');
      setLenderAccountNo('');
      setPrincipalAmount('500000');
      setInterestRate('10.5');
      setRateType('Fixed');
      setTenureMonths('36');
      setStartDate(getTodayIso());
      setEmiDueDay('5');
      setStatus('Active');
      setNotes('');
    }
    setError(null);
  }, [editingLoan, prefillData, open]);

  if (!open) return null;

  const previewEmi = calculateEMI(
    Number(principalAmount) || 0,
    Number(interestRate) || 0,
    Number(tenureMonths) || 1
  );

  const handleBankPick = (bankId: string) => {
    const found = banks.find((b) => b.id === bankId);
    if (!found) return;
    setLenderName(found.bankName);
    setBankCategory(found.bankCategory);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const p = Number(principalAmount);
    const r = Number(interestRate);
    const t = Number(tenureMonths);
    const d = Number(emiDueDay);

    if (!name.trim() || !lenderName.trim()) {
      setError('Loan name and lender name are required.');
      return;
    }
    if (!Number.isFinite(p) || p <= 0) {
      setError('Principal amount must be greater than zero.');
      return;
    }
    if (!Number.isFinite(r) || r < 0 || r > 100) {
      setError('Interest rate must be between 0% and 100%.');
      return;
    }
    if (!Number.isFinite(t) || t < 1 || t > 600) {
      setError('Tenure must be between 1 and 600 months.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        loanType,
        bankCategory,
        lenderName: lenderName.trim(),
        lenderAccountNo: lenderAccountNo.trim(),
        principalAmount: p,
        interestRate: r,
        rateType,
        tenureMonths: Math.round(t),
        startDate,
        emiDueDay: Math.min(28, Math.max(1, Math.round(d || 5))),
        status,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save loan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 my-8">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-5">
          <div>
            <h2 className="text-lg font-bold text-[#0F2744] dark:text-white">
              {editingLoan ? 'Edit Loan Details' : 'Add New Bank Loan'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports Home, Personal, Education, Vehicle, Gold, and Business loans across bank sectors.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {banks.length > 0 && (
            <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#0F2744] dark:text-blue-200">
                Quick-fill from Bank Directory:
              </span>
              <select
                defaultValue=""
                onChange={(e) => handleBankPick(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white dark:bg-slate-950 border border-blue-200 dark:border-blue-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                <option value="" disabled>
                  Select saved bank...
                </option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bankName} ({b.bankCategory}{b.branchName ? ` · ${b.branchName}` : ''})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Loan Name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., SBI Home Mortgage"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Loan Category
                </label>
                <select
                  value={loanType}
                  onChange={(e) => setLoanType(e.target.value as LoanType)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                >
                  {LOAN_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bank Sector
                </label>
                <select
                  value={bankCategory}
                  onChange={(e) => setBankCategory(e.target.value as BankCategory)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                >
                  {BANK_CATEGORIES.map((bc) => (
                    <option key={bc} value={bc}>
                      {bc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bank / Lender Name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={lenderName}
                onChange={(e) => setLenderName(e.target.value)}
                placeholder="e.g., State Bank of India, HDFC, Saraswat Co-op"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Account / Reference Number
              </label>
              <input
                type="text"
                maxLength={60}
                value={lenderAccountNo}
                onChange={(e) => setLenderAccountNo(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Principal Amount
              </label>
              <input
                type="number"
                required
                min={1}
                step="any"
                value={principalAmount}
                onChange={(e) => setPrincipalAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Interest Rate (% p.a.)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={100}
                  step="0.01"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rate Type
                </label>
                <select
                  value={rateType}
                  onChange={(e) => setRateType(e.target.value as RateType)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                >
                  {RATE_TYPES.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tenure (Months)
              </label>
              <input
                type="number"
                required
                min={1}
                max={600}
                value={tenureMonths}
                onChange={(e) => setTenureMonths(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  EMI Day (1–28)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={28}
                  value={emiDueDay}
                  onChange={(e) => setEmiDueDay(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Loan Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LoanStatus)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                <option value="Active">Active</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
            <div className="flex flex-col justify-end">
              <div className="px-3.5 py-2 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-300">Estimated Monthly EMI</span>
                <span className="text-sm font-bold font-mono tabular-nums text-[#0F2744] dark:text-blue-300">
                  {formatCurrency(previewEmi, currency)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Prepayment clauses, collateral details, or branch notes..."
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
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
              className="px-5 py-2 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingLoan ? 'Update Loan' : 'Save Loan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
