import { useState } from 'react';
import { Check, CloudUpload, Download, FolderArchive, Loader2 } from 'lucide-react';
import type { GeneratedCropAsset, PlotMetrics } from '../types/plot';

interface DownloadsOverlayProps {
  plotName: string;
  rotationDeg: number;
  metrics: PlotMetrics;
  assets: GeneratedCropAsset[];
  isGenerating: boolean;
  canSaveToDrive?: boolean;
  onDownloadSingle: (asset: GeneratedCropAsset) => void;
  onDownloadAllZip: () => void;
  onSaveZipToDrive?: () => Promise<void>;
  onAlignVertical: () => void;
  onReturnTo3D: () => void;
}

type FilterCategory = 'all' | 'main' | 'side' | 'corner';

export function DownloadsOverlay({
  plotName,
  rotationDeg,
  metrics,
  assets,
  isGenerating,
  canSaveToDrive = false,
  onDownloadSingle,
  onDownloadAllZip,
  onSaveZipToDrive,
  onAlignVertical,
  onReturnTo3D,
}: DownloadsOverlayProps) {
  const [filter, setFilter] = useState<FilterCategory>('all');
  const [downloadedId, setDownloadedId] = useState<string | null>(null);
  const [zipDownloaded, setZipDownloaded] = useState(false);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [savedToDrive, setSavedToDrive] = useState(false);

  const visibleAssets =
    filter === 'all' ? assets : assets.filter((a) => a.category === filter);

  const handleSingleClick = (asset: GeneratedCropAsset) => {
    onDownloadSingle(asset);
    setDownloadedId(asset.id);
    window.setTimeout(() => {
      setDownloadedId((curr) => (curr === asset.id ? null : curr));
    }, 2200);
  };

  const handleZipClick = () => {
    onDownloadAllZip();
    setZipDownloaded(true);
    window.setTimeout(() => setZipDownloaded(false), 2600);
  };

  const handleSaveToDriveClick = async () => {
    if (!onSaveZipToDrive) return;
    setSavingToDrive(true);
    try {
      await onSaveZipToDrive();
      setSavedToDrive(true);
      window.setTimeout(() => setSavedToDrive(false), 2800);
    } finally {
      setSavingToDrive(false);
    }
  };

  const mainCount = assets.filter((a) => a.category === 'main').length;
  const sideCount = assets.filter((a) => a.category === 'side').length;
  const cornerCount = assets.filter((a) => a.category === 'corner').length;
  const lastCornerLetter = String.fromCharCode(64 + Math.max(1, cornerCount));

  return (
    <main className="fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto bg-[#f4f7fa] px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-[1320px] space-y-6 pb-12">
        {/* Header Bar */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-900/10">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#17202a] text-balance">
              Download Rotated Plot &amp; Outline Crops
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600">
              <span className="font-medium text-slate-800">{plotName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Rotation {rotationDeg > 0 ? '+' : ''}
                {rotationDeg.toFixed(1)}°
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {metrics.isVerticallyAligned
                  ? 'Vertically Aligned'
                  : `Residual tilt ${metrics.residualTiltDeg.toFixed(1)}°`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{assets.length} PNG files ready</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!metrics.isVerticallyAligned && (
              <button
                type="button"
                onClick={onAlignVertical}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1d5b8a] bg-white border border-[#1d5b8a]/40 hover:bg-[#1d5b8a]/5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Snap to Vertical First
              </button>
            )}

            <button
              type="button"
              onClick={onReturnTo3D}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Back to 3D Survey
            </button>

            {onSaveZipToDrive && (
              <button
                type="button"
                onClick={handleSaveToDriveClick}
                disabled={isGenerating || assets.length === 0 || savingToDrive}
                title={
                  canSaveToDrive
                    ? 'Save Crops ZIP into /ParcelAlign Exports in Google Drive'
                    : 'Connect Google Drive Data Room to save exports'
                }
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#1d5b8a] bg-white border border-[#1d5b8a]/40 hover:bg-[#1d5b8a]/5 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {savingToDrive ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Saving to Drive…</span>
                  </>
                ) : savedToDrive ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Saved to Drive</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="w-4 h-4" aria-hidden="true" />
                    <span>Save to Google Drive</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleZipClick}
              disabled={isGenerating || assets.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {zipDownloaded ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>ZIP Saved</span>
                </>
              ) : (
                <>
                  <FolderArchive className="w-4 h-4" aria-hidden="true" />
                  <span>Download All (.ZIP)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter downloadable crop images"
            className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/80 rounded-lg"
          >
            {(
              [
                { id: 'all', label: `All Exports (${assets.length})` },
                { id: 'main', label: `Main & Outline (${mainCount})` },
                { id: 'side', label: `Boundary Sides (${sideCount})` },
                { id: 'corner', label: `Corners A–${lastCornerLetter} (${cornerCount})` },
              ] as Array<{ id: FilterCategory; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            High-resolution lossless PNG files generated directly in your browser.
          </p>
        </div>

        {/* Crops Grid */}
        {isGenerating && assets.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Rendering vertically aligned plot and outline crops…
          </div>
        ) : (
          <div
            data-testid="downloads-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pb-10"
          >
            {visibleAssets.map((asset) => {
              const isSaved = downloadedId === asset.id;
              return (
                <article
                  key={asset.id}
                  className="bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-4 flex flex-col justify-between"
                >
                  <div>
                    <div
                      className="aspect-[4/3] w-full rounded-lg overflow-hidden flex items-center justify-center p-3"
                      style={
                        asset.id === 'outline-masked'
                          ? {
                              backgroundColor: '#e9edf1',
                              backgroundImage:
                                'linear-gradient(45deg, #d7dde4 25%, transparent 25%), linear-gradient(-45deg, #d7dde4 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d7dde4 75%), linear-gradient(-45deg, transparent 75%, #d7dde4 75%)',
                              backgroundSize: '16px 16px',
                              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                            }
                          : { backgroundColor: '#e9edf1' }
                      }
                    >
                      <img
                        src={asset.dataUrl}
                        alt={asset.label}
                        referrerPolicy="no-referrer"
                        className="max-h-full max-w-full object-contain rounded-xs shadow-xs"
                      />
                    </div>

                    <div className="mt-3.5">
                      <h2 className="font-display text-base font-semibold text-[#17202a]">
                        {asset.label}
                      </h2>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        {asset.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-900/8 flex items-center justify-between gap-3">
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      {asset.width} × {asset.height} px · PNG
                    </span>

                    <button
                      type="button"
                      onClick={() => handleSingleClick(asset)}
                      aria-label={`Download ${asset.label} as PNG`}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSaved
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isSaved ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Download PNG</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
