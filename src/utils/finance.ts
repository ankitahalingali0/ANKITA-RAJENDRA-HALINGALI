import type {
  AmortizationRow,
  CurrencyCode,
  EmiPayment,
  Loan,
  LoanComputedMetrics,
  PrepaymentSimulation,
  ScheduledInstallment,
  UserProfile,
} from '../types';

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string; label: string }> = {
  INR: { symbol: '₹', locale: 'en-IN', label: 'INR (₹)' },
  USD: { symbol: '$', locale: 'en-US', label: 'USD ($)' },
  EUR: { symbol: '€', locale: 'en-IE', label: 'EUR (€)' },
  GBP: { symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
}

export function formatCurrencyExact(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const meta = CURRENCY_META[currency] || CURRENCY_META.INR;
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

export function computeFirstEmiDate(startDateIso: string, emiDueDay: number): Date {
  const start = parseIsoDate(startDateIso);
  const clampedDay = Math.min(28, Math.max(1, Math.round(emiDueDay)));
  // First EMI falls on the next month's due day (or same month if start day <= dueDay - 15)
  const firstMonthOffset = start.getDate() <= Math.max(1, clampedDay - 15) ? 0 : 1;
  return new Date(start.getFullYear(), start.getMonth() + firstMonthOffset, clampedDay);
}

export function addMonthsToDate(baseDate: Date, monthsToAdd: number, dayOverride?: number): string {
  const targetDay = dayOverride ? Math.min(28, Math.max(1, dayOverride)) : Math.min(28, baseDate.getDate());
  const next = new Date(baseDate.getFullYear(), baseDate.getMonth() + monthsToAdd, targetDay);
  return toIsoDate(next);
}

export function calculateEMI(principal: number, annualRate: number, tenureMonths: number): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualRate <= 0) return principal / tenureMonths;
  const r = annualRate / 12 / 100;
  const pow = Math.pow(1 + r, tenureMonths);
  return (principal * r * pow) / (pow - 1);
}

export function buildAmortizationSchedule(
  principal: number,
  annualRate: number,
  tenureMonths: number,
  startDateIso: string,
  emiDueDay: number,
  extraMonthly = 0,
  oneTimeLumpSum = 0,
  annualLumpSum = 0
): AmortizationRow[] {
  if (principal <= 0 || tenureMonths <= 0) return [];
  const baseEmi = calculateEMI(principal, annualRate, tenureMonths);
  const monthlyRate = annualRate / 12 / 100;
  const firstDue = computeFirstEmiDate(startDateIso, emiDueDay);

  const rows: AmortizationRow[] = [];
  let balance = Math.max(0, principal - Math.max(0, oneTimeLumpSum));
  let cumInterest = 0;
  let cumPrincipal = Math.min(principal, Math.max(0, oneTimeLumpSum));

  for (let i = 1; i <= tenureMonths && balance > 0.01; i++) {
    const dueDate = addMonthsToDate(firstDue, i - 1, emiDueDay);
    const interest = balance * monthlyRate;
    const scheduledPrincipal = Math.min(balance, Math.max(0, baseEmi - interest));
    const emiActual = scheduledPrincipal + interest;

    const yearlyExtra = i % 12 === 0 ? Math.max(0, annualLumpSum) : 0;
    const rawExtra = Math.max(0, extraMonthly) + yearlyExtra;
    const extraApplied = Math.min(Math.max(0, balance - scheduledPrincipal), rawExtra);

    const totalPrincipalThisMonth = scheduledPrincipal + extraApplied;
    const closingBalance = Math.max(0, balance - totalPrincipalThisMonth);

    cumInterest += interest;
    cumPrincipal += totalPrincipalThisMonth;

    rows.push({
      installmentNumber: i,
      dueDate,
      openingBalance: balance,
      emi: emiActual,
      extraPayment: extraApplied,
      principalPaid: totalPrincipalThisMonth,
      interestPaid: interest,
      closingBalance,
      cumulativeInterest: cumInterest,
      cumulativePrincipal: cumPrincipal,
    });

    balance = closingBalance;
  }

  return rows;
}

export function computeLoanMetrics(
  loan: Loan,
  allPayments: EmiPayment[],
  todayIso: string = getTodayIso(),
  upcomingWindowDays = 7
): LoanComputedMetrics {
  const loanPayments = allPayments
    .filter((p) => p.loanId === loan.id)
    .sort((a, b) => a.installmentNumber - b.installmentNumber);

  const paymentByInstallment = new Map<number, EmiPayment>();
  for (const p of loanPayments) {
    paymentByInstallment.set(p.installmentNumber, p);
  }

  const baseSchedule = buildAmortizationSchedule(
    loan.principalAmount,
    loan.interestRate,
    loan.tenureMonths,
    loan.startDate,
    loan.emiDueDay
  );

  const monthlyEmi = calculateEMI(loan.principalAmount, loan.interestRate, loan.tenureMonths);
  const scheduledTotalInterest = baseSchedule.reduce((sum, r) => sum + r.interestPaid, 0);
  const scheduledTotalRepayment = loan.principalAmount + scheduledTotalInterest;

  const totalPaidAmount = loanPayments.reduce((sum, p) => sum + p.amountPaid, 0);
  const principalRepaidFromInstallments = loanPayments.reduce((sum, p) => sum + p.principalComponent, 0);
  const extraPrepaidTotal = loanPayments.reduce((sum, p) => sum + (p.extraPrepayment || 0), 0);
  const interestPaid = loanPayments.reduce((sum, p) => sum + p.interestComponent, 0);

  const totalPrincipalReduced = Math.min(
    loan.principalAmount,
    principalRepaidFromInstallments + extraPrepaidTotal
  );
  const remainingBalance =
    loan.status === 'Closed' ? 0 : Math.max(0, loan.principalAmount - totalPrincipalReduced);

  const installments: ScheduledInstallment[] = baseSchedule.map((row) => {
    const paymentRecord = paymentByInstallment.get(row.installmentNumber);
    const daysDelta = diffDaysIso(todayIso, row.dueDate);
    let status: ScheduledInstallment['status'] = 'Scheduled';
    if (paymentRecord || loan.status === 'Closed') {
      status = 'Paid';
    } else if (daysDelta < 0) {
      status = 'Overdue';
    } else if (daysDelta === 0) {
      status = 'Due Today';
    } else if (daysDelta <= upcomingWindowDays) {
      status = 'Upcoming';
    }

    return {
      loanId: loan.id,
      loanName: loan.name,
      loanType: loan.loanType,
      lenderName: loan.lenderName,
      installmentNumber: row.installmentNumber,
      dueDate: row.dueDate,
      emiAmount: row.emi,
      principalComponent: row.principalPaid,
      interestComponent: row.interestPaid,
      status,
      daysDelta,
      paymentRecord,
    };
  });

  const unpaidInstallments = installments.filter((inst) => inst.status !== 'Paid');
  const overdueCount = unpaidInstallments.filter((inst) => inst.status === 'Overdue').length;
  const nextInstallment = unpaidInstallments[0] || null;

  // Estimate remaining months taking extra prepayments into account
  let remainingInstallmentsCount = unpaidInstallments.length;
  let estimatedPayoffDate: string | null =
    unpaidInstallments.length > 0 ? unpaidInstallments[unpaidInstallments.length - 1].dueDate : null;

  if (loan.status === 'Active' && remainingBalance > 0 && monthlyEmi > 0) {
    const startForRemaining = nextInstallment ? nextInstallment.dueDate : todayIso;
    const r = loan.interestRate / 12 / 100;
    if (r === 0) {
      remainingInstallmentsCount = Math.ceil(remainingBalance / monthlyEmi);
    } else if (monthlyEmi > remainingBalance * r) {
      let bal = remainingBalance;
      let count = 0;
      while (bal > 0.5 && count < 600) {
        const interest = bal * r;
        const princ = monthlyEmi - interest;
        bal = Math.max(0, bal - princ);
        count++;
      }
      remainingInstallmentsCount = count;
    }
    if (remainingInstallmentsCount > 0) {
      estimatedPayoffDate = addMonthsToDate(
        parseIsoDate(startForRemaining),
        Math.max(0, remainingInstallmentsCount - 1),
        loan.emiDueDay
      );
    }
  } else if (loan.status === 'Closed' || remainingBalance <= 0.5) {
    remainingInstallmentsCount = 0;
    estimatedPayoffDate = null;
  }

  const repaymentProgressPct =
    loan.principalAmount > 0
      ? Math.min(100, Math.max(0, (totalPrincipalReduced / loan.principalAmount) * 100))
      : 0;

  return {
    loan,
    monthlyEmi,
    scheduledTotalInterest,
    scheduledTotalRepayment,
    totalPaidAmount,
    principalRepaid: totalPrincipalReduced,
    interestPaid,
    extraPrepaidTotal,
    remainingBalance,
    paidInstallmentsCount: loanPayments.length,
    remainingInstallmentsCount,
    overdueCount,
    repaymentProgressPct,
    nextDueDate: nextInstallment ? nextInstallment.dueDate : null,
    nextInstallmentNumber: nextInstallment ? nextInstallment.installmentNumber : null,
    estimatedPayoffDate,
    schedule: baseSchedule,
    installments,
  };
}

export function simulatePrepayment(
  principal: number,
  annualRate: number,
  tenureMonths: number,
  startDateIso: string,
  emiDueDay: number,
  extraMonthly: number,
  annualLumpSum: number,
  oneTimeLumpSum: number
): PrepaymentSimulation {
  const normalSchedule = buildAmortizationSchedule(
    principal,
    annualRate,
    tenureMonths,
    startDateIso,
    emiDueDay,
    0,
    0,
    0
  );
  const earlySchedule = buildAmortizationSchedule(
    principal,
    annualRate,
    tenureMonths,
    startDateIso,
    emiDueDay,
    extraMonthly,
    oneTimeLumpSum,
    annualLumpSum
  );

  const normalTotalInterest =
    normalSchedule.length > 0 ? normalSchedule[normalSchedule.length - 1].cumulativeInterest : 0;
  const earlyTotalInterest =
    earlySchedule.length > 0 ? earlySchedule[earlySchedule.length - 1].cumulativeInterest : 0;

  const normalMonths = normalSchedule.length;
  const earlyMonths = earlySchedule.length;

  return {
    normalMonths,
    earlyMonths,
    monthsSaved: Math.max(0, normalMonths - earlyMonths),
    normalTotalInterest,
    earlyTotalInterest,
    interestSaved: Math.max(0, normalTotalInterest - earlyTotalInterest),
    normalPayoffDate: normalSchedule.length > 0 ? normalSchedule[normalSchedule.length - 1].dueDate : startDateIso,
    earlyPayoffDate: earlySchedule.length > 0 ? earlySchedule[earlySchedule.length - 1].dueDate : startDateIso,
    normalSchedule,
    earlySchedule,
  };
}

export interface FloatingScenarioResult {
  fixedEmi: number;
  fixedTotalInterest: number;
  floatingInitialEmi: number;
  floatingAdjustedEmi: number;
  floatingTotalInterest: number;
  interestDifference: number;
}

export function simulateFixedVsFloating(
  principal: number,
  tenureMonths: number,
  fixedRate: number,
  floatingInitialRate: number,
  rateShiftPct: number,
  shiftAfterMonths: number
): FloatingScenarioResult {
  const fixedEmi = calculateEMI(principal, fixedRate, tenureMonths);
  const fixedSchedule = buildAmortizationSchedule(principal, fixedRate, tenureMonths, getTodayIso(), 5);
  const fixedTotalInterest =
    fixedSchedule.length > 0 ? fixedSchedule[fixedSchedule.length - 1].cumulativeInterest : 0;

  // Simulate floating rate phase 1 then phase 2
  const r1 = floatingInitialRate / 12 / 100;
  const floatingInitialEmi = calculateEMI(principal, floatingInitialRate, tenureMonths);
  let bal = principal;
  let floatingTotalInterest = 0;
  const phase1Months = Math.min(tenureMonths, Math.max(1, shiftAfterMonths));

  for (let i = 1; i <= phase1Months && bal > 0.01; i++) {
    const interest = bal * r1;
    const princ = Math.min(bal, Math.max(0, floatingInitialEmi - interest));
    floatingTotalInterest += interest;
    bal -= princ;
  }

  const remainingMonths = Math.max(0, tenureMonths - phase1Months);
  const shiftedRate = Math.max(0, floatingInitialRate + rateShiftPct);
  const floatingAdjustedEmi =
    remainingMonths > 0 && bal > 0.01 ? calculateEMI(bal, shiftedRate, remainingMonths) : 0;
  const r2 = shiftedRate / 12 / 100;

  for (let i = 1; i <= remainingMonths && bal > 0.01; i++) {
    const interest = bal * r2;
    const princ = Math.min(bal, Math.max(0, floatingAdjustedEmi - interest));
    floatingTotalInterest += interest;
    bal -= princ;
  }

  return {
    fixedEmi,
    fixedTotalInterest,
    floatingInitialEmi,
    floatingAdjustedEmi,
    floatingTotalInterest,
    interestDifference: floatingTotalInterest - fixedTotalInterest,
  };
}

export function generateRepaymentSuggestions(
  metricsList: LoanComputedMetrics[],
  profile: UserProfile | null,
  currency: CurrencyCode
): { title: string; detail: string; category: 'priority' | 'warning' | 'opportunity' }[] {
  const active = metricsList.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0);
  const suggestions: { title: string; detail: string; category: 'priority' | 'warning' | 'opportunity' }[] = [];

  if (active.length === 0) {
    return [
      {
        title: 'Add your first active loan to unlock payoff insights',
        detail:
          'Once your loans and monthly income are recorded, ClearLedger calculates your debt-free date, high-interest priorities, and prepayment savings.',
        category: 'opportunity',
      },
    ];
  }

  const totalOverdue = active.reduce((s, m) => s + m.overdueCount, 0);
  if (totalOverdue > 0) {
    suggestions.push({
      title: `Resolve ${totalOverdue} overdue EMI installment${totalOverdue > 1 ? 's' : ''} immediately`,
      detail:
        'Clearing overdue EMIs first prevents late penalty charges and protects your credit score from negative reporting.',
      category: 'warning',
    });
  }

  const sortedByRate = [...active].sort((a, b) => b.loan.interestRate - a.loan.interestRate);
  const highestRateLoan = sortedByRate[0];
  if (highestRateLoan && active.length > 1) {
    const extraSample = Math.max(1000, Math.round(highestRateLoan.monthlyEmi * 0.2));
    const sim = simulatePrepayment(
      highestRateLoan.remainingBalance,
      highestRateLoan.loan.interestRate,
      Math.max(1, highestRateLoan.remainingInstallmentsCount),
      getTodayIso(),
      highestRateLoan.loan.emiDueDay,
      extraSample,
      0,
      0
    );
    suggestions.push({
      title: `Prioritize "${highestRateLoan.loan.name}" (${highestRateLoan.loan.interestRate}% APR) via Avalanche`,
      detail: `This carries your highest interest rate. Adding ${formatCurrency(
        extraSample,
        currency
      )}/mo extra saves ${formatCurrency(sim.interestSaved, currency)} in interest and cuts ${
        sim.monthsSaved
      } month${sim.monthsSaved === 1 ? '' : 's'} off the tenure.`,
      category: 'priority',
    });
  } else if (highestRateLoan) {
    const extraSample = Math.max(1000, Math.round(highestRateLoan.monthlyEmi * 0.15));
    const sim = simulatePrepayment(
      highestRateLoan.remainingBalance,
      highestRateLoan.loan.interestRate,
      Math.max(1, highestRateLoan.remainingInstallmentsCount),
      getTodayIso(),
      highestRateLoan.loan.emiDueDay,
      extraSample,
      0,
      0
    );
    suggestions.push({
      title: `Accelerate "${highestRateLoan.loan.name}" with a 15% EMI top-up`,
      detail: `Paying an extra ${formatCurrency(extraSample, currency)}/mo reduces your total interest by ${formatCurrency(
        sim.interestSaved,
        currency
      )} and shortens payoff by ${sim.monthsSaved} months.`,
      category: 'opportunity',
    });
  }

  const totalMonthlyEmi = active.reduce((s, m) => s + m.monthlyEmi, 0);
  if (profile && profile.monthlyIncome > 0) {
    const dti = (totalMonthlyEmi / profile.monthlyIncome) * 100;
    if (dti > 40) {
      suggestions.push({
        title: `Debt-to-Income ratio is elevated at ${dti.toFixed(1)}%`,
        detail:
          'Keep total monthly EMIs under 35% of net income where possible. Avoid taking new short-term credit and consider consolidating high-APR loans.',
        category: 'warning',
      });
    } else {
      const surplus = Math.max(0, profile.monthlyIncome - totalMonthlyEmi - profile.monthlyLivingExpenses);
      if (surplus > 0) {
        suggestions.push({
          title: `Allocate 25% of monthly surplus (${formatCurrency(surplus * 0.25, currency)}) to principal`,
          detail: `With a healthy ${dti.toFixed(
            1
          )}% DTI ratio, directing a quarter of your post-expense surplus toward principal compounds interest savings without straining liquidity.`,
          category: 'opportunity',
        });
      }
    }
  }

  return suggestions;
}
