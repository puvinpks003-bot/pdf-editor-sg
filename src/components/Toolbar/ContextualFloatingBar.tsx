import React from 'react';
import {
  Bold,
  Copy,
  Italic,
  Trash2,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  EditorElement,
  FontFamilyOption,
} from '../../types/editor';

interface ContextualFloatingBarProps {
  element: EditorElement;
  zoom: number;
  pageWidthPx: number;
}

const FONT_OPTIONS: FontFamilyOption[] = [
  'Helvetica',
  'Times',
  'Courier',
  'Roboto',
  'Merriweather',
  'JetBrains Mono',
];

const HIGHLIGHT_SWATCHES = ['#fde047', '#86efac', '#f9a8d4', '#93c5fd'];

export const ContextualFloatingBar: React.FC<ContextualFloatingBarProps> = ({
  element,
  zoom,
  pageWidthPx,
}) => {
  const updateElement = useEditorStore((s) => s.updateElement);
  const duplicateElement = useEditorStore((s) => s.duplicateElement);
  const deleteElement = useEditorStore((s) => s.deleteElement);
  const pages = useEditorStore((s) => s.pages);

  const rawLeft = element.x * zoom;
  const clampedLeft = Math.max(8, Math.min(rawLeft, Math.max(8, pageWidthPx - 360)));
  const top = Math.max(6, element.y * zoom - 46);

  return (
    <div
      data-no-drag="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        left: `${clampedLeft}px`,
        top: `${top}px`,
      }}
      className="absolute z-40 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 shadow-lg"
    >
      {/* TEXT CONTROLS */}
      {element.type === 'text' && (
        <>
          <select
            value={element.fontFamily}
            onChange={(e) =>
              updateElement(
                element.id,
                { fontFamily: e.target.value as FontFamilyOption },
                true
              )
            }
            className="h-7 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs font-medium outline-none focus:border-emerald-500"
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={6}
            max={96}
            value={element.fontSize}
            onChange={(e) =>
              updateElement(
                element.id,
                { fontSize: Math.max(6, Math.min(96, Number(e.target.value) || 12)) },
                true
              )
            }
            className="h-7 w-14 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs outline-none focus:border-emerald-500"
            title="Font Size"
          />

          <button
            type="button"
            onClick={() =>
              updateElement(element.id, { bold: !element.bold }, true)
            }
            className={`flex h-7 w-7 items-center justify-center rounded border transition cursor-pointer ${
              element.bold
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 hover:bg-slate-100'
            }`}
            title="Bold"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              updateElement(element.id, { italic: !element.italic }, true)
            }
            className={`flex h-7 w-7 items-center justify-center rounded border transition cursor-pointer ${
              element.italic
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 hover:bg-slate-100'
            }`}
            title="Italic"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>

          <label className="flex h-7 items-center gap-1 rounded border border-slate-200 px-1.5 cursor-pointer hover:bg-slate-50">
            <span className="text-[11px] text-slate-500">Color</span>
            <input
              type="color"
              value={element.color}
              onChange={(e) =>
                updateElement(element.id, { color: e.target.value }, true)
              }
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </>
      )}

      {/* WHITEOUT CONTROLS */}
      {element.type === 'whiteout' && (
        <label className="flex h-7 items-center gap-1.5 rounded border border-slate-200 px-2 cursor-pointer hover:bg-slate-50">
          <span className="text-[11px] font-medium text-slate-600">Mask Fill</span>
          <input
            type="color"
            value={element.backgroundColor}
            onChange={(e) =>
              updateElement(
                element.id,
                { backgroundColor: e.target.value },
                true
              )
            }
            className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
      )}

      {/* ANNOTATE CONTROLS */}
      {element.type === 'annotate' && (
        <>
          <div className="flex items-center gap-1">
            {HIGHLIGHT_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() =>
                  updateElement(element.id, { color: swatch }, true)
                }
                style={{ backgroundColor: swatch }}
                className={`h-5 w-5 rounded-full border cursor-pointer ${
                  element.color.toLowerCase() === swatch
                    ? 'border-slate-900 scale-110'
                    : 'border-slate-300'
                }`}
              />
            ))}
            <input
              type="color"
              value={element.color}
              onChange={(e) =>
                updateElement(element.id, { color: e.target.value }, true)
              }
              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
              title="Custom Color"
            />
          </div>
          {element.subType !== 'highlight' && element.subType !== 'sticky' && (
            <label className="flex items-center gap-1 text-[11px]">
              <span>Width</span>
              <input
                type="number"
                min={1}
                max={20}
                step={0.5}
                value={element.strokeWidth}
                onChange={(e) =>
                  updateElement(
                    element.id,
                    { strokeWidth: Math.max(1, Number(e.target.value) || 2) },
                    true
                  )
                }
                className="h-7 w-12 rounded border border-slate-200 px-1 text-xs"
              />
            </label>
          )}
        </>
      )}

      {/* SHAPE CONTROLS */}
      {element.type === 'shape' && (
        <>
          <label className="flex h-7 items-center gap-1 rounded border border-slate-200 px-1.5 cursor-pointer">
            <span className="text-[11px] text-slate-500">Stroke</span>
            <input
              type="color"
              value={element.strokeColor}
              onChange={(e) =>
                updateElement(element.id, { strokeColor: e.target.value }, true)
              }
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>

          {(element.shapeType === 'rectangle' ||
            element.shapeType === 'ellipse') && (
            <div className="flex h-7 items-center gap-1 rounded border border-slate-200 px-1.5">
              <span className="text-[11px] text-slate-500">Fill</span>
              <input
                type="color"
                value={
                  element.fillColor === 'transparent'
                    ? '#ffffff'
                    : element.fillColor
                }
                onChange={(e) =>
                  updateElement(element.id, { fillColor: e.target.value }, true)
                }
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
              <button
                type="button"
                onClick={() =>
                  updateElement(
                    element.id,
                    {
                      fillColor:
                        element.fillColor === 'transparent'
                          ? '#dbeafe'
                          : 'transparent',
                    },
                    true
                  )
                }
                className={`rounded px-1 text-[10px] font-medium cursor-pointer ${
                  element.fillColor === 'transparent'
                    ? 'bg-slate-200 text-slate-800'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                None
              </button>
            </div>
          )}

          <label className="flex items-center gap-1 text-[11px]">
            <span>Border</span>
            <input
              type="number"
              min={1}
              max={24}
              value={element.strokeWidth}
              onChange={(e) =>
                updateElement(
                  element.id,
                  { strokeWidth: Math.max(1, Number(e.target.value) || 2) },
                  true
                )
              }
              className="h-7 w-12 rounded border border-slate-200 px-1 text-xs"
            />
          </label>
        </>
      )}

      {/* LINK CONTROLS */}
      {element.type === 'link' && (
        <>
          <select
            value={element.linkType}
            onChange={(e) =>
              updateElement(
                element.id,
                { linkType: e.target.value as 'url' | 'page' },
                true
              )
            }
            className="h-7 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs outline-none"
          >
            <option value="url">External URL</option>
            <option value="page">Page Jump</option>
          </select>

          {element.linkType === 'url' ? (
            <input
              type="url"
              value={element.url}
              onChange={(e) =>
                updateElement(element.id, { url: e.target.value }, false)
              }
              placeholder="https://example.com"
              className="h-7 w-40 rounded border border-slate-200 px-2 text-xs outline-none focus:border-emerald-500"
            />
          ) : (
            <select
              value={element.targetPage}
              onChange={(e) =>
                updateElement(
                  element.id,
                  { targetPage: Number(e.target.value) },
                  true
                )
              }
              className="h-7 rounded border border-slate-200 bg-slate-50 px-1.5 text-xs outline-none"
            >
              {pages.map((_, idx) => (
                <option key={idx} value={idx + 1}>
                  Page {idx + 1}
                </option>
              ))}
            </select>
          )}
        </>
      )}

      {/* FORM CONTROLS */}
      {element.type === 'form' && (
        <>
          <input
            type="text"
            value={element.fieldName}
            onChange={(e) =>
              updateElement(element.id, { fieldName: e.target.value }, false)
            }
            placeholder="Field name"
            className="h-7 w-24 rounded border border-slate-200 px-1.5 text-xs outline-none focus:border-emerald-500"
            title="AcroForm Field Name"
          />
          {element.fieldType === 'dropdown' && (
            <input
              type="text"
              value={element.options.join(', ')}
              onChange={(e) =>
                updateElement(
                  element.id,
                  {
                    options: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                  false
                )
              }
              placeholder="Opt 1, Opt 2"
              className="h-7 w-32 rounded border border-slate-200 px-1.5 text-xs outline-none focus:border-emerald-500"
              title="Comma-separated options"
            />
          )}
          {element.fieldType === 'radio' && (
            <input
              type="text"
              value={element.radioGroup}
              onChange={(e) =>
                updateElement(element.id, { radioGroup: e.target.value }, false)
              }
              placeholder="Group name"
              className="h-7 w-24 rounded border border-slate-200 px-1.5 text-xs outline-none"
              title="Radio Group"
            />
          )}
        </>
      )}

      {/* OPACITY */}
      <label className="flex items-center gap-1 border-l border-slate-200 pl-1.5 text-[11px] text-slate-500">
        <span>Opacity</span>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={element.opacity}
          onChange={(e) =>
            updateElement(
              element.id,
              { opacity: Number(e.target.value) },
              false
            )
          }
          className="w-14 accent-emerald-600 cursor-pointer"
        />
      </label>

      {/* DUPLICATE & DELETE */}
      <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1">
        <button
          type="button"
          onClick={() => duplicateElement(element.id)}
          title="Duplicate"
          className="flex h-7 w-7 items-center justify-center rounded text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => deleteElement(element.id)}
          title="Delete"
          className="flex h-7 w-7 items-center justify-center rounded text-red-600 transition hover:bg-red-50 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
