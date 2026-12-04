import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type {
  AmortizationRow,
  ClosureCertificate,
  CurrencyCode,
  EmiPayment,
  Loan,
  LoanComputedMetrics,
  UserProfile,
} from '../types';
import { computeBankBreakdown, formatCurrency, formatCurrencyExact, getTodayIso } from './finance';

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

export function exportLoansExcel(
  metricsList: LoanComputedMetrics[],
  payments: EmiPayment[],
  closureCertificates: ClosureCertificate[],
  currency: CurrencyCode
) {
  const wb = XLSX.utils.book_new();

  const loanRows = metricsList.map((m) => ({
    'Loan Name': m.loan.name,
    Category: m.loan.loanType,
    'Bank Sector': m.loan.bankCategory || 'Private',
    'Bank / Lender': m.loan.lenderName,
    'Account No': m.loan.lenderAccountNo || '-',
    'Rate Type': m.loan.rateType,
    'APR (%)': Number(m.loan.interestRate.toFixed(2)),
    [`Principal (${currency})`]: Math.round(m.loan.principalAmount),
    [`Monthly EMI (${currency})`]: Math.round(m.monthlyEmi),
    [`Total Paid (${currency})`]: Math.round(m.totalPaidAmount),
    [`Remaining Balance (${currency})`]: Math.round(m.remainingBalance),
    'Progress (%)': Number(m.repaymentProgressPct.toFixed(1)),
    'Next Due Date': m.nextDueDate || '-',
    'Est. Payoff Date': m.estimatedPayoffDate || '-',
    Status: m.loan.status,
  }));
  const wsLoans = XLSX.utils.json_to_sheet(loanRows.length ? loanRows : [{ Info: 'No loans recorded yet' }]);
  XLSX.utils.book_append_sheet(wb, wsLoans, 'Loan Portfolio');

  const bankRows = computeBankBreakdown(metricsList).map((b) => ({
    'Bank / Lender': b.lenderName,
    Sector: b.bankCategory,
    'Loan Count': b.loanCount,
    [`Total Sanctioned (${currency})`]: Math.round(b.totalPrincipal),
    [`Remaining Balance (${currency})`]: Math.round(b.remainingBalance),
    [`Monthly EMI (${currency})`]: Math.round(b.monthlyEmi),
    'Weighted APR (%)': Number(b.weightedApr.toFixed(2)),
  }));
  const wsBanks = XLSX.utils.json_to_sheet(bankRows.length ? bankRows : [{ Info: 'No bank exposure data' }]);
  XLSX.utils.book_append_sheet(wb, wsBanks, 'Bank Exposure');

  const loanNameMap = new Map(metricsList.map((m) => [m.loan.id, m.loan.name]));
  const paymentRows = payments.map((p) => ({
    'Loan Name': loanNameMap.get(p.loanId) || p.loanId,
    Type: p.paymentType || 'EMI',
    'Installment #': p.installmentNumber,
    'Due Date': p.dueDate,
    'Paid Date': p.paidDate,
    [`Amount Paid (${currency})`]: Number(p.amountPaid.toFixed(2)),
    [`Principal (${currency})`]: Number(p.principalComponent.toFixed(2)),
    [`Interest (${currency})`]: Number(p.interestComponent.toFixed(2)),
    [`Extra Prepayment (${currency})`]: Number((p.extraPrepayment || 0).toFixed(2)),
    Method: p.paymentMethod,
    Reference: p.referenceNo || '-',
  }));
  const wsPayments = XLSX.utils.json_to_sheet(paymentRows.length ? paymentRows : [{ Info: 'No payments logged yet' }]);
  XLSX.utils.book_append_sheet(wb, wsPayments, 'EMI Payment Ledger');

  if (closureCertificates.length > 0) {
    const certRows = closureCertificates.map((c) => ({
      'Certificate No': c.certificateNo,
      'Loan Name': loanNameMap.get(c.loanId) || c.loanId,
      Bank: c.lenderName,
      'Closure Date': c.closureDate,
      [`Settlement (${currency})`]: Math.round(c.settlementAmount),
      'NOC Status': c.nocStatus,
      Notes: c.notes || '-',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(certRows), 'Closure Certificates');
  }

  const wbArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbArray], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `clearledger-report-${getTodayIso()}.xlsx`);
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

  // Navy Blue Banner Header
  doc.setFillColor(15, 39, 68);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('ClearLedger — Loan & Banking Portfolio Statement', 40, 36);

  doc.setFontSize(9.5);
  doc.setTextColor(191, 219, 254);
  doc.text(
    `Generated: ${today}  |  Account: ${profile?.displayName || 'User'} (${profile?.email || ''})  |  Currency: ${currency}`,
    40,
    56
  );

  const active = metricsList.filter((m) => m.loan.status === 'Active');
  const totalBorrowed = metricsList.reduce((s, m) => s + m.loan.principalAmount, 0);
  const totalRepaid = metricsList.reduce((s, m) => s + m.totalPaidAmount, 0);
  const totalRemaining = active.reduce((s, m) => s + m.remainingBalance, 0);
  const monthlyCommitment = active.reduce((s, m) => s + m.monthlyEmi, 0);

  autoTable(doc, {
    startY: 96,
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
    headStyles: { fillColor: [15, 39, 68], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 10, fontStyle: 'bold', textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  const loanTableStart = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 160;
  doc.setFontSize(12);
  doc.setTextColor(15, 39, 68);
  doc.text('Loan-Wise Portfolio Summary', 40, loanTableStart + 24);

  autoTable(doc, {
    startY: loanTableStart + 32,
    head: [['Loan', 'Bank (Sector)', 'Type', 'APR', 'EMI', 'Remaining', 'Progress']],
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
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 40, right: 40 },
  });

  const bankRows = computeBankBreakdown(metricsList);
  if (bankRows.length > 0) {
    const bankStart = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 250;
    doc.setFontSize(12);
    doc.setTextColor(15, 39, 68);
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
      headStyles: { fillColor: [15, 39, 68], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  }

  if (payments.length > 0) {
    const payStart = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 330;
    doc.setFontSize(12);
    doc.setTextColor(15, 39, 68);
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
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      margin: { left: 40, right: 40 },
    });
  }

  doc.save(`clearledger-report-${today}.pdf`);
}

export function generatePaymentReceiptPdf(
  profile: UserProfile | null,
  loan: Loan | undefined,
  payment: EmiPayment,
  currency: CurrencyCode
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const receiptId = `CL-REC-${payment.id.slice(0, 8).toUpperCase()}`;

  // Official Banking Header
  doc.setFillColor(15, 39, 68);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('ClearLedger — Official Loan Payment Receipt', 40, 38);
  doc.setFontSize(10);
  doc.setTextColor(191, 219, 254);
  doc.text(`Receipt No: ${receiptId}   |   Payment Date: ${payment.paidDate}`, 40, 60);

  autoTable(doc, {
    startY: 110,
    head: [['Borrower & Loan Details', '']],
    body: [
      ['Borrower Name', profile?.displayName || 'Account Holder'],
      ['Account Email', profile?.email || '-'],
      ['Loan Account', loan ? `${loan.name} (${loan.loanType})` : payment.loanId],
      ['Lender / Bank', loan ? `${loan.lenderName} (${loan.bankCategory || 'Private'})` : '-'],
      ['Lender Account No', loan?.lenderAccountNo || '-'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 9.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 180 } },
    bodyStyles: { fontSize: 9.5, textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 260;

  autoTable(doc, {
    startY: nextY + 20,
    head: [['Transaction Breakdown', 'Amount / Value']],
    body: [
      ['Payment Classification', `${payment.paymentType || 'EMI'}${payment.installmentNumber > 0 ? ` (Installment #${payment.installmentNumber})` : ''}`],
      ['Scheduled Due Date', payment.dueDate],
      ['Actual Payment Date', payment.paidDate],
      ['Payment Channel', payment.paymentMethod],
      ['Bank Reference / UTR', payment.referenceNo || 'Not Provided'],
      ['Principal Component', formatCurrencyExact(payment.principalComponent, currency)],
      ['Interest Component', formatCurrencyExact(payment.interestComponent, currency)],
      ['Extra Prepayment Applied', formatCurrencyExact(payment.extraPrepayment || 0, currency)],
      ['Total Amount Paid', formatCurrencyExact(payment.amountPaid, currency)],
    ],
    theme: 'striped',
    headStyles: { fillColor: [15, 39, 68], textColor: 255, fontSize: 9.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 220 }, 1: { halign: 'right' } },
    bodyStyles: { fontSize: 9.5, textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  const footY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 500;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  if (payment.notes) {
    doc.text(`Remarks: ${payment.notes}`, 40, footY + 28);
  }
  doc.text(
    'This receipt is system-generated by ClearLedger from your verified loan ledger records.',
    40,
    footY + 48
  );

  doc.save(`clearledger-receipt-${payment.paidDate}-${payment.id.slice(0, 6)}.pdf`);
}

export function generateClosureCertificatePdf(
  profile: UserProfile | null,
  cert: ClosureCertificate,
  loan: Loan | undefined,
  currency: CurrencyCode
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  doc.setFillColor(15, 39, 68);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  doc.text('ClearLedger — Loan Closure & NOC Record', 40, 38);
  doc.setFontSize(10);
  doc.setTextColor(191, 219, 254);
  doc.text(`Certificate / NOC Ref: ${cert.certificateNo}   |   Status: ${cert.nocStatus}`, 40, 60);

  autoTable(doc, {
    startY: 112,
    head: [['Closure Field', 'Recorded Details']],
    body: [
      ['Borrower Name', profile?.displayName || 'Account Holder'],
      ['Loan Account Name', loan ? `${loan.name} (${loan.loanType})` : cert.loanId],
      ['Lending Bank', cert.lenderName],
      ['Bank Account Reference', loan?.lenderAccountNo || '-'],
      ['Closure Date', cert.closureDate],
      ['Final Settlement Paid', formatCurrency(cert.settlementAmount, currency)],
      ['NOC Verification Status', cert.nocStatus],
      ['Closure Remarks', cert.notes || 'Account marked settled in ClearLedger.'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 39, 68], textColor: 255, fontSize: 9.5 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 200 } },
    bodyStyles: { fontSize: 9.5, textColor: [15, 23, 42] },
    margin: { left: 40, right: 40 },
  });

  doc.save(`clearledger-closure-${cert.certificateNo.replace(/[^a-zA-Z0-9_-]/g, '-')}.pdf`);
}
