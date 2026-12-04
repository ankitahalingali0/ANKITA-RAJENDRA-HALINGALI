import React, { useMemo, useState } from 'react';
import { Building2, Edit3, Mail, Phone, Plus, Trash2 } from 'lucide-react';
import { useAppData, type BankInput, type LoanInput } from '../context/AppDataContext';
import type { BankCategory, BankRecord } from '../types';
import { formatCurrency } from '../utils/finance';

interface BanksDirectoryViewProps {
  onAddLoanForBank: (prefill: Partial<LoanInput>) => void;
}

const BANK_CATEGORIES: BankCategory[] = ['National', 'Private', 'Cooperative', 'NBFC / Other'];

export function BanksDirectoryView({ onAddLoanForBank }: BanksDirectoryViewProps) {
  const { banks, loanMetrics, currency, addBank, updateBank, deleteBank } = useAppData();

  const [editingBank, setEditingBank] = useState<BankRecord | null>(null);
  const [bankName, setBankName] = useState('');
  const [bankCategory, setBankCategory] = useState<BankCategory>('National');
  const [branchName, setBranchName] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<'All' | BankCategory>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingBank(null);
    setBankName('');
    setBankCategory('National');
    setBranchName('');
    setIfscCode('');
    setContactPhone('');
    setContactEmail('');
    setNotes('');
    setError(null);
  };

  const startEdit = (bank: BankRecord) => {
    setEditingBank(bank);
    setBankName(bank.bankName);
    setBankCategory(bank.bankCategory);
    setBranchName(bank.branchName || '');
    setIfscCode(bank.ifscCode || '');
    setContactPhone(bank.contactPhone || '');
    setContactEmail(bank.contactEmail || '');
    setNotes(bank.notes || '');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!bankName.trim()) {
      setError('Bank name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload: BankInput = {
        bankName: bankName.trim(),
        bankCategory,
        branchName: branchName.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        notes: notes.trim(),
      };
      if (editingBank) {
        await updateBank(editingBank.id, payload);
      } else {
        await addBank(payload);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bank record.');
    } finally {
      setSaving(false);
    }
  };

  const bankStatsMap = useMemo(() => {
    const map = new Map<string, { loanCount: number; activeBalance: number; monthlyEmi: number }>();
    for (const m of loanMetrics) {
      const key = m.loan.lenderName.trim().toLowerCase();
      const cur = map.get(key) || { loanCount: 0, activeBalance: 0, monthlyEmi: 0 };
      cur.loanCount += 1;
      if (m.loan.status === 'Active') {
        cur.activeBalance += m.remainingBalance;
        cur.monthlyEmi += m.monthlyEmi;
      }
      map.set(key, cur);
    }
    return map;
  }, [loanMetrics]);

  const filteredBanks = useMemo(() => {
    if (filterCat === 'All') return banks;
    return banks.filter((b) => b.bankCategory === filterCat);
  }, [banks, filterCat]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
            Multi-Bank Directory &amp; Branch Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Organize Nationalized, Private, Cooperative, and NBFC lending partners, branch IFSC details, and contacts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(['All', ...BANK_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterCat === cat
                  ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {cat === 'All' ? 'All Sectors' : cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
              {editingBank ? 'Edit Bank Details' : 'Add Lending Bank'}
            </h2>
            {editingBank && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-blue-900 dark:text-blue-300 hover:underline"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Bank / Institution Name
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g., State Bank of India"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bank Sector
              </label>
              <select
                value={bankCategory}
                onChange={(e) => setBankCategory(e.target.value as BankCategory)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {BANK_CATEGORIES.map((bc) => (
                  <option key={bc} value={bc}>
                    {bc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                IFSC / Routing Code
              </label>
              <input
                type="text"
                maxLength={30}
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                placeholder="SBIN0000813"
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Branch Name &amp; Location
            </label>
            <input
              type="text"
              maxLength={120}
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="e.g., MG Road Retail Asset Branch"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Branch Phone
              </label>
              <input
                type="tel"
                maxLength={30}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="1800-..."
                className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Relationship Email
              </label>
              <input
                type="email"
                maxLength={120}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="desk@bank.com"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Branch Notes
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="RM contact, nodal officer, or account notes..."
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : editingBank ? 'Update Bank Record' : 'Add Bank to Directory'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-4">
          {filteredBanks.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <Building2 className="w-9 h-9 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No banks added in this sector yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Add National, Private, or Cooperative banks on the left to link branch contacts and quickly pre-fill new loans.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredBanks.map((bank) => {
                const stats = bankStatsMap.get(bank.bankName.trim().toLowerCase()) || {
                  loanCount: 0,
                  activeBalance: 0,
                  monthlyEmi: 0,
                };
                return (
                  <div
                    key={bank.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-blue-900 dark:text-blue-300">
                            {bank.bankCategory} Bank {bank.ifscCode ? `· ${bank.ifscCode}` : ''}
                          </div>
                          <h3 className="text-base font-bold text-[#0F2744] dark:text-white truncate mt-0.5">
                            {bank.bankName}
                          </h3>
                          {bank.branchName && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Branch: {bank.branchName}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(bank)}
                            aria-label="Edit bank"
                            className="p-1.5 text-slate-400 hover:text-[#0F2744] dark:hover:text-blue-300"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === bank.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteBank(bank.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded"
                            >
                              Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(bank.id)}
                              aria-label="Delete bank"
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                        <div>
                          <span className="text-slate-500 block font-sans">Linked Loans</span>
                          <strong className="text-slate-900 dark:text-white">{stats.loanCount}</strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block font-sans">Active Balance</span>
                          <strong className="text-slate-900 dark:text-white">
                            {formatCurrency(stats.activeBalance, currency)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-500 block font-sans">Monthly EMI</span>
                          <strong className="text-[#0F2744] dark:text-blue-300">
                            {formatCurrency(stats.monthlyEmi, currency)}
                          </strong>
                        </div>
                      </div>

                      {(bank.contactPhone || bank.contactEmail || bank.notes) && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                          {bank.contactPhone && (
                            <div className="flex items-center gap-1.5 font-mono">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{bank.contactPhone}</span>
                            </div>
                          )}
                          {bank.contactEmail && (
                            <div className="flex items-center gap-1.5 truncate">
                              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{bank.contactEmail}</span>
                            </div>
                          )}
                          {bank.notes && <p className="text-xs text-slate-500 pt-0.5">{bank.notes}</p>}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onAddLoanForBank({
                          lenderName: bank.bankName,
                          bankCategory: bank.bankCategory,
                        })
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F2744] dark:text-blue-200 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Loan with {bank.bankName}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
