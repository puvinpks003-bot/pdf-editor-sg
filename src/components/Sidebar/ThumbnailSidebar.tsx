import React, { useEffect, useRef, useState } from 'react';
import type { RenderTask } from 'pdfjs-dist';
import { GripVertical, Trash2, X } from 'lucide-react';
import { PageModel } from '../../types/editor';
import { useEditorStore } from '../../store/useEditorStore';
import { getActivePdfProxy } from '../../utils/pdfDocumentCache';
import { renderPdfPageToCanvas } from '../../utils/pdfLoader';

interface ThumbnailItemProps {
  page: PageModel;
  index: number;
  isActive: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onDragStart: (idx: number) => void;
  onDragOver: (e: React.DragEvent, idx: number) => void;
  onDrop: (idx: number) => void;
  isDropTarget: boolean;
}

const ThumbnailItem: React.FC<ThumbnailItemProps> = ({
  page,
  index,
  isActive,
  canDelete,
  onSelect,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
  isDropTarget,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [visible, setVisible] = useState(index < 8);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setVisible(true);
      },
      { rootMargin: '200px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || page.sourcePageIndex === null) return;
    const pdf = getActivePdfProxy();
    const canvas = canvasRef.current;
    if (!pdf || !canvas) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfPage = await pdf.getPage(page.sourcePageIndex! + 1);
        if (cancelled) return;
        const scale = 136 / Math.max(1, page.widthPts);
        await renderPdfPageToCanvas(
          pdfPage,
          canvas,
          scale,
          page.rotation,
          renderTaskRef
        );
      } catch {
        // ignore thumbnail cancellation
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, page.sourcePageIndex, page.rotation, page.widthPts]);

  const thumbW = 136;
  const thumbH = Math.round((page.heightPts / Math.max(1, page.widthPts)) * thumbW);

  return (
    <div
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={() => onDrop(index)}
      onClick={onSelect}
      className={`group relative flex flex-col items-center rounded-lg border p-2 transition cursor-pointer ${
        isDropTarget
          ? 'border-emerald-500 bg-emerald-50/70'
          : isActive
            ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-400'
            : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <div className="mb-1 flex w-full items-center justify-between text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1 font-semibold">
          <GripVertical className="h-3.5 w-3.5 text-slate-400 cursor-grab" />
          {index + 1}
        </span>
        {canDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="rounded p-0.5 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 cursor-pointer"
            title="Delete page"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>

      <div
        style={{ width: `${thumbW}px`, height: `${thumbH}px` }}
        className="overflow-hidden rounded border border-slate-200 bg-white shadow-xs"
      >
        {page.sourcePageIndex !== null ? (
          <canvas ref={canvasRef} className="block h-full w-full" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
            Blank Page
          </div>
        )}
      </div>
    </div>
  );
};

export const ThumbnailSidebar: React.FC = () => {
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const pages = useEditorStore((s) => s.pages);
  const currentPageNumber = useEditorStore((s) => s.currentPageNumber);

  const setSidebarOpen = useEditorStore((s) => s.setSidebarOpen);
  const requestScrollToPage = useEditorStore((s) => s.requestScrollToPage);
  const movePage = useEditorStore((s) => s.movePage);
  const deletePage = useEditorStore((s) => s.deletePage);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  if (!sidebarOpen) return null;

  return (
    <aside className="flex w-52 shrink-0 flex-col border-r border-slate-200 bg-slate-50/90">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
        <span className="text-xs font-semibold text-slate-700">
          Pages ({pages.length})
        </span>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 pb-24">
        {pages.map((page, idx) => (
          <ThumbnailItem
            key={page.id}
            page={page}
            index={idx}
            isActive={currentPageNumber === idx + 1}
            canDelete={pages.length > 1}
            onSelect={() => requestScrollToPage(idx + 1)}
            onDelete={() => deletePage(page.id)}
            onDragStart={(i) => setDragIdx(i)}
            onDragOver={(e, i) => {
              e.preventDefault();
              setOverIdx(i);
            }}
            onDrop={(targetIdx) => {
              if (dragIdx !== null && dragIdx !== targetIdx) {
                movePage(dragIdx, targetIdx);
              }
              setDragIdx(null);
              setOverIdx(null);
            }}
            isDropTarget={overIdx === idx && dragIdx !== idx}
          />
        ))}
      </div>
    </aside>
  );
};
