import React, { useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { ShieldCheck, Trash2, TrendingUp } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { CreditBureau } from '../types';
import { getTodayIso } from '../utils/finance';
import '../utils/chartSetup';

const BUREAUS: CreditBureau[] = ['CIBIL', 'Experian', 'Equifax', 'CRIF'];

export function CreditScoreView() {
  const { creditScores, loanMetrics, addCreditScore, deleteCreditScore } = useAppData();

  const [score, setScore] = useState('765');
  const [bureau, setBureau] = useState<CreditBureau>('CIBIL');
  const [recordedDate, setRecordedDate] = useState(getTodayIso());
  const [utilizationPct, setUtilizationPct] = useState('22');
  const [onTimePct, setOnTimePct] = useState('100');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Interactive what-if simulator inputs
  const [simUtilPct, setSimUtilPct] = useState(25);
  const [simOverdueResolved, setSimOverdueResolved] = useState(true);

  const overdueCount = useMemo(
    () => loanMetrics.reduce((s, m) => s + m.overdueCount, 0),
    [loanMetrics]
  );

  const latest = creditScores[0] || null;
  const previous = creditScores[1] || null;
  const delta = latest && previous ? latest.score - previous.score : 0;

  const scoreBand = (val: number) => {
    if (val >= 780) return { label: 'Excellent (Prime Rates)', tone: 'text-emerald-700 dark:text-emerald-400' };
    if (val >= 720) return { label: 'Good (Preferred)', tone: 'text-blue-800 dark:text-blue-300' };
    if (val >= 650) return { label: 'Fair (Standard Terms)', tone: 'text-amber-600 dark:text-amber-400' };
    return { label: 'Needs Repair', tone: 'text-red-600 dark:text-red-400' };
  };

  const baseScoreForSim = latest?.score ?? 730;
  const simulatedScore = useMemo(() => {
    const utilGain = Math.round((35 - simUtilPct) * 0.6);
    const overdueImpact = overdueCount > 0 && !simOverdueResolved ? -45 : overdueCount > 0 && simOverdueResolved ? 20 : 0;
    return Math.min(900, Math.max(300, baseScoreForSim + utilGain + overdueImpact));
  }, [baseScoreForSim, simUtilPct, overdueCount, simOverdueResolved]);

  const chartData = useMemo(() => {
    const chrono = [...creditScores].sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
    return {
      labels: chrono.map((c) => `${c.recordedDate} (${c.bureau})`),
      datasets: [
        {
          label: 'Credit Score',
          data: chrono.map((c) => c.score),
          borderColor: '#0F2744',
          backgroundColor: 'rgba(15, 39, 68, 0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#1E3A8A',
        },
      ],
    };
  }, [creditScores]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await addCreditScore({
        score: Math.min(900, Math.max(300, Number(score) || 700)),
        bureau,
        recordedDate,
        utilizationPct: Math.min(100, Math.max(0, Number(utilizationPct) || 0)),
        onTimePct: Math.min(100, Math.max(0, Number(onTimePct) || 100)),
        notes: notes.trim(),
      });
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const latestBand = scoreBand(latest?.score ?? 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
          Credit Score Tracker &amp; Bureau History
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Track CIBIL, Experian, Equifax, and CRIF scores alongside utilization and on-time EMI discipline.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Latest Recorded Score</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#0F2744] dark:text-white">
            {latest ? latest.score : '—'}
          </div>
          <div className={`text-xs font-semibold mt-1 ${latest ? latestBand.tone : 'text-slate-400'}`}>
            {latest ? `${latest.bureau} · ${latestBand.label}` : 'Log first bureau pull'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Score Movement</div>
          <div
            className={`text-3xl font-bold font-mono tabular-nums ${
              delta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
            }`}
          >
            {previous ? `${delta >= 0 ? '+' : ''}${delta} pts` : '0 pts'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {previous ? `Since ${previous.recordedDate}` : 'Add 2+ pulls to track change'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Portfolio Delinquency Flag</div>
          <div className={`text-3xl font-bold font-mono tabular-nums ${overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {overdueCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {overdueCount === 0 ? 'Zero overdue EMIs protecting score' : 'Overdue EMIs risk bureau penalty'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
            Log Credit Bureau Score
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Score (300–900)
              </label>
              <input
                type="number"
                required
                min={300}
                max={900}
                value={score}
                onChange={(e) => setScore(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bureau
              </label>
              <select
                value={bureau}
                onChange={(e) => setBureau(e.target.value as CreditBureau)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {BUREAUS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Report Date
            </label>
            <input
              type="date"
              required
              value={recordedDate}
              onChange={(e) => setRecordedDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Utilization (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={utilizationPct}
                onChange={(e) => setUtilizationPct(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                On-Time Payments (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={onTimePct}
                onChange={(e) => setOnTimePct(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <input
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., After vehicle loan payoff"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full px-4 py-2.5 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Score Record'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <TrendingUp className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
              <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                Credit Score Trajectory
              </h2>
            </div>

            {creditScores.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                Add at least one credit bureau pull to visualize your score trend.
              </p>
            ) : (
              <div className="h-60">
                <Line
                  data={chartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                      y: { min: 550, max: 900, grid: { color: 'rgba(148,163,184,0.15)' } },
                      x: { grid: { display: false } },
                    },
                  }}
                />
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
                <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                  What-If Score Estimator
                </h2>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-[#0F2744] dark:text-blue-300">
                Projected: {simulatedScore}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Target Credit Utilization</span>
                  <span className="font-mono font-bold">{simUtilPct}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={80}
                  step={5}
                  value={simUtilPct}
                  onChange={(e) => setSimUtilPct(Number(e.target.value))}
                  className="w-full accent-[#0F2744]"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={simOverdueResolved}
                  onChange={(e) => setSimOverdueResolved(e.target.checked)}
                  className="rounded accent-[#0F2744]"
                />
                Maintain 100% on-time EMI streak (zero overdue)
              </label>
            </div>
          </div>

          {creditScores.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <h3 className="text-sm font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
                Bureau Pull History
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 px-3">Bureau</th>
                      <th className="py-2 px-3 text-right">Score</th>
                      <th className="py-2 px-3 text-right">Utilization</th>
                      <th className="py-2 px-3 text-right">On-Time</th>
                      <th className="py-2 px-3">Notes</th>
                      <th className="py-2 pl-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {creditScores.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3">{c.recordedDate}</td>
                        <td className="py-2.5 px-3 font-sans font-semibold">{c.bureau}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#0F2744] dark:text-blue-300">{c.score}</td>
                        <td className="py-2.5 px-3 text-right">{c.utilizationPct}%</td>
                        <td className="py-2.5 px-3 text-right">{c.onTimePct}%</td>
                        <td className="py-2.5 px-3 font-sans text-slate-500">{c.notes || '—'}</td>
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => deleteCreditScore(c.id)}
                            aria-label="Delete credit score"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
