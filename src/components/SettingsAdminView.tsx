import React, { useEffect, useState } from 'react';
import {
  Activity,
  Download,
  Globe,
  KeyRound,
  LogOut,
  Moon,
  Save,
  Shield,
  Sun,
  Upload,
} from 'lucide-react';
import { useAppData, type AdminOverviewData } from '../context/AppDataContext';
import type { CurrencyCode, LanguageCode } from '../types';
import { CURRENCY_META, formatCurrency, getTodayIso } from '../utils/finance';

type SettingsTab = 'profile' | 'activity' | 'backup' | 'admin';

export function SettingsAdminView() {
  const {
    user,
    profile,
    isAdminUser,
    language,
    setLanguage,
    darkMode,
    setDarkMode,
    activityLogs,
    saveProfile,
    changeUserPassword,
    sendForgotPassword,
    buildUserBackupJson,
    restoreUserBackupJson,
    fetchAdminOverview,
    logout,
  } = useAppData();

  const [subTab, setSubTab] = useState<SettingsTab>('profile');

  // Profile & Preferences state
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(true);
  const [reminderDaysBefore, setReminderDaysBefore] = useState('5');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  // Backup/Restore state
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [restoreErr, setRestoreErr] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Admin state
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);
  const [adminErr, setAdminErr] = useState<string | null>(null);
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setCurrency(profile.currency || 'INR');
      setEmailRemindersEnabled(Boolean(profile.emailRemindersEnabled));
      setReminderDaysBefore(String(profile.reminderDaysBefore ?? 5));
    }
  }, [profile]);

  useEffect(() => {
    if (subTab === 'admin' && isAdminUser && !adminData && !loadingAdmin) {
      setLoadingAdmin(true);
      setAdminErr(null);
      fetchAdminOverview()
        .then((res) => setAdminData(res))
        .catch((err) => setAdminErr(err instanceof Error ? err.message : 'Unable to load admin metrics.'))
        .finally(() => setLoadingAdmin(false));
    }
  }, [subTab, isAdminUser, adminData, loadingAdmin, fetchAdminOverview]);

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password')
  );

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      await saveProfile({
        displayName: displayName.trim() || 'Account Holder',
        phone: phone.trim(),
        currency,
        emailRemindersEnabled,
        reminderDaysBefore: Math.min(30, Math.max(1, Number(reminderDaysBefore) || 5)),
      });
      setProfileMsg('Profile and preferences saved.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    if (newPassword.length < 6) {
      setPwErr('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      await changeUserPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Password updated successfully.');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPw(false);
    }
  };

  const handleDownloadBackup = () => {
    const json = buildUserBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearledger-backup-${getTodayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreStatus(null);
    setRestoreErr(null);
    setRestoring(true);
    try {
      const text = await file.text();
      const result = await restoreUserBackupJson(text);
      setRestoreStatus(
        `Restored ${result.restoredLoans} loan(s) and ${result.restoredBanks} bank(s) from backup.`
      );
    } catch (err) {
      setRestoreErr(err instanceof Error ? err.message : 'Invalid JSON backup file.');
    } finally {
      setRestoring(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
            Settings, Activity Log &amp; Administration
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure profile, English/Kannada language, dark theme, backups, audit logs, and admin tools.
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('profile')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            subTab === 'profile'
              ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Profile, Language &amp; Security
        </button>
        <button
          type="button"
          onClick={() => setSubTab('activity')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            subTab === 'activity'
              ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Activity History ({activityLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('backup')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
            subTab === 'backup'
              ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Backup &amp; Restore
        </button>
        {isAdminUser && (
          <button
            type="button"
            onClick={() => setSubTab('admin')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'admin'
                ? 'bg-white dark:bg-slate-900 text-[#0F2744] dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Admin Console
          </button>
        )}
      </div>

      {/* PROFILE, LANGUAGE, THEME & PASSWORD */}
      {subTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleProfileSave}
            className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Account Preferences &amp; Localization
            </h2>

            {profileMsg && (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-[#0F2744] dark:text-blue-200">
                {profileMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Interface Language
                </label>
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#0F2744] dark:text-blue-300 shrink-0" />
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="en">English</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Display Theme
                </label>
                <button
                  type="button"
                  onClick={() => setDarkMode(!darkMode)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  {darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={profile?.email || user?.email || ''}
                className="w-full px-3 py-2 text-sm bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Phone Number</label>
                <input
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Display Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {(Object.keys(CURRENCY_META) as CurrencyCode[]).map((c) => (
                    <option key={c} value={c}>
                      {CURRENCY_META[c].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2 space-y-3 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailRemindersEnabled}
                  onChange={(e) => setEmailRemindersEnabled(e.target.checked)}
                  className="rounded accent-[#0F2744]"
                />
                Enable automatic monthly EMI reminder alerts
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Upcoming Reminder Lead Time (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={reminderDaysBefore}
                  onChange={(e) => setReminderDaysBefore(e.target.value)}
                  className="w-32 px-3 py-1.5 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingProfile ? 'Saving...' : 'Save Settings'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
              Password &amp; Session Security
            </h2>

            {hasPasswordProvider ? (
              <form onSubmit={handlePasswordChange} className="space-y-4">
                {pwErr && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                    {pwErr}
                  </div>
                )}
                {pwMsg && (
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-[#0F2744] dark:text-blue-200">
                    {pwMsg}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingPw}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" />
                    {savingPw ? 'Updating...' : 'Change Password'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (user?.email) {
                        await sendForgotPassword(user.email);
                        setPwMsg('Password reset link sent to your email.');
                      }
                    }}
                    className="text-xs font-medium text-blue-900 dark:text-blue-300 hover:underline"
                  >
                    Send password reset email
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <p>
                  You are signed in using Google Authentication (<strong className="text-slate-900 dark:text-slate-100">{user?.email}</strong>). Credentials are managed directly by Google.
                </p>
                <p>
                  Firestore security rules enforce strict account ownership across all loans, banks, credit score logs, closure certificates, and vault documents.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ACTIVITY HISTORY */}
      {subTab === 'activity' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
            <Activity className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
              Account Activity Audit Log
            </h2>
          </div>

          {activityLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No actions logged in this account yet. Creating loans, recording EMIs, or uploading documents records audit events here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {activityLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#0F2744] dark:text-blue-300">{log.module}</span>
                    <span className="text-slate-300 dark:text-slate-700 mx-1.5">·</span>
                    <span className="font-medium text-slate-900 dark:text-white">{log.action}</span>
                  </div>
                  <span className="text-slate-500 font-mono">{log.details || 'Verified'}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BACKUP & RESTORE */}
      {subTab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">Export JSON Backup</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Download an encrypted-in-transit JSON snapshot of your banks, loans, EMI payments, offers, credit score records, and closure NOCs.
            </p>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg"
            >
              <Download className="w-4 h-4" />
              Download ClearLedger JSON Backup
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F2744] dark:text-white">Restore From Backup</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Import banks and loans from a previously exported ClearLedger JSON backup into your active account.
            </p>
            {restoreStatus && (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 text-xs text-[#0F2744] dark:text-blue-200">
                {restoreStatus}
              </div>
            )}
            {restoreErr && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 text-xs text-red-700 dark:text-red-300">
                {restoreErr}
              </div>
            )}
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F2744] dark:text-blue-200 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg cursor-pointer">
              <Upload className="w-4 h-4" />
              {restoring ? 'Restoring...' : 'Select Backup JSON File'}
              <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="hidden" />
            </label>
          </div>
        </div>
      )}

      {/* ADMIN CONSOLE */}
      {subTab === 'admin' && isAdminUser && (
        <div className="space-y-6">
          {loadingAdmin && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
              Loading platform administration metrics...
            </div>
          )}
          {adminErr && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 text-xs text-red-700 dark:text-red-300">
              {adminErr}
            </div>
          )}
          {adminData && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Registered Accounts</div>
                  <div className="text-2xl font-bold font-mono text-[#0F2744] dark:text-white mt-1">
                    {adminData.users.length}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Total Loans Tracked</div>
                  <div className="text-2xl font-bold font-mono text-[#0F2744] dark:text-white mt-1">
                    {adminData.totalLoans}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Banks &amp; Payments</div>
                  <div className="text-2xl font-bold font-mono text-[#0F2744] dark:text-white mt-1">
                    {adminData.totalBanks} / {adminData.totalPayments}
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Portfolio Volume</div>
                  <div className="text-xl font-bold font-mono text-[#0F2744] dark:text-white mt-1">
                    {formatCurrency(adminData.totalPrincipal, currency)}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                <h3 className="text-sm font-bold text-[#0F2744] dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
                  Platform Accounts ({adminData.users.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3">Account Holder</th>
                        <th className="py-2 px-3">Email</th>
                        <th className="py-2 px-3">Currency</th>
                        <th className="py-2 pl-3 text-right">Monthly Income</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {adminData.users.map((u) => (
                        <tr key={u.uid}>
                          <td className="py-2.5 pr-3 font-semibold">{u.displayName}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">{u.email}</td>
                          <td className="py-2.5 px-3 font-mono">{u.currency}</td>
                          <td className="py-2.5 pl-3 text-right font-mono">{formatCurrency(u.monthlyIncome || 0, u.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
