import React, { useCallback, useEffect, useRef } from 'react';
import { FilePlus2 } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { PageCanvas } from './PageCanvas';

export const Workspace: React.FC = () => {
  const pages = useEditorStore((s) => s.pages);
  const scrollToPageRequest = useEditorStore((s) => s.scrollToPageRequest);
  const setCurrentPageNumber = useEditorStore((s) => s.setCurrentPageNumber);
  const insertBlankPage = useEditorStore((s) => s.insertBlankPage);
  const pendingImageData = useEditorStore((s) => s.pendingImageData);
  const pendingSignature = useEditorStore((s) => s.pendingSignature);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const registerPageRef = useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) {
        pageRefs.current.set(pageNumber, el);
      } else {
        pageRefs.current.delete(pageNumber);
      }
    },
    []
  );

  // Scroll to requested page number
  useEffect(() => {
    if (!scrollToPageRequest) return;
    const target = pageRefs.current.get(scrollToPageRequest.pageNumber);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [scrollToPageRequest]);

  // Track current visible page on scroll
  const handleScroll = () => {
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const midY = containerRect.top + containerRect.height * 0.35;

    let closestPage = 1;
    let closestDist = Infinity;

    pageRefs.current.forEach((el, num) => {
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(rect.top - midY);
      if (rect.top <= midY && rect.bottom >= midY) {
        closestPage = num;
        closestDist = 0;
      } else if (dist < closestDist) {
        closestDist = dist;
        closestPage = num;
      }
    });

    setCurrentPageNumber(closestPage);
  };

  return (
    <main
      ref={containerRef}
      onScroll={handleScroll}
      className="relative flex-1 overflow-auto bg-[#f3f4f6] px-6 pb-28 pt-6"
    >
      {/* Placement helper banner for Image or Signature */}
      {(pendingImageData || pendingSignature) && (
        <div className="sticky top-2 z-40 mx-auto mb-4 flex w-fit items-center gap-2 rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white shadow-lg">
          <span>
            Click anywhere on a page to place your{' '}
            {pendingSignature ? 'signature' : 'image'} (or press Esc to cancel)
          </span>
        </div>
      )}

      <div className="mx-auto flex flex-col items-center">
        {pages.map((page, index) => (
          <PageCanvas
            key={page.id}
            page={page}
            pageIndex={index}
            totalPages={pages.length}
            registerPageRef={registerPageRef}
          />
        ))}

        <button
          type="button"
          onClick={() => insertBlankPage(pages.length - 1)}
          className="mt-2 inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white/80 px-4 py-2 text-xs font-medium text-slate-600 shadow-xs transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Add Blank Page at End</span>
        </button>
      </div>
    </main>
  );
};
