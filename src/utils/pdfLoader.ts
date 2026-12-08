import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ExistingFormField,
  FormFieldType,
  PageModel,
  TextItemSpan,
} from '../types/editor';
import { createId } from '../store/useEditorStore';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export async function loadPdfFromBytes(bytes: Uint8Array): Promise<{
  pdfDoc: PDFDocumentProxy;
  pages: PageModel[];
}> {
  // Always clone bytes so PDF.js worker transfer does not detach the store's Uint8Array
  const loadingTask = pdfjsLib.getDocument({
    data: bytes.slice(),
    useSystemFonts: true,
  });
  const pdfDoc = await loadingTask.promise;
  const pages: PageModel[] = [];

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const baseRot = ((((page.rotate ?? 0) % 360) + 360) % 360) as
      | 0
      | 90
      | 180
      | 270;
    const viewport = page.getViewport({ scale: 1, rotation: baseRot });
    pages.push({
      id: createId('page'),
      sourcePageIndex: i - 1,
      rotation: baseRot,
      sourceBaseRotation: baseRot,
      widthPts: viewport.width,
      heightPts: viewport.height,
    });
  }

  return { pdfDoc, pages };
}

export async function extractPageTextSpans(
  pdfPage: PDFPageProxy,
  pageId: string,
  rotation: 0 | 90 | 180 | 270
): Promise<TextItemSpan[]> {
  const viewport = pdfPage.getViewport({ scale: 1, rotation });
  const textContent = await pdfPage.getTextContent();
  const styles = textContent.styles ?? {};
  const spans: TextItemSpan[] = [];

  textContent.items.forEach((rawItem, idx) => {
    if (!('str' in rawItem)) return;
    const item = rawItem as TextItem;
    if (!item.str || !item.str.trim()) return;

    // Combine page viewport transform with item's text matrix
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12;
    const itemHeight = item.height > 0 ? item.height : fontHeight;
    const itemWidth = Math.max(4, item.width);

    // tx[4], tx[5] is the text baseline origin in viewport (scale=1 -> PDF points, top-left origin)
    const x = tx[4];
    const y = tx[5] - itemHeight * 0.85;

    const styleInfo = styles[item.fontName];
    const fontName = styleInfo?.fontFamily || item.fontName || 'Helvetica';

    spans.push({
      id: `${pageId}_span_${idx}`,
      str: item.str,
      x,
      y,
      width: itemWidth,
      height: itemHeight * 1.15,
      fontSize: Math.max(6, Math.round(fontHeight * 10) / 10),
      fontName,
    });
  });

  return spans;
}

export async function extractExistingFormFields(
  pdfPage: PDFPageProxy,
  pageId: string,
  rotation: 0 | 90 | 180 | 270
): Promise<ExistingFormField[]> {
  const viewport = pdfPage.getViewport({ scale: 1, rotation });
  const annotations = await pdfPage.getAnnotations({ intent: 'display' });
  const fields: ExistingFormField[] = [];

  annotations.forEach((annot: any, idx: number) => {
    if (annot.subtype !== 'Widget' || !annot.rect) return;
    const rect = viewport.convertToViewportRectangle(annot.rect);
    const minX = Math.min(rect[0], rect[2]);
    const maxX = Math.max(rect[0], rect[2]);
    const minY = Math.min(rect[1], rect[3]);
    const maxY = Math.max(rect[1], rect[3]);
    const width = maxX - minX;
    const height = maxY - minY;
    if (width < 2 || height < 2) return;

    let fieldType: FormFieldType = 'text';
    if (annot.fieldType === 'Btn') {
      if (annot.radioButton) {
        fieldType = 'radio';
      } else if (annot.checkBox) {
        fieldType = 'checkbox';
      } else {
        return; // skip pushbuttons
      }
    } else if (annot.fieldType === 'Ch') {
      fieldType = 'dropdown';
    } else if (annot.fieldType === 'Tx') {
      fieldType = annot.multiLine ? 'textarea' : 'text';
    } else {
      return;
    }

    const fieldName = annot.fieldName || `field_${idx}`;
    let value: string | boolean = '';
    if (fieldType === 'checkbox') {
      value = Boolean(
        annot.fieldValue &&
          annot.fieldValue !== 'Off' &&
          annot.fieldValue !== false
      );
    } else if (fieldType === 'radio') {
      value =
        annot.fieldValue && annot.exportValue
          ? annot.fieldValue === annot.exportValue
          : Boolean(annot.fieldValue && annot.fieldValue !== 'Off');
    } else {
      value = Array.isArray(annot.fieldValue)
        ? String(annot.fieldValue[0] ?? '')
        : String(annot.fieldValue ?? '');
    }

    const options: string[] | undefined = Array.isArray(annot.options)
      ? annot.options.map((opt: any) =>
          typeof opt === 'string'
            ? opt
            : String(opt?.displayValue ?? opt?.exportValue ?? '')
        )
      : undefined;

    fields.push({
      id: `${pageId}_acro_${idx}`,
      fieldName,
      fieldType,
      x: minX,
      y: minY,
      width,
      height,
      value,
      options,
      radioGroup: annot.radioButton ? fieldName : undefined,
      exportValue: annot.exportValue,
    });
  });

  return fields;
}

export async function renderPdfPageToCanvas(
  pdfPage: PDFPageProxy,
  canvas: HTMLCanvasElement,
  zoom: number,
  rotation: 0 | 90 | 180 | 270,
  activeRenderTaskRef: { current: RenderTask | null }
): Promise<void> {
  if (activeRenderTaskRef.current) {
    try {
      activeRenderTaskRef.current.cancel();
    } catch {
      // ignore cancellation error
    }
    activeRenderTaskRef.current = null;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const viewport = pdfPage.getViewport({ scale: zoom, rotation });

  canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
  canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const task = pdfPage.render({
    canvas,
    canvasContext: ctx,
    viewport,
    transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
  });

  activeRenderTaskRef.current = task;
  try {
    await task.promise;
  } catch (err: any) {
    if (err?.name !== 'RenderingCancelledException') {
      throw err;
    }
  } finally {
    if (activeRenderTaskRef.current === task) {
      activeRenderTaskRef.current = null;
    }
  }
}
