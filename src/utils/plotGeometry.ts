import type { CropDescriptor, PlotMetrics, Point2D, Rect2D } from '../types/plot';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const ALPHABET = 'ABCDEFGHIJKLMNOP';

export function getCornerLetter(index: number): string {
  return ALPHABET[index % ALPHABET.length] ?? String(index + 1);
}

/**
 * Normalizes an angle in degrees to the range (-180, 180].
 */
export function normalizeAngleDeg(deg: number): number {
  let a = (((deg + 180) % 360) + 360) % 360 - 180;
  if (a <= -180) a += 360;
  return Math.abs(a) < 1e-9 ? 0 : a;
}

/**
 * Rotates a 2D point around a center in canvas pixel space (+X right, +Y down).
 * Positive angleDeg rotates clockwise; negative angleDeg rotates counter-clockwise.
 */
export function rotatePoint(point: Point2D, center: Point2D, angleDeg: number): Point2D {
  const rad = angleDeg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

/**
 * Computes the bounding canvas dimensions needed to fit an image rotated by angleDeg
 * without clipping any corners.
 */
export function computeRotatedCanvasDimensions(
  width: number,
  height: number,
  angleDeg: number
): { width: number; height: number } {
  const rad = Math.abs(angleDeg) * DEG_TO_RAD;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: Math.max(1, Math.ceil(width * cos + height * sin)),
    height: Math.max(1, Math.ceil(width * sin + height * cos)),
  };
}

/**
 * Returns the N ordered side segments for a clockwise polygon [v0, v1, ..., v_{N-1}]:
 * - Side 1 (index 0): v0 -> v_{N-1} (Left / West vertical edge when aligned)
 * - Side 2 (index 1): v0 -> v1      (Top / North horizontal edge)
 * - Side 3 (index 2): v1 -> v2      (Right / East vertical edge)
 * - Side 4 (index 3): v2 -> v3      (Bottom / South horizontal edge)
 * - Side k (index k-1 for k >= 5): v_{k-2} -> v_{k-1} (Chamfer / additional boundary edges)
 */
export function getPlotSideSegments(
  corners: Point2D[]
): Array<{
  sideNumber: number;
  startIndex: number;
  endIndex: number;
  start: Point2D;
  end: Point2D;
  label: string;
}> {
  const n = corners.length;
  if (n < 3) return [];

  const segments: Array<{
    sideNumber: number;
    startIndex: number;
    endIndex: number;
    start: Point2D;
    end: Point2D;
    label: string;
  }> = [
    {
      sideNumber: 1,
      startIndex: 0,
      endIndex: n - 1,
      start: corners[0],
      end: corners[n - 1],
      label: 'Side 1',
    },
  ];

  for (let i = 0; i < n - 1; i++) {
    segments.push({
      sideNumber: i + 2,
      startIndex: i,
      endIndex: i + 1,
      start: corners[i],
      end: corners[i + 1],
      label: `Side ${i + 2}`,
    });
  }

  return segments;
}

/**
 * Computes the exact rotation angle in degrees (canvas convention: negative = CCW, positive = CW)
 * required to orient the selected reference side straight vertical (+Y axis downward).
 */
export function computeVerticalRotationDeg(
  cornersNorm: Point2D[],
  srcWidth: number,
  srcHeight: number,
  primarySideIndex = 0
): number {
  if (cornersNorm.length < 3) return 0;

  const pts = cornersNorm.map((p) => ({ x: p.x * srcWidth, y: p.y * srcHeight }));
  const segments = getPlotSideSegments(pts);
  const clampedIdx = Math.max(0, Math.min(segments.length - 1, primarySideIndex));
  const seg = segments[clampedIdx];

  // For Side 1 (v0 -> v_{N-1}), v0 is top-left and v_{N-1} is bottom-left so start->end already points downward (+Y).
  // For other sides, pick the direction along the segment that yields the smallest absolute rotation to vertical.
  const dx = seg.end.x - seg.start.x;
  const dy = seg.end.y - seg.start.y;
  const currentAngleDeg = Math.atan2(dy, dx) * RAD_TO_DEG;

  if (clampedIdx === 0) {
    const delta = normalizeAngleDeg(90 - currentAngleDeg);
    return Math.round(delta * 10) / 10;
  }

  // For other selected sides, snap to whichever vertical direction (+90 or -90) requires less rotation
  const deltaDown = normalizeAngleDeg(90 - currentAngleDeg);
  const deltaUp = normalizeAngleDeg(-90 - currentAngleDeg);
  const best = Math.abs(deltaDown) <= Math.abs(deltaUp) ? deltaDown : deltaUp;
  return Math.round(best * 10) / 10;
}

/**
 * Transforms normalized source image corners [0..1] into exact pixel coordinates
 * on the expanded rotated canvas.
 */
export function transformCornersToRotatedCanvas(
  cornersNorm: Point2D[],
  srcWidth: number,
  srcHeight: number,
  angleDeg: number
): {
  canvasWidth: number;
  canvasHeight: number;
  cornersPx: Point2D[];
} {
  const { width: canvasWidth, height: canvasHeight } = computeRotatedCanvasDimensions(
    srcWidth,
    srcHeight,
    angleDeg
  );
  const srcCenter = { x: srcWidth / 2, y: srcHeight / 2 };
  const dstCenter = { x: canvasWidth / 2, y: canvasHeight / 2 };
  const rad = angleDeg * DEG_TO_RAD;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const cornersPx = cornersNorm.map((p) => {
    const dx = p.x * srcWidth - srcCenter.x;
    const dy = p.y * srcHeight - srcCenter.y;
    return {
      x: dstCenter.x + dx * cos - dy * sin,
      y: dstCenter.y + dx * sin + dy * cos,
    };
  });

  return {
    canvasWidth,
    canvasHeight,
    cornersPx,
  };
}

/**
 * Clamps a crop rectangle cleanly inside canvas boundaries while guaranteeing
 * a minimum non-zero width and height.
 */
export function clampRectToCanvas(rect: Rect2D, canvasW: number, canvasH: number): Rect2D {
  const x1 = Math.max(0, Math.min(canvasW - 1, Math.floor(rect.x)));
  const y1 = Math.max(0, Math.min(canvasH - 1, Math.floor(rect.y)));
  const x2 = Math.max(x1 + 1, Math.min(canvasW, Math.ceil(rect.x + rect.width)));
  const y2 = Math.max(y1 + 1, Math.min(canvasH, Math.ceil(rect.y + rect.height)));
  return {
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
  };
}

/**
 * Computes bounding box of a polygon with optional padding.
 */
export function computePolygonBoundingBox(
  points: Point2D[],
  paddingPx: number,
  canvasW: number,
  canvasH: number
): Rect2D {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return clampRectToCanvas(
    {
      x: minX - paddingPx,
      y: minY - paddingPx,
      width: maxX - minX + paddingPx * 2,
      height: maxY - minY + paddingPx * 2,
    },
    canvasW,
    canvasH
  );
}

/**
 * Computes all downloadable crop descriptors for an N-vertex parcel:
 * - Vertically Rotated Plot (full rotated sheet/plan)
 * - Plot Outline Crop (tightly framed around the outline with margin)
 * - Plot Outline Cutout (exact polygon mask with transparent exterior)
 * - N Boundary Side crops (Side 1..N)
 * - N Corner Detail crops (Corner A..N)
 */
export function computeOutlineCropDescriptors(
  rotatedCornersPx: Point2D[],
  canvasW: number,
  canvasH: number,
  paddingPx = 18
): CropDescriptor[] {
  const tightRect = computePolygonBoundingBox(rotatedCornersPx, paddingPx, canvasW, canvasH);
  const segments = getPlotSideSegments(rotatedCornersPx);

  const plotDim = Math.max(tightRect.width, tightRect.height);
  const sideBandHalf = Math.max(52, Math.round(plotDim * 0.14));
  const cornerHalf = Math.max(68, Math.round(plotDim * 0.17));

  const makeSegmentRect = (p1: Point2D, p2: Point2D): Rect2D => {
    const minX = Math.min(p1.x, p2.x) - sideBandHalf;
    const minY = Math.min(p1.y, p2.y) - sideBandHalf;
    const maxX = Math.max(p1.x, p2.x) + sideBandHalf;
    const maxY = Math.max(p1.y, p2.y) + sideBandHalf;
    return clampRectToCanvas(
      { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
      canvasW,
      canvasH
    );
  };

  const makeCornerRect = (pt: Point2D): Rect2D =>
    clampRectToCanvas(
      {
        x: pt.x - cornerHalf,
        y: pt.y - cornerHalf,
        width: cornerHalf * 2,
        height: cornerHalf * 2,
      },
      canvasW,
      canvasH
    );

  const sideHints = ['West / Left', 'North / Top', 'East / Right', 'South / Bottom'];

  const sideDescriptors: CropDescriptor[] = segments.map((seg, idx) => {
    const startLetter = getCornerLetter(seg.startIndex);
    const endLetter = getCornerLetter(seg.endIndex);
    const hint = sideHints[idx] ?? 'Chamfer / Edge';
    return {
      id: `side-${seg.sideNumber}`,
      label: `Side ${seg.sideNumber} Boundary (${hint})`,
      shortLabel: `Side ${seg.sideNumber}`,
      category: 'side',
      description: `Boundary strip running from Corner ${startLetter} to Corner ${endLetter}.`,
      rect: makeSegmentRect(seg.start, seg.end),
    };
  });

  const cornerDescriptors: CropDescriptor[] = rotatedCornersPx.map((pt, idx) => {
    const letter = getCornerLetter(idx);
    return {
      id: `corner-${idx + 1}`,
      label: `Corner ${letter} Detail`,
      shortLabel: `Corner ${letter}`,
      category: 'corner',
      description: `Close-up junction at parcel Monument ${letter}.`,
      rect: makeCornerRect(pt),
    };
  });

  return [
    {
      id: 'vertical-full',
      label: 'Vertically Rotated Plot',
      shortLabel: 'Full Vertical',
      category: 'main',
      description: 'Complete site plan rotated cleanly so the primary boundary aligns vertically.',
      rect: { x: 0, y: 0, width: canvasW, height: canvasH },
    },
    {
      id: 'outline-tight',
      label: 'Plot Outline Crop',
      shortLabel: 'Outline Crop',
      category: 'main',
      description: 'Cropped tightly to the parcel outline boundary with clean framing.',
      rect: tightRect,
    },
    {
      id: 'outline-masked',
      label: 'Plot Outline Cutout (Transparent)',
      shortLabel: 'Outline Cutout',
      category: 'main',
      description: `Exact ${rotatedCornersPx.length}-corner polygon cutout along the plot outline with transparent exterior.`,
      rect: tightRect,
      maskPolygon: true,
    },
    ...sideDescriptors,
    ...cornerDescriptors,
  ];
}

/**
 * Computes physical dimensions, shoelace polygon area, and alignment metrics for an N-vertex plot.
 */
export function computePlotMetrics(
  cornersNorm: Point2D[],
  srcWidth: number,
  srcHeight: number,
  currentRotationDeg: number,
  metersPerPixel: number,
  primarySideIndex = 0
): PlotMetrics {
  const pts = cornersNorm.map((p) => ({ x: p.x * srcWidth, y: p.y * srcHeight }));
  const segments = getPlotSideSegments(pts);

  const sideLengthsPx = segments.map((s) =>
    Math.hypot(s.end.x - s.start.x, s.end.y - s.start.y)
  );
  const sideLengthsMeters = sideLengthsPx.map((len) => len * metersPerPixel);

  // Shoelace polygon area in px^2
  let shoelace = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    shoelace += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  const areaPx2 = Math.abs(shoelace) / 2;
  const areaSqMeters = areaPx2 * metersPerPixel * metersPerPixel;
  const perimeterMeters = sideLengthsMeters.reduce((sum, v) => sum + v, 0);

  const recommendedRotationDeg = computeVerticalRotationDeg(
    cornersNorm,
    srcWidth,
    srcHeight,
    primarySideIndex
  );
  const residualTiltDeg = normalizeAngleDeg(currentRotationDeg - recommendedRotationDeg);
  const isVerticallyAligned = Math.abs(residualTiltDeg) <= 0.25;

  return {
    sideLengthsPx,
    sideLengthsMeters,
    perimeterMeters,
    areaSqMeters,
    recommendedRotationDeg,
    residualTiltDeg,
    isVerticallyAligned,
  };
}
