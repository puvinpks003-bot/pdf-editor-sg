import React, { useRef, useState } from 'react';
import {
  FilePlus2,
  FileText,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { loadPdfFromBytes } from '../../utils/pdfLoader';
import { setActivePdfProxy } from '../../utils/pdfDocumentCache';
import { useEditorStore } from '../../store/useEditorStore';

export const LandingScreen: React.FC = () => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPdfDocument = useEditorStore((s) => s.loadPdfDocument);
  const startBlankDocument = useEditorStore((s) => s.startBlankDocument);

  const handleFile = async (file: File) => {
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setError('Please select a valid .pdf file.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      const { pdfDoc, pages } = await loadPdfFromBytes(bytes);
      setActivePdfProxy(pdfDoc);
      loadPdfDocument(file.name, bytes, pages);
    } catch (err) {
      console.error(err);
      setError('Could not read this PDF file. It may be corrupted or encrypted.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f4f6] px-4 py-12">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md">
          <FileText className="h-6 w-6" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          PDF Editor
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Edit text, annotate, sign, whiteout, fill forms, and export PDFs
          instantly.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={`w-full max-w-xl rounded-2xl border-2 border-dashed bg-white p-10 text-center shadow-sm transition ${
          isDragging
            ? 'border-emerald-500 bg-emerald-50/60'
            : 'border-slate-300 hover:border-emerald-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />

        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <Upload className="h-7 w-7" />
        </div>

        <h2 className="text-lg font-semibold text-slate-800">
          {loading ? 'Loading PDF document...' : 'Upload PDF file'}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Drag and drop your PDF here, or click to browse from your computer
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{loading ? 'Opening...' : 'Upload PDF file'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={startBlankDocument}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 cursor-pointer"
          >
            <FilePlus2 className="h-4 w-4 text-slate-500" />
            <span>Start with a blank document</span>
          </button>
        </div>

        {error && (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
            {error}
          </p>
        )}

        <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>Files stay on your device</span>
          <span className="text-slate-300">•</span>
          <Lock className="h-3.5 w-3.5 text-slate-500" />
          <span>100% client-side processing</span>
        </div>
      </div>
    </div>
  );
};
