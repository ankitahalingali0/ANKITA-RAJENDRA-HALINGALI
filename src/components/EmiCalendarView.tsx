import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileCheck } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { ScheduledInstallment } from '../types';
import { formatCurrency, getTodayIso } from '../utils/finance';
import { generatePaymentReceiptPdf } from '../utils/exports';

interface EmiCalendarViewProps {
  onMarkPaid: (installment: ScheduledInstallment) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function EmiCalendarView({ onMarkPaid }: EmiCalendarViewProps) {
  const { loanMetrics, profile, currency } = useAppData();

  const todayIso = getTodayIso();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() }; // 0-indexed month
  });
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);

  const monthStr = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const loanMap = useMemo(() => new Map(loanMetrics.map((m) => [m.loan.id, m.loan])), [loanMetrics]);

  // Map every scheduled installment across all loans by dueDate (YYYY-MM-DD)
  const installmentsByDate = useMemo(() => {
    const map = new Map<string, ScheduledInstallment[]>();
    for (const m of loanMetrics) {
      for (const inst of m.installments) {
        const list = map.get(inst.dueDate) || [];
        list.push(inst);
        map.set(inst.dueDate, list);
      }
    }
    return map;
  }, [loanMetrics]);

  const monthSummary = useMemo(() => {
    let totalScheduled = 0;
    let totalPaid = 0;
    let dueCount = 0;
    let overdueCount = 0;

    for (const [dateKey, list] of installmentsByDate.entries()) {
      if (!dateKey.startsWith(monthStr)) continue;
      for (const item of list) {
        totalScheduled += item.emiAmount;
        if (item.status === 'Paid') totalPaid += item.emiAmount;
        else {
          dueCount += 1;
          if (item.status === 'Overdue') overdueCount += 1;
        }
      }
    }
    return { totalScheduled, totalPaid, dueCount, overdueCount };
  }, [installmentsByDate, monthStr]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(cursor.year, cursor.month, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();

    const cells: { day: number | null; iso: string | null }[] = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [cursor]);

  const selectedDayItems = installmentsByDate.get(selectedDayIso) || [];

  const upcomingMonthEvents = useMemo(() => {
    const list: ScheduledInstallment[] = [];
    for (const [dateKey, items] of installmentsByDate.entries()) {
      if (dateKey.startsWith(monthStr)) list.push(...items);
    }
    return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [installmentsByDate, monthStr]);

  const shiftMonth = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
            Monthly EMI Calendar &amp; Schedule
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Visual monthly due-date tracker across all banks. Select any day to pay installments or download receipts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="px-4 py-2 text-xs font-bold text-[#0F2744] dark:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg min-w-36 text-center">
            {monthLabel}
          </div>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Month Strip KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Month Scheduled Total</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#0F2744] dark:text-white mt-1">
            {formatCurrency(monthSummary.totalScheduled, currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Cleared This Month</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatCurrency(monthSummary.totalPaid, currency)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Unpaid Installments</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {monthSummary.dueCount}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Overdue in Month</div>
          <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${monthSummary.overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {monthSummary.overdueCount}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Calendar Grid */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="grid grid-cols-7 gap-1 mb-2">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="py-1.5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-20 rounded-lg bg-slate-50/50 dark:bg-slate-950/30" />;
              }
              const items = installmentsByDate.get(cell.iso) || [];
              const isSelected = selectedDayIso === cell.iso;
              const isToday = todayIso === cell.iso;
              const hasOverdue = items.some((i) => i.status === 'Overdue');
              const hasDueToday = items.some((i) => i.status === 'Due Today');
              const allPaid = items.length > 0 && items.every((i) => i.status === 'Paid');

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDayIso(cell.iso!)}
                  className={`h-20 p-2 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'border-[#0F2744] bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-mono font-bold ${
                        isToday
                          ? 'text-blue-700 dark:text-blue-300 underline'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {items.length > 0 && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          hasOverdue
                            ? 'bg-red-600'
                            : hasDueToday
                            ? 'bg-amber-500'
                            : allPaid
                            ? 'bg-emerald-600'
                            : 'bg-[#0F2744] dark:bg-blue-400'
                        }`}
                      />
                    )}
                  </div>

                  {items.length > 0 && (
                    <div className="text-[11px] font-mono tabular-nums truncate w-full text-slate-700 dark:text-slate-300">
                      {items.length} EMI{items.length > 1 ? 's' : ''}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Paid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Overdue
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Due Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0F2744] dark:bg-blue-400" /> Upcoming / Scheduled
            </span>
          </div>
        </div>

        {/* Selected Day + Monthly Agenda */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <CalendarDays className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
              <div>
                <h2 className="text-sm font-bold text-[#0F2744] dark:text-white">
                  Due on <span className="font-mono">{selectedDayIso}</span>
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedDayItems.length} scheduled installment{selectedDayItems.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            {selectedDayItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No EMIs scheduled for this date.
              </p>
            ) : (
              <div className="space-y-3">
                {selectedDayItems.map((item) => (
                  <div
                    key={`${item.loanId}-${item.installmentNumber}`}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{item.loanName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.lenderName} · Installment #{item.installmentNumber}
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#0F2744] dark:text-blue-300">
                        {formatCurrency(item.emiAmount, currency)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-semibold">
                        {item.status === 'Paid' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Paid
                          </span>
                        )}
                        {item.status === 'Overdue' && (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                            <AlertTriangle className="w-3.5 h-3.5" /> Overdue
                          </span>
                        )}
                        {item.status === 'Due Today' && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5" /> Due Today
                          </span>
                        )}
                        {(item.status === 'Upcoming' || item.status === 'Scheduled') && (
                          <span className="text-slate-500">{item.status}</span>
                        )}
                      </span>

                      {item.status === 'Paid' && item.paymentRecord ? (
                        <button
                          type="button"
                          onClick={() =>
                            generatePaymentReceiptPdf(
                              profile,
                              loanMap.get(item.loanId),
                              item.paymentRecord!,
                              currency
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2744] dark:text-blue-200 border border-blue-200 dark:border-blue-800 rounded hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <FileCheck className="w-3.5 h-3.5" />
                          Receipt PDF
                        </button>
                      ) : item.status !== 'Paid' ? (
                        <button
                          type="button"
                          onClick={() => onMarkPaid(item)}
                          className="px-3 py-1 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded"
                        >
                          Mark Paid
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
              {monthLabel} Agenda ({upcomingMonthEvents.length})
            </h3>
            {upcomingMonthEvents.length === 0 ? (
              <p className="text-xs text-slate-500">No EMIs due in {monthLabel}.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto text-xs">
                {upcomingMonthEvents.map((ev) => (
                  <button
                    key={`${ev.loanId}-${ev.installmentNumber}`}
                    type="button"
                    onClick={() => setSelectedDayIso(ev.dueDate)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1 rounded"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{ev.loanName}</div>
                      <div className="font-mono text-slate-500">{ev.dueDate} · #{ev.installmentNumber}</div>
                    </div>
                    <div className="text-right shrink-0 ml-2 font-mono">
                      <div className="font-bold text-slate-900 dark:text-white">{formatCurrency(ev.emiAmount, currency)}</div>
                      <div
                        className={
                          ev.status === 'Paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ev.status === 'Overdue'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-500'
                        }
                      >
                        {ev.status}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
