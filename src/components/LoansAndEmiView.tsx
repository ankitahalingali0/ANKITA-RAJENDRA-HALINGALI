import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileCheck,
  Lock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { BankCategory, Loan, LoanComputedMetrics, LoanType, NocStatus, ScheduledInstallment } from '../types';
import { formatCurrency, formatCurrencyExact, getTodayIso } from '../utils/finance';
import { generateClosureCertificatePdf, generatePaymentReceiptPdf } from '../utils/exports';
import { PartPaymentModal } from './PartPaymentModal';

interface LoansAndEmiViewProps {
  onOpenAddLoan: () => void;
  onEditLoan: (loan: Loan) => void;
  onMarkPaid: (installment: ScheduledInstallment) => void;
}

const CATEGORY_FILTERS: ('All' | LoanType)[] = [
  'All',
  'Home',
  'Personal',
  'Business',
  'Vehicle',
  'Education',
  'Gold',
  'Other',
];

const BANK_CATEGORY_FILTERS: ('All' | BankCategory)[] = [
  'All',
  'National',
  'Private',
  'Cooperative',
  'NBFC / Other',
];

export function LoansAndEmiView({ onOpenAddLoan, onEditLoan, onMarkPaid }: LoansAndEmiViewProps) {
  const {
    profile,
    loanMetrics,
    payments,
    closureCertificates,
    currency,
    deleteLoan,
    deleteEmiPayment,
    recordEmiPayment,
    closeLoan,
    addClosureCertificate,
    updateClosureCertificateStatus,
    deleteClosureCertificate,
  } = useAppData();

  const [categoryFilter, setCategoryFilter] = useState<'All' | LoanType>('All');
  const [bankFilter, setBankFilter] = useState<'All' | BankCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [emiFilter, setEmiFilter] = useState<'Pending' | 'Overdue' | 'Paid' | 'All'>('Pending');
  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);
  const [partPayTarget, setPartPayTarget] = useState<{
    metric: LoanComputedMetrics;
    mode: 'part-payment' | 'closure';
  } | null>(null);

  // Closure Certificate / NOC form state
  const [certNo, setCertNo] = useState('');
  const [certDate, setCertDate] = useState(getTodayIso());
  const [certStatus, setCertStatus] = useState<NocStatus>('Pending NOC');
  const [certNotes, setCertNotes] = useState('');
  const [savingCert, setSavingCert] = useState(false);

  const filteredMetrics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return loanMetrics.filter((m) => {
      const matchCat = categoryFilter === 'All' || m.loan.loanType === categoryFilter;
      const matchBank = bankFilter === 'All' || (m.loan.bankCategory || 'Private') === bankFilter;
      const matchSearch =
        !q ||
        m.loan.name.toLowerCase().includes(q) ||
        m.loan.lenderName.toLowerCase().includes(q) ||
        (m.loan.bankCategory || '').toLowerCase().includes(q) ||
        m.loan.loanType.toLowerCase().includes(q);
      return matchCat && matchBank && matchSearch;
    });
  }, [loanMetrics, categoryFilter, bankFilter, searchQuery]);

  const activeMetric = useMemo(() => {
    if (selectedLoanId) {
      const found = filteredMetrics.find((m) => m.loan.id === selectedLoanId);
      if (found) return found;
    }
    return filteredMetrics[0] || null;
  }, [filteredMetrics, selectedLoanId]);

  const displayedInstallments = useMemo(() => {
    if (!activeMetric) return [];
    const list = activeMetric.installments;
    if (emiFilter === 'All') return list;
    if (emiFilter === 'Paid') return list.filter((i) => i.status === 'Paid');
    if (emiFilter === 'Overdue') return list.filter((i) => i.status === 'Overdue');
    return list.filter((i) => i.status !== 'Paid');
  }, [activeMetric, emiFilter]);

  const loanPaymentHistory = useMemo(() => {
    if (!activeMetric) return [];
    return payments
      .filter((p) => p.loanId === activeMetric.loan.id)
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate));
  }, [activeMetric, payments]);

  const activeLoanCerts = useMemo(() => {
    if (!activeMetric) return [];
    return closureCertificates.filter((c) => c.loanId === activeMetric.loan.id);
  }, [activeMetric, closureCertificates]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
            Multiple Bank Loans &amp; Repayment Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track installments across banks, generate instant Payment Receipt PDFs, and manage Loan Closure NOCs.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAddLoan}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Bank Loan
        </button>
      </div>

      {/* Category + Bank Sector Filters + Search */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search loan or bank name..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Bank Sector:</span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {BANK_CATEGORY_FILTERS.map((bc) => (
              <button
                key={bc}
                type="button"
                onClick={() => setBankFilter(bc)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  bankFilter === bc
                    ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {bc === 'All' ? 'All Banks' : `${bc} Banks`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredMetrics.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-1">
            No matching loans found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Add a loan or adjust your category, bank sector, and search filters.
          </p>
          <button
            type="button"
            onClick={onOpenAddLoan}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Loan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Loan Selector List */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {filteredMetrics.map((m) => {
              const isSelected = activeMetric?.loan.id === m.loan.id;
              return (
                <button
                  key={m.loan.id}
                  type="button"
                  onClick={() => setSelectedLoanId(m.loan.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-sm font-bold text-[#0F2744] dark:text-white truncate">
                      {m.loan.name}
                    </span>
                    <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                      {m.loan.interestRate.toFixed(2)}%
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    {m.loan.lenderName} ({m.loan.bankCategory || 'Private'}) · {m.loan.loanType} · {m.loan.status}
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="text-slate-600 dark:text-slate-300">
                      Rem: <strong className="text-slate-900 dark:text-white">{formatCurrency(m.remainingBalance, currency)}</strong>
                    </span>
                    <span className="text-[#0F2744] dark:text-blue-300 font-semibold">
                      {m.repaymentProgressPct.toFixed(0)}% paid
                    </span>
                  </div>
                  {m.overdueCount > 0 && (
                    <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {m.overdueCount} Overdue EMI{m.overdueCount > 1 ? 's' : ''}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Loan Detail */}
          {activeMetric && (
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      {activeMetric.loan.loanType} Loan · {activeMetric.loan.lenderName} ({activeMetric.loan.bankCategory || 'Private'} Bank)
                      {activeMetric.loan.lenderAccountNo ? ` · Acct ${activeMetric.loan.lenderAccountNo}` : ''}
                    </div>
                    <h2 className="text-xl font-bold text-[#0F2744] dark:text-white">
                      {activeMetric.loan.name}
                    </h2>
                    {activeMetric.loan.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                        {activeMetric.loan.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {activeMetric.loan.status === 'Active' && activeMetric.remainingBalance > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPartPayTarget({ metric: activeMetric, mode: 'part-payment' })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          Part-Payment
                        </button>
                        <button
                          type="button"
                          onClick={() => setPartPayTarget({ metric: activeMetric, mode: 'closure' })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Close Loan
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditLoan(activeMetric.loan)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    {confirmDeleteLoanId === activeMetric.loan.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteLoan(activeMetric.loan.id);
                            setConfirmDeleteLoanId(null);
                            setSelectedLoanId(null);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteLoanId(null)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteLoanId(activeMetric.loan.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Loan Key Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Monthly EMI</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(activeMetric.monthlyEmi, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Remaining Balance</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {formatCurrency(activeMetric.remainingBalance, currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Next EMI Due Date</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                      {activeMetric.nextDueDate || 'Paid Off'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">Repayment Progress</div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0F2744] dark:text-blue-300 mt-0.5">
                      {activeMetric.repaymentProgressPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  <span>Principal: {formatCurrency(activeMetric.loan.principalAmount, currency)}</span>
                  <span>Extra Prepaid: {formatCurrency(activeMetric.extraPrepaidTotal, currency)}</span>
                  <span>Paid EMIs: {activeMetric.paidInstallmentsCount} / {activeMetric.loan.tenureMonths}</span>
                  <span>Est. Payoff: {activeMetric.estimatedPayoffDate || 'Closed'}</span>
                </div>
              </div>

              {/* Installment Schedule */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
                  <div>
                    <h3 className="text-base font-bold text-[#0F2744] dark:text-white">
                      EMI Installment Schedule
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Mark scheduled EMIs as paid or filter overdue installments.
                    </p>
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    {(['Pending', 'Overdue', 'Paid', 'All'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setEmiFilter(tab)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          emiFilter === tab
                            ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                {displayedInstallments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No installments match the selected filter.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-96 overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="sticky top-0 bg-white dark:bg-slate-900">
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 pr-3">#</th>
                          <th className="py-2.5 px-3">Due Date</th>
                          <th className="py-2.5 px-3 text-right">EMI</th>
                          <th className="py-2.5 px-3 text-right">Principal</th>
                          <th className="py-2.5 px-3 text-right">Interest</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {displayedInstallments.slice(0, 60).map((inst) => (
                          <tr key={inst.installmentNumber} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="py-2.5 pr-3 font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                              #{inst.installmentNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              {inst.dueDate}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {formatCurrency(inst.emiAmount, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {formatCurrency(inst.principalComponent, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {formatCurrency(inst.interestComponent, currency)}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {inst.status === 'Paid' && (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Paid
                                </span>
                              )}
                              {inst.status === 'Overdue' && (
                                <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-400">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Overdue
                                </span>
                              )}
                              {inst.status === 'Due Today' && (
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                                  <Clock className="w-3.5 h-3.5" />
                                  Due Today
                                </span>
                              )}
                              {inst.status === 'Upcoming' && (
                                <span className="inline-flex items-center gap-1 font-medium text-blue-800 dark:text-blue-300">
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  Upcoming
                                </span>
                              )}
                              {inst.status === 'Scheduled' && (
                                <span className="text-slate-500 dark:text-slate-400">Scheduled</span>
                              )}
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              {inst.status === 'Paid' ? (
                                <span className="font-mono text-slate-400">
                                  {inst.paymentRecord?.paidDate || 'Cleared'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onMarkPaid(inst)}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-md transition-colors"
                                >
                                  Mark Paid
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Payment & Part-Payment History with Receipt PDF Generator */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <div className="pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
                  <h3 className="text-base font-bold text-[#0F2744] dark:text-white">
                    Payment Ledger &amp; Receipt Generator
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Download official PDF receipts for every EMI, part-payment, or settlement logged on {activeMetric.loan.name}.
                  </p>
                </div>

                {loanPaymentHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                    No payments logged for this loan yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-3">Type</th>
                          <th className="py-2 px-3">Paid Date</th>
                          <th className="py-2 px-3">Method</th>
                          <th className="py-2 px-3 text-right">Amount Paid</th>
                          <th className="py-2 px-3 text-right">Extra / Prepay</th>
                          <th className="py-2 px-3 text-right">Receipt PDF</th>
                          <th className="py-2 pl-3 text-right">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {loanPaymentHistory.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2.5 pr-3 font-medium">
                              {p.paymentType || 'EMI'}{' '}
                              {p.installmentNumber > 0 ? `#${p.installmentNumber}` : ''}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums">{p.paidDate}</td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                              {p.paymentMethod}
                              {p.referenceNo ? ` · ${p.referenceNo}` : ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                              {formatCurrencyExact(p.amountPaid, currency)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              {p.extraPrepayment > 0 ? formatCurrencyExact(p.extraPrepayment, currency) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  generatePaymentReceiptPdf(profile, activeMetric.loan, p, currency)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2744] dark:text-blue-200 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded"
                              >
                                <FileCheck className="w-3.5 h-3.5" />
                                Receipt PDF
                              </button>
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() => deleteEmiPayment(p.id)}
                                aria-label="Remove payment record"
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

              {/* Loan Closure Certificate & NOC Tracker */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
                    <div>
                      <h3 className="text-base font-bold text-[#0F2744] dark:text-white">
                        Loan Closure Certificate &amp; NOC Tracker
                      </h3>
                      <p className="text-xs text-slate-500">
                        Track bank No-Objection Certificate (NOC) issuance and download closure documentation.
                      </p>
                    </div>
                  </div>
                </div>

                {activeLoanCerts.length > 0 && (
                  <div className="space-y-3">
                    {activeLoanCerts.map((cert) => (
                      <div
                        key={cert.id}
                        className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white font-mono">
                            NOC Ref: {cert.certificateNo} · {cert.closureDate}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            Settlement: {formatCurrency(cert.settlementAmount, currency)} · Status:{' '}
                            <strong
                              className={
                                cert.nocStatus === 'Verified Closed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : cert.nocStatus === 'NOC Received'
                                  ? 'text-blue-800 dark:text-blue-300'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              {cert.nocStatus}
                            </strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={cert.nocStatus}
                            onChange={(e) =>
                              updateClosureCertificateStatus(
                                cert.id,
                                e.target.value as NocStatus,
                                cert.notes
                              )
                            }
                            className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                          >
                            <option value="Pending NOC">Pending NOC</option>
                            <option value="NOC Received">NOC Received</option>
                            <option value="Verified Closed">Verified Closed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              generateClosureCertificatePdf(profile, cert, activeMetric.loan, currency)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Certificate PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteClosureCertificate(cert.id)}
                            aria-label="Delete certificate"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!certNo.trim()) return;
                    setSavingCert(true);
                    try {
                      await addClosureCertificate({
                        loanId: activeMetric.loan.id,
                        certificateNo: certNo.trim(),
                        lenderName: activeMetric.loan.lenderName,
                        closureDate: certDate,
                        settlementAmount: Math.round(activeMetric.remainingBalance || activeMetric.loan.principalAmount),
                        nocStatus: certStatus,
                        notes: certNotes.trim(),
                      });
                      setCertNo('');
                      setCertNotes('');
                    } finally {
                      setSavingCert(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 text-xs items-end"
                >
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 mb-1">NOC / Certificate No</label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={certNo}
                      onChange={(e) => setCertNo(e.target.value)}
                      placeholder="NOC-2026-001"
                      className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 mb-1">Closure Date</label>
                    <input
                      type="date"
                      required
                      value={certDate}
                      onChange={(e) => setCertDate(e.target.value)}
                      className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-300 mb-1">NOC Status</label>
                    <select
                      value={certStatus}
                      onChange={(e) => setCertStatus(e.target.value as NocStatus)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Pending NOC">Pending NOC</option>
                      <option value="NOC Received">NOC Received</option>
                      <option value="Verified Closed">Verified Closed</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={savingCert}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg"
                  >
                    {savingCert ? 'Saving...' : 'Log NOC Record'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      <PartPaymentModal
        metric={partPayTarget?.metric || null}
        initialMode={partPayTarget?.mode || 'part-payment'}
        currency={currency}
        onClose={() => setPartPayTarget(null)}
        onSubmitPartPayment={recordEmiPayment}
        onCloseLoanAccount={closeLoan}
      />
    </div>
  );
}
