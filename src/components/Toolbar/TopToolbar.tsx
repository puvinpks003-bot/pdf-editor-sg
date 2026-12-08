import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Circle,
  Eraser,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Minus,
  MousePointer2,
  MoveRight,
  PanelLeft,
  PenTool,
  Redo2,
  Search,
  Shapes,
  Signature,
  Square,
  SquareCheck,
  Strikethrough,
  TextCursorInput,
  Type,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  AnnotateSubTool,
  EditorTool,
  FormFieldType,
  ShapeSubTool,
} from '../../types/editor';

async function fileToImagePayload(file: File): Promise<{
  src: string;
  mimeType: 'image/png' | 'image/jpeg';
  aspectRatio: number;
}> {
  const isSvg =
    file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = rawUrl;
  });

  const w = Math.max(1, img.naturalWidth || 400);
  const h = Math.max(1, img.naturalHeight || 300);

  if (!isSvg && (file.type === 'image/png' || file.type === 'image/jpeg')) {
    return {
      src: rawUrl,
      mimeType: file.type,
      aspectRatio: w / h,
    };
  }

  // Convert SVG or other image formats cleanly to high-res PNG for pdf-lib
  const scale = isSvg ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return {
    src: canvas.toDataURL('image/png'),
    mimeType: 'image/png',
    aspectRatio: w / h,
  };
}

export const TopToolbar: React.FC = () => {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [openMenu, setOpenMenu] = useState<'forms' | 'annotate' | 'shapes' | null>(
    null
  );

  const fileName = useEditorStore((s) => s.fileName);
  const activeTool = useEditorStore((s) => s.activeTool);
  const toolDefaults = useEditorStore((s) => s.toolDefaults);
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const findReplaceOpen = useEditorStore((s) => s.findReplaceOpen);
  const pastLen = useEditorStore((s) => s.past.length);
  const futureLen = useEditorStore((s) => s.future.length);

  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const updateToolDefaults = useEditorStore((s) => s.updateToolDefaults);
  const setSidebarOpen = useEditorStore((s) => s.setSidebarOpen);
  const setSignModalOpen = useEditorStore((s) => s.setSignModalOpen);
  const setFindReplaceOpen = useEditorStore((s) => s.setFindReplaceOpen);
  const setPendingImageData = useEditorStore((s) => s.setPendingImageData);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const closeDocument = useEditorStore((s) => s.closeDocument);

  const selectTool = (tool: EditorTool) => {
    setOpenMenu(null);
    setActiveTool(tool);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await fileToImagePayload(file);
      setPendingImageData(payload);
      setActiveTool('images');
    } catch {
      alert('Failed to load image. Please use PNG, JPG, or SVG.');
    }
  };

  const toolBtnClass = (isActive: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer select-none ${
      isActive
        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white shadow-xs">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
        className="hidden"
        onChange={handleImageUpload}
      />

      <div className="flex items-center justify-between gap-3 px-3 py-1.5">
        {/* Left: Sidebar toggle & brand */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            title="Toggle Page Thumbnails"
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition cursor-pointer ${
              sidebarOpen
                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <div className="hidden items-center gap-1.5 sm:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-white">
              <FileText className="h-4 w-4" />
            </div>
            <span
              title={fileName}
              className="max-w-[140px] truncate text-xs font-semibold text-slate-700"
            >
              {fileName}
            </span>
          </div>
        </div>

        {/* Center: Sejda-style main toolbar */}
        <nav className="relative flex flex-wrap items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => selectTool('select')}
            className={toolBtnClass(activeTool === 'select')}
            title="Select & Move (Esc)"
          >
            <MousePointer2 className="h-4 w-4" />
            <span>Select</span>
          </button>

          <button
            type="button"
            onClick={() => selectTool('text')}
            className={toolBtnClass(activeTool === 'text')}
            title="Add or edit PDF text"
          >
            <Type className="h-4 w-4" />
            <span>Text</span>
          </button>

          <button
            type="button"
            onClick={() => selectTool('links')}
            className={toolBtnClass(activeTool === 'links')}
            title="Add clickable URL or page jump link"
          >
            <Link2 className="h-4 w-4" />
            <span>Links</span>
          </button>

          {/* Forms Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setActiveTool('forms');
                setOpenMenu(openMenu === 'forms' ? null : 'forms');
              }}
              className={toolBtnClass(activeTool === 'forms')}
            >
              <div className="flex items-center gap-0.5">
                <TextCursorInput className="h-4 w-4" />
                <ChevronDown className="h-3 w-3" />
              </div>
              <span>Forms</span>
            </button>
            {openMenu === 'forms' && (
              <div className="absolute left-0 top-full z-50 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
                {(
                  [
                    { id: 'text', label: 'Text Input' },
                    { id: 'textarea', label: 'Textarea' },
                    { id: 'checkbox', label: 'Checkbox' },
                    { id: 'radio', label: 'Radio Button' },
                    { id: 'dropdown', label: 'Dropdown Select' },
                  ] as { id: FormFieldType; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      updateToolDefaults({ formFieldType: item.id });
                      setActiveTool('forms');
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                      toolDefaults.formFieldType === item.id
                        ? 'bg-emerald-50 font-semibold text-emerald-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <SquareCheck className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              imageInputRef.current?.click();
            }}
            className={toolBtnClass(activeTool === 'images')}
            title="Insert PNG, JPG, or SVG image"
          >
            <ImageIcon className="h-4 w-4" />
            <span>Images</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setSignModalOpen(true);
            }}
            className={toolBtnClass(activeTool === 'sign')}
            title="Create or place signature"
          >
            <Signature className="h-4 w-4" />
            <span>Sign</span>
          </button>

          <button
            type="button"
            onClick={() => selectTool('whiteout')}
            className={toolBtnClass(activeTool === 'whiteout')}
            title="Cover content with opaque mask"
          >
            <Eraser className="h-4 w-4" />
            <span>Whiteout</span>
          </button>

          {/* Annotate Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setActiveTool('annotate');
                setOpenMenu(openMenu === 'annotate' ? null : 'annotate');
              }}
              className={toolBtnClass(activeTool === 'annotate')}
            >
              <div className="flex items-center gap-0.5">
                <Highlighter className="h-4 w-4" />
                <ChevronDown className="h-3 w-3" />
              </div>
              <span>Annotate</span>
            </button>
            {openMenu === 'annotate' && (
              <div className="absolute left-0 top-full z-50 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
                {(
                  [
                    { id: 'highlight', label: 'Highlight', icon: Highlighter },
                    { id: 'strikethrough', label: 'Strikethrough', icon: Strikethrough },
                    { id: 'underline', label: 'Underline', icon: Underline },
                    { id: 'pen', label: 'Freehand Pen', icon: PenTool },
                    { id: 'sticky', label: 'Sticky Note', icon: MessageSquare },
                  ] as { id: AnnotateSubTool; label: string; icon: React.ElementType }[]
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        updateToolDefaults({ annotateSubTool: item.id });
                        setActiveTool('annotate');
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                        toolDefaults.annotateSubTool === item.id
                          ? 'bg-emerald-50 font-semibold text-emerald-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Shapes Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setActiveTool('shapes');
                setOpenMenu(openMenu === 'shapes' ? null : 'shapes');
              }}
              className={toolBtnClass(activeTool === 'shapes')}
            >
              <div className="flex items-center gap-0.5">
                <Shapes className="h-4 w-4" />
                <ChevronDown className="h-3 w-3" />
              </div>
              <span>Shapes</span>
            </button>
            {openMenu === 'shapes' && (
              <div className="absolute left-0 top-full z-50 mt-1 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
                {(
                  [
                    { id: 'rectangle', label: 'Rectangle', icon: Square },
                    { id: 'ellipse', label: 'Ellipse / Circle', icon: Circle },
                    { id: 'line', label: 'Line', icon: Minus },
                    { id: 'arrow', label: 'Arrow', icon: MoveRight },
                  ] as { id: ShapeSubTool; label: string; icon: React.ElementType }[]
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        updateToolDefaults({ shapeSubTool: item.id });
                        setActiveTool('shapes');
                        setOpenMenu(null);
                      }}
                      className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                        toolDefaults.shapeSubTool === item.id
                          ? 'bg-emerald-50 font-semibold text-emerald-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setFindReplaceOpen(!findReplaceOpen);
            }}
            className={toolBtnClass(findReplaceOpen)}
            title="Find & Replace text (Ctrl+F)"
          >
            <Search className="h-4 w-4" />
            <span>Find &amp; Replace</span>
          </button>

          <div className="mx-1 h-7 w-px bg-slate-200" />

          <button
            type="button"
            onClick={undo}
            disabled={pastLen === 0}
            className={`${toolBtnClass(false)} disabled:opacity-35 disabled:pointer-events-none`}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-4 w-4" />
            <span>Undo</span>
          </button>

          <button
            type="button"
            onClick={redo}
            disabled={futureLen === 0}
            className={`${toolBtnClass(false)} disabled:opacity-35 disabled:pointer-events-none`}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="h-4 w-4" />
            <span>Redo</span>
          </button>
        </nav>

        {/* Right: Close file */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Close this document and return to the upload screen?'
                )
              ) {
                closeDocument();
              }
            }}
            title="Close Document"
            className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Compact secondary tool indicator strip */}
      {activeTool !== 'select' && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 bg-slate-50/90 px-4 py-1 text-xs text-slate-600">
          <span className="font-semibold capitalize text-emerald-700">
            Active Tool: {activeTool}
          </span>

          {activeTool === 'text' && (
            <span>
              Click empty area to add text, or click existing PDF text to edit
              in place.
            </span>
          )}

          {activeTool === 'annotate' && (
            <div className="flex items-center gap-2">
              <span>Mode: {toolDefaults.annotateSubTool}</span>
              {toolDefaults.annotateSubTool === 'highlight' && (
                <div className="flex items-center gap-1">
                  {['#fde047', '#86efac', '#f9a8d4', '#93c5fd'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateToolDefaults({ highlightColor: c })}
                      style={{ backgroundColor: c }}
                      className={`h-4 w-4 rounded-full border cursor-pointer ${
                        toolDefaults.highlightColor === c
                          ? 'border-slate-900 scale-110'
                          : 'border-slate-300'
                      }`}
                    />
                  ))}
                </div>
              )}
              {toolDefaults.annotateSubTool === 'pen' && (
                <>
                  <input
                    type="color"
                    value={toolDefaults.penColor}
                    onChange={(e) =>
                      updateToolDefaults({ penColor: e.target.value })
                    }
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent"
                  />
                  <label className="flex items-center gap-1">
                    <span>Width</span>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      step={0.5}
                      value={toolDefaults.penWidth}
                      onChange={(e) =>
                        updateToolDefaults({
                          penWidth: Math.max(1, Number(e.target.value) || 2),
                        })
                      }
                      className="h-6 w-12 rounded border border-slate-200 bg-white px-1 text-xs"
                    />
                  </label>
                </>
              )}
            </div>
          )}

          {activeTool === 'shapes' && (
            <div className="flex items-center gap-2">
              <span>Shape: {toolDefaults.shapeSubTool}</span>
              <label className="flex items-center gap-1">
                <span>Stroke</span>
                <input
                  type="color"
                  value={toolDefaults.strokeColor}
                  onChange={(e) =>
                    updateToolDefaults({ strokeColor: e.target.value })
                  }
                  className="h-4 w-4 cursor-pointer"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Width</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={toolDefaults.strokeWidth}
                  onChange={(e) =>
                    updateToolDefaults({
                      strokeWidth: Math.max(1, Number(e.target.value) || 2),
                    })
                  }
                  className="h-6 w-12 rounded border border-slate-200 bg-white px-1 text-xs"
                />
              </label>
            </div>
          )}

          {activeTool === 'forms' && (
            <span>
              Field: <strong>{toolDefaults.formFieldType}</strong> — Click or
              drag on a page to place.
            </span>
          )}

          {activeTool === 'whiteout' && (
            <span>Drag across any area to cover it cleanly.</span>
          )}

          {activeTool === 'links' && (
            <span>Drag a box to define a clickable URL or Page Jump link.</span>
          )}
        </div>
      )}
    </header>
  );
};
