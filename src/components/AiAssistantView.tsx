import React, { useMemo, useRef, useState } from 'react';
import { Bot, RotateCcw, Send, Sparkles, User } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import {
  computeBankBreakdown,
  computeFinancialHealthScore,
  computePortfolioPredictions,
  formatCurrency,
} from '../utils/finance';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

const STARTER_PROMPTS = [
  'Which loan should I prepay first to minimize total interest?',
  'Analyze my bank-wise exposure across National, Private, and Cooperative banks.',
  'How can I improve my Financial Health Score and lower my EMI burden?',
  'What happens to my debt-free date if I add 15% extra toward my highest-APR loan?',
];

export function AiAssistantView() {
  const { loanMetrics, profile, currency, getIdToken } = useAppData();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const health = useMemo(
    () => computeFinancialHealthScore(loanMetrics, profile),
    [loanMetrics, profile]
  );
  const predictions = useMemo(
    () => computePortfolioPredictions(loanMetrics, 0),
    [loanMetrics]
  );
  const bankBreakdown = useMemo(() => computeBankBreakdown(loanMetrics), [loanMetrics]);

  const activeLoans = useMemo(
    () => loanMetrics.filter((m) => m.loan.status === 'Active' && m.remainingBalance > 0),
    [loanMetrics]
  );

  const portfolioContext = useMemo(() => {
    const totalRemaining = activeLoans.reduce((s, m) => s + m.remainingBalance, 0);
    const totalMonthlyEmi = activeLoans.reduce((s, m) => s + m.monthlyEmi, 0);
    const totalOverdue = activeLoans.reduce((s, m) => s + m.overdueCount, 0);

    return {
      currency,
      monthlyIncome: profile?.monthlyIncome ?? 0,
      monthlyLivingExpenses: profile?.monthlyLivingExpenses ?? 0,
      totalActiveRemainingDebt: Math.round(totalRemaining),
      totalMonthlyEmiCommitment: Math.round(totalMonthlyEmi),
      overdueInstallmentsCount: totalOverdue,
      financialHealthScore: health.totalScore,
      riskLevel: health.riskLevel,
      dtiRatioPct: Number(health.dtiRatio.toFixed(1)),
      weightedAvgAprPct: Number(health.weightedAvgApr.toFixed(2)),
      baselineDebtFreeDate: predictions.baselineDebtFreeDate,
      totalFutureInterestBaseline: Math.round(predictions.totalFutureInterestBaseline),
      bankBreakdown: bankBreakdown.map((b) => ({
        lenderName: b.lenderName,
        bankCategory: b.bankCategory,
        loanCount: b.loanCount,
        remainingBalance: Math.round(b.remainingBalance),
        monthlyEmi: Math.round(b.monthlyEmi),
        weightedAprPct: Number(b.weightedApr.toFixed(2)),
      })),
      activeLoans: activeLoans.map((m) => ({
        name: m.loan.name,
        loanType: m.loan.loanType,
        bankCategory: m.loan.bankCategory || 'Private',
        lenderName: m.loan.lenderName,
        rateType: m.loan.rateType,
        interestRatePct: m.loan.interestRate,
        monthlyEmi: Math.round(m.monthlyEmi),
        remainingBalance: Math.round(m.remainingBalance),
        remainingMonths: m.remainingInstallmentsCount,
        nextDueDate: m.nextDueDate,
        overdueCount: m.overdueCount,
      })),
    };
  }, [activeLoans, bankBreakdown, currency, health, predictions, profile]);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
          portfolioContext,
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Could not generate financial guidance.');
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages([...nextMessages, assistantMsg]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessage(input);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            AI Financial Assistant
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Personalized repayment strategies, bank rate guidance, and DTI optimization grounded in your live loan ledger.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Conversation
          </button>
        )}
      </div>

      {/* Grounded Context Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Debt Context</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatCurrency(portfolioContext.totalActiveRemainingDebt, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeLoans.length} active loan{activeLoans.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Monthly EMI Burden</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {formatCurrency(portfolioContext.totalMonthlyEmiCommitment, currency)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {health.dtiRatio.toFixed(1)}% DTI · {health.weightedAvgApr.toFixed(2)}% APR
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Health Score</div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-400 mt-1">
            {health.totalScore} / 100
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{health.riskLevel}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Projected Debt-Free</div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {predictions.baselineDebtFreeDate || 'Debt-Free'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {bankBreakdown.length} bank relationship{bankBreakdown.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Chat Workspace */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-[480px] max-h-[680px]">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              ClearLedger Advisory Thread
            </span>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Reads your live balances &amp; rates securely
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-6 space-y-5">
              <div className="text-center space-y-2">
                <Bot className="w-9 h-9 text-emerald-800 dark:text-emerald-400 mx-auto" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Ask about payoff strategy, bank rates, or EMI planning
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Every answer uses your current balances, interest rates, income, and bank sector mix.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={loading}
                    onClick={() => sendMessage(prompt)}
                    className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-700 dark:hover:border-emerald-600 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-colors text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
                  </div>
                )}

                <div
                  className={`max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="space-y-1.5 whitespace-pre-wrap">{msg.content}</div>
                  <div
                    className={`text-[11px] mt-1.5 font-mono ${
                      msg.role === 'user' ? 'text-emerald-200' : 'text-slate-400'
                    }`}
                  >
                    {msg.timestamp}
                  </div>
                </div>

                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-emerald-800 dark:text-emerald-400" />
              </div>
              <div className="px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                Analyzing your loan ledger and computing recommendations...
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-6 mb-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
        >
          <input
            type="text"
            maxLength={2000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about prepayments, loan consolidation, or EMI burden..."
            disabled={loading}
            className="flex-1 px-4 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
