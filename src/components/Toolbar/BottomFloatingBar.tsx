import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Maximize2,
  Minus,
  Plus,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { exportEditedPdf } from '../../utils/pdfExport';

export const BottomFloatingBar: React.FC = () => {
  const zoom = useEditorStore((s) => s.zoom);
  const currentPageNumber = useEditorStore((s) => s.currentPageNumber);
  const pages = useEditorStore((s) => s.pages);

  const setZoom = useEditorStore((s) => s.setZoom);
  const requestScrollToPage = useEditorStore((s) => s.requestScrollToPage);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);
  const setExportProgress = useEditorStore((s) => s.setExportProgress);
  const setExportedResult = useEditorStore((s) => s.setExportedResult);

  const [pageInput, setPageInput] = useState(String(currentPageNumber));

  useEffect(() => {
    setPageInput(String(currentPageNumber));
  }, [currentPageNumber]);

  const handleFitWidth = () => {
    const firstPage = pages[currentPageNumber - 1] ?? pages[0];
    if (!firstPage) return;
    const available = Math.max(360, window.innerWidth - 180);
    const fitZoom = Math.min(2.2, Math.max(0.5, available / firstPage.widthPts));
    setZoom(fitZoom);
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(1, Math.min(pages.length, parsed));
      requestScrollToPage(clamped);
    }
  };

  const handleApplyChanges = async () => {
    setExportModalOpen(true);
    setExportProgress(true, 5);
    setExportedResult(null, null);

    try {
      const state = useEditorStore.getState();
      const bytes = await exportEditedPdf({
        originalPdfBytes: state.originalPdfBytes,
        pages: state.pages,
        elements: state.elements,
        existingFormsByPage: state.existingFormsByPage,
        existingFormValues: state.existingFormValues,
        onProgress: (pct) => setExportProgress(true, pct),
      });

      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setExportedResult(bytes, url);
      setExportProgress(false, 100);
    } catch (err) {
      console.error('Export failed:', err);
      setExportProgress(false, 0);
      alert('Failed to compile PDF. Check console for details.');
    }
  };

  return (
    <div className="pointer-events-none fixed bottom-5 left-0 right-0 z-40 flex justify-center px-4">
      <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2 shadow-xl backdrop-blur-md">
        {/* Zoom Controls */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setZoom(zoom - 0.15)}
            title="Zoom Out"
            className="rounded-md p-1.5 text-slate-600 transition hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Reset to 100%"
            className="min-w-[52px] rounded-md px-2 py-1 text-xs font-semibold text-slate-700 transition hover:bg-white cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom(zoom + 0.15)}
            title="Zoom In"
            className="rounded-md p-1.5 text-slate-600 transition hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            title="Fit to Width"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Fit</span>
          </button>
        </div>

        <div className="h-5 w-px bg-slate-200" />

        {/* Page Jump Indicator */}
        <form onSubmit={handleJumpPage} className="flex items-center gap-1.5 text-xs text-slate-600">
          <span>Page</span>
          <input
            type="text"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onBlur={handleJumpPage}
            className="h-7 w-11 rounded-md border border-slate-200 bg-slate-50 text-center font-semibold text-slate-800 outline-none focus:border-emerald-500"
          />
          <span>of {pages.length}</span>
        </form>

        <div className="h-5 w-px bg-slate-200" />

        {/* Primary CTA */}
        <button
          type="button"
          onClick={handleApplyChanges}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] cursor-pointer"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Apply Changes</span>
        </button>
      </div>
    </div>
  );
};
