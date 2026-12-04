import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Calculator,
  CalendarDays,
  FileArchive,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Settings,
  ShieldAlert,
  Sun,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppDataProvider, useAppData, type LoanInput } from './context/AppDataContext';
import { AuthView } from './components/AuthView';
import { ClearLedgerLogo } from './components/ClearLedgerLogo';
import { DashboardView } from './components/DashboardView';
import { BanksDirectoryView } from './components/BanksDirectoryView';
import { LoansAndEmiView } from './components/LoansAndEmiView';
import { EmiCalendarView } from './components/EmiCalendarView';
import { CalculatorsView } from './components/CalculatorsView';
import { IntelligenceSimulatorsView } from './components/IntelligenceSimulatorsView';
import { CreditScoreView } from './components/CreditScoreView';
import { AiAssistantView } from './components/AiAssistantView';
import { DocumentsVaultView } from './components/DocumentsAndAccountView';
import { SettingsAdminView } from './components/SettingsAdminView';
import { LoanFormModal } from './components/LoanFormModal';
import { MarkPaidModal } from './components/MarkPaidModal';
import { getTranslations } from './i18n/translations';
import type { Loan, ScheduledInstallment } from './types';

type ActiveTab =
  | 'overview'
  | 'banks'
  | 'loans'
  | 'calendar'
  | 'calculators'
  | 'intelligence'
  | 'credit'
  | 'assistant'
  | 'vault'
  | 'settings';

function WorkspaceShell() {
  const {
    user,
    authReady,
    profile,
    currency,
    language,
    setLanguage,
    darkMode,
    setDarkMode,
    isAdminUser,
    addLoan,
    updateLoan,
    recordEmiPayment,
    loanMetrics,
  } = useAppData();

  const t = getTranslations(language);

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    { id: 'banks', label: t.navBanks, icon: Building2 },
    { id: 'loans', label: t.navLoans, icon: Wallet },
    { id: 'calendar', label: t.navCalendar, icon: CalendarDays },
    { id: 'calculators', label: t.navCalculators, icon: Calculator },
    { id: 'intelligence', label: t.navIntelligence, icon: ShieldAlert },
    { id: 'credit', label: t.navCredit, icon: TrendingUp },
    { id: 'assistant', label: t.navAssistant, icon: Bot },
    { id: 'vault', label: t.navVault, icon: FileArchive },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null);
  const [loanPrefillData, setLoanPrefillData] = useState<Partial<LoanInput> | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<ScheduledInstallment | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-[#0F2744] dark:text-slate-300">
          <ClearLedgerLogo className="w-7 h-7 animate-pulse" />
          Loading ClearLedger...
        </div>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return <AuthView />;
  }

  const overdueTotal = loanMetrics.reduce((s, m) => s + m.overdueCount, 0);
  const currentNav = navItems.find((n) => n.id === activeTab) || navItems[0];

  const openNewLoanModal = (prefill: Partial<LoanInput> | null = null) => {
    setEditingLoan(null);
    setLoanPrefillData(prefill);
    setLoanModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Navy Blue Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0F2744] text-white border-r border-blue-950">
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClearLedgerLogo inverted className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <span className="font-display font-bold text-lg tracking-tight text-white block leading-none whitespace-nowrap">
                {t.brandName}
              </span>
              {isAdminUser && (
                <span className="text-[10px] text-blue-300 font-medium tracking-wide block mt-0.5">
                  Admin Console
                </span>
              )}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white/15 text-white shadow-xs'
                    : 'text-blue-100/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'loans' && overdueTotal > 0 && (
                  <span className="text-xs font-mono font-bold text-red-300">
                    {overdueTotal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-white/10 rounded-lg p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  language === 'en' ? 'bg-white text-[#0F2744]' : 'text-blue-100 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('kn')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  language === 'kn' ? 'bg-white text-[#0F2744]' : 'text-blue-100 hover:text-white'
                }`}
              >
                ಕನ್ನಡ
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {profile?.displayName || user.displayName || 'Account Holder'}
            </div>
            <div className="text-[11px] text-blue-200/80 truncate">{user.email}</div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-xs bg-[#0F2744] text-white h-full border-r border-blue-950 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2">
                <ClearLedgerLogo inverted className="w-6 h-6" />
                <span className="font-display font-bold text-base">ClearLedger</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-blue-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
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
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                      active ? 'bg-white/15 text-white' : 'text-blue-100/80 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-white/10 rounded-lg p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-2 py-1 rounded-md ${
                    language === 'en' ? 'bg-white text-[#0F2744]' : 'text-blue-100'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('kn')}
                  className={`px-2 py-1 rounded-md ${
                    language === 'kn' ? 'bg-white text-[#0F2744]' : 'text-blue-100'
                  }`}
                >
                  ಕನ್ನಡ
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                aria-label="Toggle theme"
                className="p-1.5 rounded-lg text-blue-100 hover:bg-white/10"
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
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-8 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ml-2 text-[#0F2744] dark:text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              {t.brandName} <span aria-hidden="true">/</span>{' '}
              <span className="font-semibold text-[#0F2744] dark:text-white">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {overdueTotal > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('loans')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {overdueTotal} Overdue
              </button>
            )}
            <button
              type="button"
              onClick={() => openNewLoanModal(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] hover:bg-blue-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {t.addLoan}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <DashboardView
              onOpenAddLoan={() => openNewLoanModal(null)}
              onMarkPaid={(inst) => setMarkPaidTarget(inst)}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'banks' && (
            <BanksDirectoryView onAddLoanForBank={(prefill) => openNewLoanModal(prefill)} />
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

          {activeTab === 'calendar' && (
            <EmiCalendarView onMarkPaid={(inst) => setMarkPaidTarget(inst)} />
          )}

          {activeTab === 'calculators' && <CalculatorsView />}
          {activeTab === 'intelligence' && <IntelligenceSimulatorsView />}
          {activeTab === 'credit' && <CreditScoreView />}
          {activeTab === 'assistant' && <AiAssistantView />}

          {activeTab === 'vault' && (
            <DocumentsVaultView onApplyOcrLoan={(prefill) => openNewLoanModal(prefill)} />
          )}

          {activeTab === 'settings' && <SettingsAdminView />}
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
