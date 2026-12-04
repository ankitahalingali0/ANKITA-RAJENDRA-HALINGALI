import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Calculator,
  FileArchive,
  Landmark,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Sun,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppDataProvider, useAppData, type LoanInput } from './context/AppDataContext';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { LoansAndEmiView } from './components/LoansAndEmiView';
import { CalculatorsView } from './components/CalculatorsView';
import { FinancialHealthView } from './components/FinancialHealthView';
import { AiAssistantView } from './components/AiAssistantView';
import { AccountSecurityView, DocumentsVaultView } from './components/DocumentsAndAccountView';
import { LoanFormModal } from './components/LoanFormModal';
import { MarkPaidModal } from './components/MarkPaidModal';
import type { Loan, ScheduledInstallment } from './types';

type ActiveTab = 'dashboard' | 'loans' | 'calculators' | 'health' | 'assistant' | 'vault' | 'account';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'loans', label: 'Loans & EMIs', icon: Wallet },
  { id: 'calculators', label: 'Calculators & Forecast', icon: Calculator },
  { id: 'health', label: 'Risk & Health', icon: Activity },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'vault', label: 'Document OCR', icon: FileArchive },
  { id: 'account', label: 'Account & Security', icon: UserCog },
];

function WorkspaceShell() {
  const {
    user,
    authReady,
    profile,
    currency,
    addLoan,
    updateLoan,
    recordEmiPayment,
    loanMetrics,
  } = useAppData();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [loanPrefillData, setLoanPrefillData] = useState<Partial<LoanInput> | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<ScheduledInstallment | null>(null);
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Loading ClearLedger...
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return <AuthView />;
  }

  const overdueTotal = loanMetrics.reduce((s, m) => s + m.overdueCount, 0);
  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const openNewLoanModal = (prefill: Partial<LoanInput> | null = null) => {
    setEditingLoan(null);
    setLoanPrefillData(prefill);
    setLoanModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <Landmark className="w-5 h-5 text-emerald-800 dark:text-emerald-400 shrink-0" />
          <span className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            ClearLedger
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.id === 'loans' && overdueTotal > 0 && (
                  <span className="text-xs font-mono font-bold text-red-600 dark:text-red-400">
                    {overdueTotal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {profile?.displayName || user.displayName || 'Account Holder'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            aria-label="Toggle theme"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-xs bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-base">ClearLedger</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-500 truncate">{user.email}</span>
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                aria-label="Toggle theme"
                className="p-1.5 rounded-lg text-slate-500"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              ClearLedger <span aria-hidden="true">/</span>{' '}
              <span className="font-semibold text-slate-900 dark:text-white">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openNewLoanModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Loan
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              onOpenAddLoan={() => openNewLoanModal(null)}
              onMarkPaid={(inst) => setMarkPaidTarget(inst)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'loans' && (
            <LoansAndEmiView
              onOpenAddLoan={() => openNewLoanModal(null)}
              onEditLoan={(loan) => {
                setLoanPrefillData(null);
                setEditingLoan(loan);
                setLoanModalOpen(true);
              }}
              onMarkPaid={(inst) => setMarkPaidTarget(inst)}
            />
          )}

          {activeTab === 'calculators' && <CalculatorsView />}
          {activeTab === 'health' && <FinancialHealthView />}
          {activeTab === 'assistant' && <AiAssistantView />}
          {activeTab === 'vault' && (
            <DocumentsVaultView onApplyOcrLoan={(prefill) => openNewLoanModal(prefill)} />
          )}
          {activeTab === 'account' && <AccountSecurityView />}
        </main>
      </div>

      {/* Modals */}
      <LoanFormModal
        open={loanModalOpen}
        editingLoan={editingLoan}
        prefillData={loanPrefillData}
        currency={currency}
        onClose={() => {
          setLoanModalOpen(false);
          setEditingLoan(null);
          setLoanPrefillData(null);
        }}
        onSave={async (input) => {
          if (editingLoan) {
            await updateLoan(editingLoan.id, input);
          } else {
            await addLoan(input);
          }
        }}
      />

      <MarkPaidModal
        installment={markPaidTarget}
        currency={currency}
        onClose={() => setMarkPaidTarget(null)}
        onConfirm={recordEmiPayment}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppDataProvider>
        <WorkspaceShell />
      </AppDataProvider>
    </ErrorBoundary>
  );
}
