import React, { useState, useEffect } from 'react';
import {
  FileText,
  FileSpreadsheet,
  FileCode2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  FORMAT_META,
  GeneratedDocMeta,
  buildDocumentBlob,
  formatFileSize,
  triggerBlobDownload,
} from '../utils/documentGenerator';

interface ChatDocumentCardProps {
  docMeta: GeneratedDocMeta;
}

export const ChatDocumentCard: React.FC<ChatDocumentCardProps> = ({ docMeta }) => {
  const meta = FORMAT_META[docMeta.format];
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

  const handleDownload = async () => {
    setPreviewError(null);
    setDownloading(true);
    try {
      const blob = await buildDocumentBlob(docMeta.format, docMeta.title, docMeta.rawContent);
      triggerBlobDownload(blob, docMeta.filename);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 1800);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Unable to generate file.');
    } finally {
      setDownloading(false);
    }
  };

  const handleTogglePreview = async () => {
    setPreviewError(null);
    if (showPreview) {
      setShowPreview(false);
      return;
    }
    setShowPreview(true);
    if (docMeta.format === 'pdf' && !pdfPreviewUrl) {
      try {
        const blob = await buildDocumentBlob('pdf', docMeta.title, docMeta.rawContent);
        const url = URL.createObjectURL(blob);
        setPdfPreviewUrl(url);
      } catch (err) {
        setPreviewError(err instanceof Error ? err.message : 'PDF preview unavailable.');
      }
    }
  };

  const Icon =
    docMeta.format === 'xlsx' || docMeta.format === 'csv'
      ? FileSpreadsheet
      : docMeta.format === 'md'
        ? FileCode2
        : FileText;

  return (
    <div
      className={`mt-2.5 w-full rounded-2xl border bg-gradient-to-br p-3 sm:p-3.5 shadow-sm transition-all ${meta.accentClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-slate-900/90 dark:bg-slate-950/90 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0 shadow">
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold tracking-wider ${meta.badgeClass}`}
              >
                {meta.badge}
              </span>
              <span className="text-[11px] font-mono opacity-75">
                {formatFileSize(docMeta.sizeBytes)}
              </span>
            </div>
            <div className="text-xs sm:text-[13px] font-bold truncate mt-0.5">
              {docMeta.filename}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleTogglePreview()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 border border-current/20 text-[11px] font-bold cursor-pointer transition-colors"
          >
            {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPreview ? 'Hide' : 'Preview'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-indigo-700 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-[11px] font-extrabold cursor-pointer transition-colors disabled:opacity-50 shadow"
          >
            {downloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Building...</span>
              </>
            ) : downloaded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </>
            )}
          </button>
        </div>
      </div>

      {previewError && (
        <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-700 dark:text-rose-200 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{previewError}</span>
        </div>
      )}

      {showPreview && (
        <div className="mt-3 rounded-xl overflow-hidden border border-current/15 bg-white/95 dark:bg-slate-950/90 text-slate-800 dark:text-slate-200">
          {docMeta.format === 'pdf' && pdfPreviewUrl ? (
            <iframe
              src={pdfPreviewUrl}
              title={`Preview ${docMeta.filename}`}
              className="w-full h-72 sm:h-80 bg-white"
            />
          ) : (docMeta.format === 'xlsx' || docMeta.format === 'csv') && docMeta.tablePreview ? (
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white">
                    {docMeta.tablePreview.headers.map((h, i) => (
                      <th key={i} className="px-2.5 py-1.5 text-left font-bold border border-slate-700 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {docMeta.tablePreview.rows.map((r, rIdx) => (
                    <tr key={rIdx} className={rIdx % 2 === 1 ? 'bg-slate-100 dark:bg-slate-900/60' : ''}>
                      {r.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <pre className="p-3 text-[11px] font-mono whitespace-pre-wrap break-words max-h-60 overflow-y-auto leading-relaxed">
              {docMeta.rawContent.slice(0, 6000)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
};
