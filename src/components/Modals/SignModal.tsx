import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, Trash2, Type, Upload, X } from 'lucide-react';
import { SignatureFontOption } from '../../types/editor';
import { useEditorStore } from '../../store/useEditorStore';

const SIGNATURE_FONTS: { label: SignatureFontOption; className: string }[] = [
  { label: 'Great Vibes', className: 'font-sig-great-vibes' },
  { label: 'Dancing Script', className: 'font-sig-dancing' },
  { label: 'Allura', className: 'font-sig-allura' },
  { label: 'Pacifico', className: 'font-sig-pacifico' },
  { label: 'Alex Brush', className: 'font-sig-alex-brush' },
];

export const SignModal: React.FC = () => {
  const open = useEditorStore((s) => s.signModalOpen);
  const savedSignatures = useEditorStore((s) => s.savedSignatures);
  const setSignModalOpen = useEditorStore((s) => s.setSignModalOpen);
  const saveSignature = useEditorStore((s) => s.saveSignature);
  const deleteSavedSignature = useEditorStore((s) => s.deleteSavedSignature);
  const setPendingSignature = useEditorStore((s) => s.setPendingSignature);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  const [tab, setTab] = useState<'type' | 'draw' | 'upload'>('type');
  const [typedName, setTypedName] = useState('John Doe');
  const [selectedFont, setSelectedFont] =
    useState<SignatureFontOption>('Great Vibes');
  const [sigColor, setSigColor] = useState('#0f172a');

  // Draw tab state
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const [penWidth, setPenWidth] = useState(3);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Upload tab state
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);

  useEffect(() => {
    if (!open || tab !== 'draw') return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  }, [open, tab]);

  if (!open) return null;

  const placeSignature = (sig: {
    name: string;
    src: string;
    width: number;
    height: number;
  }) => {
    const saved = saveSignature(sig);
    setPendingSignature(saved);
    setActiveTool('sign');
    setSignModalOpen(false);
  };

  const handleUseTyped = () => {
    const text = typedName.trim() || 'Signature';
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 200;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = sigColor;
    ctx.font = `92px "${selectedFont}", cursive`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 6);

    placeSignature({
      name: text,
      src: canvas.toDataURL('image/png'),
      width: 640,
      height: 200,
    });
  };

  const getDrawCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isDrawingRef.current = true;
    setHasDrawn(true);
    const pt = getDrawCoords(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = sigColor;
    ctx.lineWidth = penWidth * 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const continueDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const pt = getDrawCoords(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    isDrawingRef.current = false;
  };

  const clearDrawPad = () => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleUseDrawn = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas || !hasDrawn) return;
    placeSignature({
      name: 'Drawn Signature',
      src: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    });
  };

  const processUploadFile = async (file: File, stripBg: boolean) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = dataUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.min(800, Math.max(200, img.naturalWidth || 400));
    canvas.height = Math.round(
      canvas.width * ((img.naturalHeight || 200) / Math.max(1, img.naturalWidth || 400))
    );
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (stripBg) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        // Make near-white pixels transparent
        if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) {
          d[i + 3] = 0;
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    setUploadedPreview(canvas.toDataURL('image/png'));
  };

  const handleUseUploaded = () => {
    if (!uploadedPreview) return;
    placeSignature({
      name: 'Uploaded Signature',
      src: uploadedPreview,
      width: 400,
      height: 160,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-base font-semibold text-slate-900">
            Create or Choose Signature
          </h3>
          <button
            type="button"
            onClick={() => setSignModalOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Saved Signatures Strip */}
        {savedSignatures.length > 0 && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Signatures (Click to place)
            </p>
            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {savedSignatures.map((sig) => (
                <div
                  key={sig.id}
                  onClick={() => {
                    setPendingSignature(sig);
                    setActiveTool('sign');
                    setSignModalOpen(false);
                  }}
                  className="group relative flex h-14 w-36 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 shadow-xs transition hover:border-emerald-500 cursor-pointer"
                >
                  <img
                    src={sig.src}
                    alt={sig.name}
                    className="max-h-full max-w-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSavedSignature(sig.id);
                    }}
                    className="absolute -right-1.5 -top-1.5 hidden rounded-full bg-red-600 p-0.5 text-white shadow-xs group-hover:block cursor-pointer"
                    title="Delete saved signature"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-5 pt-2">
          {(
            [
              { id: 'type', label: 'Type', icon: Type },
              { id: 'draw', label: 'Draw', icon: PenTool },
              { id: 'upload', label: 'Upload', icon: Upload },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  tab === t.id
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {/* TYPE TAB */}
          {tab === 'type' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={typedName}
                  onChange={(e) => setTypedName(e.target.value)}
                  placeholder="Type your full name"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
                <div className="flex items-center gap-1.5">
                  {['#0f172a', '#1d4ed8', '#047857', '#991b1b'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSigColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                        sigColor === c ? 'border-emerald-500 scale-110' : 'border-white shadow-xs'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {SIGNATURE_FONTS.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => setSelectedFont(f.label)}
                    className={`flex h-20 items-center justify-center rounded-xl border px-3 transition cursor-pointer ${
                      selectedFont === f.label
                        ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-200'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span
                      style={{ color: sigColor }}
                      className={`text-3xl ${f.className} truncate`}
                    >
                      {typedName || 'Your Name'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleUseTyped}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>Save &amp; Place Signature</span>
                </button>
              </div>
            </div>
          )}

          {/* DRAW TAB */}
          {tab === 'draw' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-slate-600">Ink:</span>
                  {['#0f172a', '#1d4ed8', '#047857'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setSigColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-5 w-5 rounded-full border-2 cursor-pointer ${
                        sigColor === c ? 'border-emerald-500 scale-110' : 'border-white shadow-xs'
                      }`}
                    />
                  ))}
                  <span className="ml-2 font-medium text-slate-600">Thickness:</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={penWidth}
                    onChange={(e) => setPenWidth(Number(e.target.value))}
                    className="w-20 accent-emerald-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={clearDrawPad}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              </div>

              <canvas
                ref={drawCanvasRef}
                width={640}
                height={220}
                onPointerDown={startDrawing}
                onPointerMove={continueDrawing}
                onPointerUp={stopDrawing}
                onPointerLeave={stopDrawing}
                className="h-48 w-full touch-none rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 cursor-crosshair"
              />

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={!hasDrawn}
                  onClick={handleUseDrawn}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>Save &amp; Place Signature</span>
                </button>
              </div>
            </div>
          )}

          {/* UPLOAD TAB */}
          {tab === 'upload' && (
            <div className="space-y-4">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processUploadFile(file, removeWhiteBg);
                }}
              />

              <div
                onClick={() => uploadInputRef.current?.click()}
                className="flex h-44 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center hover:border-emerald-400 cursor-pointer"
              >
                {uploadedPreview ? (
                  <img
                    src={uploadedPreview}
                    alt="Uploaded signature preview"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <>
                    <Upload className="mb-2 h-7 w-7 text-slate-400" />
                    <p className="text-sm font-medium text-slate-700">
                      Click to upload signature image
                    </p>
                    <p className="text-xs text-slate-500">
                      PNG, JPG, or SVG supported
                    </p>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={removeWhiteBg}
                    onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                    className="rounded accent-emerald-600"
                  />
                  <span>Remove light/white background automatically</span>
                </label>

                <button
                  type="button"
                  disabled={!uploadedPreview}
                  onClick={handleUseUploaded}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>Save &amp; Place Signature</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
