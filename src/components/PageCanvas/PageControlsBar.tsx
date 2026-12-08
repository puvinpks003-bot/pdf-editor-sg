import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  FilePlus2,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';

interface PageControlsBarProps {
  pageNumber: number;
  totalPages: number;
  onInsertBefore: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}

export const PageControlsBar: React.FC<PageControlsBarProps> = ({
  pageNumber,
  totalPages,
  onInsertBefore,
  onRotateLeft,
  onRotateRight,
  onMoveUp,
  onMoveDown,
  onDelete,
}) => {
  return (
    <div className="mb-2 flex items-center justify-between gap-2 px-1 text-xs text-slate-600 select-none">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center rounded-md bg-white px-2.5 py-1 font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200">
          Page {pageNumber}
        </span>
        <button
          type="button"
          onClick={onInsertBefore}
          title="Insert blank page here"
          className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 font-medium text-slate-600 shadow-xs ring-1 ring-slate-200 transition hover:bg-emerald-50 hover:text-emerald-700 hover:ring-emerald-200 cursor-pointer"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>Insert Page Here</span>
        </button>
      </div>

      <div className="flex items-center gap-1 rounded-md bg-white p-0.5 shadow-xs ring-1 ring-slate-200">
        <button
          type="button"
          onClick={onRotateLeft}
          title="Rotate Left 90°"
          className="rounded p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onRotateRight}
          title="Rotate Right 90°"
          className="rounded p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-slate-200" />
        <button
          type="button"
          onClick={onMoveUp}
          disabled={pageNumber === 1}
          title="Move Page Up"
          className="rounded p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onMoveDown}
          disabled={pageNumber === totalPages}
          title="Move Page Down"
          className="rounded p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
        <div className="mx-0.5 h-4 w-px bg-slate-200" />
        <button
          type="button"
          onClick={onDelete}
          disabled={totalPages <= 1}
          title="Delete Page"
          className="rounded p-1.5 text-slate-600 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
