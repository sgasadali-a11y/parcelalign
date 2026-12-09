import { useRef, useState } from 'react';
import { ArrowRight, Minus, Plus, RotateCw, ScanSearch, Upload } from 'lucide-react';
import type {
  GeneratedCropAsset,
  PdfFocusMode,
  PlotMetrics,
  PlotSourceData,
  Point2D,
} from '../types/plot';
import { getCornerLetter } from '../utils/plotGeometry';

interface OutlineEditorOverlayProps {
  plot: PlotSourceData;
  availableSheets: Array<{ id: string; label: string }>;
  rotationDeg: number;
  primarySideIndex: number;
  paddingPx: number;
  includeOutlineGuide: boolean;
  metrics: PlotMetrics;
  tightOutlineAsset: GeneratedCropAsset | undefined;
  verticalFullAsset: GeneratedCropAsset | undefined;
  canTogglePdfMode: boolean;
  pdfFocusMode: PdfFocusMode;
  pdfPageCount: number;
  pdfPageNumber: number;
  isBusyPdf: boolean;
  onSelectSheet: (sheetId: string) => void;
  onTriggerUpload: () => void;
  onCornersChange: (corners: Point2D[]) => void;
  onAutoDetectOutline: () => void;
  onPrimarySideChange: (sideIndex: number) => void;
  onPaddingChange: (padding: number) => void;
  onToggleOutlineGuide: () => void;
  onChangePdfFocusMode: (mode: PdfFocusMode) => void;
  onChangePdfPage: (page: number) => void;
  onAlignVertical: () => void;
  onReturnTo3D: () => void;
  onOpenDownloads: () => void;
}

export function OutlineEditorOverlay({
  plot,
  availableSheets,
  rotationDeg,
  primarySideIndex,
  paddingPx,
  includeOutlineGuide,
  metrics,
  tightOutlineAsset,
  verticalFullAsset,
  canTogglePdfMode,
  pdfFocusMode,
  pdfPageCount,
  pdfPageNumber,
  isBusyPdf,
  onSelectSheet,
  onTriggerUpload,
  onCornersChange,
  onAutoDetectOutline,
  onPrimarySideChange,
  onPaddingChange,
  onToggleOutlineGuide,
  onChangePdfFocusMode,
  onChangePdfPage,
  onAlignVertical,
  onReturnTo3D,
  onOpenDownloads,
}: OutlineEditorOverlayProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState<'outline-tight' | 'vertical-full'>(
    'outline-tight'
  );

  const updateCornerFromPointer = (clientX: number, clientY: number, idx: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    const next = plot.corners.map((c, i) => (i === idx ? { x: nx, y: ny } : { ...c }));
    onCornersChange(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingIdx === null) return;
    updateCornerFromPointer(e.clientX, e.clientY, draggingIdx);
  };

  const handlePointerUp = () => {
    setDraggingIdx(null);
  };

  const handleAddCorner = () => {
    if (plot.corners.length >= 10) return;
    const pts = plot.corners;
    // Insert a midpoint on the longest edge so adding a chamfer corner is effortless
    let longestIdx = 0;
    let longestDist = -1;
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      const d = Math.hypot(next.x - pts[i].x, next.y - pts[i].y);
      if (d > longestDist) {
        longestDist = d;
        longestIdx = i;
      }
    }
    const a = pts[longestIdx];
    const b = pts[(longestIdx + 1) % pts.length];
    const mid: Point2D = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const next = [...pts.slice(0, longestIdx + 1), mid, ...pts.slice(longestIdx + 1)];
    onCornersChange(next);
  };

  const handleRemoveLastCorner = () => {
    if (plot.corners.length <= 3) return;
    onCornersChange(plot.corners.slice(0, -1));
  };

  const previewAsset =
    previewMode === 'outline-tight' ? tightOutlineAsset : verticalFullAsset;

  const polygonPointsAttr = plot.corners
    .map((c) => `${(c.x * 100).toFixed(2)},${(c.y * 100).toFixed(2)}`)
    .join(' ');

  return (
    <main className="fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto bg-[#f4f7fa] px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-[1320px] space-y-6 pb-12">
        {/* Top Workspace Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-900/10">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#17202a] text-balance">
              2D Plot Outline &amp; Vertical Alignment Editor
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Drag corner handles A–{getCornerLetter(plot.corners.length - 1)} to refine the parcel
              outline, switch PDF sheet framing, align any side to vertical, and preview crops.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload PDF / Image</span>
            </button>

            <button
              type="button"
              onClick={onReturnTo3D}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              View in 3D Survey
            </button>

            <button
              type="button"
              onClick={onOpenDownloads}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Export All Crops</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Sheet Selector + PDF Framing Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">Survey Sheet:</span>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
              {availableSheets.map((sheet) => (
                <button
                  key={sheet.id}
                  type="button"
                  onClick={() => onSelectSheet(sheet.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    plot.id === sheet.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sheet.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canTogglePdfMode && (
              <div
                role="group"
                aria-label="PDF framing region"
                className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg"
              >
                <button
                  type="button"
                  disabled={isBusyPdf}
                  onClick={() => onChangePdfFocusMode('site-plan')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    pdfFocusMode === 'site-plan'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Site Plan Focus
                </button>
                <button
                  type="button"
                  disabled={isBusyPdf}
                  onClick={() => onChangePdfFocusMode('full-sheet')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    pdfFocusMode === 'full-sheet'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full PDF Sheet
                </button>
              </div>
            )}

            {canTogglePdfMode && pdfPageCount > 1 && (
              <div className="flex items-center gap-1.5 text-xs text-slate-700 font-mono">
                <button
                  type="button"
                  disabled={isBusyPdf || pdfPageNumber <= 1}
                  onClick={() => onChangePdfPage(pdfPageNumber - 1)}
                  className="px-2 py-1 bg-white border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span>
                  Page {pdfPageNumber}/{pdfPageCount}
                </span>
                <button
                  type="button"
                  disabled={isBusyPdf || pdfPageNumber >= pdfPageCount}
                  onClick={() => onChangePdfPage(pdfPageNumber + 1)}
                  className="px-2 py-1 bg-white border border-slate-300 rounded disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}

            <div className="text-xs text-slate-600 font-mono tabular-nums flex items-center gap-2">
              <span>
                {plot.width} × {plot.height} px
              </span>
              <span aria-hidden="true">·</span>
              <span>Area {metrics.areaSqMeters.toFixed(1)} m²</span>
              <span aria-hidden="true">·</span>
              <span>
                Rotation {rotationDeg > 0 ? '+' : ''}
                {rotationDeg.toFixed(1)}°
              </span>
            </div>
          </div>
        </div>

        {/* 2-Column Drafting Split: Source Corner Tracer + Live Rotated & Cropped Output */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Interactive Original Image with Draggable Corners */}
          <section className="lg:col-span-7 bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#17202a]">
                  Source Survey &amp; {plot.corners.length}-Corner Outline
                </h2>
                <p className="text-xs text-slate-500">
                  Drag markers A–{getCornerLetter(plot.corners.length - 1)} or auto-detect the
                  highlighted parcel boundary.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onAutoDetectOutline}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ScanSearch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Auto-Detect</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddCorner}
                  disabled={plot.corners.length >= 10}
                  aria-label="Add polygon corner"
                  title="Add corner vertex"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Corner</span>
                </button>
                <button
                  type="button"
                  onClick={handleRemoveLastCorner}
                  disabled={plot.corners.length <= 3}
                  aria-label="Remove last polygon corner"
                  title="Remove last corner"
                  className="p-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onAlignVertical}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Align Vertical ({metrics.recommendedRotationDeg.toFixed(1)}°)</span>
                </button>
              </div>
            </div>

            <div className="relative flex-1 flex items-center justify-center bg-[#e9edf1] rounded-lg p-3 overflow-hidden min-h-[320px]">
              <div
                ref={stageRef}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="relative inline-block max-w-full select-none touch-none"
              >
                <img
                  src={plot.dataUrl}
                  alt={`Source survey plan for ${plot.name}`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="block max-h-[460px] max-w-full w-auto h-auto rounded"
                />

                {/* Interactive SVG Polygon Overlay */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  <polygon
                    points={polygonPointsAttr}
                    fill="rgba(29, 91, 138, 0.14)"
                    stroke="#1d5b8a"
                    strokeWidth="0.6"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {/* Draggable Corner Handles A..N */}
                {plot.corners.map((corner, idx) => {
                  const letter = getCornerLetter(idx);
                  return (
                    <button
                      key={`${letter}-${idx}`}
                      type="button"
                      aria-label={`Drag plot corner ${letter}`}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingIdx(idx);
                      }}
                      style={{
                        left: `${corner.x * 100}%`,
                        top: `${corner.y * 100}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white border-2 border-white shadow-md cursor-grab active:cursor-grabbing transition-transform ${
                        draggingIdx === idx
                          ? 'bg-[#1d5b8a] scale-115'
                          : 'bg-[#b4622a] hover:scale-110'
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Alignment & Margin Settings Strip */}
            <div className="mt-4 pt-4 border-t border-slate-900/8 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <span className="block text-xs font-medium text-slate-600 mb-1.5">
                  Vertical Reference Side
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  {plot.corners.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onPrimarySideChange(idx)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        primarySideIndex === idx
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      S{idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 mb-1.5">
                  <label htmlFor="crop-padding-slider">Outline Margin</label>
                  <span className="font-mono tabular-nums text-slate-800">{paddingPx} px</span>
                </div>
                <input
                  id="crop-padding-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={paddingPx}
                  onChange={(e) => onPaddingChange(parseInt(e.target.value, 10))}
                  className="survey-slider w-full mt-1"
                />
              </div>

              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer py-1.5">
                  <input
                    type="checkbox"
                    checked={includeOutlineGuide}
                    onChange={onToggleOutlineGuide}
                    className="w-4 h-4 rounded accent-[#1d5b8a] cursor-pointer"
                  />
                  <span>Draw outline guide on export</span>
                </label>
              </div>
            </div>
          </section>

          {/* Right Column: Live Vertically Rotated & Cropped Preview */}
          <section className="lg:col-span-5 bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-base font-semibold text-[#17202a]">
                Live Vertical Result
              </h2>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewMode('outline-tight')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    previewMode === 'outline-tight'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Outline Crop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('vertical-full')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    previewMode === 'vertical-full'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full Vertical
                </button>
              </div>
            </div>

            <div className="flex-1 flex items-center justify-center bg-[#e9edf1] rounded-lg p-4 min-h-[320px] overflow-hidden">
              {previewAsset ? (
                <img
                  src={previewAsset.dataUrl}
                  alt={previewAsset.label}
                  referrerPolicy="no-referrer"
                  className="max-h-[430px] max-w-full object-contain rounded shadow-xs border border-slate-900/10"
                />
              ) : (
                <p className="text-xs text-slate-500">Generating preview…</p>
              )}
            </div>

            {previewAsset && (
              <div className="mt-4 pt-3 border-t border-slate-900/8 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                <div className="font-mono tabular-nums">
                  {previewAsset.width} × {previewAsset.height} px · PNG
                </div>
                <div className="text-slate-700 font-medium font-mono tabular-nums">
                  {metrics.sideLengthsMeters
                    .slice(0, 3)
                    .map((len, i) => `S${i + 1}: ${len.toFixed(1)}m`)
                    .join(' · ')}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
