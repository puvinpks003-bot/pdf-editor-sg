import { rgb } from 'pdf-lib';

/**
 * Parse a hex color string (#rgb or #rrggbb) into normalized [0..1] RGB components for pdf-lib.
 */
export function hexToRgbComponents(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return { r, g, b };
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return { r, g, b };
    }
  }
  return { r: 0, g: 0, b: 0 };
}

export function hexToPdfRgb(hex: string) {
  const { r, g, b } = hexToRgbComponents(hex);
  return rgb(r, g, b);
}

/**
 * Sample the dominant background pixel color around a bounding box on a rendered PDF canvas.
 * Useful for matching background color when masking existing PDF text in place.
 */
export function sampleCanvasBackgroundColor(
  canvas: HTMLCanvasElement,
  domX: number,
  domY: number,
  domW: number,
  domH: number
): string {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return '#ffffff';
    const dprX = canvas.width / Math.max(1, canvas.clientWidth || canvas.width);
    const dprY = canvas.height / Math.max(1, canvas.clientHeight || canvas.height);

    // Sample pixels just outside the text box border (top-left, top-right, bottom-left, bottom-right)
    const sampleCoords = [
      { x: Math.max(0, Math.floor((domX - 2) * dprX)), y: Math.max(0, Math.floor((domY - 2) * dprY)) },
      { x: Math.min(canvas.width - 1, Math.floor((domX + domW + 2) * dprX)), y: Math.max(0, Math.floor((domY - 2) * dprY)) },
      { x: Math.max(0, Math.floor((domX - 2) * dprX)), y: Math.min(canvas.height - 1, Math.floor((domY + domH + 2) * dprY)) },
      { x: Math.min(canvas.width - 1, Math.floor((domX + domW + 2) * dprX)), y: Math.min(canvas.height - 1, Math.floor((domY + domH + 2) * dprY)) },
    ];

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;

    for (const pt of sampleCoords) {
      const pixel = ctx.getImageData(pt.x, pt.y, 1, 1).data;
      if (pixel[3] > 200) {
        rSum += pixel[0];
        gSum += pixel[1];
        bSum += pixel[2];
        count++;
      }
    }

    if (count === 0) return '#ffffff';
    const r = Math.round(rSum / count);
    const g = Math.round(gSum / count);
    const b = Math.round(bSum / count);
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return '#ffffff';
  }
}
