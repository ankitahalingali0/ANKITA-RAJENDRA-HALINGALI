import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  BankCategory,
  CurrencyCode,
  DocumentCategory,
  EmiPayment,
  Loan,
  LoanComputedMetrics,
  LoanDocument,
  LoanOffer,
  LoanStatus,
  LoanType,
  PaymentType,
  RateType,
  UserProfile,
} from '../types';
import { computeLoanMetrics, getTodayIso } from '../utils/finance';

export interface LoanInput {
  name: string;
  loanType: LoanType;
  bankCategory: BankCategory;
  lenderName: string;
  lenderAccountNo: string;
  principalAmount: number;
  interestRate: number;
  rateType: RateType;
  tenureMonths: number;
  startDate: string;
  emiDueDay: number;
  status: LoanStatus;
  notes: string;
}

export interface PaymentInput {
  loanId: string;
  paymentType?: PaymentType;
  installmentNumber: number;
  dueDate: string;
  paidDate: string;
  amountPaid: number;
  principalComponent: number;
  interestComponent: number;
  extraPrepayment: number;
  paymentMethod: string;
  referenceNo: string;
  notes: string;
}

export interface OfferInput {
  lenderName: string;
  loanType: LoanType;
  amount: number;
  interestRate: number;
  rateType: RateType;
  tenureMonths: number;
  processingFee: number;
  notes: string;
}

export interface DocumentInput {
  loanId: string;
  title: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  fileSize: number;
  dataUrl: string;
  ocrSummary?: string;
}

interface AppDataContextValue {
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  profile: UserProfile | null;
  loans: Loan[];
  payments: EmiPayment[];
  offers: LoanOffer[];
  documents: LoanDocument[];
  loanMetrics: LoanComputedMetrics[];
  currency: CurrencyCode;
  signInWithGoogle: () => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  sendForgotPassword: (email: string) => Promise<void>;
  changeUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string>;
  saveProfile: (updates: {
    displayName: string;
    phone: string;
    currency: CurrencyCode;
    emailRemindersEnabled: boolean;
    reminderDaysBefore: number;
  }) => Promise<void>;
  saveFinancialHealth: (updates: {
    monthlyIncome: number;
    monthlyLivingExpenses: number;
    housingExpense: number;
    utilitiesExpense: number;
    groceriesExpense: number;
    transportExpense: number;
    otherExpense: number;
  }) => Promise<void>;
  addLoan: (input: LoanInput) => Promise<string>;
  updateLoan: (loanId: string, input: LoanInput) => Promise<void>;
  closeLoan: (loanId: string) => Promise<void>;
  deleteLoan: (loanId: string) => Promise<void>;
  recordEmiPayment: (input: PaymentInput) => Promise<void>;
  deleteEmiPayment: (paymentId: string) => Promise<void>;
  addLoanOffer: (input: OfferInput) => Promise<void>;
  deleteLoanOffer: (offerId: string) => Promise<void>;
  uploadLoanDocument: (input: DocumentInput) => Promise<void>;
  updateDocumentOcrSummary: (docId: string, ocrSummary: string) => Promise<void>;
  deleteLoanDocument: (docId: string) => Promise<void>;
  populateSamplePortfolio: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const clampStr = (val: string, max: number) => (val || '').trim().slice(0, max);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [payments, setPayments] = useState<EmiPayment[]>([]);
  const [offers, setOffers] = useState<LoanOffer[]>([]);
  const [documents, setDocuments] = useState<LoanDocument[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setLoans([]);
        setPayments([]);
        setOffers([]);
        setDocuments([]);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    const uid = user.uid;
    const userDocRef = doc(db, 'users', uid);

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists()) {
          const initialProfile: UserProfile = {
            uid,
            displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Account Holder', 100),
            email: clampStr(user.email || 'user@example.com', 150),
            phone: '',
            currency: 'INR',
            monthlyIncome: 120000,
            monthlyLivingExpenses: 42000,
            housingExpense: 18000,
            utilitiesExpense: 4500,
            groceriesExpense: 9500,
            transportExpense: 5000,
            otherExpense: 5000,
            emailRemindersEnabled: true,
            reminderDaysBefore: 5,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userDocRef, initialProfile);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }
    };
    ensureProfile();

    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
        setDataLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
    );

    const loansQ = query(collection(db, 'loans'), where('userId', '==', uid));
    const unsubLoans = onSnapshot(
      loansQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Loan, 'id'>) }));
        items.sort((a, b) => a.name.localeCompare(b.name));
        setLoans(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'loans')
    );

    const paymentsQ = query(collection(db, 'emiPayments'), where('userId', '==', uid));
    const unsubPayments = onSnapshot(
      paymentsQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmiPayment, 'id'>) }));
        items.sort((a, b) => b.paidDate.localeCompare(a.paidDate));
        setPayments(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'emiPayments')
    );

    const offersQ = query(collection(db, 'loanOffers'), where('userId', '==', uid));
    const unsubOffers = onSnapshot(
      offersQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoanOffer, 'id'>) }));
        setOffers(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'loanOffers')
    );

    const docsQ = query(collection(db, 'loanDocuments'), where('userId', '==', uid));
    const unsubDocs = onSnapshot(
      docsQ,
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoanDocument, 'id'>) }));
        setDocuments(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'loanDocuments')
    );

    return () => {
      unsubProfile();
      unsubLoans();
      unsubPayments();
      unsubOffers();
      unsubDocs();
    };
  }, [authReady, user]);

  const loanMetrics = useMemo(() => {
    const today = getTodayIso();
    const windowDays = profile?.reminderDaysBefore ?? 7;
    return loans.map((loan) => computeLoanMetrics(loan, payments, today, windowDays));
  }, [loans, payments, profile?.reminderDaysBefore]);

  const currency: CurrencyCode = profile?.currency || 'INR';

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const registerWithEmail = async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateProfile(cred.user, { displayName: clampStr(name, 100) });
    await sendEmailVerification(cred.user);
    setUser({ ...cred.user });
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const sendForgotPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const changeUserPassword = async (currentPassword: string, newPassword: string) => {
    if (!auth.currentUser || !auth.currentUser.email) {
      throw new Error('No active password-authenticated account found.');
    }
    const credential = EmailAuthProvider.credential(auth.currentUser.email, currentPassword);
    await reauthenticateWithCredential(auth.currentUser, credential);
    await updatePassword(auth.currentUser, newPassword);
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshVerificationStatus = async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    setUser(updated ? ({ ...updated } as User) : null);
    return Boolean(updated?.emailVerified);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) throw new Error('Not signed in');
    return auth.currentUser.getIdToken();
  };

  const saveProfile = async (updates: {
    displayName: string;
    phone: string;
    currency: CurrencyCode;
    emailRemindersEnabled: boolean;
    reminderDaysBefore: number;
  }) => {
    if (!user) return;
    const ref = doc(db, 'users', user.uid);
    try {
      await updateDoc(ref, {
        displayName: clampStr(updates.displayName || 'User', 100),
        phone: clampStr(updates.phone, 30),
        currency: updates.currency,
        emailRemindersEnabled: Boolean(updates.emailRemindersEnabled),
        reminderDaysBefore: Math.min(30, Math.max(1, Math.round(updates.reminderDaysBefore))),
        updatedAt: serverTimestamp(),
      });
      await updateProfile(user, { displayName: clampStr(updates.displayName || 'User', 100) });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const saveFinancialHealth = async (updates: {
    monthlyIncome: number;
    monthlyLivingExpenses: number;
    housingExpense: number;
    utilitiesExpense: number;
    groceriesExpense: number;
    transportExpense: number;
    otherExpense: number;
  }) => {
    if (!user) return;
    const ref = doc(db, 'users', user.uid);
    try {
      await updateDoc(ref, {
        monthlyIncome: Math.max(0, Number(updates.monthlyIncome) || 0),
        monthlyLivingExpenses: Math.max(0, Number(updates.monthlyLivingExpenses) || 0),
        housingExpense: Math.max(0, Number(updates.housingExpense) || 0),
        utilitiesExpense: Math.max(0, Number(updates.utilitiesExpense) || 0),
        groceriesExpense: Math.max(0, Number(updates.groceriesExpense) || 0),
        transportExpense: Math.max(0, Number(updates.transportExpense) || 0),
        otherExpense: Math.max(0, Number(updates.otherExpense) || 0),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const addLoan = async (input: LoanInput): Promise<string> => {
    if (!user) throw new Error('Not signed in');
    try {
      const payload = {
        userId: user.uid,
        name: clampStr(input.name, 120),
        loanType: input.loanType,
        bankCategory: input.bankCategory || 'Private',
        lenderName: clampStr(input.lenderName, 120),
        lenderAccountNo: clampStr(input.lenderAccountNo, 60),
        principalAmount: Math.max(1, Number(input.principalAmount)),
        interestRate: Math.min(100, Math.max(0, Number(input.interestRate))),
        rateType: input.rateType,
        tenureMonths: Math.min(600, Math.max(1, Math.round(input.tenureMonths))),
        startDate: input.startDate,
        emiDueDay: Math.min(28, Math.max(1, Math.round(input.emiDueDay))),
        status: input.status,
        notes: clampStr(input.notes, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const docRef = await addDoc(collection(db, 'loans'), payload);
      return docRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'loans');
    }
  };

  const updateLoan = async (loanId: string, input: LoanInput) => {
    if (!user) return;
    const ref = doc(db, 'loans', loanId);
    try {
      await updateDoc(ref, {
        name: clampStr(input.name, 120),
        loanType: input.loanType,
        bankCategory: input.bankCategory || 'Private',
        lenderName: clampStr(input.lenderName, 120),
        lenderAccountNo: clampStr(input.lenderAccountNo, 60),
        principalAmount: Math.max(1, Number(input.principalAmount)),
        interestRate: Math.min(100, Math.max(0, Number(input.interestRate))),
        rateType: input.rateType,
        tenureMonths: Math.min(600, Math.max(1, Math.round(input.tenureMonths))),
        startDate: input.startDate,
        emiDueDay: Math.min(28, Math.max(1, Math.round(input.emiDueDay))),
        status: input.status,
        notes: clampStr(input.notes, 500),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loanId}`);
    }
  };

  const closeLoan = async (loanId: string) => {
    if (!user) return;
    const target = loans.find((l) => l.id === loanId);
    if (!target) return;
    const ref = doc(db, 'loans', loanId);
    try {
      await updateDoc(ref, {
        bankCategory: target.bankCategory || 'Private',
        status: 'Closed',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loanId}`);
    }
  };

  const deleteLoan = async (loanId: string) => {
    if (!user) return;
    try {
      const relatedPayments = payments.filter((p) => p.loanId === loanId);
      for (const p of relatedPayments) {
        await deleteDoc(doc(db, 'emiPayments', p.id));
      }
      const relatedDocs = documents.filter((d) => d.loanId === loanId);
      for (const d of relatedDocs) {
        await deleteDoc(doc(db, 'loanDocuments', d.id));
      }
      await deleteDoc(doc(db, 'loans', loanId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `loans/${loanId}`);
    }
  };

  const recordEmiPayment = async (input: PaymentInput) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'emiPayments'), {
        userId: user.uid,
        loanId: input.loanId,
        paymentType: input.paymentType || 'EMI',
        installmentNumber: Math.min(600, Math.max(0, Math.round(input.installmentNumber))),
        dueDate: input.dueDate,
        paidDate: input.paidDate,
        amountPaid: Math.max(0.01, Number(input.amountPaid)),
        principalComponent: Math.max(0, Number(input.principalComponent)),
        interestComponent: Math.max(0, Number(input.interestComponent)),
        extraPrepayment: Math.max(0, Number(input.extraPrepayment) || 0),
        paymentMethod: clampStr(input.paymentMethod || 'Bank Auto-Debit', 50),
        referenceNo: clampStr(input.referenceNo, 80),
        notes: clampStr(input.notes, 300),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'emiPayments');
    }
  };

  const deleteEmiPayment = async (paymentId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'emiPayments', paymentId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `emiPayments/${paymentId}`);
    }
  };

  const addLoanOffer = async (input: OfferInput) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'loanOffers'), {
        userId: user.uid,
        lenderName: clampStr(input.lenderName, 120),
        loanType: input.loanType,
        amount: Math.max(1, Number(input.amount)),
        interestRate: Math.min(100, Math.max(0, Number(input.interestRate))),
        rateType: input.rateType,
        tenureMonths: Math.min(600, Math.max(1, Math.round(input.tenureMonths))),
        processingFee: Math.max(0, Number(input.processingFee) || 0),
        notes: clampStr(input.notes, 300),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'loanOffers');
    }
  };

  const deleteLoanOffer = async (offerId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'loanOffers', offerId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `loanOffers/${offerId}`);
    }
  };

  const uploadLoanDocument = async (input: DocumentInput) => {
    if (!user) return;
    if (input.fileSize > 750000 || input.dataUrl.length > 980000) {
      throw new Error('File size exceeds the 750 KB storage limit for loan documents.');
    }
    try {
      await addDoc(collection(db, 'loanDocuments'), {
        userId: user.uid,
        loanId: input.loanId,
        title: clampStr(input.title, 120),
        category: input.category,
        fileName: clampStr(input.fileName, 180),
        mimeType: clampStr(input.mimeType || 'application/octet-stream', 100),
        fileSize: input.fileSize,
        dataUrl: input.dataUrl,
        ocrSummary: clampStr(input.ocrSummary || '', 2000),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'loanDocuments');
    }
  };

  const updateDocumentOcrSummary = async (docId: string, ocrSummary: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'loanDocuments', docId), {
        ocrSummary: clampStr(ocrSummary, 2000),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loanDocuments/${docId}`);
    }
  };

  const deleteLoanDocument = async (docId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'loanDocuments', docId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `loanDocuments/${docId}`);
    }
  };

  const populateSamplePortfolio = async () => {
    if (!user) return;
    const today = new Date();
    const d = (monthsAgo: number, day = 5) => {
      const dt = new Date(today.getFullYear(), today.getMonth() - monthsAgo, day);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const dy = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${dy}`;
    };

    const homeLoanId = await addLoan({
      name: 'Primary Residence Mortgage',
      loanType: 'Home',
      bankCategory: 'National',
      lenderName: 'State Bank of India',
      lenderAccountNo: 'SBI-9028412',
      principalAmount: 4500000,
      interestRate: 8.5,
      rateType: 'Floating',
      tenureMonths: 240,
      startDate: d(6, 1),
      emiDueDay: Math.min(28, today.getDate()),
      status: 'Active',
      notes: 'Nationalized bank repo-linked housing loan with zero prepayment penalty.',
    });

    const carLoanId = await addLoan({
      name: 'Hybrid SUV Auto Loan',
      loanType: 'Vehicle',
      bankCategory: 'Private',
      lenderName: 'HDFC Bank',
      lenderAccountNo: 'HDFC-441029',
      principalAmount: 950000,
      interestRate: 9.4,
      rateType: 'Fixed',
      tenureMonths: 60,
      startDate: d(4, 1),
      emiDueDay: Math.min(28, Math.max(1, today.getDate() + 3 > 28 ? 5 : today.getDate() + 3)),
      status: 'Active',
      notes: '5-year private bank fixed auto finance.',
    });

    const coopLoanId = await addLoan({
      name: 'Business Equipment & Studio Loan',
      loanType: 'Personal',
      bankCategory: 'Cooperative',
      lenderName: 'Saraswat Cooperative Bank',
      lenderAccountNo: 'SCB-773190',
      principalAmount: 350000,
      interestRate: 13.75,
      rateType: 'Fixed',
      tenureMonths: 36,
      startDate: d(3, 1),
      emiDueDay: Math.min(28, Math.max(1, today.getDate() - 2 < 1 ? 1 : today.getDate() - 2)),
      status: 'Active',
      notes: 'Cooperative bank term loan — priority candidate for Avalanche payoff.',
    });

    const { buildAmortizationSchedule } = await import('../utils/finance');
    const homeSched = buildAmortizationSchedule(4500000, 8.5, 240, d(6, 1), Math.min(28, today.getDate()));
    for (let i = 0; i < 4 && i < homeSched.length; i++) {
      const r = homeSched[i];
      await recordEmiPayment({
        loanId: homeLoanId,
        paymentType: 'EMI',
        installmentNumber: r.installmentNumber,
        dueDate: r.dueDate,
        paidDate: r.dueDate,
        amountPaid: Number(r.emi.toFixed(2)),
        principalComponent: Number(r.principalPaid.toFixed(2)),
        interestComponent: Number(r.interestPaid.toFixed(2)),
        extraPrepayment: 0,
        paymentMethod: 'NACH Auto-Debit',
        referenceNo: `ACH-${10024 + i}`,
        notes: 'Scheduled monthly EMI',
      });
    }

    const carSched = buildAmortizationSchedule(
      950000,
      9.4,
      60,
      d(4, 1),
      Math.min(28, Math.max(1, today.getDate() + 3 > 28 ? 5 : today.getDate() + 3))
    );
    for (let i = 0; i < 3 && i < carSched.length; i++) {
      const r = carSched[i];
      await recordEmiPayment({
        loanId: carLoanId,
        paymentType: 'EMI',
        installmentNumber: r.installmentNumber,
        dueDate: r.dueDate,
        paidDate: r.dueDate,
        amountPaid: Number(r.emi.toFixed(2)),
        principalComponent: Number(r.principalPaid.toFixed(2)),
        interestComponent: Number(r.interestPaid.toFixed(2)),
        extraPrepayment: 0,
        paymentMethod: 'UPI AutoPay',
        referenceNo: `UPI-${88210 + i}`,
        notes: 'Scheduled monthly EMI',
      });
    }

    const coopSched = buildAmortizationSchedule(
      350000,
      13.75,
      36,
      d(3, 1),
      Math.min(28, Math.max(1, today.getDate() - 2 < 1 ? 1 : today.getDate() - 2))
    );
    if (coopSched.length > 0) {
      const r = coopSched[0];
      await recordEmiPayment({
        loanId: coopLoanId,
        paymentType: 'EMI',
        installmentNumber: r.installmentNumber,
        dueDate: r.dueDate,
        paidDate: r.dueDate,
        amountPaid: Number(r.emi.toFixed(2)),
        principalComponent: Number(r.principalPaid.toFixed(2)),
        interestComponent: Number(r.interestPaid.toFixed(2)),
        extraPrepayment: 0,
        paymentMethod: 'NetBanking',
        referenceNo: 'NB-55019',
        notes: 'First installment cleared',
      });
    }

    await addLoanOffer({
      lenderName: 'Bank of Baroda (National)',
      loanType: 'Home',
      amount: 4500000,
      interestRate: 8.4,
      rateType: 'Floating',
      tenureMonths: 240,
      processingFee: 10000,
      notes: 'Balance transfer quote',
    });
    await addLoanOffer({
      lenderName: 'ICICI Bank (Private)',
      loanType: 'Home',
      amount: 4500000,
      interestRate: 8.75,
      rateType: 'Fixed',
      tenureMonths: 240,
      processingFee: 15000,
      notes: 'Fixed-rate lock for 5 years',
    });
  };

  return (
    <AppDataContext.Provider
      value={{
        user,
        authReady,
        dataLoading,
        profile,
        loans,
        payments,
        offers,
        documents,
        loanMetrics,
        currency,
        signInWithGoogle,
        registerWithEmail,
        loginWithEmail,
        sendForgotPassword,
        changeUserPassword,
        resendVerification,
        refreshVerificationStatus,
        logout,
        getIdToken,
        saveProfile,
        saveFinancialHealth,
        addLoan,
        updateLoan,
        closeLoan,
        deleteLoan,
        recordEmiPayment,
        deleteEmiPayment,
        addLoanOffer,
        deleteLoanOffer,
        uploadLoanDocument,
        updateDocumentOcrSummary,
        deleteLoanDocument,
        populateSamplePortfolio,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used inside AppDataProvider');
  }
  return ctx;
}
