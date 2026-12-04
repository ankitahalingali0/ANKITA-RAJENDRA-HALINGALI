import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Mail,
  Plus,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { ScheduledInstallment } from '../types';
import {
  computeBankBreakdown,
  computeFinancialHealthScore,
  computePortfolioPredictions,
  formatCurrency,
  generateRepaymentSuggestions,
  getTodayIso,
} from '../utils/finance';
import { exportLoansCsv, generatePortfolioPdfReport } from '../utils/exports';

interface DashboardViewProps {
  onOpenAddLoan: () => void;
  onMarkPaid: (installment: ScheduledInstallment) => void;
  onNavigate: (tab: 'loans' | 'calculators' | 'health' | 'vault' | 'assistant') => void;
}

export function DashboardView({ onOpenAddLoan, onMarkPaid, onNavigate }: DashboardViewProps) {
  const { profile, loans, payments, loanMetrics, currency, dataLoading, populateSamplePortfolio } = useAppData();
  const [seeding, setSeeding] = useState(false);
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [autoAlertShown, setAutoAlertShown] = useState(false);

  const summary = useMemo(() => {
    const active = loanMetrics.filter((m) => m.loan.status === 'Active');
    const totalBorrowed = loanMetrics.reduce((s, m) => s + m.loan.principalAmount, 0);
    const totalRepaid = loanMetrics.reduce((s, m) => s + m.totalPaidAmount, 0);
    const principalRepaid = loanMetrics.reduce((s, m) => s + m.principalRepaid, 0);
    const totalRemaining = active.reduce((s, m) => s + m.remainingBalance, 0);
    const monthlyCommitment = active.reduce((s, m) => s + m.monthlyEmi, 0);

    const progressPct = totalBorrowed > 0 ? Math.min(100, (principalRepaid / totalBorrowed) * 100) : 0;

    return {
      activeCount: active.length,
      totalBorrowed,
      totalRepaid,
      totalRemaining,
      monthlyCommitment,
      progressPct,
    };
  }, [loanMetrics]);

  const predictions = useMemo(() => computePortfolioPredictions(loanMetrics, 0), [loanMetrics]);
  const bankBreakdown = useMemo(() => computeBankBreakdown(loanMetrics), [loanMetrics]);
  const healthScore = useMemo(() => computeFinancialHealthScore(loanMetrics, profile), [loanMetrics, profile]);

  const reminders = useMemo(() => {
    const overdue: ScheduledInstallment[] = [];
    const dueToday: ScheduledInstallment[] = [];
    const upcoming: ScheduledInstallment[] = [];

    for (const m of loanMetrics) {
      if (m.loan.status !== 'Active') continue;
      for (const inst of m.installments) {
        if (inst.status === 'Overdue') overdue.push(inst);
        else if (inst.status === 'Due Today') dueToday.push(inst);
        else if (inst.status === 'Upcoming') upcoming.push(inst);
      }
    }

    overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    return { overdue, dueToday, upcoming };
  }, [loanMetrics]);

  // Automatic browser reminder check when permitted and user has active due/overdue alerts
  useEffect(() => {
    if (autoAlertShown || !profile?.emailRemindersEnabled) return;
    const totalUrgent = reminders.overdue.length + reminders.dueToday.length;
    if (totalUrgent > 0 && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('ClearLedger Automatic EMI Reminder', {
        body: `Attention: ${reminders.overdue.length} overdue and ${reminders.dueToday.length} due today EMI installment(s).`,
      });
      setAutoAlertShown(true);
    }
  }, [autoAlertShown, profile?.emailRemindersEnabled, reminders.overdue.length, reminders.dueToday.length]);

  const monthlySpendSeries = useMemo(() => {
    const map = new Map<string, { month: string; principal: number; interest: number }>();
    for (const p of payments) {
      const ym = p.paidDate.slice(0, 7);
      const existing = map.get(ym) || { month: ym, principal: 0, interest: 0 };
      existing.principal += p.principalComponent + (p.extraPrepayment || 0);
      existing.interest += p.interestComponent;
      map.set(ym, existing);
    }
    const sorted = Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
    return sorted.slice(-6);
  }, [payments]);

  const suggestions = useMemo(
    () => generateRepaymentSuggestions(loanMetrics, profile, currency),
    [loanMetrics, profile, currency]
  );

  const handleEmailReminder = () => {
    const lines: string[] = [
      `ClearLedger Monthly EMI Reminder (${getTodayIso()})`,
      `Total Monthly Commitment: ${formatCurrency(summary.monthlyCommitment, currency)}`,
      '',
    ];
    if (reminders.overdue.length > 0) {
      lines.push('OVERDUE EMIS:');
      reminders.overdue.forEach((r) =>
        lines.push(`- ${r.loanName} (${r.lenderName}, #${r.installmentNumber}): ${formatCurrency(r.emiAmount, currency)} due ${r.dueDate}`)
      );
      lines.push('');
    }
    if (reminders.dueToday.length > 0) {
      lines.push('DUE TODAY:');
      reminders.dueToday.forEach((r) =>
        lines.push(`- ${r.loanName} (${r.lenderName}, #${r.installmentNumber}): ${formatCurrency(r.emiAmount, currency)}`)
      );
      lines.push('');
    }
    if (reminders.upcoming.length > 0) {
      lines.push('UPCOMING EMIS:');
      reminders.upcoming.forEach((r) =>
        lines.push(`- ${r.loanName} (${r.lenderName}, #${r.installmentNumber}): ${formatCurrency(r.emiAmount, currency)} on ${r.dueDate}`)
      );
    }
    const mailto = `mailto:${encodeURIComponent(profile?.email || '')}?subject=${encodeURIComponent(
      'ClearLedger EMI Payment Reminder'
    )}&body=${encodeURIComponent(lines.join('\n'))}`;
    window.location.href = mailto;
    setNotifFeedback('Opened your email client with the formatted EMI reminder summary.');
  };

  const handleBrowserAlert = async () => {
    if (!('Notification' in window)) {
      setNotifFeedback('Browser notifications are not supported in this environment.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      const alertCount = reminders.overdue.length + reminders.dueToday.length + reminders.upcoming.length;
      new Notification('ClearLedger EMI Reminder', {
        body:
          alertCount > 0
            ? `You have ${reminders.overdue.length} overdue, ${reminders.dueToday.length} due today, and ${reminders.upcoming.length} upcoming EMIs.`
            : `Monthly EMI commitment: ${formatCurrency(summary.monthlyCommitment, currency)}. All installments are on track.`,
      });
      setNotifFeedback('Automatic browser alerts enabled and test notification dispatched.');
    } else {
      setNotifFeedback('Notification permission was declined in your browser settings.');
    }
  };

  if (dataLoading && loans.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (loans.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-2xl mx-auto my-8">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Welcome to ClearLedger, {profile?.displayName || 'Account Holder'}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          Manage loans across National, Private, and Cooperative banks, run smart debt-free predictions, scan sanction letters with AI OCR, and get personalized repayment guidance.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenAddLoan}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add First Loan
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await populateSamplePortfolio();
              } finally {
                setSeeding(false);
              }
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            {seeding ? 'Populating Sample Portfolio...' : 'Load Multi-Bank Sample Portfolio'}
          </button>
        </div>
      </div>
    );
  }

  const maxSpend = Math.max(1, ...monthlySpendSeries.map((s) => s.principal + s.interest));
  const maxBankBalance = Math.max(1, ...bankBreakdown.map((b) => b.remainingBalance));

  return (
    <div className="space-y-6">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Portfolio Overview &amp; Bank Reports
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {summary.activeCount} active loan{summary.activeCount === 1 ? '' : 's'} · Predicted debt-free date:{' '}
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              {predictions.baselineDebtFreeDate || 'Debt Free'}
            </span>{' '}
            · Health Score:{' '}
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {healthScore.totalScore}/100 ({healthScore.riskLevel})
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportLoansCsv(loanMetrics, payments, currency)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => generatePortfolioPdfReport(profile, loanMetrics, payments, currency)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF Report
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Total Borrowed
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(summary.totalBorrowed, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {bankBreakdown.length} bank{bankBreakdown.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Total Amount Repaid
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatCurrency(summary.totalRepaid, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {payments.length} payment record{payments.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Remaining Principal
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(summary.totalRemaining, currency)}
          </div>
          <div className="mt-2 w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-700 h-full transition-all"
              style={{ width: `${summary.progressPct}%` }}
            />
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
            {summary.progressPct.toFixed(1)}% principal repaid
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Monthly EMI Commitment
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatCurrency(summary.monthlyCommitment, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {profile && profile.monthlyIncome > 0
              ? `${healthScore.dtiRatio.toFixed(1)}% DTI · Score ${healthScore.totalScore}/100`
              : 'Set income in Risk Analysis'}
          </div>
        </div>
      </div>

      {/* Reminders & Repayment Suggestions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                EMI Reminders &amp; Automatic Alerts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Overdue: {reminders.overdue.length} · Due Today: {reminders.dueToday.length} · Upcoming ({profile?.reminderDaysBefore ?? 5}d): {reminders.upcoming.length}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBrowserAlert}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                Auto Alerts
              </button>
              <button
                type="button"
                onClick={handleEmailReminder}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                Email Digest
              </button>
            </div>
          </div>

          {notifFeedback && (
            <div className="mb-4 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200">
              {notifFeedback}
            </div>
          )}

          {reminders.overdue.length === 0 && reminders.dueToday.length === 0 && reminders.upcoming.length === 0 ? (
            <div className="py-8 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No overdue or imminent EMIs
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Monthly payment obligation of {formatCurrency(summary.monthlyCommitment, currency)} is on schedule.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {[...reminders.overdue, ...reminders.dueToday, ...reminders.upcoming]
                .slice(0, 6)
                .map((item) => (
                  <div
                    key={`${item.loanId}-${item.installmentNumber}`}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.status === 'Overdue' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Overdue {Math.abs(item.daysDelta)}d
                          </span>
                        )}
                        {item.status === 'Due Today' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5" />
                            Due Today
                          </span>
                        )}
                        {item.status === 'Upcoming' && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CalendarClock className="w-3.5 h-3.5" />
                            In {item.daysDelta}d
                          </span>
                        )}
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="truncate">{item.loanName}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        {item.lenderName} ({item.bankCategory}) · #{item.installmentNumber} · Due {item.dueDate}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(item.emiAmount, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onMarkPaid(item)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Mark Paid
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Strategy & AI Assistant Link */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Repayment Strategy &amp; Forecast
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Predicted debt-free date: <span className="font-mono font-semibold">{predictions.baselineDebtFreeDate || 'N/A'}</span>
                </p>
              </div>
              <TrendingDown className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            </div>

            <div className="space-y-4">
              {suggestions.map((s, idx) => (
                <div key={idx} className="pb-3.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                  <div className="flex items-center gap-2 text-xs font-semibold mb-1">
                    {s.category === 'warning' && (
                      <span className="text-red-600 dark:text-red-400">Action Required</span>
                    )}
                    {s.category === 'priority' && (
                      <span className="text-emerald-800 dark:text-emerald-400">Priority Target</span>
                    )}
                    {s.category === 'opportunity' && (
                      <span className="text-amber-700 dark:text-amber-400">Savings Opportunity</span>
                    )}
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-900 dark:text-slate-100">{s.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {s.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline"
            >
              Ask AI Financial Assistant
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calculators')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:underline"
            >
              Open Smart Predictions
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bank-Wise Reports & Monthly Spending Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Bank-Wise Exposure Report */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Bank-Wise Exposure Report
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Breakdown across National, Private, Cooperative, and NBFC institutions
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('loans')}
              className="text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Manage Banks
            </button>
          </div>

          <div className="space-y-4">
            {bankBreakdown.map((b) => (
              <div key={`${b.lenderName}-${b.bankCategory}`} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{b.lenderName}</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {' '}· {b.bankCategory} · {b.loanCount} loan{b.loanCount > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    Rem: <strong className="text-slate-900 dark:text-white">{formatCurrency(b.remainingBalance, currency)}</strong> · EMI {formatCurrency(b.monthlyEmi, currency)} · {b.weightedApr.toFixed(2)}% APR
                  </div>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-emerald-700"
                    style={{ width: `${(b.remainingBalance / maxBankBalance) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly Repayment Breakdown */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="pb-4 border-b border-slate-200 dark:border-slate-800 mb-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Monthly Spending Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Principal + prepayments vs. interest across recent months
            </p>
          </div>

          {monthlySpendSeries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Record an EMI or part-payment to visualize monthly principal and interest spending.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-emerald-700 rounded-xs inline-block" />
                  Principal + Extra
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-amber-500 rounded-xs inline-block" />
                  Interest
                </span>
              </div>

              <div className="space-y-3">
                {monthlySpendSeries.map((row) => {
                  const total = row.principal + row.interest;
                  const pWidth = (row.principal / maxSpend) * 100;
                  const iWidth = (row.interest / maxSpend) * 100;
                  return (
                    <div key={row.month} className="space-y-1">
                      <div className="flex justify-between text-xs font-mono tabular-nums">
                        <span className="text-slate-700 dark:text-slate-300 font-medium">{row.month}</span>
                        <span className="text-slate-900 dark:text-white font-semibold">
                          {formatCurrency(total, currency)}
                        </span>
                      </div>
                      <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-xs overflow-hidden flex">
                        <div className="bg-emerald-700 h-full" style={{ width: `${pWidth}%` }} />
                        <div className="bg-amber-500 h-full" style={{ width: `${iWidth}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
