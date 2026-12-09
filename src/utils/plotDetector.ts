import type { Point2D, Rect2D } from '../types/plot';

export interface DetectedPlotResult {
  /** Clockwise normalized [0..1] polygon vertices starting from Top-Left (Corner A). */
  cornersNorm: Point2D[];
  /** Pixel bounding box of the detected parcel inside the analyzed image. */
  boundingBoxPx: Rect2D;
  /** Confidence score [0..1] based on pixel cluster density. */
  confidence: number;
  /** Detected highlight fill pixel count in downsampled grid. */
  componentPixels: number;
}

/**
 * Checks whether an RGB pixel matches a bright yellow/gold cadastral parcel highlight
 * (such as Dubai Trakhees / DM affection & site plan yellow parcel fills).
 */
function isYellowHighlightPixel(r: number, g: number, b: number): boolean {
  return r >= 200 && g >= 190 && b <= 125 && r - b >= 95 && g - b >= 85;
}

/**
 * Fallback chromatic highlight matcher for non-yellow highlighted parcels
 * (e.g. vivid green, cyan, or coral-tinted parcel fills on architectural plans).
 */
function isChromaticParcelFill(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (max < 110 || chroma < 48) return false;
  // Avoid pure red thin lines by requiring moderate luminance
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma >= 120;
}

/**
 * Andrew's monotone chain convex hull in 2D canvas space (+X right, +Y down).
 * Returns vertices in clockwise visual order on canvas (where +Y points down).
 */
export function computeConvexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points.slice();

  const sorted = points
    .slice()
    .sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));

  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  upper.pop();
  lower.pop();
  const hull = lower.concat(upper);

  // In canvas coords (+Y down), signed shoelace area > 0 means clockwise visual winding
  let area2 = 0;
  for (let i = 0; i < hull.length; i++) {
    const j = (i + 1) % hull.length;
    area2 += hull[i].x * hull[j].y - hull[j].x * hull[i].y;
  }
  if (area2 < 0) hull.reverse();
  return hull;
}

function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Simplifies a closed convex polygon by iteratively removing the vertex
 * whose removal causes the smallest perpendicular deviation, until every remaining
 * vertex has deviation >= tolerance or vertex count reaches minVertices.
 */
export function simplifyClosedPolygon(
  poly: Point2D[],
  tolerancePx: number,
  maxVertices = 8
): Point2D[] {
  const pts = poly.slice();

  while (pts.length > 3) {
    let minErr = Infinity;
    let minIdx = -1;

    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const curr = pts[i];
      const next = pts[(i + 1) % pts.length];
      const err = pointToSegmentDist(curr, prev, next);
      if (err < minErr) {
        minErr = err;
        minIdx = i;
      }
    }

    if (minErr <= tolerancePx || pts.length > maxVertices) {
      pts.splice(minIdx, 1);
    } else {
      break;
    }
  }

  return pts;
}

/**
 * Orders a clockwise polygon so index 0 is the true Top-Left corner (Corner A)
 * in the parcel's natural principal-axis upright frame.
 */
export function orderPolygonFromTopLeft(poly: Point2D[]): Point2D[] {
  if (poly.length < 3) return poly;

  // Ensure visual clockwise winding in canvas coordinates (+Y down -> signed area > 0)
  const pts = poly.slice();
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area2 += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  if (area2 < 0) pts.reverse();

  // Find longest edge to determine dominant orientation angle modulo 90 degrees
  let longestLen = -1;
  let dominantAngle = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > longestLen) {
      longestLen = len;
      dominantAngle = Math.atan2(b.y - a.y, b.x - a.x);
    }
  }

  // Fold angle into (-pi/4, pi/4] so we rotate the plot to its nearest upright orientation
  const halfPi = Math.PI / 2;
  let uprightAngle = dominantAngle;
  while (uprightAngle > Math.PI / 4) uprightAngle -= halfPi;
  while (uprightAngle <= -Math.PI / 4) uprightAngle += halfPi;

  const cos = Math.cos(-uprightAngle);
  const sin = Math.sin(-uprightAngle);

  const rotated = pts.map((p) => ({
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
  }));

  let minX = Infinity;
  let minY = Infinity;
  for (const r of rotated) {
    if (r.x < minX) minX = r.x;
    if (r.y < minY) minY = r.y;
  }

  // Top-left corner is closest to (minX, minY) in the upright frame
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < rotated.length; i++) {
    const d = Math.hypot(rotated[i].x - minX, rotated[i].y - minY);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }

  return [...pts.slice(bestIdx), ...pts.slice(0, bestIdx)];
}

/**
 * Pure RGBA pixel analyzer that detects the primary highlighted land plot polygon
 * (e.g., yellow-filled Trakhees / municipal site plan parcel) while automatically
 * ignoring smaller key-plan thumbnails via largest connected-component selection.
 */
export function detectHighlightedPolygonFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): DetectedPlotResult | null {
  if (width < 8 || height < 8) return null;

  // Downsample to <= 440px max dimension for fast, deterministic connected-component analysis
  const maxGridDim = 440;
  const scale = Math.min(1, maxGridDim / Math.max(width, height));
  const gw = Math.max(8, Math.round(width * scale));
  const gh = Math.max(8, Math.round(height * scale));

  const runDetection = (
    matcher: (r: number, g: number, b: number) => boolean
  ): {
    pixels: Array<{ x: number; y: number }>;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null => {
    const mask = new Uint8Array(gw * gh);
    let totalMatched = 0;

    for (let gy = 0; gy < gh; gy++) {
      const sy = Math.min(height - 1, Math.floor((gy + 0.5) / scale));
      for (let gx = 0; gx < gw; gx++) {
        const sx = Math.min(width - 1, Math.floor((gx + 0.5) / scale));
        const off = (sy * width + sx) * 4;
        if (rgba[off + 3] >= 128 && matcher(rgba[off], rgba[off + 1], rgba[off + 2])) {
          mask[gy * gw + gx] = 1;
          totalMatched++;
        }
      }
    }

    if (totalMatched < 40) return null;

    // 1-pass morphological dilation (radius 1) bridges thin text/crosshair lines printed over the yellow fill
    const closed = new Uint8Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        if (mask[y * gw + x]) {
          for (let dy = -1; dy <= 1; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= gh) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              if (nx >= 0 && nx < gw) closed[ny * gw + nx] = 1;
            }
          }
        }
      }
    }

    // BFS connected components to find the largest highlighted parcel (ignores small Key Plan thumbnail)
    const visited = new Uint8Array(gw * gh);
    const queue = new Int32Array(gw * gh);
    let bestCount = 0;
    let bestPixels: Array<{ x: number; y: number }> = [];
    let bestBounds = { minX: gw, minY: gh, maxX: 0, maxY: 0 };

    for (let start = 0; start < gw * gh; start++) {
      if (!closed[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      const compMaskPixels: Array<{ x: number; y: number }> = [];
      let minX = gw;
      let minY = gh;
      let maxX = 0;
      let maxY = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % gw;
        const cy = (idx - cx) / gw;

        if (mask[idx]) {
          compMaskPixels.push({ x: cx, y: cy });
          if (cx < minX) minX = cx;
          if (cy < minY) minY = cy;
          if (cx > maxX) maxX = cx;
          if (cy > maxY) maxY = cy;
        }

        // 4-neighbors
        if (cx > 0) {
          const n = idx - 1;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx + 1 < gw) {
          const n = idx + 1;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = idx - gw;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy + 1 < gh) {
          const n = idx + gw;
          if (closed[n] && !visited[n]) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (compMaskPixels.length > bestCount) {
        bestCount = compMaskPixels.length;
        bestPixels = compMaskPixels;
        bestBounds = { minX, minY, maxX, maxY };
      }
    }

    if (bestCount < 45) return null;
    return { pixels: bestPixels, ...bestBounds };
  };

  // Prioritize yellow parcel highlights (standard in Dubai Trakhees / DM site plans), fallback to chromatic fill
  const detected =
    runDetection(isYellowHighlightPixel) ?? runDetection(isChromaticParcelFill);
  if (!detected) return null;

  // Map grid coordinates back to original image pixel coordinates
  const worldPoints: Point2D[] = detected.pixels.map((p) => ({
    x: (p.x + 0.5) / scale,
    y: (p.y + 0.5) / scale,
  }));

  const hull = computeConvexHull(worldPoints);
  if (hull.length < 3) return null;

  const bboxW = (detected.maxX - detected.minX + 1) / scale;
  const bboxH = (detected.maxY - detected.minY + 1) / scale;
  const diag = Math.hypot(bboxW, bboxH);

  // Adaptive simplification tolerance (~1.4% of parcel diagonal cleanly preserves chamfers like 11.18m on a 58m diagonal!)
  const tolerancePx = Math.max(3.5, diag * 0.015);
  const simplified = simplifyClosedPolygon(hull, tolerancePx, 7);
  const ordered = orderPolygonFromTopLeft(simplified);

  const cornersNorm = ordered.map((p) => ({
    x: Math.max(0.005, Math.min(0.995, p.x / width)),
    y: Math.max(0.005, Math.min(0.995, p.y / height)),
  }));

  const boundingBoxPx: Rect2D = {
    x: Math.max(0, Math.floor(detected.minX / scale)),
    y: Math.max(0, Math.floor(detected.minY / scale)),
    width: Math.min(width, Math.ceil(bboxW)),
    height: Math.min(height, Math.ceil(bboxH)),
  };

  const bboxAreaGrid = Math.max(
    1,
    (detected.maxX - detected.minX + 1) * (detected.maxY - detected.minY + 1)
  );
  const confidence = Math.min(1, detected.pixels.length / (bboxAreaGrid * 0.6));

  return {
    cornersNorm,
    boundingBoxPx,
    confidence,
    componentPixels: detected.pixels.length,
  };
}

/**
 * Computes a clean framing crop rectangle around a detected parcel inside a larger
 * multi-panel PDF sheet (e.g., isolating the Site Plan drawing area with generous context
 * for dimension callouts, roads, and north arrow).
 */
export function computeSitePlanFocusRegion(
  parcelBox: Rect2D,
  sheetWidth: number,
  sheetHeight: number
): Rect2D {
  const padX = Math.max(parcelBox.width * 0.42, 70);
  const padY = Math.max(parcelBox.height * 0.36, 70);

  // Constrain to the right-half Site Plan panel if the parcel clearly lives on the right side of a 2-column sheet
  const isRightHalfPanel = parcelBox.x > sheetWidth * 0.5;
  const minAllowedX = isRightHalfPanel ? Math.floor(sheetWidth * 0.515) : 0;
  const maxAllowedX = isRightHalfPanel ? Math.floor(sheetWidth * 0.968) : sheetWidth;
  const minAllowedY = isRightHalfPanel ? Math.floor(sheetHeight * 0.095) : 0;
  const maxAllowedY = isRightHalfPanel ? Math.floor(sheetHeight * 0.695) : sheetHeight;

  const x1 = Math.max(minAllowedX, Math.floor(parcelBox.x - padX));
  const y1 = Math.max(minAllowedY, Math.floor(parcelBox.y - padY));
  const x2 = Math.min(maxAllowedX, Math.ceil(parcelBox.x + parcelBox.width + padX));
  const y2 = Math.min(maxAllowedY, Math.ceil(parcelBox.y + parcelBox.height + padY));

  return {
    x: x1,
    y: y1,
    width: Math.max(32, x2 - x1),
    height: Math.max(32, y2 - y1),
  };
}

/**
 * Convenience helper to run polygon auto-detection on an HTMLImageElement or HTMLCanvasElement.
 */
export function detectPolygonFromImageElement(
  source: HTMLImageElement | HTMLCanvasElement
): DetectedPlotResult | null {
  const width =
    source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const height =
    source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;
  if (!width || !height) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  return detectHighlightedPolygonFromRgba(imgData.data, width, height);
}
