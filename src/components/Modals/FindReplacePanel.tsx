import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { getActivePdfProxy } from '../../utils/pdfDocumentCache';
import { extractPageTextSpans } from '../../utils/pdfLoader';

export const FindReplacePanel: React.FC = () => {
  const open = useEditorStore((s) => s.findReplaceOpen);
  const findQuery = useEditorStore((s) => s.findQuery);
  const replaceQuery = useEditorStore((s) => s.replaceQuery);
  const findMatches = useEditorStore((s) => s.findMatches);
  const activeMatchIndex = useEditorStore((s) => s.activeMatchIndex);
  const pages = useEditorStore((s) => s.pages);
  const textSpansByPage = useEditorStore((s) => s.textSpansByPage);

  const setFindReplaceOpen = useEditorStore((s) => s.setFindReplaceOpen);
  const setFindQuery = useEditorStore((s) => s.setFindQuery);
  const setReplaceQuery = useEditorStore((s) => s.setReplaceQuery);
  const setActiveMatchIndex = useEditorStore((s) => s.setActiveMatchIndex);
  const setPageTextSpans = useEditorStore((s) => s.setPageTextSpans);
  const requestScrollToPage = useEditorStore((s) => s.requestScrollToPage);
  const replaceMatchAt = useEditorStore((s) => s.replaceMatchAt);
  const replaceAllMatches = useEditorStore((s) => s.replaceAllMatches);

  const [indexing, setIndexing] = useState(false);

  // Ensure all pages have text spans extracted when Find & Replace opens (so large PDFs search every page)
  useEffect(() => {
    if (!open) return;
    const pdf = getActivePdfProxy();
    if (!pdf) return;
    const missing = pages.filter(
      (p) => p.sourcePageIndex !== null && !textSpansByPage[p.id]
    );
    if (missing.length === 0) return;

    let cancelled = false;
    setIndexing(true);
    (async () => {
      for (const p of missing) {
        if (cancelled) break;
        try {
          const pdfPage = await pdf.getPage(p.sourcePageIndex! + 1);
          const spans = await extractPageTextSpans(pdfPage, p.id, p.rotation);
          if (!cancelled) setPageTextSpans(p.id, spans);
        } catch {
          // ignore per-page errors
        }
      }
      if (!cancelled) setIndexing(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, pages, textSpansByPage, setPageTextSpans]);

  if (!open) return null;

  const navigateMatch = (nextIdx: number) => {
    if (findMatches.length === 0) return;
    const wrapped =
      ((nextIdx % findMatches.length) + findMatches.length) % findMatches.length;
    setActiveMatchIndex(wrapped);
    const match = findMatches[wrapped];
    if (match) {
      requestScrollToPage(match.pageNumber);
    }
  };

  return (
    <div className="fixed right-5 top-20 z-50 w-80 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xl">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <Search className="h-3.5 w-3.5 text-emerald-600" />
          <span>Find &amp; Replace</span>
          {indexing && (
            <span className="text-[10px] font-normal text-slate-400">
              (Indexing pages...)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFindReplaceOpen(false)}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            placeholder="Find text..."
            className="h-8 flex-1 rounded-lg border border-slate-200 px-2.5 text-xs outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            disabled={findMatches.length === 0}
            onClick={() => navigateMatch(activeMatchIndex - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            title="Previous match"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={findMatches.length === 0}
            onClick={() => navigateMatch(activeMatchIndex + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            title="Next match"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="text-[11px] text-slate-500">
          {findQuery.trim()
            ? findMatches.length > 0
              ? `Match ${activeMatchIndex + 1} of ${findMatches.length}`
              : 'No matches found'
            : 'Enter search text to highlight matches'}
        </div>

        <input
          type="text"
          value={replaceQuery}
          onChange={(e) => setReplaceQuery(e.target.value)}
          placeholder="Replace with..."
          className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs outline-none focus:border-emerald-500"
        />

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={findMatches.length === 0}
            onClick={() => replaceMatchAt(activeMatchIndex)}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          >
            <Replace className="h-3.5 w-3.5" />
            <span>Replace</span>
          </button>
          <button
            type="button"
            disabled={findMatches.length === 0}
            onClick={replaceAllMatches}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
          >
            <span>Replace All</span>
          </button>
        </div>
      </div>
    </div>
  );
};
