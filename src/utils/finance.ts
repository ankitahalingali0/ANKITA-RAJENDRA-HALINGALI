import type {
  AmortizationRow,
  BankCategory,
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
    if (p.paymentType !== 'Part-Payment' && p.installmentNumber >= 1) {
      paymentByInstallment.set(p.installmentNumber, p);
    }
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

  const totalPrincipalReduced =
    loan.status === 'Closed'
      ? loan.principalAmount
      : Math.min(loan.principalAmount, principalRepaidFromInstallments + extraPrepaidTotal);

  const remainingBalance =
    loan.status === 'Closed' ? 0 : Math.max(0, loan.principalAmount - totalPrincipalReduced);

  const bankCategory: BankCategory = loan.bankCategory || 'Private';

  const installments: ScheduledInstallment[] = baseSchedule.map((row) => {
    const paymentRecord = paymentByInstallment.get(row.installmentNumber);
    const daysDelta = diffDaysIso(todayIso, row.dueDate);
    let status: ScheduledInstallment['status'] = 'Scheduled';
    if (paymentRecord || loan.status === 'Closed' || remainingBalance <= 0.5) {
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
      bankCategory,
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

  let remainingInstallmentsCount = unpaidInstallments.length;
  let estimatedPayoffDate: string | null =
    unpaidInstallments.length > 0 ? unpaidInstallments[unpaidInstallments.length - 1].dueDate : null;

  if (loan.status === 'Active' && remainingBalance > 0.5 && monthlyEmi > 0) {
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
    loan: { ...loan, bankCategory },
    monthlyEmi,
    scheduledTotalInterest,
    scheduledTotalRepayment,
    totalPaidAmount,
    principalRepaid: totalPrincipalReduced,
    interestPaid,
    extraPrepaidTotal,
    remainingBalance,
    paidInstallmentsCount: loanPayments.filter((p) => p.paymentType !== 'Part-Payment').length,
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

export interface FinancialHealthScoreResult {
  totalScore: number; // 0..100
  riskLevel: 'Low Risk' | 'Moderate Risk' | 'Elevated Risk' | 'High Risk';
  dtiRatio: number;
  emiBurdenAfterLiving: number;
  weightedAvgApr: number;
  pillars: {
    label: string;
    score: number;
    max: number;
    detail: string;
  }[];
}

export function computeFinancialHealthScore(
  metricsList: LoanComputedMetrics[],
  profile: UserProfile | null
): FinancialHealthScoreResult {
  const active = metricsList.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0);
  const monthlyEmis = active.reduce((s, m) => s + m.monthlyEmi, 0);
  const totalBalance = active.reduce((s, m) => s + m.remainingBalance, 0);
  const overdueCount = active.reduce((s, m) => s + m.overdueCount, 0);

  const income = profile?.monthlyIncome ?? 0;
  const living = profile?.monthlyLivingExpenses ?? 0;
  const dtiRatio = income > 0 ? (monthlyEmis / income) * 100 : 0;
  const surplus = income - monthlyEmis - living;
  const savingsPct = income > 0 ? (Math.max(0, surplus) / income) * 100 : 0;
  const disposableAfterLiving = Math.max(1, income - living);
  const emiBurdenAfterLiving = income > 0 ? (monthlyEmis / disposableAfterLiving) * 100 : 0;

  const weightedAvgApr =
    totalBalance > 0
      ? active.reduce((s, m) => s + m.loan.interestRate * m.remainingBalance, 0) / totalBalance
      : 0;

  // Pillar 1: DTI Strength (40 pts)
  let dtiPts = 4;
  if (income <= 0) dtiPts = active.length === 0 ? 30 : 15;
  else if (dtiRatio <= 20) dtiPts = 40;
  else if (dtiRatio <= 30) dtiPts = 34;
  else if (dtiRatio <= 40) dtiPts = 24;
  else if (dtiRatio <= 50) dtiPts = 14;

  // Pillar 2: Payment Discipline (25 pts)
  let disciplinePts = 25;
  if (overdueCount === 1) disciplinePts = 14;
  else if (overdueCount >= 2) disciplinePts = 4;

  // Pillar 3: Savings Surplus (20 pts)
  let surplusPts = 4;
  if (income <= 0) surplusPts = 10;
  else if (savingsPct >= 25) surplusPts = 20;
  else if (savingsPct >= 15) surplusPts = 15;
  else if (savingsPct >= 5) surplusPts = 10;

  // Pillar 4: Interest Cost Efficiency (15 pts)
  let ratePts = 15;
  if (weightedAvgApr > 13) ratePts = 5;
  else if (weightedAvgApr > 10) ratePts = 10;

  const totalScore = Math.min(100, Math.max(0, dtiPts + disciplinePts + surplusPts + ratePts));
  let riskLevel: FinancialHealthScoreResult['riskLevel'] = 'Low Risk';
  if (totalScore < 45) riskLevel = 'High Risk';
  else if (totalScore < 65) riskLevel = 'Elevated Risk';
  else if (totalScore < 80) riskLevel = 'Moderate Risk';

  return {
    totalScore,
    riskLevel,
    dtiRatio,
    emiBurdenAfterLiving,
    weightedAvgApr,
    pillars: [
      {
        label: 'Debt-to-Income Strength',
        score: dtiPts,
        max: 40,
        detail: income > 0 ? `${dtiRatio.toFixed(1)}% DTI` : 'Set monthly income',
      },
      {
        label: 'On-Time Payment Record',
        score: disciplinePts,
        max: 25,
        detail: overdueCount === 0 ? 'Zero overdue EMIs' : `${overdueCount} overdue EMI(s)`,
      },
      {
        label: 'Post-EMI Surplus Buffer',
        score: surplusPts,
        max: 20,
        detail: income > 0 ? `${savingsPct.toFixed(1)}% monthly surplus` : 'Pending cashflow',
      },
      {
        label: 'Interest Rate Efficiency',
        score: ratePts,
        max: 15,
        detail: totalBalance > 0 ? `${weightedAvgApr.toFixed(2)}% weighted APR` : 'No active debt',
      },
    ],
  };
}

export interface FutureEmiTimelinePoint {
  yearOffset: number;
  yearLabel: string;
  monthlyEmiBurden: number;
  remainingPrincipal: number;
  activeLoanCount: number;
}

export interface PortfolioPredictionResult {
  baselineDebtFreeDate: string | null;
  acceleratedDebtFreeDate: string | null;
  monthsSavedWithExtra: number;
  totalFutureInterestBaseline: number;
  totalFutureInterestAccelerated: number;
  interestSavedWithExtra: number;
  timeline: FutureEmiTimelinePoint[];
}

export function computePortfolioPredictions(
  metricsList: LoanComputedMetrics[],
  extraMonthlyBudget = 0
): PortfolioPredictionResult {
  const active = metricsList.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0.5);
  if (active.length === 0) {
    return {
      baselineDebtFreeDate: null,
      acceleratedDebtFreeDate: null,
      monthsSavedWithExtra: 0,
      totalFutureInterestBaseline: 0,
      totalFutureInterestAccelerated: 0,
      interestSavedWithExtra: 0,
      timeline: [],
    };
  }

  const today = parseIsoDate(getTodayIso());
  const startYear = today.getFullYear();

  // Baseline month-by-month simulation across all active loans
  const statesBase = active.map((m) => ({
    bal: m.remainingBalance,
    rate: m.loan.interestRate / 12 / 100,
    emi: m.monthlyEmi,
  }));

  let baseMonths = 0;
  let baseInterest = 0;
  const timeline: FutureEmiTimelinePoint[] = [
    {
      yearOffset: 0,
      yearLabel: String(startYear),
      monthlyEmiBurden: active.reduce((s, m) => s + m.monthlyEmi, 0),
      remainingPrincipal: active.reduce((s, m) => s + m.remainingBalance, 0),
      activeLoanCount: active.length,
    },
  ];

  while (statesBase.some((s) => s.bal > 0.5) && baseMonths < 600) {
    baseMonths++;
    for (const s of statesBase) {
      if (s.bal <= 0.5) continue;
      const interest = s.bal * s.rate;
      const princ = Math.min(s.bal, Math.max(0, s.emi - interest));
      baseInterest += interest;
      s.bal = Math.max(0, s.bal - princ);
    }
    if (baseMonths % 12 === 0 || !statesBase.some((s) => s.bal > 0.5)) {
      const remBal = statesBase.reduce((sum, s) => sum + s.bal, 0);
      const remCount = statesBase.filter((s) => s.bal > 0.5).length;
      const remEmi = statesBase.reduce((sum, s) => (s.bal > 0.5 ? sum + s.emi : sum), 0);
      const yrOff = Math.ceil(baseMonths / 12);
      timeline.push({
        yearOffset: yrOff,
        yearLabel: String(startYear + yrOff),
        monthlyEmiBurden: remEmi,
        remainingPrincipal: remBal,
        activeLoanCount: remCount,
      });
    }
  }

  // Accelerated Avalanche simulation (freed EMIs + extraMonthlyBudget roll into highest APR remaining loan)
  const statesAcc = [...active]
    .sort((a, b) => b.loan.interestRate - a.loan.interestRate)
    .map((m) => ({
      bal: m.remainingBalance,
      rate: m.loan.interestRate / 12 / 100,
      emi: m.monthlyEmi,
    }));

  const totalNormalEmiPool = statesAcc.reduce((s, x) => s + x.emi, 0) + Math.max(0, extraMonthlyBudget);
  let accMonths = 0;
  let accInterest = 0;

  while (statesAcc.some((s) => s.bal > 0.5) && accMonths < 600) {
    accMonths++;
    let remainingPool = totalNormalEmiPool;

    // Pay minimum EMIs first
    for (const s of statesAcc) {
      if (s.bal <= 0.5) continue;
      const interest = s.bal * s.rate;
      const requiredMin = Math.min(s.bal + interest, s.emi);
      const princ = Math.max(0, requiredMin - interest);
      accInterest += interest;
      s.bal = Math.max(0, s.bal - princ);
      remainingPool = Math.max(0, remainingPool - requiredMin);
    }

    // Apply surplus pool (freed EMIs + extra budget) to highest APR loan
    for (const s of statesAcc) {
      if (s.bal <= 0.5 || remainingPool <= 0.01) continue;
      const extra = Math.min(s.bal, remainingPool);
      s.bal = Math.max(0, s.bal - extra);
      remainingPool -= extra;
    }
  }

  const baselineDebtFreeDate = addMonthsToDate(today, baseMonths);
  const acceleratedDebtFreeDate = addMonthsToDate(today, accMonths);

  return {
    baselineDebtFreeDate,
    acceleratedDebtFreeDate,
    monthsSavedWithExtra: Math.max(0, baseMonths - accMonths),
    totalFutureInterestBaseline: baseInterest,
    totalFutureInterestAccelerated: accInterest,
    interestSavedWithExtra: Math.max(0, baseInterest - accInterest),
    timeline,
  };
}

export interface BankSummaryRow {
  lenderName: string;
  bankCategory: BankCategory;
  loanCount: number;
  totalPrincipal: number;
  remainingBalance: number;
  monthlyEmi: number;
  weightedApr: number;
}

export function computeBankBreakdown(metricsList: LoanComputedMetrics[]): BankSummaryRow[] {
  const map = new Map<
    string,
    {
      lenderName: string;
      bankCategory: BankCategory;
      loanCount: number;
      totalPrincipal: number;
      remainingBalance: number;
      monthlyEmi: number;
      weightedAprNumerator: number;
    }
  >();

  for (const m of metricsList) {
    const cat = m.loan.bankCategory || 'Private';
    const key = `${m.loan.lenderName}__${cat}`;
    const existing = map.get(key) || {
      lenderName: m.loan.lenderName,
      bankCategory: cat,
      loanCount: 0,
      totalPrincipal: 0,
      remainingBalance: 0,
      monthlyEmi: 0,
      weightedAprNumerator: 0,
    };
    existing.loanCount += 1;
    existing.totalPrincipal += m.loan.principalAmount;
    if (m.loan.status === 'Active') {
      existing.remainingBalance += m.remainingBalance;
      existing.monthlyEmi += m.monthlyEmi;
      existing.weightedAprNumerator += m.loan.interestRate * m.remainingBalance;
    }
    map.set(key, existing);
  }

  return Array.from(map.values())
    .map((r) => ({
      lenderName: r.lenderName,
      bankCategory: r.bankCategory,
      loanCount: r.loanCount,
      totalPrincipal: r.totalPrincipal,
      remainingBalance: r.remainingBalance,
      monthlyEmi: r.monthlyEmi,
      weightedApr: r.remainingBalance > 0 ? r.weightedAprNumerator / r.remainingBalance : 0,
    }))
    .sort((a, b) => b.remainingBalance - a.remainingBalance);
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
      detail: `Held with ${highestRateLoan.loan.lenderName} (${highestRateLoan.loan.bankCategory || 'Private'}). Adding ${formatCurrency(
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

export interface BalanceTransferResult {
  remainingMonths: number;
  currentMonthlyEmi: number;
  newMonthlyEmi: number;
  monthlyEmiSavings: number;
  currentRemainingInterest: number;
  newTotalInterest: number;
  switchingCosts: number;
  netInterestSavings: number;
  breakEvenMonths: number;
  recommended: boolean;
}

export function computeBalanceTransfer(
  outstandingPrincipal: number,
  currentAnnualRate: number,
  remainingMonths: number,
  newAnnualRate: number,
  foreclosurePenaltyPct: number,
  newProcessingFee: number
): BalanceTransferResult {
  const p = Math.max(0, outstandingPrincipal);
  const m = Math.max(1, Math.round(remainingMonths));
  const currentMonthlyEmi = calculateEMI(p, currentAnnualRate, m);
  const newMonthlyEmi = calculateEMI(p, newAnnualRate, m);
  const currentRemainingInterest = Math.max(0, currentMonthlyEmi * m - p);
  const newTotalInterest = Math.max(0, newMonthlyEmi * m - p);
  const switchingCosts = p * (Math.max(0, foreclosurePenaltyPct) / 100) + Math.max(0, newProcessingFee);
  const netInterestSavings = currentRemainingInterest - newTotalInterest - switchingCosts;
  const monthlyEmiSavings = currentMonthlyEmi - newMonthlyEmi;
  const breakEvenMonths =
    monthlyEmiSavings > 1 ? Math.ceil(switchingCosts / monthlyEmiSavings) : switchingCosts === 0 ? 0 : m;

  return {
    remainingMonths: m,
    currentMonthlyEmi,
    newMonthlyEmi,
    monthlyEmiSavings,
    currentRemainingInterest,
    newTotalInterest,
    switchingCosts,
    netInterestSavings,
    breakEvenMonths,
    recommended: netInterestSavings > 0,
  };
}

export interface LoanEligibilityResult {
  maxSafeMonthlyEmi: number;
  availableEmiHeadroom: number;
  maxEligibleLoanAmount: number;
  projectedDtiAfterNewLoan: number;
  tier: 'High Eligibility' | 'Moderate Eligibility' | 'Limited Eligibility';
}

export function computeLoanEligibility(
  monthlyIncome: number,
  existingMonthlyEmis: number,
  maxFoirPct: number,
  proposedAnnualRate: number,
  proposedTenureMonths: number
): LoanEligibilityResult {
  const safeIncome = Math.max(0, monthlyIncome);
  const foirRatio = Math.min(75, Math.max(20, maxFoirPct)) / 100;
  const maxSafeMonthlyEmi = safeIncome * foirRatio;
  const availableEmiHeadroom = Math.max(0, maxSafeMonthlyEmi - Math.max(0, existingMonthlyEmis));

  const r = Math.max(0, proposedAnnualRate) / 12 / 100;
  const n = Math.max(1, Math.round(proposedTenureMonths));
  let maxEligibleLoanAmount = 0;
  if (availableEmiHeadroom > 0) {
    if (r === 0) {
      maxEligibleLoanAmount = availableEmiHeadroom * n;
    } else {
      const pow = Math.pow(1 + r, n);
      maxEligibleLoanAmount = (availableEmiHeadroom * (pow - 1)) / (r * pow);
    }
  }

  const projectedDtiAfterNewLoan = safeIncome > 0 ? ((existingMonthlyEmis + availableEmiHeadroom) / safeIncome) * 100 : 0;
  let tier: LoanEligibilityResult['tier'] = 'Limited Eligibility';
  if (availableEmiHeadroom >= safeIncome * 0.18 && maxEligibleLoanAmount > 0) tier = 'High Eligibility';
  else if (availableEmiHeadroom >= safeIncome * 0.08 && maxEligibleLoanAmount > 0) tier = 'Moderate Eligibility';

  return {
    maxSafeMonthlyEmi,
    availableEmiHeadroom,
    maxEligibleLoanAmount,
    projectedDtiAfterNewLoan,
    tier,
  };
}

export interface StressTestResult {
  stressedIncome: number;
  baseMonthlyEmi: number;
  stressedMonthlyEmi: number;
  emiIncreaseFromRateHike: number;
  stressedTotalOutflow: number;
  stressedSurplus: number;
  stressedDtiPct: number;
  emergencyRunwayMonths: number | null;
  status: 'Resilient' | 'Strained' | 'Critical Default Risk';
  impactedLoans: {
    loanName: string;
    lenderName: string;
    rateType: string;
    baseEmi: number;
    stressedEmi: number;
    delta: number;
  }[];
}

export function computeStressTest(
  metricsList: LoanComputedMetrics[],
  monthlyIncome: number,
  monthlyLivingExpenses: number,
  liquidEmergencyFund: number,
  incomeDropPct: number,
  floatingRateHikePct: number,
  monthlyExpenseShock: number
): StressTestResult {
  const active = metricsList.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0.5);
  const stressedIncome = Math.max(0, monthlyIncome * (1 - Math.max(0, Math.min(90, incomeDropPct)) / 100));

  let baseMonthlyEmi = 0;
  let stressedMonthlyEmi = 0;
  const impactedLoans = active.map((m) => {
    baseMonthlyEmi += m.monthlyEmi;
    const remMonths = Math.max(1, m.remainingInstallmentsCount || m.loan.tenureMonths);
    const stressedEmi =
      m.loan.rateType === 'Floating'
        ? calculateEMI(m.remainingBalance, m.loan.interestRate + Math.max(0, floatingRateHikePct), remMonths)
        : m.monthlyEmi;
    stressedMonthlyEmi += stressedEmi;
    return {
      loanName: m.loan.name,
      lenderName: m.loan.lenderName,
      rateType: m.loan.rateType,
      baseEmi: m.monthlyEmi,
      stressedEmi,
      delta: stressedEmi - m.monthlyEmi,
    };
  });

  const stressedTotalOutflow = stressedMonthlyEmi + Math.max(0, monthlyLivingExpenses) + Math.max(0, monthlyExpenseShock);
  const stressedSurplus = stressedIncome - stressedTotalOutflow;
  const stressedDtiPct = stressedIncome > 0 ? (stressedMonthlyEmi / stressedIncome) * 100 : stressedMonthlyEmi > 0 ? 100 : 0;
  const emergencyRunwayMonths =
    stressedSurplus < 0 ? Math.max(0, liquidEmergencyFund / Math.abs(stressedSurplus)) : null;

  let status: StressTestResult['status'] = 'Resilient';
  if (stressedSurplus < 0 && (emergencyRunwayMonths === null || emergencyRunwayMonths < 3)) {
    status = 'Critical Default Risk';
  } else if (stressedSurplus < 0 || stressedDtiPct > 45) {
    status = 'Strained';
  }

  return {
    stressedIncome,
    baseMonthlyEmi,
    stressedMonthlyEmi,
    emiIncreaseFromRateHike: Math.max(0, stressedMonthlyEmi - baseMonthlyEmi),
    stressedTotalOutflow,
    stressedSurplus,
    stressedDtiPct,
    emergencyRunwayMonths,
    status,
    impactedLoans,
  };
}

export interface PriorityLoanRank {
  rank: number;
  loanId: string;
  loanName: string;
  lenderName: string;
  bankCategory: BankCategory;
  interestRate: number;
  remainingBalance: number;
  monthlyEmi: number;
  overdueCount: number;
  recommendedExtra: number;
  rationale: string;
}

export interface RepaymentPriorityComparison {
  strategy: 'avalanche' | 'snowball' | 'risk-weighted';
  label: string;
  monthsToDebtFree: number;
  monthsSavedVsBaseline: number;
  totalInterestPaid: number;
  interestSavedVsBaseline: number;
  rankedLoans: PriorityLoanRank[];
}

export function computeRepaymentPriorityPlan(
  metricsList: LoanComputedMetrics[],
  extraMonthlyBudget: number
): RepaymentPriorityComparison[] {
  const active = metricsList.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0.5);
  if (active.length === 0) return [];

  const simulateOrder = (
    strategy: 'avalanche' | 'snowball' | 'risk-weighted',
    label: string,
    sorter: (a: LoanComputedMetrics, b: LoanComputedMetrics) => number
  ): RepaymentPriorityComparison => {
    const ordered = [...active].sort(sorter);
    const statesBase = ordered.map((m) => ({
      bal: m.remainingBalance,
      rate: m.loan.interestRate / 12 / 100,
      emi: m.monthlyEmi,
    }));
    let baseMonths = 0;
    let baseInterest = 0;
    while (statesBase.some((s) => s.bal > 0.5) && baseMonths < 600) {
      baseMonths++;
      for (const s of statesBase) {
        if (s.bal <= 0.5) continue;
        const interest = s.bal * s.rate;
        const princ = Math.min(s.bal, Math.max(0, s.emi - interest));
        baseInterest += interest;
        s.bal = Math.max(0, s.bal - princ);
      }
    }

    const states = ordered.map((m) => ({
      bal: m.remainingBalance,
      rate: m.loan.interestRate / 12 / 100,
      emi: m.monthlyEmi,
    }));
    const pool = states.reduce((sum, s) => sum + s.emi, 0) + Math.max(0, extraMonthlyBudget);
    let accMonths = 0;
    let accInterest = 0;
    while (states.some((s) => s.bal > 0.5) && accMonths < 600) {
      accMonths++;
      let remainingPool = pool;
      for (const s of states) {
        if (s.bal <= 0.5) continue;
        const interest = s.bal * s.rate;
        const req = Math.min(s.bal + interest, s.emi);
        const princ = Math.max(0, req - interest);
        accInterest += interest;
        s.bal = Math.max(0, s.bal - princ);
        remainingPool = Math.max(0, remainingPool - req);
      }
      for (const s of states) {
        if (s.bal <= 0.5 || remainingPool <= 0.01) continue;
        const extra = Math.min(s.bal, remainingPool);
        s.bal = Math.max(0, s.bal - extra);
        remainingPool -= extra;
      }
    }

    const rankedLoans: PriorityLoanRank[] = ordered.map((m, idx) => ({
      rank: idx + 1,
      loanId: m.loan.id,
      loanName: m.loan.name,
      lenderName: m.loan.lenderName,
      bankCategory: m.loan.bankCategory || 'Private',
      interestRate: m.loan.interestRate,
      remainingBalance: m.remainingBalance,
      monthlyEmi: m.monthlyEmi,
      overdueCount: m.overdueCount,
      recommendedExtra: idx === 0 ? Math.max(0, extraMonthlyBudget) : 0,
      rationale:
        strategy === 'avalanche'
          ? `Highest interest cost (${m.loan.interestRate.toFixed(2)}% APR)`
          : strategy === 'snowball'
          ? `Quickest balance closure (${Math.round(m.remainingBalance).toLocaleString()} rem)`
          : m.overdueCount > 0
          ? `${m.overdueCount} overdue EMI(s) hurting credit standing`
          : `Risk-adjusted priority (${m.loan.interestRate.toFixed(2)}% APR)`,
    }));

    return {
      strategy,
      label,
      monthsToDebtFree: accMonths,
      monthsSavedVsBaseline: Math.max(0, baseMonths - accMonths),
      totalInterestPaid: accInterest,
      interestSavedVsBaseline: Math.max(0, baseInterest - accInterest),
      rankedLoans,
    };
  };

  return [
    simulateOrder('avalanche', 'Avalanche (Minimize Interest)', (a, b) => b.loan.interestRate - a.loan.interestRate),
    simulateOrder('snowball', 'Snowball (Fastest Payoffs)', (a, b) => a.remainingBalance - b.remainingBalance),
    simulateOrder('risk-weighted', 'Risk-Weighted (Overdue + High APR)', (a, b) => {
      if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
      return b.loan.interestRate * 2 - a.loan.interestRate * 2;
    }),
  ];
}

export interface MissedEmiRecoveryPlan {
  missedCount: number;
  missedPrincipalAndInterest: number;
  estimatedLatePenalty: number;
  totalArrearsDue: number;
  immediateClearanceCost: number;
  catchUp3MonthAddition: number;
  catchUp6MonthAddition: number;
  extendedTenureMonthsAdded: number;
  extraRestructuringInterest: number;
  steps: string[];
}

export function computeMissedEmiRecoveryPlan(
  monthlyEmi: number,
  remainingBalance: number,
  annualInterestRate: number,
  missedCount: number,
  penalMonthlyPct: number,
  flatBounceFee: number
): MissedEmiRecoveryPlan {
  const count = Math.max(1, Math.round(missedCount));
  const missedAmount = monthlyEmi * count;
  const penalMonthly = Math.max(0, penalMonthlyPct) / 100;
  // Approximate compounded penalty across missed cycles
  let penaltyInterest = 0;
  for (let i = 1; i <= count; i++) {
    penaltyInterest += monthlyEmi * penalMonthly * i;
  }
  const bounceFees = Math.max(0, flatBounceFee) * count;
  const estimatedLatePenalty = penaltyInterest + bounceFees;
  const totalArrearsDue = missedAmount + estimatedLatePenalty;

  const catchUp3MonthAddition = totalArrearsDue / 3;
  const catchUp6MonthAddition = totalArrearsDue / 6;

  // Estimate cost if arrears are capitalized into principal & extended by missed months
  const monthlyRate = Math.max(0, annualInterestRate) / 12 / 100;
  const extraRestructuringInterest = totalArrearsDue * monthlyRate * Math.max(6, count * 3);

  return {
    missedCount: count,
    missedPrincipalAndInterest: missedAmount,
    estimatedLatePenalty,
    totalArrearsDue,
    immediateClearanceCost: totalArrearsDue,
    catchUp3MonthAddition,
    catchUp6MonthAddition,
    extendedTenureMonthsAdded: count + (monthlyRate > 0 ? 1 : 0),
    extraRestructuringInterest,
    steps: [
      'Contact bank branch/nodal desk immediately to waive or cap penal interest charges before NPA reporting (90-day mark).',
      'Clear overdue installment #1 first to reset consecutive delinquency counters on CIBIL/credit bureau.',
      'Enable NACH / UPI AutoPay mandate from your primary salary account with a 3-day balance buffer.',
      'Choose either the 3-month catch-up top-up or a formal tenure extension if monthly surplus cannot cover arrears.',
    ],
  };
}

export type LifeEventType = 'job-loss' | 'medical-emergency' | 'annual-bonus' | 'salary-hike' | 'new-loan';

export interface LifeEventSimulationResult {
  eventType: LifeEventType;
  baselineSurplus: number;
  postEventSurplus: number;
  postEventDtiPct: number;
  bufferMonthsRemaining: number | null;
  baselineDebtFreeDate: string | null;
  postEventDebtFreeDate: string | null;
  interestImpact: number;
  summary: string;
}

export function computeLifeEventSimulation(
  metricsList: LoanComputedMetrics[],
  monthlyIncome: number,
  monthlyLivingExpenses: number,
  savingsBuffer: number,
  eventType: LifeEventType,
  eventAmount: number,
  eventDurationMonths: number,
  newLoanRate = 9.2,
  newLoanTenureMonths = 60
): LifeEventSimulationResult {
  const active = metricsList.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0.5);
  const baseEmi = active.reduce((s, m) => s + m.monthlyEmi, 0);
  const baselineSurplus = monthlyIncome - baseEmi - monthlyLivingExpenses;
  const basePred = computePortfolioPredictions(metricsList, 0);

  let postEventSurplus = baselineSurplus;
  let postEventDtiPct = monthlyIncome > 0 ? (baseEmi / monthlyIncome) * 100 : 0;
  let bufferMonthsRemaining: number | null = null;
  let postEventDebtFreeDate = basePred.baselineDebtFreeDate;
  let interestImpact = 0;
  let summary = '';

  if (eventType === 'job-loss') {
    const gapMonths = Math.max(1, Math.round(eventDurationMonths));
    const monthlyBurn = baseEmi + monthlyLivingExpenses;
    const totalNeeded = monthlyBurn * gapMonths;
    postEventSurplus = -monthlyBurn;
    postEventDtiPct = 100;
    bufferMonthsRemaining = monthlyBurn > 0 ? savingsBuffer / monthlyBurn : 0;
    const shortfall = Math.max(0, totalNeeded - savingsBuffer);
    interestImpact = shortfall * 0.12;
    summary =
      savingsBuffer >= totalNeeded
        ? `Your liquid buffer covers all ${gapMonths} months of EMIs and living costs without missed payments.`
        : `Savings run short after ${bufferMonthsRemaining.toFixed(1)} months; arrange temporary bridge liquidity or request a lender moratorium.`;
  } else if (eventType === 'medical-emergency') {
    const remainingBuffer = savingsBuffer - Math.max(0, eventAmount);
    const monthlyOut = baseEmi + monthlyLivingExpenses;
    bufferMonthsRemaining = remainingBuffer > 0 && monthlyOut > 0 ? remainingBuffer / monthlyOut : 0;
    postEventSurplus = baselineSurplus;
    summary =
      remainingBuffer >= 0
        ? `Emergency expense absorbs part of your reserve, leaving ${bufferMonthsRemaining.toFixed(1)} months of cash runway.`
        : `Expense exceeds liquid savings; financing the gap at ~12% personal loan rates adds interest burden.`;
    if (remainingBuffer < 0) {
      const gapEmi = calculateEMI(Math.abs(remainingBuffer), 12, 36);
      postEventSurplus = baselineSurplus - gapEmi;
      postEventDtiPct = monthlyIncome > 0 ? ((baseEmi + gapEmi) / monthlyIncome) * 100 : 0;
      interestImpact = gapEmi * 36 - Math.abs(remainingBuffer);
    }
  } else if (eventType === 'annual-bonus') {
    // Apply bonus toward highest APR loan via extra monthly equivalent or lump sum
    const sorted = [...active].sort((a, b) => b.loan.interestRate - a.loan.interestRate);
    if (sorted.length > 0) {
      const target = sorted[0];
      const sim = simulatePrepayment(
        target.remainingBalance,
        target.loan.interestRate,
        Math.max(1, target.remainingInstallmentsCount),
        getTodayIso(),
        target.loan.emiDueDay,
        0,
        0,
        Math.max(0, eventAmount)
      );
      interestImpact = -sim.interestSaved;
      postEventDebtFreeDate = sim.earlyPayoffDate;
      summary = `Directing this windfall to "${target.loan.name}" saves ${Math.round(sim.interestSaved).toLocaleString()} in interest and cuts ${sim.monthsSaved} months.`;
    } else {
      summary = 'No active loans found; bonus adds directly to net investment reserves.';
    }
  } else if (eventType === 'salary-hike') {
    const newIncome = monthlyIncome + Math.max(0, eventAmount);
    const extraForDebt = Math.max(0, eventAmount) * 0.5;
    const accPred = computePortfolioPredictions(metricsList, extraForDebt);
    postEventSurplus = newIncome - baseEmi - monthlyLivingExpenses;
    postEventDtiPct = newIncome > 0 ? (baseEmi / newIncome) * 100 : 0;
    postEventDebtFreeDate = accPred.acceleratedDebtFreeDate;
    interestImpact = -accPred.interestSavedWithExtra;
    summary = `Channeling 50% of your raise (${Math.round(extraForDebt).toLocaleString()}/mo) cuts ${accPred.monthsSavedWithExtra} months off total payoff.`;
  } else if (eventType === 'new-loan') {
    const newEmi = calculateEMI(Math.max(0, eventAmount), newLoanRate, Math.max(1, newLoanTenureMonths));
    postEventSurplus = baselineSurplus - newEmi;
    postEventDtiPct = monthlyIncome > 0 ? ((baseEmi + newEmi) / monthlyIncome) * 100 : 0;
    interestImpact = Math.max(0, newEmi * Math.max(1, newLoanTenureMonths) - Math.max(0, eventAmount));
    summary = `Adding this loan raises monthly EMI commitments by ${Math.round(newEmi).toLocaleString()}/mo (${postEventDtiPct.toFixed(1)}% DTI).`;
  }

  return {
    eventType,
    baselineSurplus,
    postEventSurplus,
    postEventDtiPct,
    bufferMonthsRemaining,
    baselineDebtFreeDate: basePred.baselineDebtFreeDate,
    postEventDebtFreeDate,
    interestImpact,
    summary,
  };
}

