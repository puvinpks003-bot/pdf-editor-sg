import { create } from 'zustand';
import {
  AnnotateSubTool,
  EditorElement,
  EditorTool,
  ExistingFormField,
  FindMatch,
  FormFieldType,
  PageModel,
  SavedSignature,
  ShapeSubTool,
  TextElement,
  TextItemSpan,
  ToolDefaults,
} from '../types/editor';
import { rotateElementWithPage } from '../utils/coordinates';

export const SIGNATURES_STORAGE_KEY = 'pdf_editor_sg_saved_signatures_v1';

function loadSavedSignatures(): SavedSignature[] {
  try {
    const raw = localStorage.getItem(SIGNATURES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedSignatures(list: SavedSignature[]) {
  try {
    localStorage.setItem(SIGNATURES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function createId(prefix = 'el'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

interface DocumentSnapshot {
  pages: PageModel[];
  elements: EditorElement[];
  existingFormValues: Record<string, string | boolean>;
  replacedTextSpanIds: Record<string, boolean>;
}

const MAX_HISTORY = 60;

interface EditorStore {
  // Document source
  hasDocument: boolean;
  fileName: string;
  originalPdfBytes: Uint8Array | null;

  // Core document state (tracked in Undo/Redo)
  pages: PageModel[];
  elements: EditorElement[];
  existingFormValues: Record<string, string | boolean>;
  replacedTextSpanIds: Record<string, boolean>;

  // Extracted PDF metadata per pageId (non-undoable cache)
  textSpansByPage: Record<string, TextItemSpan[]>;
  existingFormsByPage: Record<string, ExistingFormField[]>;

  // History
  past: DocumentSnapshot[];
  future: DocumentSnapshot[];

  // UI & Tools
  activeTool: EditorTool;
  toolDefaults: ToolDefaults;
  selectedElementId: string | null;
  pendingImageData: { src: string; mimeType: 'image/png' | 'image/jpeg'; aspectRatio: number } | null;
  pendingSignature: SavedSignature | null;

  // Viewport & Navigation
  zoom: number;
  currentPageNumber: number; // 1-based
  sidebarOpen: boolean;
  scrollToPageRequest: { pageNumber: number; nonce: number } | null;

  // Saved Signatures
  savedSignatures: SavedSignature[];

  // Modals & Panels
  signModalOpen: boolean;
  findReplaceOpen: boolean;
  exportModalOpen: boolean;
  exporting: boolean;
  exportProgress: number;
  exportedPdfBytes: Uint8Array | null;
  exportedPdfUrl: string | null;

  // Find & Replace
  findQuery: string;
  replaceQuery: string;
  findMatches: FindMatch[];
  activeMatchIndex: number;

  // Actions: Document Lifecycle
  loadPdfDocument: (
    fileName: string,
    pdfBytes: Uint8Array,
    pages: PageModel[]
  ) => void;
  startBlankDocument: () => void;
  closeDocument: () => void;

  // Actions: Page Metadata
  setPageTextSpans: (pageId: string, spans: TextItemSpan[]) => void;
  setPageExistingForms: (pageId: string, fields: ExistingFormField[]) => void;
  setExistingFormValue: (fieldKey: string, value: string | boolean) => void;

  // Actions: Tools & Selection
  setActiveTool: (tool: EditorTool) => void;
  updateToolDefaults: (patch: Partial<ToolDefaults>) => void;
  setSelectedElementId: (id: string | null) => void;
  setPendingImageData: (
    data: { src: string; mimeType: 'image/png' | 'image/jpeg'; aspectRatio: number } | null
  ) => void;
  setPendingSignature: (sig: SavedSignature | null) => void;

  // Actions: Elements (with Undo/Redo)
  pushHistory: () => void;
  addElement: (element: EditorElement, selectAfter?: boolean) => void;
  updateElement: (
    id: string,
    patch: Partial<EditorElement>,
    recordHistory?: boolean
  ) => void;
  deleteElement: (id: string) => void;
  duplicateElement: (id: string) => void;
  markTextSpanReplaced: (spanId: string) => void;

  // Actions: Page Management
  insertBlankPage: (afterIndex: number) => void;
  rotatePage: (pageId: string, deltaDeg: 90 | -90) => void;
  movePage: (fromIndex: number, toIndex: number) => void;
  deletePage: (pageId: string) => void;

  // Actions: History
  undo: () => void;
  redo: () => void;

  // Actions: Viewport & Sidebar
  setZoom: (zoom: number) => void;
  setCurrentPageNumber: (pageNumber: number) => void;
  setSidebarOpen: (open: boolean) => void;
  requestScrollToPage: (pageNumber: number) => void;

  // Actions: Signatures
  setSignModalOpen: (open: boolean) => void;
  saveSignature: (sig: Omit<SavedSignature, 'id' | 'createdAt'>) => SavedSignature;
  deleteSavedSignature: (id: string) => void;

  // Actions: Find & Replace
  setFindReplaceOpen: (open: boolean) => void;
  setFindQuery: (query: string) => void;
  setReplaceQuery: (query: string) => void;
  setActiveMatchIndex: (idx: number) => void;
  recomputeFindMatches: () => void;
  replaceMatchAt: (matchIndex: number) => void;
  replaceAllMatches: () => void;

  // Actions: Export Modal
  setExportModalOpen: (open: boolean) => void;
  setExportProgress: (exporting: boolean, progress: number) => void;
  setExportedResult: (bytes: Uint8Array | null, url: string | null) => void;
}

const DEFAULT_TOOL_VALUES: ToolDefaults = {
  fontFamily: 'Helvetica',
  fontSize: 14,
  textColor: '#111827',
  bold: false,
  italic: false,
  whiteoutColor: '#ffffff',
  annotateSubTool: 'highlight' as AnnotateSubTool,
  highlightColor: '#fde047',
  penColor: '#ef4444',
  penWidth: 2.5,
  shapeSubTool: 'rectangle' as ShapeSubTool,
  strokeColor: '#2563eb',
  fillColor: 'transparent',
  strokeWidth: 2,
  opacity: 1,
  formFieldType: 'text' as FormFieldType,
};

function takeSnapshot(state: EditorStore): DocumentSnapshot {
  return {
    pages: state.pages.map((p) => ({ ...p })),
    elements: state.elements.map((el) => ({ ...el })),
    existingFormValues: { ...state.existingFormValues },
    replacedTextSpanIds: { ...state.replacedTextSpanIds },
  };
}

function computeMatches(
  query: string,
  pages: PageModel[],
  textSpansByPage: Record<string, TextItemSpan[]>,
  replacedTextSpanIds: Record<string, boolean>
): FindMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const matches: FindMatch[] = [];

  pages.forEach((page, idx) => {
    const spans = textSpansByPage[page.id] ?? [];
    for (const span of spans) {
      if (replacedTextSpanIds[span.id]) continue;
      if (span.str.toLowerCase().includes(q)) {
        matches.push({
          pageId: page.id,
          pageNumber: idx + 1,
          spanId: span.id,
          text: span.str,
          x: span.x,
          y: span.y,
          width: span.width,
          height: span.height,
          fontSize: span.fontSize,
        });
      }
    }
  });

  return matches;
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  hasDocument: false,
  fileName: 'document.pdf',
  originalPdfBytes: null,

  pages: [],
  elements: [],
  existingFormValues: {},
  replacedTextSpanIds: {},

  textSpansByPage: {},
  existingFormsByPage: {},

  past: [],
  future: [],

  activeTool: 'select',
  toolDefaults: DEFAULT_TOOL_VALUES,
  selectedElementId: null,
  pendingImageData: null,
  pendingSignature: null,

  zoom: 1.15,
  currentPageNumber: 1,
  sidebarOpen: false,
  scrollToPageRequest: null,

  savedSignatures: loadSavedSignatures(),

  signModalOpen: false,
  findReplaceOpen: false,
  exportModalOpen: false,
  exporting: false,
  exportProgress: 0,
  exportedPdfBytes: null,
  exportedPdfUrl: null,

  findQuery: '',
  replaceQuery: '',
  findMatches: [],
  activeMatchIndex: 0,

  loadPdfDocument: (fileName, pdfBytes, pages) => {
    const prevUrl = get().exportedPdfUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    set({
      hasDocument: true,
      fileName,
      originalPdfBytes: pdfBytes,
      pages,
      elements: [],
      existingFormValues: {},
      replacedTextSpanIds: {},
      textSpansByPage: {},
      existingFormsByPage: {},
      past: [],
      future: [],
      activeTool: 'select',
      selectedElementId: null,
      currentPageNumber: 1,
      zoom: 1.15,
      findQuery: '',
      replaceQuery: '',
      findMatches: [],
      activeMatchIndex: 0,
      exportedPdfBytes: null,
      exportedPdfUrl: null,
    });
  },

  startBlankDocument: () => {
    const prevUrl = get().exportedPdfUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const blankPage: PageModel = {
      id: createId('page'),
      sourcePageIndex: null,
      rotation: 0,
      sourceBaseRotation: 0,
      widthPts: 612, // US Letter 8.5 x 11 in
      heightPts: 792,
    };
    set({
      hasDocument: true,
      fileName: 'untitled-document.pdf',
      originalPdfBytes: null,
      pages: [blankPage],
      elements: [],
      existingFormValues: {},
      replacedTextSpanIds: {},
      textSpansByPage: {},
      existingFormsByPage: {},
      past: [],
      future: [],
      activeTool: 'text',
      selectedElementId: null,
      currentPageNumber: 1,
      zoom: 1.1,
      findQuery: '',
      replaceQuery: '',
      findMatches: [],
      activeMatchIndex: 0,
      exportedPdfBytes: null,
      exportedPdfUrl: null,
    });
  },

  closeDocument: () => {
    const prevUrl = get().exportedPdfUrl;
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    set({
      hasDocument: false,
      originalPdfBytes: null,
      pages: [],
      elements: [],
      existingFormValues: {},
      replacedTextSpanIds: {},
      textSpansByPage: {},
      existingFormsByPage: {},
      past: [],
      future: [],
      selectedElementId: null,
      exportedPdfBytes: null,
      exportedPdfUrl: null,
    });
  },

  setPageTextSpans: (pageId, spans) => {
    set((state) => {
      const textSpansByPage = { ...state.textSpansByPage, [pageId]: spans };
      const findMatches = state.findQuery
        ? computeMatches(
            state.findQuery,
            state.pages,
            textSpansByPage,
            state.replacedTextSpanIds
          )
        : state.findMatches;
      return { textSpansByPage, findMatches };
    });
  },

  setPageExistingForms: (pageId, fields) => {
    set((state) => {
      const existingFormsByPage = {
        ...state.existingFormsByPage,
        [pageId]: fields,
      };
      const existingFormValues = { ...state.existingFormValues };
      for (const f of fields) {
        const key = `${pageId}:${f.fieldName}`;
        if (!(key in existingFormValues)) {
          existingFormValues[key] = f.value;
        }
      }
      return { existingFormsByPage, existingFormValues };
    });
  },

  setExistingFormValue: (fieldKey, value) => {
    set((state) => {
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      return {
        past,
        future: [],
        existingFormValues: {
          ...state.existingFormValues,
          [fieldKey]: value,
        },
      };
    });
  },

  setActiveTool: (tool) => set({ activeTool: tool }),

  updateToolDefaults: (patch) =>
    set((state) => ({
      toolDefaults: { ...state.toolDefaults, ...patch },
    })),

  setSelectedElementId: (id) => set({ selectedElementId: id }),

  setPendingImageData: (data) => set({ pendingImageData: data }),

  setPendingSignature: (sig) => set({ pendingSignature: sig }),

  pushHistory: () => {
    set((state) => ({
      past: [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)],
      future: [],
    }));
  },

  addElement: (element, selectAfter = true) => {
    set((state) => ({
      past: [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)],
      future: [],
      elements: [...state.elements, element],
      selectedElementId: selectAfter ? element.id : state.selectedElementId,
    }));
  },

  updateElement: (id, patch, recordHistory = false) => {
    set((state) => {
      const past = recordHistory
        ? [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)]
        : state.past;
      const future = recordHistory ? [] : state.future;
      return {
        past,
        future,
        elements: state.elements.map((el) =>
          el.id === id ? ({ ...el, ...patch } as EditorElement) : el
        ),
      };
    });
  },

  deleteElement: (id) => {
    set((state) => {
      const target = state.elements.find((e) => e.id === id);
      if (!target) return state;
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      const replacedTextSpanIds = { ...state.replacedTextSpanIds };
      if (target.type === 'text' && target.sourceTextSpanId) {
        delete replacedTextSpanIds[target.sourceTextSpanId];
      }
      return {
        past,
        future: [],
        elements: state.elements.filter((e) => e.id !== id),
        replacedTextSpanIds,
        selectedElementId:
          state.selectedElementId === id ? null : state.selectedElementId,
      };
    });
  },

  duplicateElement: (id) => {
    set((state) => {
      const target = state.elements.find((e) => e.id === id);
      if (!target) return state;
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      const copy: EditorElement = {
        ...target,
        id: createId(target.type),
        x: target.x + 16,
        y: target.y + 16,
        ...(target.type === 'text'
          ? {
              isReplacement: false,
              maskRect: undefined,
              sourceTextSpanId: undefined,
            }
          : {}),
        ...(target.type === 'form'
          ? {
              fieldName: `${target.fieldName}_copy`,
            }
          : {}),
      } as EditorElement;
      return {
        past,
        future: [],
        elements: [...state.elements, copy],
        selectedElementId: copy.id,
      };
    });
  },

  markTextSpanReplaced: (spanId) => {
    set((state) => ({
      replacedTextSpanIds: {
        ...state.replacedTextSpanIds,
        [spanId]: true,
      },
    }));
  },

  insertBlankPage: (afterIndex) => {
    set((state) => {
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      const refPage = state.pages[Math.max(0, afterIndex)] ?? state.pages[0];
      const newPage: PageModel = {
        id: createId('page'),
        sourcePageIndex: null,
        rotation: 0,
        sourceBaseRotation: 0,
        widthPts: refPage ? refPage.widthPts : 612,
        heightPts: refPage ? refPage.heightPts : 792,
      };
      const nextPages = [...state.pages];
      nextPages.splice(afterIndex + 1, 0, newPage);
      return {
        past,
        future: [],
        pages: nextPages,
      };
    });
  },

  rotatePage: (pageId, deltaDeg) => {
    set((state) => {
      const page = state.pages.find((p) => p.id === pageId);
      if (!page) return state;
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      const oldW = page.widthPts;
      const oldH = page.heightPts;
      const nextRotation = (((page.rotation + deltaDeg) % 360 + 360) % 360) as
        | 0
        | 90
        | 180
        | 270;

      const nextPages = state.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              rotation: nextRotation,
              widthPts: oldH,
              heightPts: oldW,
            }
          : p
      );

      const nextElements = state.elements.map((el) =>
        el.pageId === pageId
          ? rotateElementWithPage(el, oldW, oldH, deltaDeg)
          : el
      );

      return {
        past,
        future: [],
        pages: nextPages,
        elements: nextElements,
      };
    });
  },

  movePage: (fromIndex, toIndex) => {
    set((state) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.pages.length ||
        toIndex >= state.pages.length
      ) {
        return state;
      }
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      const nextPages = [...state.pages];
      const [moved] = nextPages.splice(fromIndex, 1);
      nextPages.splice(toIndex, 0, moved);
      return {
        past,
        future: [],
        pages: nextPages,
      };
    });
  },

  deletePage: (pageId) => {
    set((state) => {
      if (state.pages.length <= 1) return state;
      const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
      const nextPages = state.pages.filter((p) => p.id !== pageId);
      const nextElements = state.elements.filter((el) => el.pageId !== pageId);
      const selectedStillExists = nextElements.some(
        (el) => el.id === state.selectedElementId
      );
      return {
        past,
        future: [],
        pages: nextPages,
        elements: nextElements,
        selectedElementId: selectedStillExists ? state.selectedElementId : null,
        currentPageNumber: Math.min(state.currentPageNumber, nextPages.length),
      };
    });
  },

  undo: () => {
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const currentSnapshot = takeSnapshot(state);
      return {
        past: nextPast,
        future: [currentSnapshot, ...state.future.slice(0, MAX_HISTORY - 1)],
        pages: previous.pages,
        elements: previous.elements,
        existingFormValues: previous.existingFormValues,
        replacedTextSpanIds: previous.replacedTextSpanIds,
        selectedElementId: null,
      };
    });
  },

  redo: () => {
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      const nextFuture = state.future.slice(1);
      const currentSnapshot = takeSnapshot(state);
      return {
        past: [...state.past.slice(-(MAX_HISTORY - 1)), currentSnapshot],
        future: nextFuture,
        pages: next.pages,
        elements: next.elements,
        existingFormValues: next.existingFormValues,
        replacedTextSpanIds: next.replacedTextSpanIds,
        selectedElementId: null,
      };
    });
  },

  setZoom: (zoom) =>
    set({ zoom: Math.min(3, Math.max(0.35, Number(zoom.toFixed(2)))) }),

  setCurrentPageNumber: (pageNumber) => set({ currentPageNumber: pageNumber }),

  setSidebarOpen: (open) => set({ sidebarOpen: open }),

  requestScrollToPage: (pageNumber) =>
    set({
      currentPageNumber: pageNumber,
      scrollToPageRequest: { pageNumber, nonce: Date.now() },
    }),

  setSignModalOpen: (open) => set({ signModalOpen: open }),

  saveSignature: (sig) => {
    const newSig: SavedSignature = {
      ...sig,
      id: createId('sig'),
      createdAt: Date.now(),
    };
    const next = [newSig, ...get().savedSignatures].slice(0, 12);
    persistSavedSignatures(next);
    set({ savedSignatures: next });
    return newSig;
  },

  deleteSavedSignature: (id) => {
    const next = get().savedSignatures.filter((s) => s.id !== id);
    persistSavedSignatures(next);
    set({ savedSignatures: next });
  },

  setFindReplaceOpen: (open) =>
    set((state) => ({
      findReplaceOpen: open,
      findMatches: open
        ? computeMatches(
            state.findQuery,
            state.pages,
            state.textSpansByPage,
            state.replacedTextSpanIds
          )
        : [],
    })),

  setFindQuery: (query) =>
    set((state) => {
      const findMatches = computeMatches(
        query,
        state.pages,
        state.textSpansByPage,
        state.replacedTextSpanIds
      );
      return {
        findQuery: query,
        findMatches,
        activeMatchIndex: 0,
      };
    }),

  setReplaceQuery: (query) => set({ replaceQuery: query }),

  setActiveMatchIndex: (idx) => set({ activeMatchIndex: idx }),

  recomputeFindMatches: () =>
    set((state) => ({
      findMatches: computeMatches(
        state.findQuery,
        state.pages,
        state.textSpansByPage,
        state.replacedTextSpanIds
      ),
    })),

  replaceMatchAt: (matchIndex) => {
    const state = get();
    const match = state.findMatches[matchIndex];
    if (!match || !state.findQuery.trim()) return;

    const regex = new RegExp(
      state.findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'gi'
    );
    const updatedStr = match.text.replace(regex, state.replaceQuery);

    const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
    const replacementEl: TextElement = {
      id: createId('text'),
      pageId: match.pageId,
      type: 'text',
      x: match.x,
      y: match.y,
      width: Math.max(match.width + 24, updatedStr.length * match.fontSize * 0.58),
      height: Math.max(match.height + 4, match.fontSize * 1.35),
      opacity: 1,
      text: updatedStr,
      fontFamily: 'Helvetica',
      fontSize: Math.max(8, Math.round(match.fontSize)),
      color: '#111827',
      bold: false,
      italic: false,
      isReplacement: true,
      sourceTextSpanId: match.spanId,
      maskRect: {
        x: match.x - 1,
        y: match.y - 1,
        width: match.width + 2,
        height: match.height + 3,
        backgroundColor: '#ffffff',
      },
    };

    const nextReplaced = {
      ...state.replacedTextSpanIds,
      [match.spanId]: true,
    };
    const nextMatches = computeMatches(
      state.findQuery,
      state.pages,
      state.textSpansByPage,
      nextReplaced
    );

    set({
      past,
      future: [],
      elements: [...state.elements, replacementEl],
      replacedTextSpanIds: nextReplaced,
      findMatches: nextMatches,
      activeMatchIndex: Math.min(matchIndex, Math.max(0, nextMatches.length - 1)),
    });
  },

  replaceAllMatches: () => {
    const state = get();
    if (state.findMatches.length === 0 || !state.findQuery.trim()) return;

    const regex = new RegExp(
      state.findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'gi'
    );
    const past = [...state.past.slice(-(MAX_HISTORY - 1)), takeSnapshot(state)];
    const newElements: EditorElement[] = [];
    const nextReplaced = { ...state.replacedTextSpanIds };

    for (const match of state.findMatches) {
      const updatedStr = match.text.replace(regex, state.replaceQuery);
      nextReplaced[match.spanId] = true;
      newElements.push({
        id: createId('text'),
        pageId: match.pageId,
        type: 'text',
        x: match.x,
        y: match.y,
        width: Math.max(match.width + 24, updatedStr.length * match.fontSize * 0.58),
        height: Math.max(match.height + 4, match.fontSize * 1.35),
        opacity: 1,
        text: updatedStr,
        fontFamily: 'Helvetica',
        fontSize: Math.max(8, Math.round(match.fontSize)),
        color: '#111827',
        bold: false,
        italic: false,
        isReplacement: true,
        sourceTextSpanId: match.spanId,
        maskRect: {
          x: match.x - 1,
          y: match.y - 1,
          width: match.width + 2,
          height: match.height + 3,
          backgroundColor: '#ffffff',
        },
      });
    }

    set({
      past,
      future: [],
      elements: [...state.elements, ...newElements],
      replacedTextSpanIds: nextReplaced,
      findMatches: [],
      activeMatchIndex: 0,
    });
  },

  setExportModalOpen: (open) => set({ exportModalOpen: open }),

  setExportProgress: (exporting, progress) =>
    set({ exporting, exportProgress: progress }),

  setExportedResult: (bytes, url) => {
    const prevUrl = get().exportedPdfUrl;
    if (prevUrl && prevUrl !== url) URL.revokeObjectURL(prevUrl);
    set({ exportedPdfBytes: bytes, exportedPdfUrl: url });
  },
}));
