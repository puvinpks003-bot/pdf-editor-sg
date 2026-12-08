export type EditorTool =
  | 'select'
  | 'text'
  | 'links'
  | 'forms'
  | 'images'
  | 'sign'
  | 'whiteout'
  | 'annotate'
  | 'shapes';

export type AnnotateSubTool =
  | 'highlight'
  | 'strikethrough'
  | 'underline'
  | 'pen'
  | 'sticky';

export type ShapeSubTool = 'rectangle' | 'ellipse' | 'line' | 'arrow';

export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'checkbox'
  | 'radio'
  | 'dropdown';

export type FontFamilyOption =
  | 'Helvetica'
  | 'Times'
  | 'Courier'
  | 'Roboto'
  | 'Merriweather'
  | 'JetBrains Mono';

export type SignatureFontOption =
  | 'Great Vibes'
  | 'Dancing Script'
  | 'Allura'
  | 'Pacifico'
  | 'Alex Brush';

export interface Point {
  x: number;
  y: number;
}

export interface TextItemSpan {
  id: string;
  str: string;
  /** Top-left visual coordinates in PDF points (72 DPI) */
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  isBold?: boolean;
  isItalic?: boolean;
}

export interface ExistingFormField {
  id: string;
  fieldName: string;
  fieldType: FormFieldType;
  /** Top-left visual coordinates in PDF points (72 DPI) */
  x: number;
  y: number;
  width: number;
  height: number;
  value: string | boolean;
  options?: string[];
  radioGroup?: string;
  exportValue?: string;
}

export interface PageModel {
  id: string;
  /** 0-based index in the original uploaded PDF, or null for newly inserted blank pages */
  sourcePageIndex: number | null;
  /** Total clockwise visual rotation in degrees (0, 90, 180, 270) */
  rotation: 0 | 90 | 180 | 270;
  /** Original PDF intrinsic rotation from file metadata */
  sourceBaseRotation: 0 | 90 | 180 | 270;
  /** Visual page width in PDF points (72 DPI) at current rotation */
  widthPts: number;
  /** Visual page height in PDF points (72 DPI) at current rotation */
  heightPts: number;
}

export interface BaseElement {
  id: string;
  pageId: string;
  type:
    | 'text'
    | 'whiteout'
    | 'image'
    | 'signature'
    | 'annotate'
    | 'shape'
    | 'link'
    | 'form';
  /** Top-left visual coordinates in PDF points (72 DPI) */
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  rotation?: number;
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  fontFamily: FontFamilyOption;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  /** If replacing an existing PDF text span, store the mask rectangle in PDF points */
  isReplacement?: boolean;
  maskRect?: {
    x: number;
    y: number;
    width: number;
    height: number;
    backgroundColor: string;
  };
  sourceTextSpanId?: string;
}

export interface WhiteoutElement extends BaseElement {
  type: 'whiteout';
  backgroundColor: string;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  src: string; // data URL (PNG/JPG/converted SVG)
  mimeType: 'image/png' | 'image/jpeg';
  aspectRatio: number;
}

export interface SignatureElement extends BaseElement {
  type: 'signature';
  src: string; // PNG data URL
  aspectRatio: number;
  label?: string;
}

export interface AnnotateElement extends BaseElement {
  type: 'annotate';
  subType: AnnotateSubTool;
  color: string;
  strokeWidth: number;
  /** Normalized to page points (72 DPI) for pen paths */
  points?: Point[];
  /** Comment text for sticky note */
  noteText?: string;
  author?: string;
  createdAt?: string;
  isOpen?: boolean;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shapeType: ShapeSubTool;
  strokeColor: string;
  fillColor: string; // 'transparent' or hex
  strokeWidth: number;
  /** For line/arrow: endpoints in PDF points */
  startPoint?: Point;
  endPoint?: Point;
}

export interface LinkElement extends BaseElement {
  type: 'link';
  linkType: 'url' | 'page';
  url: string;
  targetPage: number; // 1-based page number
}

export interface FormElement extends BaseElement {
  type: 'form';
  fieldType: FormFieldType;
  fieldName: string;
  defaultValue: string | boolean;
  options: string[]; // for dropdown
  radioGroup: string;
  fontSize: number;
  borderColor: string;
  backgroundColor: string;
}

export type EditorElement =
  | TextElement
  | WhiteoutElement
  | ImageElement
  | SignatureElement
  | AnnotateElement
  | ShapeElement
  | LinkElement
  | FormElement;

export interface SavedSignature {
  id: string;
  name: string;
  src: string; // PNG data URL
  width: number;
  height: number;
  createdAt: number;
}

export interface FindMatch {
  pageId: string;
  pageNumber: number; // 1-based visual page index
  spanId: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface ToolDefaults {
  fontFamily: FontFamilyOption;
  fontSize: number;
  textColor: string;
  bold: boolean;
  italic: boolean;
  whiteoutColor: string;
  annotateSubTool: AnnotateSubTool;
  highlightColor: string;
  penColor: string;
  penWidth: number;
  shapeSubTool: ShapeSubTool;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  opacity: number;
  formFieldType: FormFieldType;
}
