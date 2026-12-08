import React, { useEffect, useRef, useState } from 'react';
import type { RenderTask } from 'pdfjs-dist';
import {
  AnnotateElement,
  EditorElement,
  ExistingFormField,
  FormElement,
  LinkElement,
  PageModel,
  Point,
  ShapeElement,
  TextElement,
  TextItemSpan,
  WhiteoutElement,
} from '../../types/editor';

const EMPTY_TEXT_SPANS: TextItemSpan[] = [];
const EMPTY_EXISTING_FORMS: ExistingFormField[] = [];
import { createId, useEditorStore } from '../../store/useEditorStore';
import { getActivePdfProxy } from '../../utils/pdfDocumentCache';
import {
  extractExistingFormFields,
  extractPageTextSpans,
  renderPdfPageToCanvas,
} from '../../utils/pdfLoader';
import { sampleCanvasBackgroundColor } from '../../utils/colors';
import { mapPdfFontNameToOption } from '../../utils/pdfFonts';
import { PageControlsBar } from './PageControlsBar';
import { ElementOverlay } from './ElementOverlay';
import { ContextualFloatingBar } from '../Toolbar/ContextualFloatingBar';

interface PageCanvasProps {
  page: PageModel;
  pageIndex: number;
  totalPages: number;
  registerPageRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}

interface DragPreview {
  x: number;
  y: number;
  width: number;
  height: number;
  startPoint?: Point;
  endPoint?: Point;
  points?: Point[];
}

export const PageCanvas: React.FC<PageCanvasProps> = ({
  page,
  pageIndex,
  totalPages,
  registerPageRef,
}) => {
  const pageNumber = pageIndex + 1;
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [isVisible, setIsVisible] = useState(pageIndex < 3);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);

  const zoom = useEditorStore((s) => s.zoom);
  const activeTool = useEditorStore((s) => s.activeTool);
  const toolDefaults = useEditorStore((s) => s.toolDefaults);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const elements = useEditorStore((s) => s.elements);
  const textSpans = useEditorStore(
    (s) => s.textSpansByPage[page.id] ?? EMPTY_TEXT_SPANS
  );
  const existingForms = useEditorStore(
    (s) => s.existingFormsByPage[page.id] ?? EMPTY_EXISTING_FORMS
  );
  const existingFormValues = useEditorStore((s) => s.existingFormValues);
  const replacedTextSpanIds = useEditorStore((s) => s.replacedTextSpanIds);
  const pendingImageData = useEditorStore((s) => s.pendingImageData);
  const pendingSignature = useEditorStore((s) => s.pendingSignature);
  const findMatches = useEditorStore((s) => s.findMatches);
  const activeMatchIndex = useEditorStore((s) => s.activeMatchIndex);

  const setSelectedElementId = useEditorStore((s) => s.setSelectedElementId);
  const addElement = useEditorStore((s) => s.addElement);
  const markTextSpanReplaced = useEditorStore((s) => s.markTextSpanReplaced);
  const setPageTextSpans = useEditorStore((s) => s.setPageTextSpans);
  const setPageExistingForms = useEditorStore((s) => s.setPageExistingForms);
  const setExistingFormValue = useEditorStore((s) => s.setExistingFormValue);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setPendingImageData = useEditorStore((s) => s.setPendingImageData);
  const setPendingSignature = useEditorStore((s) => s.setPendingSignature);
  const insertBlankPage = useEditorStore((s) => s.insertBlankPage);
  const rotatePage = useEditorStore((s) => s.rotatePage);
  const movePage = useEditorStore((s) => s.movePage);
  const deletePage = useEditorStore((s) => s.deletePage);

  const pageElements = elements.filter((el) => el.pageId === page.id);
  const selectedElement =
    pageElements.find((el) => el.id === selectedElementId) ?? null;

  const pageMatches = findMatches.filter((m) => m.pageId === page.id);
  const activeMatch = findMatches[activeMatchIndex];

  // Register element for scroll tracking & jump-to-page
  useEffect(() => {
    registerPageRef(pageNumber, wrapperRef.current);
    return () => registerPageRef(pageNumber, null);
  }, [pageNumber, registerPageRef]);

  // Lazy-rendering via IntersectionObserver
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
          }
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Render PDF.js page + extract text spans & existing AcroForm fields
  useEffect(() => {
    if (!isVisible) return;
    if (page.sourcePageIndex === null) return;
    const pdfProxy = getActivePdfProxy();
    const canvas = canvasRef.current;
    if (!pdfProxy || !canvas) return;

    let cancelled = false;
    (async () => {
      try {
        const pdfPage = await pdfProxy.getPage(page.sourcePageIndex! + 1);
        if (cancelled) return;
        await renderPdfPageToCanvas(
          pdfPage,
          canvas,
          zoom,
          page.rotation,
          renderTaskRef
        );
        if (cancelled) return;
        const spans = await extractPageTextSpans(
          pdfPage,
          page.id,
          page.rotation
        );
        if (!cancelled) {
          setPageTextSpans(page.id, spans);
        }
        const forms = await extractExistingFormFields(
          pdfPage,
          page.id,
          page.rotation
        );
        if (!cancelled) {
          setPageExistingForms(page.id, forms);
        }
      } catch (err) {
        console.error('Failed to render PDF page', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isVisible,
    page.id,
    page.sourcePageIndex,
    page.rotation,
    zoom,
    setPageTextSpans,
    setPageExistingForms,
  ]);

  const widthPx = page.widthPts * zoom;
  const heightPx = page.heightPts * zoom;

  const getLocalPts = (clientX: number, clientY: number): Point => {
    const rect = wrapperRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(page.widthPts, (clientX - rect.left) / zoom)),
      y: Math.max(0, Math.min(page.heightPts, (clientY - rect.top) / zoom)),
    };
  };

  const handleExistingTextClick = (
    span: TextItemSpan,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const canvas = canvasRef.current;
    const sampledBg = canvas
      ? sampleCanvasBackgroundColor(
          canvas,
          span.x * zoom,
          span.y * zoom,
          span.width * zoom,
          span.height * zoom
        )
      : '#ffffff';

    const mappedFont = mapPdfFontNameToOption(span.fontName);
    const el: TextElement = {
      id: createId('text'),
      pageId: page.id,
      type: 'text',
      x: span.x,
      y: span.y,
      width: Math.max(span.width + 20, 60),
      height: Math.max(span.height + 4, span.fontSize * 1.35),
      opacity: 1,
      text: span.str,
      fontFamily: mappedFont.fontFamily,
      fontSize: Math.max(8, Math.round(span.fontSize)),
      color: toolDefaults.textColor,
      bold: mappedFont.bold,
      italic: mappedFont.italic,
      isReplacement: true,
      sourceTextSpanId: span.id,
      maskRect: {
        x: span.x - 1,
        y: span.y - 1,
        width: span.width + 3,
        height: span.height + 3,
        backgroundColor: sampledBg,
      },
    };

    markTextSpanReplaced(span.id);
    addElement(el, true);
    setEditingTextId(el.id);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;

    // Clicking background deselects & closes inline editing
    if (editingTextId) {
      setEditingTextId(null);
    }

    const pt = getLocalPts(e.clientX, e.clientY);

    // Place pending image on click
    if (activeTool === 'images' && pendingImageData) {
      const targetW = Math.min(240, page.widthPts * 0.45);
      const targetH = targetW / Math.max(0.1, pendingImageData.aspectRatio);
      const imgEl: EditorElement = {
        id: createId('img'),
        pageId: page.id,
        type: 'image',
        x: Math.max(8, pt.x - targetW / 2),
        y: Math.max(8, pt.y - targetH / 2),
        width: targetW,
        height: targetH,
        opacity: 1,
        rotation: 0,
        src: pendingImageData.src,
        mimeType: pendingImageData.mimeType,
        aspectRatio: pendingImageData.aspectRatio,
      };
      addElement(imgEl, true);
      setPendingImageData(null);
      setActiveTool('select');
      return;
    }

    // Place pending signature on click
    if (activeTool === 'sign' && pendingSignature) {
      const targetW = 160;
      const ratio = pendingSignature.width / Math.max(1, pendingSignature.height);
      const targetH = targetW / Math.max(0.2, ratio);
      const sigEl: EditorElement = {
        id: createId('sig'),
        pageId: page.id,
        type: 'signature',
        x: Math.max(8, pt.x - targetW / 2),
        y: Math.max(8, pt.y - targetH / 2),
        width: targetW,
        height: targetH,
        opacity: 1,
        rotation: 0,
        src: pendingSignature.src,
        aspectRatio: ratio,
        label: pendingSignature.name,
      };
      addElement(sigEl, true);
      setPendingSignature(null);
      setActiveTool('select');
      return;
    }

    if (activeTool === 'select') {
      setSelectedElementId(null);
      return;
    }

    // Add new text at click point
    if (activeTool === 'text') {
      const newText: TextElement = {
        id: createId('text'),
        pageId: page.id,
        type: 'text',
        x: pt.x,
        y: Math.max(0, pt.y - toolDefaults.fontSize * 0.6),
        width: 140,
        height: toolDefaults.fontSize * 1.6,
        opacity: 1,
        text: '',
        fontFamily: toolDefaults.fontFamily,
        fontSize: toolDefaults.fontSize,
        color: toolDefaults.textColor,
        bold: toolDefaults.bold,
        italic: toolDefaults.italic,
      };
      addElement(newText, true);
      setEditingTextId(newText.id);
      return;
    }

    // Sticky note placement on click
    if (activeTool === 'annotate' && toolDefaults.annotateSubTool === 'sticky') {
      const stickyEl: AnnotateElement = {
        id: createId('sticky'),
        pageId: page.id,
        type: 'annotate',
        subType: 'sticky',
        x: pt.x - 13,
        y: pt.y - 13,
        width: 26,
        height: 26,
        opacity: 1,
        color: '#fde047',
        strokeWidth: 1,
        noteText: '',
        isOpen: true,
        createdAt: new Date().toISOString(),
      };
      addElement(stickyEl, true);
      return;
    }

    // Freehand pen drawing
    if (activeTool === 'annotate' && toolDefaults.annotateSubTool === 'pen') {
      const pts: Point[] = [pt];
      setDragPreview({
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        points: pts,
      });

      const onMove = (mv: PointerEvent) => {
        const nextPt = getLocalPts(mv.clientX, mv.clientY);
        pts.push(nextPt);
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        setDragPreview({
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(4, Math.max(...xs) - Math.min(...xs)),
          height: Math.max(4, Math.max(...ys) - Math.min(...ys)),
          points: [...pts],
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDragPreview(null);
        if (pts.length < 2) return;
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const penEl: AnnotateElement = {
          id: createId('pen'),
          pageId: page.id,
          type: 'annotate',
          subType: 'pen',
          x: minX,
          y: minY,
          width: Math.max(6, Math.max(...xs) - minX),
          height: Math.max(6, Math.max(...ys) - minY),
          opacity: toolDefaults.opacity,
          color: toolDefaults.penColor,
          strokeWidth: toolDefaults.penWidth,
          points: pts,
        };
        addElement(penEl, true);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // Drag-to-draw rectangular / linear tools (whiteout, highlight, underline, strikethrough, shapes, links, forms)
    const startPt = pt;
    setDragPreview({
      x: startPt.x,
      y: startPt.y,
      width: 0,
      height: 0,
      startPoint: startPt,
      endPoint: startPt,
    });

    const onMove = (mv: PointerEvent) => {
      const curPt = getLocalPts(mv.clientX, mv.clientY);
      setDragPreview({
        x: Math.min(startPt.x, curPt.x),
        y: Math.min(startPt.y, curPt.y),
        width: Math.abs(curPt.x - startPt.x),
        height: Math.abs(curPt.y - startPt.y),
        startPoint: startPt,
        endPoint: curPt,
      });
    };

    const onUp = (upEvt: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragPreview(null);
      const endPt = getLocalPts(upEvt.clientX, upEvt.clientY);
      const x = Math.min(startPt.x, endPt.x);
      const y = Math.min(startPt.y, endPt.y);
      const w = Math.abs(endPt.x - startPt.x);
      const h = Math.abs(endPt.y - startPt.y);
      const isClick = w < 6 && h < 6;

      if (activeTool === 'whiteout') {
        if (w < 4 || h < 4) return;
        const wo: WhiteoutElement = {
          id: createId('whiteout'),
          pageId: page.id,
          type: 'whiteout',
          x,
          y,
          width: w,
          height: h,
          opacity: 1,
          backgroundColor: toolDefaults.whiteoutColor,
        };
        addElement(wo, true);
        return;
      }

      if (activeTool === 'annotate') {
        const sub = toolDefaults.annotateSubTool;
        if (w < 4) return;
        const annEl: AnnotateElement = {
          id: createId('ann'),
          pageId: page.id,
          type: 'annotate',
          subType: sub,
          x,
          y,
          width: w,
          height: Math.max(h, sub === 'highlight' ? 14 : 10),
          opacity: sub === 'highlight' ? 0.45 : 1,
          color:
            sub === 'highlight'
              ? toolDefaults.highlightColor
              : toolDefaults.penColor,
          strokeWidth: 2,
        };
        addElement(annEl, true);
        return;
      }

      if (activeTool === 'shapes') {
        const sType = toolDefaults.shapeSubTool;
        const finalW = isClick ? 80 : Math.max(8, w);
        const finalH = isClick
          ? sType === 'line' || sType === 'arrow'
            ? 10
            : 50
          : Math.max(8, h);
        const shapeEl: ShapeElement = {
          id: createId('shape'),
          pageId: page.id,
          type: 'shape',
          shapeType: sType,
          x: isClick ? startPt.x - finalW / 2 : x,
          y: isClick ? startPt.y - finalH / 2 : y,
          width: finalW,
          height: finalH,
          opacity: toolDefaults.opacity,
          strokeColor: toolDefaults.strokeColor,
          fillColor: toolDefaults.fillColor,
          strokeWidth: toolDefaults.strokeWidth,
          startPoint:
            sType === 'line' || sType === 'arrow'
              ? isClick
                ? { x: startPt.x - 40, y: startPt.y }
                : startPt
              : undefined,
          endPoint:
            sType === 'line' || sType === 'arrow'
              ? isClick
                ? { x: startPt.x + 40, y: startPt.y }
                : endPt
              : undefined,
        };
        addElement(shapeEl, true);
        return;
      }

      if (activeTool === 'links') {
        const linkEl: LinkElement = {
          id: createId('link'),
          pageId: page.id,
          type: 'link',
          x: isClick ? startPt.x - 50 : x,
          y: isClick ? startPt.y - 14 : y,
          width: isClick ? 100 : Math.max(24, w),
          height: isClick ? 28 : Math.max(16, h),
          opacity: 1,
          linkType: 'url',
          url: 'https://',
          targetPage: 1,
        };
        addElement(linkEl, true);
        return;
      }

      if (activeTool === 'forms') {
        const ft = toolDefaults.formFieldType;
        const defaultW =
          ft === 'checkbox' || ft === 'radio'
            ? 18
            : ft === 'textarea'
              ? 180
              : 140;
        const defaultH =
          ft === 'checkbox' || ft === 'radio'
            ? 18
            : ft === 'textarea'
              ? 56
              : 24;
        const formEl: FormElement = {
          id: createId('form'),
          pageId: page.id,
          type: 'form',
          fieldType: ft,
          fieldName: `${ft}_${Math.floor(Math.random() * 900 + 100)}`,
          x: isClick ? startPt.x - defaultW / 2 : x,
          y: isClick ? startPt.y - defaultH / 2 : y,
          width: isClick ? defaultW : Math.max(14, w),
          height: isClick ? defaultH : Math.max(14, h),
          opacity: 1,
          defaultValue: ft === 'checkbox' || ft === 'radio' ? false : '',
          options: ft === 'dropdown' ? ['Option 1', 'Option 2', 'Option 3'] : [],
          radioGroup: ft === 'radio' ? 'radio_group_1' : '',
          fontSize: 12,
          borderColor: '#64748b',
          backgroundColor: '#eff6ff',
        };
        addElement(formEl, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const cursorClass =
    activeTool === 'text'
      ? 'cursor-text'
      : activeTool === 'select'
        ? 'cursor-default'
        : 'cursor-crosshair';

  return (
    <div className="mb-8 flex flex-col items-center">
      <div style={{ width: `${widthPx}px` }} className="max-w-full">
        <PageControlsBar
          pageNumber={pageNumber}
          totalPages={totalPages}
          onInsertBefore={() => insertBlankPage(pageIndex - 1)}
          onRotateLeft={() => rotatePage(page.id, -90)}
          onRotateRight={() => rotatePage(page.id, 90)}
          onMoveUp={() => movePage(pageIndex, pageIndex - 1)}
          onMoveDown={() => movePage(pageIndex, pageIndex + 1)}
          onDelete={() => deletePage(page.id)}
        />
      </div>

      <div
        ref={wrapperRef}
        onPointerDown={handleCanvasPointerDown}
        style={{
          width: `${widthPx}px`,
          height: `${heightPx}px`,
        }}
        className={`relative bg-white shadow-[0_4px_20px_rgba(15,23,42,0.1)] ring-1 ring-slate-200/80 ${cursorClass}`}
      >
        {/* PDF.js Canvas (or clean blank white page) */}
        {page.sourcePageIndex !== null && (
          <canvas
            ref={canvasRef}
            className="pointer-events-none block h-full w-full"
          />
        )}

        {/* Mask rectangles for replaced PDF text spans */}
        {pageElements.map(
          (el) =>
            el.type === 'text' &&
            el.maskRect && (
              <div
                key={`mask_${el.id}`}
                style={{
                  left: `${el.maskRect.x * zoom}px`,
                  top: `${el.maskRect.y * zoom}px`,
                  width: `${el.maskRect.width * zoom}px`,
                  height: `${el.maskRect.height * zoom}px`,
                  backgroundColor: el.maskRect.backgroundColor,
                }}
                className="pointer-events-none absolute z-10"
              />
            )
        )}

        {/* Find & Replace Highlights */}
        {pageMatches.map((match) => {
          const isCurrent = activeMatch?.spanId === match.spanId;
          return (
            <div
              key={`match_${match.spanId}`}
              style={{
                left: `${match.x * zoom}px`,
                top: `${match.y * zoom}px`,
                width: `${match.width * zoom}px`,
                height: `${match.height * zoom}px`,
              }}
              className={`pointer-events-none absolute z-10 rounded-[2px] ${
                isCurrent
                  ? 'bg-orange-400/50 ring-2 ring-orange-500'
                  : 'bg-amber-300/45'
              }`}
            />
          );
        })}

        {/* Existing PDF Text Hit Targets (active in Text tool) */}
        {activeTool === 'text' &&
          textSpans.map((span) => {
            if (replacedTextSpanIds[span.id]) return null;
            return (
              <div
                key={span.id}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => handleExistingTextClick(span, e)}
                style={{
                  left: `${span.x * zoom}px`,
                  top: `${span.y * zoom}px`,
                  width: `${span.width * zoom}px`,
                  height: `${span.height * zoom}px`,
                }}
                title={`Click to edit: "${span.str}"`}
                className="absolute z-15 cursor-text rounded-[2px] border border-transparent transition hover:border-dashed hover:border-blue-500 hover:bg-blue-500/10"
              />
            );
          })}

        {/* Existing AcroForm Fields */}
        {existingForms.map((field) => {
          const fieldKey = `${page.id}:${field.fieldName}`;
          const val = existingFormValues[fieldKey] ?? field.value;
          const style: React.CSSProperties = {
            left: `${field.x * zoom}px`,
            top: `${field.y * zoom}px`,
            width: `${field.width * zoom}px`,
            height: `${field.height * zoom}px`,
          };

          if (field.fieldType === 'checkbox') {
            return (
              <div
                key={field.id}
                style={style}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-20 flex items-center justify-center bg-blue-50/40"
              >
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) =>
                    setExistingFormValue(fieldKey, e.target.checked)
                  }
                  className="h-4/5 w-4/5 accent-blue-600 cursor-pointer"
                />
              </div>
            );
          }

          if (field.fieldType === 'radio') {
            const radioKey = `${page.id}:${field.fieldName}`;
            const selectedVal = existingFormValues[radioKey];
            const isChecked =
              field.exportValue !== undefined
                ? selectedVal === field.exportValue
                : Boolean(val);
            return (
              <div
                key={field.id}
                style={style}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-20 flex items-center justify-center bg-blue-50/40 rounded-full"
              >
                <input
                  type="radio"
                  name={radioKey}
                  checked={isChecked}
                  onChange={() =>
                    setExistingFormValue(
                      radioKey,
                      field.exportValue ?? true
                    )
                  }
                  className="h-4/5 w-4/5 accent-blue-600 cursor-pointer"
                />
              </div>
            );
          }

          if (field.fieldType === 'dropdown') {
            return (
              <select
                key={field.id}
                style={{ ...style, fontSize: `${Math.max(10, 11 * zoom)}px` }}
                onPointerDown={(e) => e.stopPropagation()}
                value={String(val ?? '')}
                onChange={(e) =>
                  setExistingFormValue(fieldKey, e.target.value)
                }
                className="absolute z-20 rounded border border-blue-300 bg-blue-50/60 px-1 text-slate-900 outline-none focus:border-blue-600"
              >
                {(field.options ?? []).map((opt, i) => (
                  <option key={i} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            );
          }

          if (field.fieldType === 'textarea') {
            return (
              <textarea
                key={field.id}
                style={{ ...style, fontSize: `${Math.max(10, 11 * zoom)}px` }}
                onPointerDown={(e) => e.stopPropagation()}
                value={String(val ?? '')}
                onChange={(e) =>
                  setExistingFormValue(fieldKey, e.target.value)
                }
                className="absolute z-20 resize-none rounded border border-blue-300 bg-blue-50/60 p-1 text-slate-900 outline-none focus:border-blue-600"
              />
            );
          }

          return (
            <input
              key={field.id}
              type="text"
              style={{ ...style, fontSize: `${Math.max(10, 11 * zoom)}px` }}
              onPointerDown={(e) => e.stopPropagation()}
              value={String(val ?? '')}
              onChange={(e) =>
                setExistingFormValue(fieldKey, e.target.value)
              }
              className="absolute z-20 rounded border border-blue-300 bg-blue-50/60 px-1 text-slate-900 outline-none focus:border-blue-600"
            />
          );
        })}

        {/* User-Created Elements Layer */}
        {pageElements.map((el) => (
          <ElementOverlay
            key={el.id}
            element={el}
            zoom={zoom}
            isSelected={selectedElementId === el.id}
            isEditingText={editingTextId === el.id}
            onStartEditText={() => setEditingTextId(el.id)}
            onStopEditText={() => setEditingTextId(null)}
            onSelect={() => setSelectedElementId(el.id)}
          />
        ))}

        {/* Live Drag Preview */}
        {dragPreview && (
          <>
            {dragPreview.points ? (
              <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible">
                <polyline
                  points={dragPreview.points
                    .map((p) => `${p.x * zoom},${p.y * zoom}`)
                    .join(' ')}
                  fill="none"
                  stroke={toolDefaults.penColor}
                  strokeWidth={toolDefaults.penWidth * zoom}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={toolDefaults.opacity}
                />
              </svg>
            ) : activeTool === 'shapes' &&
              (toolDefaults.shapeSubTool === 'line' ||
                toolDefaults.shapeSubTool === 'arrow') &&
              dragPreview.startPoint &&
              dragPreview.endPoint ? (
              <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible">
                <line
                  x1={dragPreview.startPoint.x * zoom}
                  y1={dragPreview.startPoint.y * zoom}
                  x2={dragPreview.endPoint.x * zoom}
                  y2={dragPreview.endPoint.y * zoom}
                  stroke={toolDefaults.strokeColor}
                  strokeWidth={toolDefaults.strokeWidth * zoom}
                />
              </svg>
            ) : (
              <div
                style={{
                  left: `${dragPreview.x * zoom}px`,
                  top: `${dragPreview.y * zoom}px`,
                  width: `${dragPreview.width * zoom}px`,
                  height: `${dragPreview.height * zoom}px`,
                }}
                className="pointer-events-none absolute z-30 border-2 border-dashed border-emerald-500 bg-emerald-400/15"
              />
            )}
          </>
        )}

        {/* Contextual Floating Toolbar above selected element */}
        {selectedElement && (
          <ContextualFloatingBar
            element={selectedElement}
            zoom={zoom}
            pageWidthPx={widthPx}
          />
        )}
      </div>
    </div>
  );
};
