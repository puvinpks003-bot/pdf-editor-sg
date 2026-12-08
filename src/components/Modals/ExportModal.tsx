import React from 'react';
import { CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';

export const ExportModal: React.FC = () => {
  const open = useEditorStore((s) => s.exportModalOpen);
  const exporting = useEditorStore((s) => s.exporting);
  const exportProgress = useEditorStore((s) => s.exportProgress);
  const exportedPdfUrl = useEditorStore((s) => s.exportedPdfUrl);
  const exportedPdfBytes = useEditorStore((s) => s.exportedPdfBytes);
  const fileName = useEditorStore((s) => s.fileName);

  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);

  if (!open) return null;

  const baseName = fileName.replace(/\.pdf$/i, '');
  const downloadName = `${baseName}-edited.pdf`;
  const sizeKb = exportedPdfBytes
    ? `${(exportedPdfBytes.byteLength / 1024).toFixed(1)} KB`
    : '';

  const handleDownload = () => {
    if (!exportedPdfUrl) return;
    const a = document.createElement('a');
    a.href = exportedPdfUrl;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            {exporting ? (
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            )}
            <h3 className="text-base font-semibold text-slate-900">
              {exporting
                ? 'Compiling your edited PDF...'
                : 'Your document is ready'}
            </h3>
            {sizeKb && !exporting && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {sizeKb}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!exporting && exportedPdfUrl && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setExportModalOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 p-4">
          {exporting ? (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <div className="h-2.5 w-72 overflow-hidden rounded-full bg-slate-200">
                <div
                  style={{ width: `${exportProgress}%` }}
                  className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                />
              </div>
              <p className="text-xs font-medium text-slate-600">
                Baking pages, text edits, annotations, and form fields ({exportProgress}%)
              </p>
            </div>
          ) : exportedPdfUrl ? (
            <iframe
              src={exportedPdfUrl}
              title="Edited PDF Preview"
              className="h-full w-full rounded-xl border border-slate-200 bg-white shadow-sm"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              No PDF preview available.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
