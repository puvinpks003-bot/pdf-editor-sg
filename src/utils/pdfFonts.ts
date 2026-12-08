import { PDFDocument, PDFFont, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { FontFamilyOption } from '../types/editor';

export function getCssFontFamily(font: FontFamilyOption): string {
  switch (font) {
    case 'Helvetica':
      return 'Helvetica, Arial, sans-serif';
    case 'Times':
      return '"Times New Roman", Times, Georgia, serif';
    case 'Courier':
      return '"Courier New", Courier, monospace';
    case 'Roboto':
      return '"Roboto", Arial, sans-serif';
    case 'Merriweather':
      return '"Merriweather", Georgia, serif';
    case 'JetBrains Mono':
      return '"JetBrains Mono", monospace';
  }
}

export function mapPdfFontNameToOption(rawName: string): {
  fontFamily: FontFamilyOption;
  bold: boolean;
  italic: boolean;
} {
  const lower = rawName.toLowerCase();
  const bold = lower.includes('bold') || lower.includes('black') || lower.includes('heavy');
  const italic = lower.includes('italic') || lower.includes('oblique');

  if (lower.includes('courier') || lower.includes('mono') || lower.includes('consola')) {
    return { fontFamily: 'Courier', bold, italic };
  }
  if (lower.includes('times') || lower.includes('serif') || lower.includes('georgia') || lower.includes('garamond')) {
    return { fontFamily: 'Times', bold, italic };
  }
  if (lower.includes('roboto')) {
    return { fontFamily: 'Roboto', bold, italic };
  }
  return { fontFamily: 'Helvetica', bold, italic };
}

function getStandardFontEnum(
  font: FontFamilyOption,
  bold: boolean,
  italic: boolean
): StandardFonts {
  if (font === 'Times' || font === 'Merriweather') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (font === 'Courier' || font === 'JetBrains Mono') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  // Helvetica / Roboto fallback
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

const GOOGLE_FONT_TTF_URLS: Partial<Record<string, string>> = {
  'Roboto:400:normal':
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/roboto/Roboto%5Bwdth%2Cwght%5D.ttf',
  'Merriweather:400:normal':
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/merriweather/Merriweather-Regular.ttf',
  'Merriweather:700:normal':
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/merriweather/Merriweather-Bold.ttf',
  'JetBrains Mono:400:normal':
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf',
};

const fetchedFontCache = new Map<string, Uint8Array>();

async function tryFetchCustomFontBytes(
  font: FontFamilyOption,
  bold: boolean,
  italic: boolean
): Promise<Uint8Array | null> {
  if (font === 'Helvetica' || font === 'Times' || font === 'Courier') {
    return null;
  }
  const weight = bold ? '700' : '400';
  const style = italic ? 'italic' : 'normal';
  const key = `${font}:${weight}:${style}`;
  const fallbackKey = `${font}:400:normal`;
  const url = GOOGLE_FONT_TTF_URLS[key] ?? GOOGLE_FONT_TTF_URLS[fallbackKey];
  if (!url) return null;

  if (fetchedFontCache.has(url)) {
    return fetchedFontCache.get(url)!;
  }

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    fetchedFontCache.set(url, buf);
    return buf;
  } catch {
    return null;
  }
}

export class PdfFontRegistry {
  private doc: PDFDocument;
  private cache = new Map<string, PDFFont>();
  private fontkitRegistered = false;

  constructor(doc: PDFDocument) {
    this.doc = doc;
  }

  async getFont(
    font: FontFamilyOption,
    bold: boolean,
    italic: boolean
  ): Promise<PDFFont> {
    const cacheKey = `${font}:${bold}:${italic}`;
    const existing = this.cache.get(cacheKey);
    if (existing) return existing;

    const customBytes = await tryFetchCustomFontBytes(font, bold, italic);
    if (customBytes) {
      try {
        if (!this.fontkitRegistered) {
          this.doc.registerFontkit(fontkit);
          this.fontkitRegistered = true;
        }
        const embedded = await this.doc.embedFont(customBytes, { subset: true });
        this.cache.set(cacheKey, embedded);
        return embedded;
      } catch {
        // Fall through to StandardFonts if custom font fails to embed
      }
    }

    const stdEnum = getStandardFontEnum(font, bold, italic);
    const stdFont = await this.doc.embedFont(stdEnum);
    this.cache.set(cacheKey, stdFont);
    return stdFont;
  }
}
