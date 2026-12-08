import type { PDFDocumentProxy } from 'pdfjs-dist';

let currentPdfProxy: PDFDocumentProxy | null = null;

export function setActivePdfProxy(proxy: PDFDocumentProxy | null) {
  if (currentPdfProxy && currentPdfProxy !== proxy) {
    try {
      currentPdfProxy.destroy();
    } catch {
      // ignore destroy errors
    }
  }
  currentPdfProxy = proxy;
}

export function getActivePdfProxy(): PDFDocumentProxy | null {
  return currentPdfProxy;
}
