import {
  degrees,
  LineCapStyle,
  PDFArray,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFImage,
  PDFName,
  PDFPage,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
} from 'pdf-lib';
import {
  EditorElement,
  ExistingFormField,
  PageModel,
} from '../types/editor';
import { hexToPdfRgb } from './colors';
import {
  visualPointToPdfLib,
  visualRectToAxisAlignedPdfBox,
  visualRectToPdfLib,
} from './coordinates';
import { PdfFontRegistry } from './pdfFonts';

export interface ExportOptions {
  originalPdfBytes: Uint8Array | null;
  pages: PageModel[];
  elements: EditorElement[];
  existingFormsByPage: Record<string, ExistingFormField[]>;
  existingFormValues: Record<string, string | boolean>;
  onProgress?: (percent: number) => void;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isSimpleInPlaceEdit(pages: PageModel[], originalCount: number): boolean {
  if (pages.length !== originalCount) return false;
  for (let i = 0; i < pages.length; i++) {
    if (pages[i].sourcePageIndex !== i) return false;
  }
  return true;
}

function applyExistingFormValues(
  doc: PDFDocument,
  pages: PageModel[],
  existingFormsByPage: Record<string, ExistingFormField[]>,
  existingFormValues: Record<string, string | boolean>
) {
  try {
    const form = doc.getForm();
    for (const page of pages) {
      const fields = existingFormsByPage[page.id] ?? [];
      for (const f of fields) {
        const key = `${page.id}:${f.fieldName}`;
        if (!(key in existingFormValues)) continue;
        const val = existingFormValues[key];
        try {
          const pdfField = form.getField(f.fieldName);
          if (pdfField instanceof PDFTextField) {
            pdfField.setText(String(val ?? ''));
          } else if (pdfField instanceof PDFCheckBox) {
            if (val) pdfField.check();
            else pdfField.uncheck();
          } else if (pdfField instanceof PDFRadioGroup) {
            if (typeof val === 'string' && val) {
              pdfField.select(val);
            }
          } else if (pdfField instanceof PDFDropdown) {
            if (typeof val === 'string' && val) {
              pdfField.select(val);
            }
          }
        } catch {
          // Field might not exist or have incompatible value
        }
      }
    }
  } catch {
    // Document may not have an AcroForm dictionary
  }
}

function addAnnotationToPage(pdfPage: PDFPage, annotRef: any) {
  let annots = pdfPage.node.lookup(PDFName.of('Annots'));
  if (annots instanceof PDFArray) {
    annots.push(annotRef);
  } else {
    const arr = pdfPage.doc.context.obj([annotRef]);
    pdfPage.node.set(PDFName.of('Annots'), arr);
  }
}

export async function exportEditedPdf(
  options: ExportOptions
): Promise<Uint8Array> {
  const {
    originalPdfBytes,
    pages,
    elements,
    existingFormsByPage,
    existingFormValues,
    onProgress,
  } = options;

  onProgress?.(10);

  let outDoc: PDFDocument;
  const outputPdfPages: PDFPage[] = [];

  if (originalPdfBytes) {
    const srcDoc = await PDFDocument.load(originalPdfBytes, {
      ignoreEncryption: true,
    });

    if (isSimpleInPlaceEdit(pages, srcDoc.getPageCount())) {
      // Edit in-place to preserve all existing AcroForm fields, outlines, and metadata
      outDoc = srcDoc;
      applyExistingFormValues(
        outDoc,
        pages,
        existingFormsByPage,
        existingFormValues
      );
      const existingPages = outDoc.getPages();
      for (let i = 0; i < pages.length; i++) {
        const p = existingPages[i];
        p.setRotation(degrees(pages[i].rotation));
        outputPdfPages.push(p);
      }
    } else {
      // Rebuild page sequence cleanly (supports reordering, deletions, and blank insertions)
      applyExistingFormValues(
        srcDoc,
        pages,
        existingFormsByPage,
        existingFormValues
      );
      outDoc = await PDFDocument.create();
      const sourceIndicesToCopy = pages
        .map((p) => p.sourcePageIndex)
        .filter((idx): idx is number => idx !== null);

      const copiedMap = new Map<number, PDFPage[]>();
      if (sourceIndicesToCopy.length > 0) {
        const copied = await outDoc.copyPages(srcDoc, sourceIndicesToCopy);
        sourceIndicesToCopy.forEach((srcIdx, pos) => {
          const list = copiedMap.get(srcIdx) ?? [];
          list.push(copied[pos]);
          copiedMap.set(srcIdx, list);
        });
      }

      for (const pageModel of pages) {
        if (pageModel.sourcePageIndex !== null) {
          const list = copiedMap.get(pageModel.sourcePageIndex);
          const copiedPage = list?.shift();
          if (copiedPage) {
            copiedPage.setRotation(degrees(pageModel.rotation));
            outDoc.addPage(copiedPage);
            outputPdfPages.push(copiedPage);
            continue;
          }
        }
        const blank = outDoc.addPage([
          pageModel.widthPts,
          pageModel.heightPts,
        ]);
        outputPdfPages.push(blank);
      }
    }
  } else {
    outDoc = await PDFDocument.create();
    for (const pageModel of pages) {
      const blank = outDoc.addPage([pageModel.widthPts, pageModel.heightPts]);
      outputPdfPages.push(blank);
    }
  }

  onProgress?.(35);

  const fontRegistry = new PdfFontRegistry(outDoc);
  const imageCache = new Map<string, PDFImage>();
  const radioGroups = new Map<string, PDFRadioGroup>();
  const usedFormNames = new Set<string>();
  const form = outDoc.getForm();

  const getUniqueFormName = (desired: string): string => {
    const clean = desired.trim() || 'field';
    if (!usedFormNames.has(clean)) {
      try {
        // Check if existing form already has this field name
        form.getField(clean);
      } catch {
        usedFormNames.add(clean);
        return clean;
      }
    }
    let counter = 1;
    while (usedFormNames.has(`${clean}_${counter}`)) {
      counter++;
    }
    const candidate = `${clean}_${counter}`;
    usedFormNames.add(candidate);
    return candidate;
  };

  for (let i = 0; i < pages.length; i++) {
    const pageModel = pages[i];
    const pdfPage = outputPdfPages[i];
    if (!pdfPage) continue;

    const cropBox = pdfPage.getCropBox();
    const unrotatedW = cropBox.width;
    const unrotatedH = cropBox.height;
    const cropX = cropBox.x;
    const cropY = cropBox.y;
    const totalRot =
      pageModel.sourcePageIndex === null ? 0 : pageModel.rotation;

    const pageElements = elements.filter((el) => el.pageId === pageModel.id);

    for (const el of pageElements) {
      if (el.type === 'whiteout') {
        const rect = visualRectToPdfLib(
          el.x,
          el.y,
          el.width,
          el.height,
          unrotatedW,
          unrotatedH,
          totalRot,
          cropX,
          cropY
        );
        pdfPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          rotate: degrees(rect.rotateDegrees),
          color: hexToPdfRgb(el.backgroundColor),
          opacity: el.opacity,
        });
      } else if (el.type === 'text') {
        if (el.maskRect) {
          const mRect = visualRectToPdfLib(
            el.maskRect.x,
            el.maskRect.y,
            el.maskRect.width,
            el.maskRect.height,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawRectangle({
            x: mRect.x,
            y: mRect.y,
            width: mRect.width,
            height: mRect.height,
            rotate: degrees(mRect.rotateDegrees),
            color: hexToPdfRgb(el.maskRect.backgroundColor),
            opacity: 1,
          });
        }

        const font = await fontRegistry.getFont(
          el.fontFamily,
          el.bold,
          el.italic
        );
        const lineHeightPts = el.fontSize * 1.25;
        const lines = (el.text || '').split('\n');
        const textColor = hexToPdfRgb(el.color);

        lines.forEach((line, lineIdx) => {
          if (!line) return;
          const visualBaselineY =
            el.y + el.fontSize * 0.92 + lineIdx * lineHeightPts;
          const pt = visualPointToPdfLib(
            el.x + 1,
            visualBaselineY,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawText(line, {
            x: pt.x,
            y: pt.y,
            size: el.fontSize,
            font,
            color: textColor,
            opacity: el.opacity,
            rotate: degrees(totalRot === 0 ? 0 : totalRot),
          });
        });
      } else if (el.type === 'image' || el.type === 'signature') {
        let embedded = imageCache.get(el.src);
        if (!embedded) {
          const bytes = dataUrlToUint8Array(el.src);
          if (el.type === 'image' && el.mimeType === 'image/jpeg') {
            embedded = await outDoc.embedJpg(bytes);
          } else {
            embedded = await outDoc.embedPng(bytes);
          }
          imageCache.set(el.src, embedded);
        }

        const userRotDeg = el.rotation ?? 0;
        const theta = (userRotDeg * Math.PI) / 180;
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        const dx = (-el.width / 2) * Math.cos(theta) - (el.height / 2) * Math.sin(theta);
        const dy = (-el.width / 2) * Math.sin(theta) + (el.height / 2) * Math.cos(theta);
        const originPt = visualPointToPdfLib(
          cx + dx,
          cy + dy,
          unrotatedW,
          unrotatedH,
          totalRot,
          cropX,
          cropY
        );

        pdfPage.drawImage(embedded, {
          x: originPt.x,
          y: originPt.y,
          width: el.width,
          height: el.height,
          opacity: el.opacity,
          rotate: degrees(totalRot - userRotDeg),
        });
      } else if (el.type === 'annotate') {
        if (el.subType === 'highlight') {
          const rect = visualRectToPdfLib(
            el.x,
            el.y,
            el.width,
            el.height,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDegrees),
            color: hexToPdfRgb(el.color),
            opacity: el.opacity,
          });
        } else if (
          el.subType === 'underline' ||
          el.subType === 'strikethrough'
        ) {
          const lineY =
            el.subType === 'underline' ? el.y + el.height : el.y + el.height / 2;
          const p1 = visualPointToPdfLib(
            el.x,
            lineY,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          const p2 = visualPointToPdfLib(
            el.x + el.width,
            lineY,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawLine({
            start: p1,
            end: p2,
            thickness: el.strokeWidth,
            color: hexToPdfRgb(el.color),
            opacity: el.opacity,
          });
        } else if (el.subType === 'pen' && el.points && el.points.length > 1) {
          const color = hexToPdfRgb(el.color);
          for (let j = 1; j < el.points.length; j++) {
            const p1 = visualPointToPdfLib(
              el.points[j - 1].x,
              el.points[j - 1].y,
              unrotatedW,
              unrotatedH,
              totalRot,
              cropX,
              cropY
            );
            const p2 = visualPointToPdfLib(
              el.points[j].x,
              el.points[j].y,
              unrotatedW,
              unrotatedH,
              totalRot,
              cropX,
              cropY
            );
            pdfPage.drawLine({
              start: p1,
              end: p2,
              thickness: el.strokeWidth,
              color,
              opacity: el.opacity,
              lineCap: LineCapStyle.Round,
            });
          }
        } else if (el.subType === 'sticky') {
          const rect = visualRectToPdfLib(
            el.x,
            el.y,
            el.width,
            el.height,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDegrees),
            color: hexToPdfRgb(el.color),
            borderColor: hexToPdfRgb('#d97706'),
            borderWidth: 1,
            opacity: el.opacity,
          });

          // Also emit PDF /Text popup note annotation
          const box = visualRectToAxisAlignedPdfBox(
            el.x,
            el.y,
            el.width,
            el.height,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          const textAnnot = outDoc.context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [box.x, box.y, box.x + box.width, box.y + box.height],
            Contents: PDFString.of(el.noteText || ''),
            Name: 'Comment',
            C: [1, 0.88, 0.25],
          });
          const ref = outDoc.context.register(textAnnot);
          addAnnotationToPage(pdfPage, ref);
        }
      } else if (el.type === 'shape') {
        const strokeRgb = hexToPdfRgb(el.strokeColor);
        const hasFill = el.fillColor !== 'transparent';
        const fillRgb = hasFill ? hexToPdfRgb(el.fillColor) : undefined;

        if (el.shapeType === 'rectangle') {
          const rect = visualRectToPdfLib(
            el.x,
            el.y,
            el.width,
            el.height,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawRectangle({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            rotate: degrees(rect.rotateDegrees),
            borderColor: strokeRgb,
            borderWidth: el.strokeWidth,
            color: fillRgb,
            opacity: hasFill ? el.opacity : 0,
            borderOpacity: el.opacity,
          });
        } else if (el.shapeType === 'ellipse') {
          const center = visualPointToPdfLib(
            el.x + el.width / 2,
            el.y + el.height / 2,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          const swapAxes = totalRot === 90 || totalRot === 270;
          pdfPage.drawEllipse({
            x: center.x,
            y: center.y,
            xScale: (swapAxes ? el.height : el.width) / 2,
            yScale: (swapAxes ? el.width : el.height) / 2,
            borderColor: strokeRgb,
            borderWidth: el.strokeWidth,
            color: fillRgb,
            opacity: hasFill ? el.opacity : 0,
            borderOpacity: el.opacity,
          });
        } else if (el.shapeType === 'line' || el.shapeType === 'arrow') {
          const sp = el.startPoint ?? {
            x: el.x,
            y: el.y + el.height / 2,
          };
          const ep = el.endPoint ?? {
            x: el.x + el.width,
            y: el.y + el.height / 2,
          };
          const p1 = visualPointToPdfLib(
            sp.x,
            sp.y,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          const p2 = visualPointToPdfLib(
            ep.x,
            ep.y,
            unrotatedW,
            unrotatedH,
            totalRot,
            cropX,
            cropY
          );
          pdfPage.drawLine({
            start: p1,
            end: p2,
            thickness: el.strokeWidth,
            color: strokeRgb,
            opacity: el.opacity,
            lineCap: LineCapStyle.Round,
          });

          if (el.shapeType === 'arrow') {
            const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
            const headLen = Math.max(8, el.strokeWidth * 4);
            const a1 = {
              x: p2.x - headLen * Math.cos(angle - Math.PI / 6),
              y: p2.y - headLen * Math.sin(angle - Math.PI / 6),
            };
            const a2 = {
              x: p2.x - headLen * Math.cos(angle + Math.PI / 6),
              y: p2.y - headLen * Math.sin(angle + Math.PI / 6),
            };
            pdfPage.drawLine({
              start: p2,
              end: a1,
              thickness: el.strokeWidth,
              color: strokeRgb,
              opacity: el.opacity,
              lineCap: LineCapStyle.Round,
            });
            pdfPage.drawLine({
              start: p2,
              end: a2,
              thickness: el.strokeWidth,
              color: strokeRgb,
              opacity: el.opacity,
              lineCap: LineCapStyle.Round,
            });
            pdfPage.drawLine({
              start: a1,
              end: a2,
              thickness: el.strokeWidth,
              color: strokeRgb,
              opacity: el.opacity,
              lineCap: LineCapStyle.Round,
            });
          }
        }
      } else if (el.type === 'link') {
        const box = visualRectToAxisAlignedPdfBox(
          el.x,
          el.y,
          el.width,
          el.height,
          unrotatedW,
          unrotatedH,
          totalRot,
          cropX,
          cropY
        );
        if (el.linkType === 'url' && el.url.trim()) {
          const linkAnnot = outDoc.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [box.x, box.y, box.x + box.width, box.y + box.height],
            Border: [0, 0, 0],
            A: {
              Type: 'Action',
              S: 'URI',
              URI: PDFString.of(el.url.trim()),
            },
          });
          addAnnotationToPage(pdfPage, outDoc.context.register(linkAnnot));
        } else if (el.linkType === 'page') {
          const targetIdx = Math.max(
            0,
            Math.min(outputPdfPages.length - 1, el.targetPage - 1)
          );
          const targetPageRef = outputPdfPages[targetIdx]?.ref;
          if (targetPageRef) {
            const linkAnnot = outDoc.context.obj({
              Type: 'Annot',
              Subtype: 'Link',
              Rect: [box.x, box.y, box.x + box.width, box.y + box.height],
              Border: [0, 0, 0],
              Dest: [targetPageRef, PDFName.of('Fit')],
            });
            addAnnotationToPage(pdfPage, outDoc.context.register(linkAnnot));
          }
        }
      } else if (el.type === 'form') {
        const box = visualRectToAxisAlignedPdfBox(
          el.x,
          el.y,
          el.width,
          el.height,
          unrotatedW,
          unrotatedH,
          totalRot,
          cropX,
          cropY
        );
        const borderRgb = hexToPdfRgb(el.borderColor);
        const bgRgb = hexToPdfRgb(el.backgroundColor);

        if (el.fieldType === 'text' || el.fieldType === 'textarea') {
          const tf = form.createTextField(getUniqueFormName(el.fieldName));
          if (el.fieldType === 'textarea') tf.enableMultiline();
          if (typeof el.defaultValue === 'string' && el.defaultValue) {
            tf.setText(el.defaultValue);
          }
          tf.setFontSize(el.fontSize);
          tf.addToPage(pdfPage, {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            borderColor: borderRgb,
            backgroundColor: bgRgb,
            borderWidth: 1,
          });
        } else if (el.fieldType === 'checkbox') {
          const cb = form.createCheckBox(getUniqueFormName(el.fieldName));
          if (el.defaultValue) cb.check();
          cb.addToPage(pdfPage, {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            borderColor: borderRgb,
            backgroundColor: bgRgb,
            borderWidth: 1,
          });
        } else if (el.fieldType === 'radio') {
          const groupKey = el.radioGroup.trim() || 'radio_group';
          let rg = radioGroups.get(groupKey);
          if (!rg) {
            rg = form.createRadioGroup(getUniqueFormName(groupKey));
            radioGroups.set(groupKey, rg);
          }
          const optionName = getUniqueFormName(el.fieldName || 'opt');
          rg.addOptionToPage(optionName, pdfPage, {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            borderColor: borderRgb,
            backgroundColor: bgRgb,
            borderWidth: 1,
          });
          if (el.defaultValue) {
            rg.select(optionName);
          }
        } else if (el.fieldType === 'dropdown') {
          const dd = form.createDropdown(getUniqueFormName(el.fieldName));
          const opts = el.options.length > 0 ? el.options : ['Option 1'];
          dd.addOptions(opts);
          if (typeof el.defaultValue === 'string' && opts.includes(el.defaultValue)) {
            dd.select(el.defaultValue);
          } else {
            dd.select(opts[0]);
          }
          dd.setFontSize(el.fontSize);
          dd.addToPage(pdfPage, {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            borderColor: borderRgb,
            backgroundColor: bgRgb,
            borderWidth: 1,
          });
        }
      }
    }

    const pct = 35 + Math.round(((i + 1) / Math.max(1, pages.length)) * 55);
    onProgress?.(pct);
  }

  onProgress?.(95);
  const savedBytes = await outDoc.save();
  onProgress?.(100);
  return savedBytes;
}
