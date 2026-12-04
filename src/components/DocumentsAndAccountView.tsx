import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  KeyRound,
  LogOut,
  PlusCircle,
  Save,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppData, type LoanInput } from '../context/AppDataContext';
import type {
  BankCategory,
  CurrencyCode,
  DocumentCategory,
  LoanDocument,
  OcrExtractedData,
} from '../types';
import { CURRENCY_META, formatCurrency } from '../utils/finance';

function parseOcrSummary(raw?: string): OcrExtractedData | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as OcrExtractedData;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      return { summary: trimmed };
    }
  }
  return { summary: trimmed };
}

function normalizeBankCategory(raw?: string): BankCategory {
  if (raw === 'National' || raw === 'Private' || raw === 'Cooperative' || raw === 'NBFC / Other') {
    return raw;
  }
  const lower = (raw || '').toLowerCase();
  if (lower.includes('national') || lower.includes('sbi') || lower.includes('public')) return 'National';
  if (lower.includes('coop') || lower.includes('co-op')) return 'Cooperative';
  if (lower.includes('nbfc')) return 'NBFC / Other';
  return 'Private';
}

interface DocumentsVaultViewProps {
  onApplyOcrLoan?: (prefill: Partial<LoanInput>) => void;
}

export function DocumentsVaultView({ onApplyOcrLoan }: DocumentsVaultViewProps) {
  const {
    loans,
    documents,
    currency,
    getIdToken,
    uploadLoanDocument,
    updateDocumentOcrSummary,
    deleteLoanDocument,
  } = useAppData();

  const [loanId, setLoanId] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Sanction Letter');
  const [filterLoanId, setFilterLoanId] = useState<string>('all');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [autoExtractOcr, setAutoExtractOcr] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<LoanDocument | null>(null);

  useEffect(() => {
    if (!loanId && loans.length > 0) {
      setLoanId(loans[0].id);
    }
  }, [loans, loanId]);

  const loanNameMap = useMemo(() => new Map(loans.map((l) => [l.id, l.name])), [loans]);

  const filteredDocs = useMemo(() => {
    if (filterLoanId === 'all') return documents;
    return documents.filter((d) => d.loanId === filterLoanId);
  }, [documents, filterLoanId]);

  const runOcrExtraction = async (payload: {
    mimeType: string;
    dataUrl: string;
    fileName: string;
  }): Promise<string> => {
    const token = await getIdToken();
    const res = await fetch('/api/ai/ocr-document', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json()) as { extracted?: OcrExtractedData; error?: string };
    if (!res.ok || !data.extracted) {
      throw new Error(data.error || 'Document OCR extraction failed.');
    }

    const serialized = JSON.stringify(data.extracted);
    if (serialized.length <= 1950) {
      return serialized;
    }
    const compact: OcrExtractedData = {
      ...data.extracted,
      summary: (data.extracted.summary || '').slice(0, 600),
    };
    return JSON.stringify(compact).slice(0, 1950);
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!loanId) {
      setErrorMsg('Please select a loan first (add a loan if you do not have one yet).');
      return;
    }
    if (!selectedFile) {
      setErrorMsg('Please choose a file to upload.');
      return;
    }
    if (selectedFile.size > 750000) {
      setErrorMsg('Maximum supported document size is 750 KB per file.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(selectedFile);
      });

      const mimeType = selectedFile.type || 'application/octet-stream';
      let ocrSummary = '';
      if (autoExtractOcr) {
        try {
          ocrSummary = await runOcrExtraction({
            mimeType,
            dataUrl,
            fileName: selectedFile.name,
          });
          setStatusMsg('Document uploaded and OCR details extracted.');
        } catch (ocrErr) {
          setStatusMsg(
            `Uploaded to vault, but OCR extraction could not complete: ${
              ocrErr instanceof Error ? ocrErr.message : 'Unsupported format'
            }`
          );
        }
      } else {
        setStatusMsg('Document uploaded to vault.');
      }

      await uploadLoanDocument({
        loanId,
        title: title.trim() || selectedFile.name,
        category,
        fileName: selectedFile.name,
        mimeType,
        fileSize: selectedFile.size,
        dataUrl,
        ocrSummary,
      });

      setTitle('');
      setSelectedFile(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleExtractExisting = async (docItem: LoanDocument) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setExtractingId(docItem.id);
    try {
      const ocrJson = await runOcrExtraction({
        mimeType: docItem.mimeType,
        dataUrl: docItem.dataUrl,
        fileName: docItem.fileName,
      });
      await updateDocumentOcrSummary(docItem.id, ocrJson);
      setStatusMsg(`Extracted OCR metadata for "${docItem.title}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OCR extraction failed.');
    } finally {
      setExtractingId(null);
    }
  };

  const handleApplyToLoan = (docItem: LoanDocument, ocr: OcrExtractedData) => {
    if (!onApplyOcrLoan) return;
    const prefill: Partial<LoanInput> = {
      name: docItem.title || (ocr.lenderName ? `${ocr.lenderName} Loan` : 'Extracted Loan'),
      lenderName: ocr.lenderName || '',
      bankCategory: normalizeBankCategory(ocr.bankCategory),
      lenderAccountNo: ocr.accountNumber || ocr.referenceNumber || '',
      principalAmount: ocr.principalOrAmount && ocr.principalOrAmount > 0 ? ocr.principalOrAmount : 500000,
      interestRate: ocr.interestRate && ocr.interestRate > 0 ? ocr.interestRate : 9.5,
      tenureMonths: ocr.tenureMonths && ocr.tenureMonths > 0 ? Math.round(ocr.tenureMonths) : 36,
      startDate: ocr.documentDate && /^\d{4}-\d{2}-\d{2}$/.test(ocr.documentDate) ? ocr.documentDate : undefined,
      notes: ocr.summary ? `OCR Extracted: ${ocr.summary}` : '',
    };
    onApplyOcrLoan(prefill);
  };

  const handleDownloadDoc = (docItem: LoanDocument) => {
    const a = document.createElement('a');
    a.href = docItem.dataUrl;
    a.download = docItem.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Document Intelligence &amp; Vault
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Store sanction letters, repayment receipts, and statements with AI OCR field extraction and loan prefill.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload Form */}
        <form
          onSubmit={handleFileUpload}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 self-start"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Upload &amp; Scan Document
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Associated Loan
            </label>
            <select
              value={loanId}
              onChange={(e) => setLoanId(e.target.value)}
              disabled={loans.length === 0}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {loans.length === 0 ? (
                <option value="">Add a loan first</option>
              ) : (
                loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.lenderName})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Document Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="Sanction Letter">Sanction Letter</option>
              <option value="Repayment Receipt">Repayment Receipt</option>
              <option value="Loan Statement">Loan Statement</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Document Title
            </label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., SBI Sanction Letter 2026"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Select File (PDF, PNG, JPG, WEBP, CSV, TXT · Max 750 KB)
            </label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 dark:file:border-slate-700 file:text-xs file:font-medium file:bg-slate-50 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={autoExtractOcr}
              onChange={(e) => setAutoExtractOcr(e.target.checked)}
              className="rounded accent-emerald-800"
            />
            Run AI OCR extraction automatically on upload
          </label>

          <button
            type="submit"
            disabled={uploading || loans.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Processing & Uploading...' : 'Upload to Vault'}
          </button>
        </form>

        {/* Stored Documents List */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Organized Loan Documents ({filteredDocs.length})
            </h2>

            <select
              value={filterLoanId}
              onChange={(e) => setFilterLoanId(e.target.value)}
              className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              <option value="all">All Loans</option>
              {loans.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          {filteredDocs.length === 0 ? (
            <div className="py-12 text-center">
              <FileText className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">No documents stored yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Upload sanction letters, repayment receipts, or statements to extract loan terms via AI OCR.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredDocs.map((docItem) => {
                const ocr = parseOcrSummary(docItem.ocrSummary);
                const isExtracting = extractingId === docItem.id;

                return (
                  <div key={docItem.id} className="py-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {docItem.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {docItem.category} · {loanNameMap.get(docItem.loanId) || 'Loan'} ·{' '}
                          <span className="font-mono">{(docItem.fileSize / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isExtracting}
                          onClick={() => handleExtractExisting(docItem)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg disabled:opacity-60"
                        >
                          <ScanText className="w-3.5 h-3.5" />
                          {isExtracting ? 'Scanning...' : ocr ? 'Re-scan OCR' : 'Extract OCR'}
                        </button>

                        {(docItem.mimeType.startsWith('image/') || docItem.mimeType === 'application/pdf') && (
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(docItem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Preview
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDownloadDoc(docItem)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteLoanDocument(docItem.id)}
                          aria-label="Delete document"
                          className="p-1.5 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {ocr && (
                      <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-400">
                            Extracted Document Intelligence
                          </span>
                          {onApplyOcrLoan && (ocr.lenderName || (ocr.principalOrAmount ?? 0) > 0) && (
                            <button
                              type="button"
                              onClick={() => handleApplyToLoan(docItem, ocr)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-400 hover:underline"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                              Create Loan from OCR
                            </button>
                          )}
                        </div>

                        {ocr.summary && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {ocr.summary}
                          </p>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
                          {ocr.lenderName && (
                            <div>
                              <span className="text-slate-500 block">Lender</span>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {ocr.lenderName} ({ocr.bankCategory || 'Bank'})
                              </span>
                            </div>
                          )}
                          {(ocr.principalOrAmount ?? 0) > 0 && (
                            <div>
                              <span className="text-slate-500 block">Amount</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {formatCurrency(ocr.principalOrAmount || 0, currency)}
                              </span>
                            </div>
                          )}
                          {(ocr.interestRate ?? 0) > 0 && (
                            <div>
                              <span className="text-slate-500 block">Interest Rate</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {ocr.interestRate}% APR
                              </span>
                            </div>
                          )}
                          {(ocr.emiAmount ?? 0) > 0 && (
                            <div>
                              <span className="text-slate-500 block">Monthly EMI</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {formatCurrency(ocr.emiAmount || 0, currency)}
                              </span>
                            </div>
                          )}
                          {(ocr.tenureMonths ?? 0) > 0 && (
                            <div>
                              <span className="text-slate-500 block">Tenure</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {ocr.tenureMonths} months
                              </span>
                            </div>
                          )}
                          {(ocr.accountNumber || ocr.referenceNumber) && (
                            <div>
                              <span className="text-slate-500 block">Account / Ref</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {ocr.accountNumber || ocr.referenceNumber}
                              </span>
                            </div>
                          )}
                          {ocr.documentDate && (
                            <div>
                              <span className="text-slate-500 block">Document Date</span>
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {ocr.documentDate}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{previewDoc.title}</div>
                <div className="text-xs text-slate-500">{previewDoc.fileName}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
              {previewDoc.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  className="max-w-full max-h-[70vh] object-contain rounded"
                />
              ) : (
                <iframe
                  src={previewDoc.dataUrl}
                  title={previewDoc.title}
                  className="w-full h-[70vh] rounded bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AccountSecurityView() {
  const {
    user,
    profile,
    saveProfile,
    changeUserPassword,
    sendForgotPassword,
    logout,
  } = useAppData();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(true);
  const [reminderDaysBefore, setReminderDaysBefore] = useState('5');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setCurrency(profile.currency || 'INR');
      setEmailRemindersEnabled(Boolean(profile.emailRemindersEnabled));
      setReminderDaysBefore(String(profile.reminderDaysBefore ?? 5));
    }
  }, [profile]);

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
      setProfileMsg('Profile and notification preferences updated.');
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
      setPwMsg('Password changed successfully.');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Profile &amp; Account Security
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage personal details, currency formatting, EMI reminder lead time, and password security.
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleProfileSave}
          className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
            User Profile &amp; Preferences
          </h2>

          {profileMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
              {profileMsg}
            </div>
          )}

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
                className="rounded accent-emerald-800"
              />
              Enable automatic monthly EMI reminder alerts
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Upcoming Reminder Window (Days Before Due Date)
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        {/* Password & Security */}
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-white pb-3 border-b border-slate-200 dark:border-slate-800">
            Password &amp; Authentication
          </h2>

          {hasPasswordProvider ? (
            <form onSubmit={handlePasswordChange} className="space-y-4">
              {pwErr && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {pwErr}
                </div>
              )}
              {pwMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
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
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-60"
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
                  className="text-xs font-medium text-emerald-800 dark:text-emerald-400 hover:underline"
                >
                  Send password reset email instead
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <p>
                You are signed in using Google Authentication (<strong className="text-slate-900 dark:text-slate-100">{user?.email}</strong>). Your credentials and password security are managed directly by Google.
              </p>
              <p>
                Firestore security rules verify your identity token and isolate every loan, EMI payment, offer, and uploaded document strictly to your account ID.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
