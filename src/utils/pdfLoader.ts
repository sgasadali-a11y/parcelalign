import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  PdfFocusMode,
  PlotSourceData,
  Point2D,
  SitePlanRegulatoryData,
} from '../types/plot';
import {
  computeSitePlanFocusRegion,
  detectHighlightedPolygonFromRgba,
} from './plotDetector';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface LoadedPdfPlotBundle {
  plot: PlotSourceData;
  rawBytes: Uint8Array;
  pageCount: number;
  pageNumber: number;
  focusMode: PdfFocusMode;
}

/**
 * Extracts Plot Number, Plot Area, Land Use, Coverage, Height, Validity, and Authority rules
 * from a PDF site plan text layer (supports Trakhees / Dubai Municipality and general site plans).
 */
export function parseSitePlanTextMetadata(rawText: string): SitePlanRegulatoryData {
  const clean = rawText.replace(/\s+/g, ' ').trim();

  const plotMatch =
    clean.match(/PLOT\s*NUMBER\s*:?\s*([A-Z0-9-]{5,24})/i) ??
    clean.match(/\b(JVC[A-Z0-9]{4,16})\b/i);

  const areaMatch =
    clean.match(/PLOT\s*AREA\s*:?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*M|M2|M²)?/i) ??
    clean.match(/\b([0-9][0-9,]*(?:\.[0-9]+)?)\s*SQ\.?\s*M\.?\b/i);

  const communityMatch = clean.match(
    /AL\s+BARSHA\s+SOUTH\s+[A-Z]+(?:\s+681)?|JUMEIRAH\s+VILLAGE\s+COMMUNITY/i
  );

  const authority = /TRAKHEES/i.test(clean)
    ? 'Trakhees (Ports, Customs & Free Zone Corporation — Dubai)'
    : /DUBAI\s+MUNICIPALITY/i.test(clean)
      ? 'Dubai Municipality'
      : undefined;

  const masterDeveloper = /NAKHEEL|JUMEIRAH\s+VILLAGE\s+LLC/i.test(clean)
    ? 'Nakheel / Jumeirah Village LLC'
    : undefined;

  const ownerMatch = clean.match(/OWNER\s*OF\s*TITLE\s*:?\s*([A-Za-z0-9 &.,'-]{4,60}?)(?=\s+(?:SITE\s*PLAN|LESSEE|POSSESSOR|PLOT\s*AREA|TITLE)|$)/i);
  const titleMatch = clean.match(/\bTITLE\s*:?\s*(PRIVATE|FREEHOLD|LEASEHOLD|GOVERNMENT)\b/i);

  const directLandUseMatch = clean.match(
    /(Mixed\s*Use\s*\([^)]+\)(?:\s*with\s*\d{1,2}\s*%\s*of\s*GFA\s*as\s*Retail)?)/i
  );
  const labelLandUseMatch = clean.match(
    /LAND\s*USE\s*:?\s*(?!PARKING\s*:|SETBACK\s*:|BUILDING\s*HEIGHT\s*:)(.+?)(?=\s+PARKING\s*:|\s+SETBACK\s*:|\s+BUILDING\s*HEIGHT\s*:|$)/i
  );
  const landUseMatch = directLandUseMatch ?? labelLandUseMatch;

  const retailShareMatch = clean.match(/(\d{1,2})\s*%\s*OF\s*GFA\s*AS\s*RETAIL/i);

  const directHeightMatch = clean.match(
    /(Unlimited\s*\([^)]*civil\s*aviation[^)]*\))/i
  );
  const labelHeightMatch = clean.match(
    /BUILDING\s*HEIGHT\s*:?\s*(?!PLOT\s*COVERAGE\s*:|REMARKS\s*:)(.+?)(?=\s+PLOT\s*COVERAGE\s*:|\s+REMARKS\s*:|$)/i
  );
  const heightMatch = directHeightMatch ?? labelHeightMatch;

  const towerCovMatch = clean.match(
    /FOR\s*TOWER\s*:?\s*(?:MAXIMUM\s*)?(\d{1,3})\s*%/i
  );
  const podiumCovMatch = clean.match(
    /FOR\s*PODIUM\s*:?\s*(?:MAXIMUM\s*)?(\d{1,3})\s*%/i
  );

  const parkingMatch = clean.match(
    /PARKING\s*:?\s*(.+?)(?=\s+SETBACK\s*:|\s+BUILDING\s*HEIGHT\s*:|$)/i
  );
  const setbackMatch = clean.match(
    /SETBACK\s*:?\s*(.+?)(?=\s+BUILDING\s*HEIGHT\s*:|\s+PLOT\s*COVERAGE\s*:|$)/i
  );

  const scaleMatch = clean.match(/\bSCALE\s*:?\s*(NTS|1\s*:\s*\d+)\b/i) ?? clean.match(/\b(NTS)\b/);

  // Multiple dates may appear (e.g. historical DM Affection Plan 03.04.2004 vs Site Plan issue date 6.9.2022).
  // Prefer the latest chronological DD.MM.YYYY date on the sheet as the drawing issue date.
  const allDates = Array.from(clean.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g))
    .map((m) => ({
      raw: m[0],
      time: Date.UTC(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10)),
    }))
    .filter((d) => Number.isFinite(d.time))
    .sort((a, b) => b.time - a.time);
  const issueDateRaw = allDates.length > 0 ? allDates[0].raw : undefined;

  const validityMatch = clean.match(/VALID\s*FOR\s*(\d+)\s*YEARS?/i);
  const drawingNoMatch = clean.match(/\b(JVC\d{4}[A-Z]\d{2,4})\b/i) ?? clean.match(/DRAWING\s*NO\s*:?\s*([A-Z0-9-]{4,20})/i);
  const affectionRefMatch = clean.match(/AFFECTION\s*PLAN\s*([0-9-]{4,20})/i);

  const officialAreaSqMeters = areaMatch
    ? parseFloat(areaMatch[1].replace(/,/g, ''))
    : undefined;

  const farMatch = clean.match(
    /\b(?:MAX(?:IMUM)?\s*)?(?:FAR|FLOOR\s*AREA\s*RATIO)\s*:?\s*([0-9]+(?:\.[0-9]+)?)\b/i
  );
  const maxFar = farMatch ? parseFloat(farMatch[1]) : undefined;

  const maxGfaMatch = clean.match(
    /\b(?:MAX(?:IMUM)?\s*(?:ALLOWED|PERMITTED)?\s*)?GFA\s*:?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*M|M2|M²)\b/i
  );
  const maxAllowedGfaSqMeters = maxGfaMatch
    ? parseFloat(maxGfaMatch[1].replace(/,/g, ''))
    : undefined;

  const maxHeightMetersMatch = clean.match(
    /BUILDING\s*HEIGHT\s*:?\s*(?:MAX(?:IMUM)?\s*)?([0-9]+(?:\.[0-9]+)?)\s*(?:M|METERS?)\b/i
  );
  const maxHeightMeters = maxHeightMetersMatch
    ? parseFloat(maxHeightMetersMatch[1])
    : undefined;

  const parseDirectionalSetback = (
    prefix: 'PODIUM' | 'TOWER',
    side: 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT'
  ): number | undefined => {
    const specific = clean.match(
      new RegExp(`${prefix}[^.;]{0,60}${side}\\s*(?:SETBACK)?\\s*:?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*M\\b`, 'i')
    );
    if (specific) {
      const val = parseFloat(specific[1]);
      return Number.isFinite(val) ? val : undefined;
    }
    return undefined;
  };

  const podiumSetbacks = {
    front: parseDirectionalSetback('PODIUM', 'FRONT'),
    rear: parseDirectionalSetback('PODIUM', 'REAR'),
    left: parseDirectionalSetback('PODIUM', 'LEFT'),
    right: parseDirectionalSetback('PODIUM', 'RIGHT'),
  };
  const hasAnyPodiumSetback = Object.values(podiumSetbacks).some((v) => v !== undefined);

  const towerSetbacks = {
    front: parseDirectionalSetback('TOWER', 'FRONT'),
    rear: parseDirectionalSetback('TOWER', 'REAR'),
    left: parseDirectionalSetback('TOWER', 'LEFT'),
    right: parseDirectionalSetback('TOWER', 'RIGHT'),
  };
  const hasAnyTowerSetback = Object.values(towerSetbacks).some((v) => v !== undefined);

  const hasExplicitGfa = Boolean(
    (maxFar && Number.isFinite(maxFar)) ||
      (maxAllowedGfaSqMeters && Number.isFinite(maxAllowedGfaSqMeters))
  );

  return {
    plotNumber: plotMatch ? plotMatch[1].trim() : undefined,
    officialAreaSqMeters:
      officialAreaSqMeters && Number.isFinite(officialAreaSqMeters) && officialAreaSqMeters > 10
        ? officialAreaSqMeters
        : undefined,
    community: communityMatch ? communityMatch[0].trim() : undefined,
    authority,
    masterDeveloper,
    ownerOfTitle: ownerMatch ? ownerMatch[1].trim() : undefined,
    titleType: titleMatch ? titleMatch[1].trim() : undefined,
    landUse: landUseMatch ? landUseMatch[1].trim() : undefined,
    retailGfaSharePct: retailShareMatch ? parseInt(retailShareMatch[1], 10) : undefined,
    buildingHeight: heightMatch ? heightMatch[1].trim() : undefined,
    maxHeightMeters:
      maxHeightMeters && Number.isFinite(maxHeightMeters) ? maxHeightMeters : undefined,
    requiresAviationApproval: /CIVIL\s*AVIATION/i.test(clean),
    towerCoveragePct: towerCovMatch ? parseInt(towerCovMatch[1], 10) : undefined,
    podiumCoveragePct: podiumCovMatch ? parseInt(podiumCovMatch[1], 10) : undefined,
    parkingNote: parkingMatch ? parkingMatch[1].trim() : undefined,
    setbackNote: setbackMatch ? setbackMatch[1].trim() : undefined,
    podiumSetbacks: hasAnyPodiumSetback ? podiumSetbacks : undefined,
    towerSetbacks: hasAnyTowerSetback ? towerSetbacks : undefined,
    scale: scaleMatch ? scaleMatch[1].toUpperCase() : undefined,
    issueDateRaw,
    validityYears: validityMatch ? parseInt(validityMatch[1], 10) : undefined,
    drawingNo: drawingNoMatch ? drawingNoMatch[1].trim() : undefined,
    affectionPlanRef: affectionRefMatch ? affectionRefMatch[1].trim() : undefined,
    hasAccessMarker: /ACCESS\s*FROM\s*THIS\s*SIDE/i.test(clean),
    coordinatesDeferred: /FOR\s*DIMENSIONS\s*AND\s*PLOT\s*COORDINATES\s*CONTACT/i.test(clean),
    servicesRelocationOnOwner: /CHECKING\s*OR\s*RELOCATION\s*OF\s*SERVICES/i.test(clean),
    gfaExplicitlyStated: hasExplicitGfa,
    maxFar: maxFar && Number.isFinite(maxFar) && maxFar > 0 ? maxFar : undefined,
    maxAllowedGfaSqMeters:
      maxAllowedGfaSqMeters && Number.isFinite(maxAllowedGfaSqMeters) && maxAllowedGfaSqMeters > 10
        ? maxAllowedGfaSqMeters
        : undefined,
  };
}

/**
 * Computes shoelace area in pixel^2 for normalized polygon vertices.
 */
function computePolygonAreaPx2(cornersNorm: Point2D[], width: number, height: number): number {
  let shoelace = 0;
  for (let i = 0; i < cornersNorm.length; i++) {
    const j = (i + 1) % cornersNorm.length;
    const x1 = cornersNorm[i].x * width;
    const y1 = cornersNorm[i].y * height;
    const x2 = cornersNorm[j].x * width;
    const y2 = cornersNorm[j].y * height;
    shoelace += x1 * y2 - x2 * y1;
  }
  return Math.abs(shoelace) / 2;
}

/**
 * Renders a PDF buffer into a crisp PlotSourceData object with automatic parcel polygon
 * detection, official area scale calibration, and Site Plan vs Full Sheet framing.
 */
export async function renderPdfBytesToPlot(
  bytes: Uint8Array,
  options: {
    id: string;
    fallbackName: string;
    pageNumber?: number;
    focusMode?: PdfFocusMode;
  }
): Promise<LoadedPdfPlotBundle> {
  // Always clone bytes before handing to pdf.js because worker transfer detaches the ArrayBuffer
  const stableCopy = new Uint8Array(bytes);
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  const pdf = await loadingTask.promise;

  const pageCount = pdf.numPages;
  const pageNumber = Math.max(1, Math.min(pageCount, options.pageNumber ?? 1));
  const focusMode: PdfFocusMode = options.focusMode ?? 'site-plan';

  const page = await pdf.getPage(pageNumber);

  // Extract official metadata from PDF text layer (Plot Number, Official Area)
  let metadata: SitePlanRegulatoryData = {};
  try {
    const textContent = await page.getTextContent();
    const combinedText = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ');
    metadata = parseSitePlanTextMetadata(combinedText);
  } catch {
    // Non-fatal if PDF has no text layer (scanned raster PDF)
  }

  // Render high-resolution full page first (~2200px wide for crisp architectural linework)
  const baseViewport = page.getViewport({ scale: 1 });
  const targetMaxDim = 2200;
  const renderScale = Math.min(3.5, Math.max(1.5, targetMaxDim / Math.max(baseViewport.width, baseViewport.height)));
  const viewport = page.getViewport({ scale: renderScale });

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = Math.round(viewport.width);
  fullCanvas.height = Math.round(viewport.height);
  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true })!;
  fullCtx.fillStyle = '#ffffff';
  fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);

  await page.render({
    canvasContext: fullCtx,
    canvas: fullCanvas,
    viewport,
  }).promise;

  // Detect highlighted parcel polygon on the full page
  const fullImageData = fullCtx.getImageData(0, 0, fullCanvas.width, fullCanvas.height);
  const fullDetected = detectHighlightedPolygonFromRgba(
    fullImageData.data,
    fullCanvas.width,
    fullCanvas.height
  );

  let finalCanvas = fullCanvas;
  let finalCorners: Point2D[] = fullDetected?.cornersNorm ?? [
    { x: 0.25, y: 0.2 },
    { x: 0.75, y: 0.2 },
    { x: 0.75, y: 0.8 },
    { x: 0.25, y: 0.8 },
  ];

  // If Site Plan Focus mode is active and the parcel occupies < 32% of the full PDF sheet,
  // crop cleanly to the Site Plan drawing region centered on the parcel at full crisp DPI
  if (focusMode === 'site-plan' && fullDetected) {
    const parcelCoverage =
      (fullDetected.boundingBoxPx.width * fullDetected.boundingBoxPx.height) /
      (fullCanvas.width * fullCanvas.height);

    if (parcelCoverage < 0.34) {
      const focusRect = computeSitePlanFocusRegion(
        fullDetected.boundingBoxPx,
        fullCanvas.width,
        fullCanvas.height
      );
      const croppedCanvas = document.createElement('canvas');
      croppedCanvas.width = focusRect.width;
      croppedCanvas.height = focusRect.height;
      const cctx = croppedCanvas.getContext('2d', { willReadFrequently: true })!;
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, focusRect.width, focusRect.height);
      cctx.drawImage(
        fullCanvas,
        focusRect.x,
        focusRect.y,
        focusRect.width,
        focusRect.height,
        0,
        0,
        focusRect.width,
        focusRect.height
      );

      // Re-run polygon detection on the focused crop for razor-sharp vertex alignment
      const cropImgData = cctx.getImageData(0, 0, focusRect.width, focusRect.height);
      const cropDetected = detectHighlightedPolygonFromRgba(
        cropImgData.data,
        focusRect.width,
        focusRect.height
      );

      finalCanvas = croppedCanvas;
      if (cropDetected && cropDetected.cornersNorm.length >= 3) {
        finalCorners = cropDetected.cornersNorm;
      } else {
        // Fallback: map full-sheet detected corners directly into focusRect
        finalCorners = fullDetected.cornersNorm.map((pt) => ({
          x: Math.max(0.01, Math.min(0.99, (pt.x * fullCanvas.width - focusRect.x) / focusRect.width)),
          y: Math.max(0.01, Math.min(0.99, (pt.y * fullCanvas.height - focusRect.y) / focusRect.height)),
        }));
      }
    }
  }

  // Calibrate metersPerPixel accurately from the PDF's official Plot Area when present
  const areaPx2 = Math.max(1, computePolygonAreaPx2(finalCorners, finalCanvas.width, finalCanvas.height));
  const metersPerPixel = metadata.officialAreaSqMeters
    ? Math.sqrt(metadata.officialAreaSqMeters / areaPx2)
    : 0.075;

  const displayName = metadata.plotNumber
    ? `${metadata.plotNumber} (Site Plan PDF)`
    : options.fallbackName;

  const subtitleParts: string[] = [];
  if (metadata.officialAreaSqMeters) {
    subtitleParts.push(`${metadata.officialAreaSqMeters.toFixed(2)} m²`);
  }
  subtitleParts.push(`${finalCorners.length}-sided parcel`);
  if (metadata.community) {
    subtitleParts.push(metadata.community);
  } else {
    subtitleParts.push(`PDF Page ${pageNumber}/${pageCount}`);
  }

  await loadingTask.destroy();

  return {
    plot: {
      id: options.id,
      name: displayName,
      subtitle: subtitleParts.join(' · '),
      dataUrl: finalCanvas.toDataURL('image/png'),
      width: finalCanvas.width,
      height: finalCanvas.height,
      corners: finalCorners,
      metersPerPixel,
      sourceType: 'pdf',
      pdfFocusMode: focusMode,
      pdfPageCount: pageCount,
      pdfPageNumber: pageNumber,
      officialAreaSqMeters: metadata.officialAreaSqMeters,
      plotNumber: metadata.plotNumber,
      regulatoryData: metadata,
    },
    rawBytes: stableCopy,
    pageCount,
    pageNumber,
    focusMode,
  };
}

/**
 * Fetches and renders a hosted local PDF asset (such as the user's attached Trakhees PDF).
 */
export async function loadPlotFromPdfUrl(
  url: string,
  options: {
    id: string;
    fallbackName: string;
    pageNumber?: number;
    focusMode?: PdfFocusMode;
  }
): Promise<LoadedPdfPlotBundle> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch PDF (${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  return renderPdfBytesToPlot(new Uint8Array(buffer), options);
}

/**
 * Extracts text content per page from a PDF byte array using pdfjs-dist without rendering canvases.
 * Used by the Google Drive Data Room parser to ingest DCR, DCAA NOC, GFA letters, and feasibility PDFs.
 */
export async function extractPdfPagesText(
  bytes: Uint8Array,
  maxPages = 40
): Promise<Array<{ pageNumber: number; text: string }>> {
  const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
  try {
    const pdf = await loadingTask.promise;
    const limit = Math.min(pdf.numPages, Math.max(1, maxPages));
    const pages: Array<{ pageNumber: number; text: string }> = [];
    for (let pageNumber = 1; pageNumber <= limit; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      pages.push({ pageNumber, text });
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}
