import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AmortizationRow,
  CurrencyCode,
  EmiPayment,
  LoanComputedMetrics,
  UserProfile,
} from '../types';
import { computeBankBreakdown, formatCurrency, getTodayIso } from './finance';

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLoansCsv(
  metricsList: LoanComputedMetrics[],
  payments: EmiPayment[],
  currency: CurrencyCode
) {
  const headers = [
    'Loan Name',
    'Category',
    'Bank Category',
    'Lender',
    'Account No',
    'Rate Type',
    'APR (%)',
    `Principal (${currency})`,
    `Monthly EMI (${currency})`,
    `Total Paid (${currency})`,
    `Remaining Balance (${currency})`,
    'Progress (%)',
    'Next Due Date',
    'Est. Payoff Date',
    'Status',
  ];

  const rows = metricsList.map((m) => [
    m.loan.name,
    m.loan.loanType,
    m.loan.bankCategory || 'Private',
    m.loan.lenderName,
    m.loan.lenderAccountNo || '-',
    m.loan.rateType,
    m.loan.interestRate.toFixed(2),
    Math.round(m.loan.principalAmount),
    Math.round(m.monthlyEmi),
    Math.round(m.totalPaidAmount),
    Math.round(m.remainingBalance),
    m.repaymentProgressPct.toFixed(1),
    m.nextDueDate || '-',
    m.estimatedPayoffDate || '-',
    m.loan.status,
  ]);

  const csvLines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];

  const bankRows = computeBankBreakdown(metricsList);
  if (bankRows.length > 0) {
    csvLines.push('');
    csvLines.push('Bank-Wise Exposure Report');
    csvLines.push(
      ['Bank / Lender', 'Bank Category', 'Loans', `Remaining Balance (${currency})`, `Monthly EMI (${currency})`, 'Weighted APR (%)']
        .map(escapeCsvCell)
        .join(',')
    );
    for (const b of bankRows) {
      csvLines.push(
        [
          b.lenderName,
          b.bankCategory,
          b.loanCount,
          Math.round(b.remainingBalance),
          Math.round(b.monthlyEmi),
          b.weightedApr.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  if (payments.length > 0) {
    csvLines.push('');
    csvLines.push('Payment & Prepayment History');
    csvLines.push(
      ['Loan ID', 'Type', 'Installment #', 'Due Date', 'Paid Date', 'Amount Paid', 'Principal', 'Interest', 'Extra Prepayment', 'Method', 'Reference']
        .map(escapeCsvCell)
        .join(',')
    );
    for (const p of payments) {
      csvLines.push(
        [
          p.loanId,
          p.paymentType || 'EMI',
          p.installmentNumber,
          p.dueDate,
          p.paidDate,
          p.amountPaid.toFixed(2),
          p.principalComponent.toFixed(2),
          p.interestComponent.toFixed(2),
          (p.extraPrepayment || 0).toFixed(2),
          p.paymentMethod,
          p.referenceNo || '-',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `clearledger-loan-report-${getTodayIso()}.csv`);
}

export function exportAmortizationCsv(loanName: string, schedule: AmortizationRow[], currency: CurrencyCode) {
  const headers = [
    'Installment #',
    'Due Date',
    `Opening Balance (${currency})`,
    `EMI (${currency})`,
    `Principal (${currency})`,
    `Interest (${currency})`,
    `Extra Prepayment (${currency})`,
    `Closing Balance (${currency})`,
    `Cumulative Interest (${currency})`,
  ];

  const rows = schedule.map((r) => [
    r.installmentNumber,
    r.dueDate,
    r.openingBalance.toFixed(2),
    r.emi.toFixed(2),
    r.principalPaid.toFixed(2),
    r.interestPaid.toFixed(2),
    r.extraPayment.toFixed(2),
    r.closingBalance.toFixed(2),
    r.cumulativeInterest.toFixed(2),
  ]);

  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  const safeName = loanName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `amortization-${safeName}.csv`);
}

export function generatePortfolioPdfReport(
  profile: UserProfile | null,
  metricsList: LoanComputedMetrics[],
  payments: EmiPayment[],
  currency: CurrencyCode
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const today = getTodayIso();

  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('ClearLedger — Loan & Bank Portfolio Report', 40, 48);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Generated: ${today}  |  Account: ${profile?.displayName || 'User'} (${profile?.email || ''})  |  Currency: ${currency}`,
    40,
    66
  );

  const active = metricsList.filter((m) => m.loan.status === 'Active');
  const totalBorrowed = metricsList.reduce((s, m) => s + m.loan.principalAmount, 0);
  const totalRepaid = metricsList.reduce((s, m) => s + m.totalPaidAmount, 0);
  const totalRemaining = active.reduce((s, m) => s + m.remainingBalance, 0);
  const monthlyCommitment = active.reduce((s, m) => s + m.monthlyEmi, 0);

  autoTable(doc, {
    startY: 84,
    head: [['Total Borrowed', 'Total Repaid', 'Remaining Principal', 'Monthly EMI Commitment', 'Active Loans']],
    body: [
      [
        formatCurrency(totalBorrowed, currency),
        formatCurrency(totalRepaid, currency),
        formatCurrency(totalRemaining, currency),
        formatCurrency(monthlyCommitment, currency),
        String(active.length),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [13, 92, 75], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 10, fontStyle: 'bold', textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  const loanTableStart = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 150;
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Loan-Wise Summary', 40, loanTableStart + 24);

  autoTable(doc, {
    startY: loanTableStart + 32,
    head: [['Loan', 'Bank (Category)', 'Type', 'APR', 'EMI', 'Remaining', 'Progress']],
    body: metricsList.map((m) => [
      m.loan.name,
      `${m.loan.lenderName} (${m.loan.bankCategory || 'Private'})`,
      m.loan.loanType,
      `${m.loan.interestRate.toFixed(2)}%`,
      formatCurrency(m.monthlyEmi, currency),
      formatCurrency(m.remainingBalance, currency),
      `${m.repaymentProgressPct.toFixed(1)}%`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 40, right: 40 },
  });

  const bankRows = computeBankBreakdown(metricsList);
  if (bankRows.length > 0) {
    const bankStart = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 240;
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Bank-Wise Exposure Report', 40, bankStart + 24);

    autoTable(doc, {
      startY: bankStart + 32,
      head: [['Bank / Lender', 'Sector', 'Loans', 'Remaining Balance', 'Monthly EMI', 'Weighted APR']],
      body: bankRows.map((b) => [
        b.lenderName,
        b.bankCategory,
        String(b.loanCount),
        formatCurrency(b.remainingBalance, currency),
        formatCurrency(b.monthlyEmi, currency),
        `${b.weightedApr.toFixed(2)}%`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [13, 92, 75], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  }

  if (payments.length > 0) {
    const payStart = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320;
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Recent Payment & Prepayment History', 40, payStart + 24);

    const loanNameMap = new Map(metricsList.map((m) => [m.loan.id, m.loan.name]));
    const recentPayments = [...payments]
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate))
      .slice(0, 20);

    autoTable(doc, {
      startY: payStart + 32,
      head: [['Loan', 'Type', 'Paid Date', 'Amount', 'Method']],
      body: recentPayments.map((p) => [
        loanNameMap.get(p.loanId) || p.loanId,
        p.paymentType || 'EMI',
        p.paidDate,
        formatCurrency(p.amountPaid, currency),
        p.paymentMethod,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  }

  doc.save(`clearledger-report-${today}.pdf`);
}
