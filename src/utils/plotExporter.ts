import type { GeneratedCropAsset, PlotSourceData, Point2D } from '../types/plot';
import {
  computeOutlineCropDescriptors,
  getCornerLetter,
  transformCornersToRotatedCanvas,
} from './plotGeometry';
import { buildZipBytes, dataUrlToUint8Array } from './zipBuilder';

export interface ExportOptions {
  rotationDeg: number;
  paddingPx: number;
  includeOutlineGuide: boolean;
}

/**
 * Loads an image element from a data URL or object URL.
 */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load plot image for export.'));
    img.src = src;
  });
}

function tracePolygonPath(ctx: CanvasRenderingContext2D, pts: Point2D[], offsetX = 0, offsetY = 0) {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x - offsetX, pts[0].y - offsetY);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x - offsetX, pts[i].y - offsetY);
  }
  ctx.closePath();
}

/**
 * Draws the rotated plot onto an offscreen canvas with crisp resampling
 * and optional subtle plot boundary guide lines.
 */
function renderRotatedPlotCanvas(
  img: HTMLImageElement,
  cornersPx: Point2D[],
  canvasW: number,
  canvasH: number,
  rotationDeg: number,
  includeOutlineGuide: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d')!;

  // Clean drafting mat background behind rotated sheet edges
  ctx.fillStyle = '#f2f4f6';
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();

  if (includeOutlineGuide && cornersPx.length >= 3) {
    ctx.save();
    tracePolygonPath(ctx, cornersPx);
    ctx.strokeStyle = 'rgba(29, 91, 138, 0.92)';
    ctx.lineWidth = Math.max(2.5, Math.min(canvasW, canvasH) * 0.0028);
    ctx.stroke();

    // Subtle corner markers A, B, C, ...
    const markerRadius = Math.max(9, Math.min(13, Math.min(canvasW, canvasH) * 0.009));
    cornersPx.forEach((pt, idx) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, markerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#b4622a';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(markerRadius * 1.1)}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getCornerLetter(idx), pt.x, pt.y + 0.5);
    });
    ctx.restore();
  }

  return canvas;
}

/**
 * Generates all downloadable PNG assets (Full vertical plot, tight outline crop,
 * transparent polygon cutout, N side boundary crops, and N corner crops).
 */
export async function generateAllPlotCrops(
  plot: PlotSourceData,
  options: ExportOptions
): Promise<GeneratedCropAsset[]> {
  const img = await loadImageElement(plot.dataUrl);
  const { canvasWidth, canvasHeight, cornersPx } = transformCornersToRotatedCanvas(
    plot.corners,
    plot.width,
    plot.height,
    options.rotationDeg
  );

  const rotatedCanvas = renderRotatedPlotCanvas(
    img,
    cornersPx,
    canvasWidth,
    canvasHeight,
    options.rotationDeg,
    options.includeOutlineGuide
  );

  const descriptors = computeOutlineCropDescriptors(
    cornersPx,
    canvasWidth,
    canvasHeight,
    options.paddingPx
  );

  const slug = plot.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  return descriptors.map((desc) => {
    const out = document.createElement('canvas');
    out.width = desc.rect.width;
    out.height = desc.rect.height;
    const octx = out.getContext('2d')!;

    if (desc.maskPolygon && cornersPx.length >= 3) {
      // Transparent exterior polygon cutout matching exact N-vertex parcel outline
      octx.save();
      tracePolygonPath(octx, cornersPx, desc.rect.x, desc.rect.y);
      octx.clip();
      octx.drawImage(
        rotatedCanvas,
        desc.rect.x,
        desc.rect.y,
        desc.rect.width,
        desc.rect.height,
        0,
        0,
        desc.rect.width,
        desc.rect.height
      );
      octx.restore();

      // Subtle hairline perimeter around the transparent cutout
      tracePolygonPath(octx, cornersPx, desc.rect.x, desc.rect.y);
      octx.strokeStyle = 'rgba(29, 91, 138, 0.85)';
      octx.lineWidth = 2;
      octx.stroke();
    } else {
      octx.drawImage(
        rotatedCanvas,
        desc.rect.x,
        desc.rect.y,
        desc.rect.width,
        desc.rect.height,
        0,
        0,
        desc.rect.width,
        desc.rect.height
      );
    }

    return {
      id: desc.id,
      label: desc.label,
      shortLabel: desc.shortLabel,
      category: desc.category,
      description: desc.description,
      dataUrl: out.toDataURL('image/png'),
      width: desc.rect.width,
      height: desc.rect.height,
      filename: `${slug}-${desc.id}.png`,
    };
  });
}

/**
 * Triggers a clean browser file download for a data URL.
 */
export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Packages all generated crop assets into a single uncompressed ZIP byte array.
 */
export function buildCropsZipBytes(assets: GeneratedCropAsset[]): Uint8Array {
  const entries = assets.map((asset) => ({
    name: asset.filename,
    data: dataUrlToUint8Array(asset.dataUrl),
  }));
  return buildZipBytes(entries);
}

/**
 * Packages all generated crop assets into a single uncompressed ZIP archive and triggers download.
 */
export function downloadAllCropsAsZip(assets: GeneratedCropAsset[], archiveName: string): void {
  const zipBytes = buildCropsZipBytes(assets);
  const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = archiveName.endsWith('.zip') ? archiveName : `${archiveName}.zip`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
