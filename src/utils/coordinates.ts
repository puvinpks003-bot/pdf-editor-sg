import { EditorElement, Point } from '../types/editor';

export interface PdfLibPoint {
  x: number;
  y: number;
}

export interface PdfLibRect {
  x: number;
  y: number;
  width: number;
  height: number;
  rotateDegrees: number;
}

/**
 * Convert DOM / viewport pixel coordinates (relative to page container top-left)
 * into PDF points (72 DPI, top-left visual origin).
 */
export function domToVisualPts(
  domX: number,
  domY: number,
  zoom: number
): Point {
  return {
    x: domX / zoom,
    y: domY / zoom,
  };
}

/**
 * Convert visual PDF points (72 DPI, top-left origin) into DOM pixels at current zoom.
 */
export function visualPtsToDom(
  ptsX: number,
  ptsY: number,
  zoom: number
): Point {
  return {
    x: ptsX * zoom,
    y: ptsY * zoom,
  };
}

/**
 * Convert a visual point (top-left origin, 72 DPI, at total clockwise rotation R)
 * into pdf-lib unrotated page coordinates (bottom-left origin, 72 DPI),
 * accounting for CropBox offset if any.
 */
export function visualPointToPdfLib(
  vx: number,
  vy: number,
  unrotatedW: number,
  unrotatedH: number,
  totalRotation: 0 | 90 | 180 | 270,
  cropOffsetX = 0,
  cropOffsetY = 0
): PdfLibPoint {
  let px = 0;
  let py = 0;

  switch (totalRotation) {
    case 0:
      px = vx;
      py = unrotatedH - vy;
      break;
    case 90:
      px = vy;
      py = vx;
      break;
    case 180:
      px = unrotatedW - vx;
      py = vy;
      break;
    case 270:
      px = unrotatedW - vy;
      py = unrotatedH - vx;
      break;
  }

  return {
    x: px + cropOffsetX,
    y: py + cropOffsetY,
  };
}

/**
 * Convert a visual rectangle (top-left origin, 72 DPI) into pdf-lib's unrotated
 * coordinate space with proper origin and CCW rotation angle so that when the
 * PDF viewer applies the page's /Rotate (clockwise), the element renders upright
 * in the exact visual box.
 */
export function visualRectToPdfLib(
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  unrotatedW: number,
  unrotatedH: number,
  totalRotation: 0 | 90 | 180 | 270,
  cropOffsetX = 0,
  cropOffsetY = 0
): PdfLibRect {
  switch (totalRotation) {
    case 0: {
      // Bottom-left of visual box is (vx, vy + vh)
      const pt = visualPointToPdfLib(
        vx,
        vy + vh,
        unrotatedW,
        unrotatedH,
        0,
        cropOffsetX,
        cropOffsetY
      );
      return { x: pt.x, y: pt.y, width: vw, height: vh, rotateDegrees: 0 };
    }
    case 90: {
      // Bottom-left of visual box is (vx, vy + vh) -> in unrotated space,
      // visual width axis goes +y (CCW 90), visual height axis goes -x.
      const pt = visualPointToPdfLib(
        vx,
        vy + vh,
        unrotatedW,
        unrotatedH,
        90,
        cropOffsetX,
        cropOffsetY
      );
      return { x: pt.x, y: pt.y, width: vw, height: vh, rotateDegrees: 90 };
    }
    case 180: {
      const pt = visualPointToPdfLib(
        vx,
        vy + vh,
        unrotatedW,
        unrotatedH,
        180,
        cropOffsetX,
        cropOffsetY
      );
      return { x: pt.x, y: pt.y, width: vw, height: vh, rotateDegrees: 180 };
    }
    case 270: {
      const pt = visualPointToPdfLib(
        vx,
        vy + vh,
        unrotatedW,
        unrotatedH,
        270,
        cropOffsetX,
        cropOffsetY
      );
      return { x: pt.x, y: pt.y, width: vw, height: vh, rotateDegrees: 270 };
    }
  }
}

/**
 * Convert a visual rectangle to an axis-aligned unrotated PDF bounding box [x1, y1, x2, y2]
 * (used for PDF Link annotations and AcroForm widget rectangles, which PDF viewers
 * position in unrotated page space).
 */
export function visualRectToAxisAlignedPdfBox(
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  unrotatedW: number,
  unrotatedH: number,
  totalRotation: 0 | 90 | 180 | 270,
  cropOffsetX = 0,
  cropOffsetY = 0
): { x: number; y: number; width: number; height: number } {
  const p1 = visualPointToPdfLib(
    vx,
    vy,
    unrotatedW,
    unrotatedH,
    totalRotation,
    cropOffsetX,
    cropOffsetY
  );
  const p2 = visualPointToPdfLib(
    vx + vw,
    vy + vh,
    unrotatedW,
    unrotatedH,
    totalRotation,
    cropOffsetX,
    cropOffsetY
  );
  const minX = Math.min(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxX = Math.max(p1.x, p2.x);
  const maxY = Math.max(p1.y, p2.y);
  return {
    x: minX,
    y: minY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/**
 * Rotate a single point by delta clockwise degrees (90 or -90 / 270) inside a box of size (oldW, oldH).
 */
export function rotateVisualPoint(
  pt: Point,
  oldW: number,
  oldH: number,
  deltaDeg: 90 | -90
): Point {
  if (deltaDeg === 90) {
    // 90° clockwise: (x, y) -> (oldH - y, x)
    return { x: oldH - pt.y, y: pt.x };
  }
  // 90° counter-clockwise: (x, y) -> (y, oldW - x)
  return { x: pt.y, y: oldW - pt.x };
}

/**
 * Rotate an EditorElement's visual coordinates when its page is rotated by +90 or -90 degrees
 * so annotations stay pinned to the exact PDF content.
 */
export function rotateElementWithPage(
  el: EditorElement,
  oldW: number,
  oldH: number,
  deltaDeg: 90 | -90
): EditorElement {
  const corners = [
    rotateVisualPoint({ x: el.x, y: el.y }, oldW, oldH, deltaDeg),
    rotateVisualPoint({ x: el.x + el.width, y: el.y }, oldW, oldH, deltaDeg),
    rotateVisualPoint({ x: el.x, y: el.y + el.height }, oldW, oldH, deltaDeg),
    rotateVisualPoint(
      { x: el.x + el.width, y: el.y + el.height },
      oldW,
      oldH,
      deltaDeg
    ),
  ];

  const minX = Math.min(...corners.map((c) => c.x));
  const minY = Math.min(...corners.map((c) => c.y));
  const maxX = Math.max(...corners.map((c) => c.x));
  const maxY = Math.max(...corners.map((c) => c.y));

  const commonPatch = {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    rotation: (((el.rotation ?? 0) + deltaDeg + 360) % 360),
  };

  if (el.type === 'annotate' && el.points) {
    return {
      ...el,
      ...commonPatch,
      points: el.points.map((p) => rotateVisualPoint(p, oldW, oldH, deltaDeg)),
    };
  }

  if (el.type === 'shape' && el.startPoint && el.endPoint) {
    return {
      ...el,
      ...commonPatch,
      startPoint: rotateVisualPoint(el.startPoint, oldW, oldH, deltaDeg),
      endPoint: rotateVisualPoint(el.endPoint, oldW, oldH, deltaDeg),
    };
  }

  if (el.type === 'text' && el.maskRect) {
    const mc1 = rotateVisualPoint(
      { x: el.maskRect.x, y: el.maskRect.y },
      oldW,
      oldH,
      deltaDeg
    );
    const mc2 = rotateVisualPoint(
      {
        x: el.maskRect.x + el.maskRect.width,
        y: el.maskRect.y + el.maskRect.height,
      },
      oldW,
      oldH,
      deltaDeg
    );
    return {
      ...el,
      ...commonPatch,
      maskRect: {
        ...el.maskRect,
        x: Math.min(mc1.x, mc2.x),
        y: Math.min(mc1.y, mc2.y),
        width: Math.abs(mc2.x - mc1.x),
        height: Math.abs(mc2.y - mc1.y),
      },
    };
  }

  return { ...el, ...commonPatch } as EditorElement;
}
