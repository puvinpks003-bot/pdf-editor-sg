import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, FileSymlink, MessageSquare, RotateCw, X } from 'lucide-react';
import { EditorElement, TextElement } from '../../types/editor';
import { getCssFontFamily } from '../../utils/pdfFonts';
import { useEditorStore } from '../../store/useEditorStore';

interface ElementOverlayProps {
  element: EditorElement;
  zoom: number;
  isSelected: boolean;
  isEditingText: boolean;
  onStartEditText: () => void;
  onStopEditText: () => void;
  onSelect: (e: React.PointerEvent | React.MouseEvent) => void;
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se';

export const ElementOverlay: React.FC<ElementOverlayProps> = ({
  element,
  zoom,
  isSelected,
  isEditingText,
  onStartEditText,
  onStopEditText,
  onSelect,
}) => {
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const updateElement = useEditorStore((s) => s.updateElement);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (isEditingText && textareaRef.current) {
      textareaRef.current.focus();
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [isEditingText]);

  const handlePointerDownMove = (e: React.PointerEvent) => {
    if (isEditingText) return;
    if ((e.target as HTMLElement).dataset.noDrag === 'true') return;
    e.stopPropagation();
    onSelect(e);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = element.x;
    const origY = element.y;
    const origStart =
      element.type === 'shape' && element.startPoint
        ? { ...element.startPoint }
        : null;
    const origEnd =
      element.type === 'shape' && element.endPoint
        ? { ...element.endPoint }
        : null;
    const origPoints =
      element.type === 'annotate' && element.points
        ? element.points.map((p) => ({ ...p }))
        : null;

    let pushed = false;

    const handleMove = (mv: PointerEvent) => {
      const dxPts = (mv.clientX - startX) / zoom;
      const dyPts = (mv.clientY - startY) / zoom;
      if (!pushed && (Math.abs(dxPts) > 0.5 || Math.abs(dyPts) > 0.5)) {
        pushHistory();
        pushed = true;
        setDragging(true);
      }
      if (!pushed) return;

      const patch: Partial<EditorElement> = {
        x: origX + dxPts,
        y: origY + dyPts,
      };
      if (origStart && origEnd) {
        (patch as any).startPoint = {
          x: origStart.x + dxPts,
          y: origStart.y + dyPts,
        };
        (patch as any).endPoint = {
          x: origEnd.x + dxPts,
          y: origEnd.y + dyPts,
        };
      }
      if (origPoints) {
        (patch as any).points = origPoints.map((p) => ({
          x: p.x + dxPts,
          y: p.y + dyPts,
        }));
      }
      updateElement(element.id, patch, false);
    };

    const handleUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleResizePointerDown = (
    handle: ResizeHandle,
    e: React.PointerEvent
  ) => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = element.x;
    const origY = element.y;
    const origW = element.width;
    const origH = element.height;
    const lockAspect =
      element.type === 'image' || element.type === 'signature';
    const ratio =
      element.type === 'image' || element.type === 'signature'
        ? element.aspectRatio || origW / Math.max(1, origH)
        : origW / Math.max(1, origH);

    const handleMove = (mv: PointerEvent) => {
      const dx = (mv.clientX - startX) / zoom;
      const dy = (mv.clientY - startY) / zoom;

      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextH = origH;

      if (handle === 'se') {
        nextW = Math.max(12, origW + dx);
        nextH = lockAspect ? nextW / ratio : Math.max(10, origH + dy);
      } else if (handle === 'sw') {
        nextW = Math.max(12, origW - dx);
        nextH = lockAspect ? nextW / ratio : Math.max(10, origH + dy);
        nextX = origX + (origW - nextW);
      } else if (handle === 'ne') {
        nextW = Math.max(12, origW + dx);
        nextH = lockAspect ? nextW / ratio : Math.max(10, origH - dy);
        nextY = origY + (origH - nextH);
      } else if (handle === 'nw') {
        nextW = Math.max(12, origW - dx);
        nextH = lockAspect ? nextW / ratio : Math.max(10, origH - dy);
        nextX = origX + (origW - nextW);
        nextY = origY + (origH - nextH);
      }

      const patch: Partial<EditorElement> = {
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
      };

      if (element.type === 'shape' && element.startPoint && element.endPoint) {
        const sx = nextW / Math.max(1, origW);
        const sy = nextH / Math.max(1, origH);
        (patch as any).startPoint = {
          x: nextX + (element.startPoint.x - origX) * sx,
          y: nextY + (element.startPoint.y - origY) * sy,
        };
        (patch as any).endPoint = {
          x: nextX + (element.endPoint.x - origX) * sx,
          y: nextY + (element.endPoint.y - origY) * sy,
        };
      }

      if (element.type === 'annotate' && element.points) {
        const sx = nextW / Math.max(1, origW);
        const sy = nextH / Math.max(1, origH);
        (patch as any).points = element.points.map((p) => ({
          x: nextX + (p.x - origX) * sx,
          y: nextY + (p.y - origY) * sy,
        }));
      }

      updateElement(element.id, patch, false);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleRotatePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();

    const parent = (e.currentTarget as HTMLElement).parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const handleMove = (mv: PointerEvent) => {
      const angleRad = Math.atan2(mv.clientY - cy, mv.clientX - cx);
      const deg = Math.round((angleRad * 180) / Math.PI + 90);
      updateElement(element.id, { rotation: ((deg % 360) + 360) % 360 }, false);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const left = element.x * zoom;
  const top = element.y * zoom;
  const width = Math.max(12, element.width * zoom);
  const height = Math.max(10, element.height * zoom);
  const rotationDeg = element.rotation ?? 0;

  const renderInnerContent = () => {
    switch (element.type) {
      case 'whiteout':
        return (
          <div
            className="h-full w-full"
            style={{
              backgroundColor: element.backgroundColor,
              opacity: element.opacity,
            }}
          />
        );

      case 'text': {
        const textEl = element as TextElement;
        const fontStyle: React.CSSProperties = {
          fontFamily: getCssFontFamily(textEl.fontFamily),
          fontSize: `${textEl.fontSize * zoom}px`,
          color: textEl.color,
          fontWeight: textEl.bold ? 700 : 400,
          fontStyle: textEl.italic ? 'italic' : 'normal',
          lineHeight: 1.25,
          opacity: textEl.opacity,
        };

        if (isEditingText) {
          return (
            <textarea
              ref={textareaRef}
              data-no-drag="true"
              value={textEl.text}
              onChange={(e) => {
                const val = e.target.value;
                const lines = val.split('\n');
                const longest = Math.max(...lines.map((l) => l.length), 4);
                const estW = Math.max(
                  textEl.width,
                  longest * textEl.fontSize * 0.62 + 12
                );
                const estH = Math.max(
                  textEl.fontSize * 1.4,
                  lines.length * textEl.fontSize * 1.3 + 6
                );
                updateElement(
                  textEl.id,
                  { text: val, width: estW, height: estH },
                  false
                );
              }}
              onBlur={onStopEditText}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  onStopEditText();
                }
              }}
              style={fontStyle}
              className="h-full w-full resize-none border-none bg-transparent p-0.5 outline-none overflow-hidden"
            />
          );
        }

        return (
          <div
            onDoubleClick={(e) => {
              e.stopPropagation();
              pushHistory();
              onStartEditText();
            }}
            style={fontStyle}
            className="h-full w-full whitespace-pre-wrap break-words p-0.5 select-none"
          >
            {textEl.text || 'Type text...'}
          </div>
        );
      }

      case 'image':
      case 'signature':
        return (
          <img
            src={element.src}
            alt={element.type}
            draggable={false}
            style={{ opacity: element.opacity }}
            className="h-full w-full object-contain pointer-events-none select-none"
          />
        );

      case 'annotate': {
        if (element.subType === 'highlight') {
          return (
            <div
              className="h-full w-full rounded-[2px]"
              style={{
                backgroundColor: element.color,
                opacity: element.opacity,
                mixBlendMode: 'multiply',
              }}
            />
          );
        }
        if (element.subType === 'underline') {
          return (
            <div className="flex h-full w-full items-end">
              <div
                className="w-full"
                style={{
                  height: `${Math.max(2, element.strokeWidth * zoom)}px`,
                  backgroundColor: element.color,
                  opacity: element.opacity,
                }}
              />
            </div>
          );
        }
        if (element.subType === 'strikethrough') {
          return (
            <div className="flex h-full w-full items-center">
              <div
                className="w-full"
                style={{
                  height: `${Math.max(2, element.strokeWidth * zoom)}px`,
                  backgroundColor: element.color,
                  opacity: element.opacity,
                }}
              />
            </div>
          );
        }
        if (element.subType === 'pen' && element.points) {
          const pts = element.points
            .map(
              (p) =>
                `${(p.x - element.x) * zoom},${(p.y - element.y) * zoom}`
            )
            .join(' ');
          return (
            <svg
              width={width}
              height={height}
              className="overflow-visible pointer-events-none"
            >
              <polyline
                points={pts}
                fill="none"
                stroke={element.color}
                strokeWidth={element.strokeWidth * zoom}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={element.opacity}
              />
            </svg>
          );
        }
        if (element.subType === 'sticky') {
          return (
            <div className="relative h-full w-full">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(e);
                  updateElement(
                    element.id,
                    { isOpen: !element.isOpen },
                    false
                  );
                }}
                style={{ backgroundColor: element.color }}
                className="flex h-full w-full items-center justify-center rounded-md shadow-md ring-1 ring-amber-500/50 text-amber-950 transition hover:scale-105 cursor-pointer"
                title="Click to open/close comment"
              >
                <MessageSquare className="h-4 w-4" />
              </button>

              {element.isOpen && (
                <div
                  data-no-drag="true"
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute left-full top-0 z-40 ml-2 w-56 rounded-lg border border-amber-300 bg-amber-50 p-2.5 shadow-xl"
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-amber-900">
                      Comment Note
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateElement(element.id, { isOpen: false }, false)
                      }
                      className="rounded p-0.5 text-amber-700 hover:bg-amber-200/60 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    value={element.noteText ?? ''}
                    onFocus={() => pushHistory()}
                    onChange={(e) =>
                      updateElement(
                        element.id,
                        { noteText: e.target.value },
                        false
                      )
                    }
                    placeholder="Write a comment..."
                    rows={3}
                    className="w-full resize-none rounded border border-amber-200 bg-white p-1.5 text-xs text-slate-800 outline-none focus:border-amber-400"
                  />
                </div>
              )}
            </div>
          );
        }
        return null;
      }

      case 'shape': {
        const sw = element.strokeWidth * zoom;
        const fill =
          element.fillColor === 'transparent' ? 'none' : element.fillColor;

        if (element.shapeType === 'rectangle') {
          return (
            <svg width={width} height={height} className="overflow-visible">
              <rect
                x={sw / 2}
                y={sw / 2}
                width={Math.max(1, width - sw)}
                height={Math.max(1, height - sw)}
                fill={fill}
                stroke={element.strokeColor}
                strokeWidth={sw}
                opacity={element.opacity}
              />
            </svg>
          );
        }
        if (element.shapeType === 'ellipse') {
          return (
            <svg width={width} height={height} className="overflow-visible">
              <ellipse
                cx={width / 2}
                cy={height / 2}
                rx={Math.max(1, (width - sw) / 2)}
                ry={Math.max(1, (height - sw) / 2)}
                fill={fill}
                stroke={element.strokeColor}
                strokeWidth={sw}
                opacity={element.opacity}
              />
            </svg>
          );
        }
        const sp = element.startPoint ?? { x: element.x, y: element.y + element.height / 2 };
        const ep = element.endPoint ?? { x: element.x + element.width, y: element.y + element.height / 2 };
        const x1 = (sp.x - element.x) * zoom;
        const y1 = (sp.y - element.y) * zoom;
        const x2 = (ep.x - element.x) * zoom;
        const y2 = (ep.y - element.y) * zoom;

        if (element.shapeType === 'line') {
          return (
            <svg width={width} height={height} className="overflow-visible">
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={element.strokeColor}
                strokeWidth={sw}
                strokeLinecap="round"
                opacity={element.opacity}
              />
            </svg>
          );
        }

        // Arrow
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = Math.max(10, sw * 4);
        const ax1 = x2 - headLen * Math.cos(angle - Math.PI / 6);
        const ay1 = y2 - headLen * Math.sin(angle - Math.PI / 6);
        const ax2 = x2 - headLen * Math.cos(angle + Math.PI / 6);
        const ay2 = y2 - headLen * Math.sin(angle + Math.PI / 6);
        return (
          <svg width={width} height={height} className="overflow-visible">
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={element.strokeColor}
              strokeWidth={sw}
              strokeLinecap="round"
              opacity={element.opacity}
            />
            <polygon
              points={`${x2},${y2} ${ax1},${ay1} ${ax2},${ay2}`}
              fill={element.strokeColor}
              opacity={element.opacity}
            />
          </svg>
        );
      }

      case 'link':
        return (
          <div
            style={{ opacity: element.opacity }}
            className="flex h-full w-full items-center justify-center rounded border-2 border-dashed border-sky-500 bg-sky-400/15 px-1.5 text-[11px] font-medium text-sky-900"
          >
            <div className="flex items-center gap-1 truncate">
              {element.linkType === 'url' ? (
                <>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate">{element.url || 'https://...'}</span>
                </>
              ) : (
                <>
                  <FileSymlink className="h-3 w-3 shrink-0" />
                  <span>Go to Page {element.targetPage}</span>
                </>
              )}
            </div>
          </div>
        );

      case 'form': {
        const fontPx = Math.max(9, element.fontSize * zoom);
        const commonStyle: React.CSSProperties = {
          fontSize: `${fontPx}px`,
          borderColor: element.borderColor,
          backgroundColor: element.backgroundColor,
          opacity: element.opacity,
        };
        if (element.fieldType === 'checkbox') {
          return (
            <div
              className="flex h-full w-full items-center justify-center rounded border bg-blue-50/70"
              style={{ borderColor: element.borderColor }}
            >
              <input
                data-no-drag="true"
                type="checkbox"
                checked={Boolean(element.defaultValue)}
                onChange={(e) =>
                  updateElement(
                    element.id,
                    { defaultValue: e.target.checked },
                    true
                  )
                }
                className="h-4/5 w-4/5 accent-blue-600 cursor-pointer"
              />
            </div>
          );
        }
        if (element.fieldType === 'radio') {
          return (
            <div
              className="flex h-full w-full items-center justify-center rounded-full border bg-blue-50/70"
              style={{ borderColor: element.borderColor }}
            >
              <input
                data-no-drag="true"
                type="radio"
                checked={Boolean(element.defaultValue)}
                onClick={() =>
                  updateElement(
                    element.id,
                    { defaultValue: !element.defaultValue },
                    true
                  )
                }
                onChange={() => {}}
                className="h-4/5 w-4/5 accent-blue-600 cursor-pointer"
              />
            </div>
          );
        }
        if (element.fieldType === 'dropdown') {
          return (
            <select
              data-no-drag="true"
              value={String(element.defaultValue || element.options[0] || '')}
              onChange={(e) =>
                updateElement(element.id, { defaultValue: e.target.value }, true)
              }
              style={commonStyle}
              className="h-full w-full rounded border px-1 text-slate-900 outline-none"
            >
              {element.options.map((opt, i) => (
                <option key={i} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          );
        }
        if (element.fieldType === 'textarea') {
          return (
            <textarea
              data-no-drag="true"
              value={String(element.defaultValue ?? '')}
              onFocus={() => pushHistory()}
              onChange={(e) =>
                updateElement(
                  element.id,
                  { defaultValue: e.target.value },
                  false
                )
              }
              placeholder={element.fieldName}
              style={commonStyle}
              className="h-full w-full resize-none rounded border p-1 text-slate-900 outline-none"
            />
          );
        }
        return (
          <input
            data-no-drag="true"
            type="text"
            value={String(element.defaultValue ?? '')}
            onFocus={() => pushHistory()}
            onChange={(e) =>
              updateElement(
                element.id,
                { defaultValue: e.target.value },
                false
              )
            }
            placeholder={element.fieldName}
            style={commonStyle}
            className="h-full w-full rounded border px-1.5 text-slate-900 outline-none"
          />
        );
      }
    }
  };

  const canRotate = element.type === 'image' || element.type === 'signature';

  return (
    <div
      onPointerDown={handlePointerDownMove}
      style={{
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        transform: rotationDeg ? `rotate(${rotationDeg}deg)` : undefined,
        transformOrigin: 'center center',
      }}
      className={`group absolute ${
        dragging ? 'cursor-grabbing' : isEditingText ? 'cursor-text' : 'cursor-move'
      } ${
        isSelected
          ? 'z-30 ring-2 ring-emerald-500 ring-offset-1'
          : 'z-20 hover:ring-1 hover:ring-emerald-400/70'
      }`}
    >
      {renderInnerContent()}

      {isSelected && !isEditingText && (
        <>
          {(['nw', 'ne', 'sw', 'se'] as ResizeHandle[]).map((handle) => {
            const posClass =
              handle === 'nw'
                ? '-left-1.5 -top-1.5 cursor-nwse-resize'
                : handle === 'ne'
                  ? '-right-1.5 -top-1.5 cursor-nesw-resize'
                  : handle === 'sw'
                    ? '-left-1.5 -bottom-1.5 cursor-nesw-resize'
                    : '-right-1.5 -bottom-1.5 cursor-nwse-resize';
            return (
              <div
                key={handle}
                data-no-drag="true"
                onPointerDown={(e) => handleResizePointerDown(handle, e)}
                className={`absolute h-3 w-3 rounded-full border-2 border-emerald-600 bg-white shadow-xs ${posClass}`}
              />
            );
          })}

          {canRotate && (
            <div
              data-no-drag="true"
              onPointerDown={handleRotatePointerDown}
              title="Drag to rotate"
              className="absolute -top-7 left-1/2 flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full border border-emerald-600 bg-white text-emerald-700 shadow-xs cursor-grab"
            >
              <RotateCw className="h-3 w-3" />
            </div>
          )}
        </>
      )}
    </div>
  );
};
