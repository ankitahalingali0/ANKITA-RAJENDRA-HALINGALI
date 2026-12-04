import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Download,
  Eye,
  FileText,
  PlusCircle,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAppData, type LoanInput } from '../context/AppDataContext';
import type {
  BankCategory,
  DocumentCategory,
  LoanDocument,
  OcrExtractedData,
} from '../types';
import { formatCurrency } from '../utils/finance';
import { generateClosureCertificatePdf } from '../utils/exports';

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
    profile,
    loans,
    documents,
    closureCertificates,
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

  const loanMap = useMemo(() => new Map(loans.map((l) => [l.id, l])), [loans]);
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
        <h1 className="text-xl font-bold text-[#0F2744] dark:text-white">
          Document Intelligence, Digital Vault &amp; Closure NOCs
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Store sanction letters, repayment receipts, and statements with AI OCR field extraction and Closure Certificate archives.
        </p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-[#0F2744] dark:text-blue-200">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleFileUpload}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 self-start"
        >
          <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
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
              className="rounded accent-[#0F2744]"
            />
            Run AI OCR extraction automatically on upload
          </label>

          <button
            type="submit"
            disabled={uploading || loans.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg transition-colors disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Processing & Uploading...' : 'Upload to Vault'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F2744] dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg disabled:opacity-60"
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
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg"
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
                            <span className="text-xs font-semibold text-[#0F2744] dark:text-blue-300">
                              Extracted Document Intelligence
                            </span>
                            {onApplyOcrLoan && (ocr.lenderName || (ocr.principalOrAmount ?? 0) > 0) && (
                              <button
                                type="button"
                                onClick={() => handleApplyToLoan(docItem, ocr)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F2744] dark:text-blue-300 hover:underline"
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
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {closureCertificates.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 mb-3">
                <Award className="w-4 h-4 text-[#0F2744] dark:text-blue-300" />
                <h2 className="text-base font-bold text-[#0F2744] dark:text-white">
                  Closure Certificates &amp; NOC Archive ({closureCertificates.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {closureCertificates.map((c) => (
                  <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {loanNameMap.get(c.loanId) || c.loanId} · {c.lenderName}
                      </div>
                      <div className="font-mono text-slate-500">
                        NOC #{c.certificateNo} · {c.closureDate} · {c.nocStatus}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => generateClosureCertificatePdf(profile, c, loanMap.get(c.loanId), currency)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2744] hover:bg-[#17355C] rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download NOC PDF
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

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
