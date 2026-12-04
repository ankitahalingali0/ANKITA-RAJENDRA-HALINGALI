import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActivityLogRecord,
  BankCategory,
  BankRecord,
  ClosureCertificate,
  CreditBureau,
  CreditScoreRecord,
  CurrencyCode,
  DocumentCategory,
  EmiPayment,
  LanguageCode,
  Loan,
  LoanComputedMetrics,
  LoanDocument,
  LoanOffer,
  LoanStatus,
  LoanType,
  NocStatus,
  PaymentType,
  RateType,
  UserProfile,
} from '../types';
import { computeLoanMetrics, getTodayIso } from '../utils/finance';

export interface BankInput {
  bankName: string;
  bankCategory: BankCategory;
  branchName: string;
  ifscCode: string;
  contactPhone: string;
  contactEmail: string;
  notes: string;
}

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

export interface CreditScoreInput {
  score: number;
  bureau: CreditBureau;
  recordedDate: string;
  utilizationPct: number;
  onTimePct: number;
  notes: string;
}

export interface ClosureCertificateInput {
  loanId: string;
  certificateNo: string;
  lenderName: string;
  closureDate: string;
  settlementAmount: number;
  nocStatus: NocStatus;
  notes: string;
}

export interface AdminOverviewData {
  users: UserProfile[];
  totalLoans: number;
  totalBanks: number;
  totalPayments: number;
  totalPrincipal: number;
  recentLogs: ActivityLogRecord[];
}

interface AppDataContextValue {
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  isAdminUser: boolean;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  darkMode: boolean;
  setDarkMode: (dark: boolean) => void;
  profile: UserProfile | null;
  banks: BankRecord[];
  loans: Loan[];
  payments: EmiPayment[];
  offers: LoanOffer[];
  documents: LoanDocument[];
  creditScores: CreditScoreRecord[];
  closureCertificates: ClosureCertificate[];
  activityLogs: ActivityLogRecord[];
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
  addBank: (input: BankInput) => Promise<string>;
  updateBank: (bankId: string, input: BankInput) => Promise<void>;
  deleteBank: (bankId: string) => Promise<void>;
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
  addCreditScore: (input: CreditScoreInput) => Promise<void>;
  deleteCreditScore: (scoreId: string) => Promise<void>;
  addClosureCertificate: (input: ClosureCertificateInput) => Promise<void>;
  updateClosureCertificateStatus: (certId: string, nocStatus: NocStatus, notes: string) => Promise<void>;
  deleteClosureCertificate: (certId: string) => Promise<void>;
  logActivity: (action: string, module: string, details?: string) => Promise<void>;
  buildUserBackupJson: () => string;
  restoreUserBackupJson: (jsonText: string) => Promise<{ restoredLoans: number; restoredBanks: number }>;
  fetchAdminOverview: () => Promise<AdminOverviewData>;
  populateSamplePortfolio: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const clampStr = (val: string, max: number) => (val || '').trim().slice(0, max);

const ADMIN_EMAIL = 'ankitahalingali0@gmail.com';

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('clearledger_lang') : null;
    return saved === 'kn' ? 'kn' : 'en';
  });
  const [darkMode, setDarkModeState] = useState<boolean>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('clearledger_theme') : null;
    return saved === 'dark';
  });

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [banks, setBanks] = useState<BankRecord[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [payments, setPayments] = useState<EmiPayment[]>([]);
  const [offers, setOffers] = useState<LoanOffer[]>([]);
  const [documents, setDocuments] = useState<LoanDocument[]>([]);
  const [creditScores, setCreditScores] = useState<CreditScoreRecord[]>([]);
  const [closureCertificates, setClosureCertificates] = useState<ClosureCertificate[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('clearledger_lang', lang);
    }
  }, []);

  const setDarkMode = useCallback((dark: boolean) => {
    setDarkModeState(dark);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('clearledger_theme', dark ? 'dark' : 'light');
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setBanks([]);
        setLoans([]);
        setPayments([]);
        setOffers([]);
        setDocuments([]);
        setCreditScores([]);
        setClosureCertificates([]);
        setActivityLogs([]);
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
        if (snap.exists()) setProfile(snap.data() as UserProfile);
        setDataLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}`)
    );

    const unsubBanks = onSnapshot(
      query(collection(db, 'banks'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BankRecord, 'id'>) }));
        items.sort((a, b) => a.bankName.localeCompare(b.bankName));
        setBanks(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'banks')
    );

    const unsubLoans = onSnapshot(
      query(collection(db, 'loans'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Loan, 'id'>) }));
        items.sort((a, b) => a.name.localeCompare(b.name));
        setLoans(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'loans')
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'emiPayments'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmiPayment, 'id'>) }));
        items.sort((a, b) => b.paidDate.localeCompare(a.paidDate));
        setPayments(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'emiPayments')
    );

    const unsubOffers = onSnapshot(
      query(collection(db, 'loanOffers'), where('userId', '==', uid)),
      (snap) => {
        setOffers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoanOffer, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'loanOffers')
    );

    const unsubDocs = onSnapshot(
      query(collection(db, 'loanDocuments'), where('userId', '==', uid)),
      (snap) => {
        setDocuments(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoanDocument, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'loanDocuments')
    );

    const unsubScores = onSnapshot(
      query(collection(db, 'creditScores'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CreditScoreRecord, 'id'>) }));
        items.sort((a, b) => b.recordedDate.localeCompare(a.recordedDate));
        setCreditScores(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'creditScores')
    );

    const unsubCerts = onSnapshot(
      query(collection(db, 'closureCertificates'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClosureCertificate, 'id'>) }));
        items.sort((a, b) => b.closureDate.localeCompare(a.closureDate));
        setClosureCertificates(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'closureCertificates')
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'activityLogs'), where('userId', '==', uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }));
        setActivityLogs(items.slice(-50).reverse());
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'activityLogs')
    );

    return () => {
      unsubProfile();
      unsubBanks();
      unsubLoans();
      unsubPayments();
      unsubOffers();
      unsubDocs();
      unsubScores();
      unsubCerts();
      unsubLogs();
    };
  }, [authReady, user]);

  const isAdminUser = Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);

  const loanMetrics = useMemo(() => {
    const today = getTodayIso();
    const windowDays = profile?.reminderDaysBefore ?? 7;
    return loans.map((loan) => computeLoanMetrics(loan, payments, today, windowDays));
  }, [loans, payments, profile?.reminderDaysBefore]);

  const currency: CurrencyCode = profile?.currency || 'INR';

  const logActivity = useCallback(
    async (action: string, module: string, details = '') => {
      if (!auth.currentUser || !auth.currentUser.emailVerified) return;
      try {
        await addDoc(collection(db, 'activityLogs'), {
          userId: auth.currentUser.uid,
          action: clampStr(action, 120),
          module: clampStr(module, 60),
          details: clampStr(details, 300),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit log
      }
    },
    []
  );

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
    await logActivity('Changed account password', 'Security');
  };

  const resendVerification = async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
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
      await logActivity('Updated profile & alert settings', 'Settings', `Currency: ${updates.currency}`);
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
      await logActivity('Updated cashflow baseline', 'Risk & Health');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const addBank = async (input: BankInput): Promise<string> => {
    if (!user) throw new Error('Not signed in');
    try {
      const ref = await addDoc(collection(db, 'banks'), {
        userId: user.uid,
        bankName: clampStr(input.bankName, 120),
        bankCategory: input.bankCategory,
        branchName: clampStr(input.branchName, 120),
        ifscCode: clampStr(input.ifscCode, 30),
        contactPhone: clampStr(input.contactPhone, 30),
        contactEmail: clampStr(input.contactEmail, 120),
        notes: clampStr(input.notes, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Added bank ${input.bankName}`, 'Banks', input.bankCategory);
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'banks');
    }
  };

  const updateBank = async (bankId: string, input: BankInput) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'banks', bankId), {
        bankName: clampStr(input.bankName, 120),
        bankCategory: input.bankCategory,
        branchName: clampStr(input.branchName, 120),
        ifscCode: clampStr(input.ifscCode, 30),
        contactPhone: clampStr(input.contactPhone, 30),
        contactEmail: clampStr(input.contactEmail, 120),
        notes: clampStr(input.notes, 400),
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Updated bank ${input.bankName}`, 'Banks');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `banks/${bankId}`);
    }
  };

  const deleteBank = async (bankId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'banks', bankId));
      await logActivity('Deleted bank directory entry', 'Banks', bankId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `banks/${bankId}`);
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
      await logActivity(`Added loan "${input.name}"`, 'Loans', `${input.lenderName} · ${input.interestRate}%`);
      return docRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'loans');
    }
  };

  const updateLoan = async (loanId: string, input: LoanInput) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'loans', loanId), {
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
      await logActivity(`Updated loan "${input.name}"`, 'Loans');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loanId}`);
    }
  };

  const closeLoan = async (loanId: string) => {
    if (!user) return;
    const target = loans.find((l) => l.id === loanId);
    if (!target) return;
    try {
      await updateDoc(doc(db, 'loans', loanId), {
        bankCategory: target.bankCategory || 'Private',
        status: 'Closed',
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Closed loan "${target.name}"`, 'Loans');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loanId}`);
    }
  };

  const deleteLoan = async (loanId: string) => {
    if (!user) return;
    try {
      for (const p of payments.filter((x) => x.loanId === loanId)) {
        await deleteDoc(doc(db, 'emiPayments', p.id));
      }
      for (const d of documents.filter((x) => x.loanId === loanId)) {
        await deleteDoc(doc(db, 'loanDocuments', d.id));
      }
      for (const c of closureCertificates.filter((x) => x.loanId === loanId)) {
        await deleteDoc(doc(db, 'closureCertificates', c.id));
      }
      await deleteDoc(doc(db, 'loans', loanId));
      await logActivity('Deleted loan & associated records', 'Loans', loanId);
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
      await logActivity(
        `Recorded ${input.paymentType || 'EMI'} payment`,
        'EMI Tracking',
        `Amount: ${input.amountPaid.toFixed(2)} · Date: ${input.paidDate}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'emiPayments');
    }
  };

  const deleteEmiPayment = async (paymentId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'emiPayments', paymentId));
      await logActivity('Removed payment entry', 'EMI Tracking', paymentId);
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
      await logActivity(`Saved loan offer from ${input.lenderName}`, 'Comparison');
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
      await logActivity(`Uploaded document "${input.title}"`, 'Document Vault', input.category);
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
      await logActivity('Extracted OCR document intelligence', 'Document Vault', docId);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loanDocuments/${docId}`);
    }
  };

  const deleteLoanDocument = async (docId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'loanDocuments', docId));
      await logActivity('Deleted document from vault', 'Document Vault', docId);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `loanDocuments/${docId}`);
    }
  };

  const addCreditScore = async (input: CreditScoreInput) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'creditScores'), {
        userId: user.uid,
        score: Math.min(900, Math.max(300, Math.round(input.score))),
        bureau: input.bureau,
        recordedDate: input.recordedDate,
        utilizationPct: Math.min(100, Math.max(0, Number(input.utilizationPct) || 0)),
        onTimePct: Math.min(100, Math.max(0, Number(input.onTimePct) || 100)),
        notes: clampStr(input.notes, 300),
        createdAt: serverTimestamp(),
      });
      await logActivity(`Logged ${input.bureau} credit score (${input.score})`, 'Credit Score');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'creditScores');
    }
  };

  const deleteCreditScore = async (scoreId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'creditScores', scoreId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `creditScores/${scoreId}`);
    }
  };

  const addClosureCertificate = async (input: ClosureCertificateInput) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'closureCertificates'), {
        userId: user.uid,
        loanId: input.loanId,
        certificateNo: clampStr(input.certificateNo, 80),
        lenderName: clampStr(input.lenderName, 120),
        closureDate: input.closureDate,
        settlementAmount: Math.max(0, Number(input.settlementAmount) || 0),
        nocStatus: input.nocStatus,
        notes: clampStr(input.notes, 400),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Tracked closure certificate ${input.certificateNo}`, 'Closure Tracker', input.nocStatus);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'closureCertificates');
    }
  };

  const updateClosureCertificateStatus = async (certId: string, nocStatus: NocStatus, notes: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'closureCertificates', certId), {
        nocStatus,
        notes: clampStr(notes, 400),
        updatedAt: serverTimestamp(),
      });
      await logActivity(`Updated closure NOC status to ${nocStatus}`, 'Closure Tracker');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `closureCertificates/${certId}`);
    }
  };

  const deleteClosureCertificate = async (certId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'closureCertificates', certId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `closureCertificates/${certId}`);
    }
  };

  const buildUserBackupJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'ClearLedger',
      profile,
      banks,
      loans,
      payments,
      offers,
      creditScores,
      closureCertificates,
    };
    return JSON.stringify(payload, null, 2);
  }, [banks, closureCertificates, creditScores, loans, offers, payments, profile]);

  const restoreUserBackupJson = async (jsonText: string) => {
    if (!user) throw new Error('Not signed in');
    const parsed = JSON.parse(jsonText) as {
      banks?: Partial<BankRecord>[];
      loans?: Partial<Loan>[];
      offers?: Partial<LoanOffer>[];
      creditScores?: Partial<CreditScoreRecord>[];
    };
    let restoredBanks = 0;
    let restoredLoans = 0;

    if (Array.isArray(parsed.banks)) {
      for (const b of parsed.banks.slice(0, 25)) {
        if (!b.bankName) continue;
        await addBank({
          bankName: b.bankName,
          bankCategory: b.bankCategory || 'Private',
          branchName: b.branchName || '',
          ifscCode: b.ifscCode || '',
          contactPhone: b.contactPhone || '',
          contactEmail: b.contactEmail || '',
          notes: b.notes || '',
        });
        restoredBanks++;
      }
    }

    if (Array.isArray(parsed.loans)) {
      for (const l of parsed.loans.slice(0, 30)) {
        if (!l.name || !l.lenderName || !l.principalAmount) continue;
        await addLoan({
          name: l.name,
          loanType: l.loanType || 'Personal',
          bankCategory: l.bankCategory || 'Private',
          lenderName: l.lenderName,
          lenderAccountNo: l.lenderAccountNo || '',
          principalAmount: Number(l.principalAmount) || 100000,
          interestRate: Number(l.interestRate) || 9.5,
          rateType: l.rateType || 'Fixed',
          tenureMonths: Number(l.tenureMonths) || 36,
          startDate: l.startDate && /^\d{4}-\d{2}-\d{2}$/.test(l.startDate) ? l.startDate : getTodayIso(),
          emiDueDay: Number(l.emiDueDay) || 5,
          status: l.status === 'Closed' ? 'Closed' : 'Active',
          notes: l.notes || '',
        });
        restoredLoans++;
      }
    }

    await logActivity('Restored JSON portfolio backup', 'Backup & Restore', `${restoredLoans} loans, ${restoredBanks} banks`);
    return { restoredLoans, restoredBanks };
  };

  const fetchAdminOverview = async (): Promise<AdminOverviewData> => {
    if (!isAdminUser) {
      throw new Error('Admin privileges required.');
    }
    const [usersSnap, loansSnap, banksSnap, paySnap, logsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'loans')),
      getDocs(collection(db, 'banks')),
      getDocs(collection(db, 'emiPayments')),
      getDocs(collection(db, 'activityLogs')),
    ]);

    const allUsers = usersSnap.docs.map((d) => d.data() as UserProfile);
    const allLoans = loansSnap.docs.map((d) => d.data() as Loan);
    const totalPrincipal = allLoans.reduce((s, l) => s + (l.principalAmount || 0), 0);
    const logs = logsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }))
      .slice(-25)
      .reverse();

    return {
      users: allUsers,
      totalLoans: loansSnap.size,
      totalBanks: banksSnap.size,
      totalPayments: paySnap.size,
      totalPrincipal,
      recentLogs: logs,
    };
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

    await addBank({
      bankName: 'State Bank of India',
      bankCategory: 'National',
      branchName: 'MG Road Main Branch',
      ifscCode: 'SBIN0000813',
      contactPhone: '1800-1234',
      contactEmail: 'homeloans.mgroad@sbi.co.in',
      notes: 'Primary nationalized bank housing loan relationship.',
    });
    await addBank({
      bankName: 'HDFC Bank',
      bankCategory: 'Private',
      branchName: 'Koramangala 4th Block',
      ifscCode: 'HDFC0000142',
      contactPhone: '1800-202-6161',
      contactEmail: 'support@hdfcbank.com',
      notes: 'Private sector vehicle & credit card relationship.',
    });
    await addBank({
      bankName: 'Saraswat Cooperative Bank',
      bankCategory: 'Cooperative',
      branchName: 'Jayanagar Co-op Branch',
      ifscCode: 'SRCB0000105',
      contactPhone: '080-26641200',
      contactEmail: 'jayanagar@saraswatbank.com',
      notes: 'Cooperative bank SME / business term facility.',
    });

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
      name: 'Studio Expansion Business Loan',
      loanType: 'Business',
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
      interestRate: 8.35,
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

    await addCreditScore({
      score: 748,
      bureau: 'CIBIL',
      recordedDate: d(3, 15),
      utilizationPct: 28,
      onTimePct: 98,
      notes: 'Quarterly bureau check prior to auto loan.',
    });
    await addCreditScore({
      score: 774,
      bureau: 'CIBIL',
      recordedDate: d(0, Math.min(28, today.getDate())),
      utilizationPct: 19,
      onTimePct: 100,
      notes: 'Improved credit utilization after consistent EMIs.',
    });
  };

  return (
    <AppDataContext.Provider
      value={{
        user,
        authReady,
        dataLoading,
        isAdminUser,
        language,
        setLanguage,
        darkMode,
        setDarkMode,
        profile,
        banks,
        loans,
        payments,
        offers,
        documents,
        creditScores,
        closureCertificates,
        activityLogs,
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
        addBank,
        updateBank,
        deleteBank,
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
        addCreditScore,
        deleteCreditScore,
        addClosureCertificate,
        updateClosureCertificateStatus,
        deleteClosureCertificate,
        logActivity,
        buildUserBackupJson,
        restoreUserBackupJson,
        fetchAdminOverview,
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
