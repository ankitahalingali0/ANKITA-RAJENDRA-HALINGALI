export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';
export type LoanType = 'Personal' | 'Home' | 'Education' | 'Vehicle' | 'Gold' | 'Other';
export type BankCategory = 'National' | 'Private' | 'Cooperative' | 'NBFC / Other';
export type RateType = 'Fixed' | 'Floating';
export type LoanStatus = 'Active' | 'Closed';
export type PaymentType = 'EMI' | 'Part-Payment' | 'Loan Closure';
export type DocumentCategory = 'Sanction Letter' | 'Repayment Receipt' | 'Loan Statement' | 'Other';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  currency: CurrencyCode;
  monthlyIncome: number;
  monthlyLivingExpenses: number;
  housingExpense: number;
  utilitiesExpense: number;
  groceriesExpense: number;
  transportExpense: number;
  otherExpense: number;
  emailRemindersEnabled: boolean;
  reminderDaysBefore: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Loan {
  id: string;
  userId: string;
  name: string;
  loanType: LoanType;
  bankCategory?: BankCategory;
  lenderName: string;
  lenderAccountNo: string;
  principalAmount: number;
  interestRate: number;
  rateType: RateType;
  tenureMonths: number;
  startDate: string; // YYYY-MM-DD
  emiDueDay: number; // 1..28
  status: LoanStatus;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmiPayment {
  id: string;
  userId: string;
  loanId: string;
  paymentType?: PaymentType;
  installmentNumber: number;
  dueDate: string; // YYYY-MM-DD
  paidDate: string; // YYYY-MM-DD
  amountPaid: number;
  principalComponent: number;
  interestComponent: number;
  extraPrepayment: number;
  paymentMethod: string;
  referenceNo: string;
  notes: string;
  createdAt?: unknown;
}

export interface LoanOffer {
  id: string;
  userId: string;
  lenderName: string;
  loanType: LoanType;
  amount: number;
  interestRate: number;
  rateType: RateType;
  tenureMonths: number;
  processingFee: number;
  notes: string;
  createdAt?: unknown;
}

export interface OcrExtractedData {
  documentType?: string;
  lenderName?: string;
  bankCategory?: BankCategory;
  accountNumber?: string;
  principalOrAmount?: number;
  interestRate?: number;
  tenureMonths?: number;
  emiAmount?: number;
  documentDate?: string;
  referenceNumber?: string;
  summary?: string;
}

export interface LoanDocument {
  id: string;
  userId: string;
  loanId: string;
  title: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataUrl: string;
  ocrSummary?: string;
  createdAt?: unknown;
}

export interface AmortizationRow {
  installmentNumber: number;
  dueDate: string;
  openingBalance: number;
  emi: number;
  extraPayment: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
  cumulativeInterest: number;
  cumulativePrincipal: number;
}

export interface ScheduledInstallment {
  loanId: string;
  loanName: string;
  loanType: LoanType;
  bankCategory: BankCategory;
  lenderName: string;
  installmentNumber: number;
  dueDate: string;
  emiAmount: number;
  principalComponent: number;
  interestComponent: number;
  status: 'Paid' | 'Overdue' | 'Due Today' | 'Upcoming' | 'Scheduled';
  daysDelta: number;
  paymentRecord?: EmiPayment;
}

export interface LoanComputedMetrics {
  loan: Loan;
  monthlyEmi: number;
  scheduledTotalInterest: number;
  scheduledTotalRepayment: number;
  totalPaidAmount: number;
  principalRepaid: number;
  interestPaid: number;
  extraPrepaidTotal: number;
  remainingBalance: number;
  paidInstallmentsCount: number;
  remainingInstallmentsCount: number;
  overdueCount: number;
  repaymentProgressPct: number;
  nextDueDate: string | null;
  nextInstallmentNumber: number | null;
  estimatedPayoffDate: string | null;
  schedule: AmortizationRow[];
  installments: ScheduledInstallment[];
}

export interface PrepaymentSimulation {
  normalMonths: number;
  earlyMonths: number;
  monthsSaved: number;
  normalTotalInterest: number;
  earlyTotalInterest: number;
  interestSaved: number;
  normalPayoffDate: string;
  earlyPayoffDate: string;
  normalSchedule: AmortizationRow[];
  earlySchedule: AmortizationRow[];
}
