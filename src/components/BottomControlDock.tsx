import {
  Building2,
  ChevronDown,
  ChevronUp,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type { CameraPreset, CropRegionId, PlotMetrics } from '../types/plot';
import type { MassingAssumptions } from '../utils/buildReadiness';

interface BottomControlDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  plotName: string;
  sideCount: number;
  rotationDeg: number;
  metrics: PlotMetrics;
  activeCropId: CropRegionId;
  cameraPreset: CameraPreset;
  show3DBuilding: boolean;
  showSetbacksEasement: boolean;
  massingDrawerOpen: boolean;
  floorFormula: string;
  massingAssumptions: MassingAssumptions;
  maxPodiumCoveragePct: number;
  maxTowerCoveragePct: number;
  hasRegulatoryPdfData: boolean;
  resolvedPodiumLevels: number;
  resolvedBasementLevels: number;
  autoBalanceParkingStack: boolean;
  onToggleShow3DBuilding: () => void;
  onToggleSetbacksEasement: () => void;
  onToggleMassingDrawer: () => void;
  onChangeMassingAssumptions: (next: MassingAssumptions) => void;
  onStepPodiumLevels: (delta: number) => void;
  onStepBasementLevels: (delta: number) => void;
  onRotationChange: (deg: number) => void;
  onAlignVertical: () => void;
  onResetOriginal: () => void;
  onSelectCrop: (cropId: CropRegionId) => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onTriggerUpload: () => void;
  onOpenEditor: () => void;
}

export function BottomControlDock({
  collapsed,
  onToggleCollapsed,
  plotName,
  sideCount,
  rotationDeg,
  metrics,
  activeCropId,
  cameraPreset,
  show3DBuilding,
  showSetbacksEasement,
  massingDrawerOpen,
  floorFormula,
  massingAssumptions,
  maxPodiumCoveragePct,
  maxTowerCoveragePct,
  hasRegulatoryPdfData,
  resolvedPodiumLevels,
  resolvedBasementLevels,
  autoBalanceParkingStack,
  onToggleShow3DBuilding,
  onToggleSetbacksEasement,
  onToggleMassingDrawer,
  onChangeMassingAssumptions,
  onStepPodiumLevels,
  onStepBasementLevels,
  onRotationChange,
  onAlignVertical,
  onResetOriginal,
  onSelectCrop,
  onSelectCamera,
  onTriggerUpload,
  onOpenEditor,
}: BottomControlDockProps) {
  const quickCropOptions: Array<{ id: CropRegionId; label: string }> = [
    { id: 'vertical-full', label: 'Full' },
    { id: 'outline-tight', label: 'Outline' },
    ...Array.from({ length: Math.min(sideCount, 5) }, (_, i) => ({
      id: `side-${i + 1}` as CropRegionId,
      label: `Side ${i + 1}`,
    })),
    { id: 'corner-1', label: 'Corner A' },
  ];

  const clampedPodiumCov = Math.min(
    maxPodiumCoveragePct,
    Math.max(10, Math.round(massingAssumptions.podiumCoverageOverridePct))
  );
  const clampedTowerCov = Math.min(
    maxTowerCoveragePct,
    Math.max(10, Math.round(massingAssumptions.towerCoverageOverridePct))
  );
  const isDcaaCapActive = massingAssumptions.dcaaHeightCapM !== null;
  const activeDcaaCapM = Math.max(
    45,
    Math.min(250, Math.round(massingAssumptions.dcaaHeightCapM ?? 85))
  );

  const handleToggleDcaaCap = () => {
    onChangeMassingAssumptions({
      ...massingAssumptions,
      dcaaHeightCapM: isDcaaCapActive ? null : 85,
    });
  };

  const drawerVisible = show3DBuilding && massingDrawerOpen;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(1080px,95vw)] flex flex-col items-center pointer-events-none">
      {/* Collapse / Expand tab attached cleanly to top edge of dock */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1 text-xs font-medium text-slate-700 bg-[rgba(248,250,252,0.97)] border border-b-0 border-slate-900/12 rounded-t-lg hover:text-slate-950 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1d5b8a]"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Collapsible main dock panel (solid/rgba surface, zero backdrop-filter over WebGL) */}
      <div
        className={`pointer-events-auto w-full bg-[rgba(248,250,252,0.97)] border border-slate-900/12 rounded-xl shadow-[0_8px_28px_rgba(15,23,42,0.14)] transition-all duration-200 ${
          collapsed
            ? 'opacity-0 translate-y-6 pointer-events-none h-0 overflow-hidden border-0 p-0'
            : 'opacity-100 translate-y-0 px-3.5 sm:px-4 py-2.5'
        }`}
      >
        {/* Row 1: Quiet unboxed plot telemetry + Setbacks & Easement, 3D Massing, Massing Controls & Upload shortcuts */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-900/8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 min-w-0">
            <span className="font-semibold text-slate-900 truncate max-w-[220px]">
              {plotName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {metrics.areaSqMeters.toFixed(1)} m²
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-700">
              {metrics.isVerticallyAligned
                ? 'Aligned Vertical (0.0°)'
                : `Tilt ${metrics.residualTiltDeg > 0 ? '+' : ''}${metrics.residualTiltDeg.toFixed(1)}°`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleSetbacksEasement}
              aria-pressed={showSetbacksEasement}
              data-testid="toggle-setbacks-easement"
              title="Toggle 3D perimeter setbacks, utility easement band, and access corridor"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d5b8a] ${
                showSetbacksEasement
                  ? 'bg-amber-700 text-white border-amber-700 hover:bg-amber-800'
                  : 'bg-white text-slate-700 border-slate-300/90 hover:border-slate-400 hover:text-slate-950'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Setbacks &amp; Easement</span>
            </button>

            <button
              type="button"
              onClick={onToggleShow3DBuilding}
              aria-pressed={show3DBuilding}
              data-testid="toggle-3d-massing"
              title={`Toggle 3D compliant building massing (${floorFormula})`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d5b8a] ${
                show3DBuilding
                  ? 'bg-[#1d5b8a] text-white border-[#1d5b8a] hover:bg-[#16476d]'
                  : 'bg-white text-slate-700 border-slate-300/90 hover:border-slate-400 hover:text-slate-950'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{show3DBuilding ? `3D Massing: ${floorFormula}` : 'Show 3D Massing'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMassingDrawer}
              aria-expanded={drawerVisible}
              data-testid="toggle-massing-controls"
              title="Expand or collapse live compliant massing controls"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d5b8a] ${
                drawerVisible
                  ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                  : 'bg-white text-slate-700 border-slate-300/90 hover:border-slate-400 hover:text-slate-950'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Massing Controls</span>
              {drawerVisible ? (
                <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronUp className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300/90 hover:border-slate-400 hover:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Upload PDF / Image</span>
              <span className="sm:hidden">Upload</span>
            </button>

            <button
              type="button"
              onClick={onOpenEditor}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300/90 hover:border-slate-400 hover:text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Adjust Outline
            </button>
          </div>
        </div>

        {/* Slim Inline Massing Controls Drawer (visible when 3D Massing is active & drawer expanded) */}
        {drawerVisible && (
          <div
            data-testid="massing-controls-drawer"
            className="py-2.5 border-b border-slate-900/8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-x-4 gap-y-2.5 items-center"
          >
            {/* 1. FAR Slider (2.0 to 15.0, step 0.5) */}
            <div className="lg:col-span-2 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <label htmlFor="dock-far-slider" className="font-medium text-slate-700 whitespace-nowrap">
                  FAR <span className="font-mono text-[10px] text-slate-400">[ASSUMPTION]</span>
                </label>
                <span className="font-mono font-semibold tabular-nums text-[#1d5b8a]">
                  {massingAssumptions.assumedFar.toFixed(1)}×
                </span>
              </div>
              <input
                id="dock-far-slider"
                type="range"
                min={2.0}
                max={15.0}
                step={0.5}
                value={Math.max(2.0, Math.min(15.0, massingAssumptions.assumedFar))}
                onChange={(e) =>
                  onChangeMassingAssumptions({
                    ...massingAssumptions,
                    assumedFar: parseFloat(e.target.value),
                  })
                }
                className="survey-slider w-full"
              />
            </div>

            {/* 2. Podium Coverage % Slider (clamped to regulatoryData.podiumCoveragePct ?? 100) */}
            <div className="lg:col-span-2 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <label
                  htmlFor="dock-podium-cov-slider"
                  className="font-medium text-slate-700 whitespace-nowrap truncate"
                  title={
                    hasRegulatoryPdfData
                      ? `Legal cap ${maxPodiumCoveragePct}% [FROM PDF]`
                      : `Max ${maxPodiumCoveragePct}%`
                  }
                >
                  Podium Cov
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-800 whitespace-nowrap">
                  {clampedPodiumCov}%
                  <span className="text-[10px] font-normal text-slate-400">/{maxPodiumCoveragePct}%</span>
                </span>
              </div>
              <input
                id="dock-podium-cov-slider"
                type="range"
                min={10}
                max={maxPodiumCoveragePct}
                step={5}
                value={clampedPodiumCov}
                onChange={(e) =>
                  onChangeMassingAssumptions({
                    ...massingAssumptions,
                    podiumCoverageOverridePct: Math.min(
                      maxPodiumCoveragePct,
                      parseInt(e.target.value, 10)
                    ),
                  })
                }
                className="survey-slider w-full"
              />
            </div>

            {/* 3. Tower Coverage % Slider (clamped to regulatoryData.towerCoveragePct ?? 50) */}
            <div className="lg:col-span-2 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <label
                  htmlFor="dock-tower-cov-slider"
                  className="font-medium text-slate-700 whitespace-nowrap truncate"
                  title={
                    hasRegulatoryPdfData
                      ? `Legal cap ${maxTowerCoveragePct}% [FROM PDF]`
                      : `Max ${maxTowerCoveragePct}%`
                  }
                >
                  Tower Cov
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-800 whitespace-nowrap">
                  {clampedTowerCov}%
                  <span className="text-[10px] font-normal text-slate-400">/{maxTowerCoveragePct}%</span>
                </span>
              </div>
              <input
                id="dock-tower-cov-slider"
                type="range"
                min={10}
                max={maxTowerCoveragePct}
                step={5}
                value={clampedTowerCov}
                onChange={(e) =>
                  onChangeMassingAssumptions({
                    ...massingAssumptions,
                    towerCoverageOverridePct: Math.min(
                      maxTowerCoveragePct,
                      parseInt(e.target.value, 10)
                    ),
                  })
                }
                className="survey-slider w-full"
              />
            </div>

            {/* 4. Podium Levels (0–6) & Basement Levels (0–4) +/- Steppers */}
            <div className="lg:col-span-3 flex items-center justify-between sm:justify-start gap-3">
              {/* Podium Stepper */}
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-medium text-slate-700 whitespace-nowrap">
                  Podium{' '}
                  <span className="font-mono text-[10px] text-slate-400">
                    {autoBalanceParkingStack ? 'Auto' : 'Lock'}
                  </span>
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onStepPodiumLevels(-1)}
                    disabled={resolvedPodiumLevels <= 0}
                    aria-label="Decrease podium levels"
                    data-testid="stepper-podium-dec"
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <Minus className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <span
                    data-testid="stepper-podium-value"
                    className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-slate-900"
                  >
                    {resolvedPodiumLevels}P
                  </span>
                  <button
                    type="button"
                    onClick={() => onStepPodiumLevels(1)}
                    disabled={resolvedPodiumLevels >= 6}
                    aria-label="Increase podium levels"
                    data-testid="stepper-podium-inc"
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Basement Stepper */}
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] font-medium text-slate-700 whitespace-nowrap">
                  Basement{' '}
                  <span className="font-mono text-[10px] text-slate-400">0–4</span>
                </span>
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onStepBasementLevels(-1)}
                    disabled={resolvedBasementLevels <= 0}
                    aria-label="Decrease basement levels"
                    data-testid="stepper-basement-dec"
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <Minus className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <span
                    data-testid="stepper-basement-value"
                    className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-slate-900"
                  >
                    {resolvedBasementLevels}B
                  </span>
                  <button
                    type="button"
                    onClick={() => onStepBasementLevels(1)}
                    disabled={resolvedBasementLevels >= 4}
                    aria-label="Increase basement levels"
                    data-testid="stepper-basement-inc"
                    className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* 5. DCAA Max Height Toggle (Unlimited vs Active Cap Slider 45m–250m) */}
            <div className="lg:col-span-3 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-700 whitespace-nowrap">
                  DCAA Cap
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleDcaaCap}
                    aria-pressed={isDcaaCapActive}
                    data-testid="toggle-dcaa-cap"
                    className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border transition-colors whitespace-nowrap cursor-pointer ${
                      isDcaaCapActive
                        ? 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                        : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {isDcaaCapActive ? `≤ ${activeDcaaCapM} m` : 'Unlimited'}
                  </button>
                </div>
              </div>
              {isDcaaCapActive ? (
                <input
                  id="dock-dcaa-slider"
                  aria-label="DCAA maximum height cap in meters"
                  type="range"
                  min={45}
                  max={250}
                  step={5}
                  value={activeDcaaCapM}
                  onChange={(e) =>
                    onChangeMassingAssumptions({
                      ...massingAssumptions,
                      dcaaHeightCapM: parseInt(e.target.value, 10),
                    })
                  }
                  className="survey-slider w-full"
                />
              ) : (
                <div className="text-[10px] font-mono text-slate-500 leading-4 truncate">
                  Click Unlimited to test 45–250 m cap
                </div>
              )}
            </div>
          </div>
        )}

        {/* Row 2: Single-line desktop action strip — Align Vertical, Angle Slider, Crop Focus, Camera Preset */}
        <div className="pt-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
          {/* Rotation & Align Vertical Group */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={metrics.isVerticallyAligned ? onResetOriginal : onAlignVertical}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                metrics.isVerticallyAligned
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'bg-[#1d5b8a] text-white hover:bg-[#16476d]'
              }`}
            >
              {metrics.isVerticallyAligned ? 'Aligned Vertical' : 'Align Vertical'}
            </button>

            <div className="flex items-center gap-1.5">
              <label htmlFor="plot-angle-slider" className="sr-only">
                Rotation Angle in Degrees
              </label>
              <input
                id="plot-angle-slider"
                type="range"
                min={-180}
                max={180}
                step={0.5}
                value={rotationDeg}
                onChange={(e) => onRotationChange(parseFloat(e.target.value))}
                className="survey-slider w-20 sm:w-24"
              />
              <span className="font-mono text-xs tabular-nums text-slate-800 w-12 text-right">
                {rotationDeg > 0 ? '+' : ''}
                {rotationDeg.toFixed(1)}°
              </span>
              <button
                type="button"
                onClick={onResetOriginal}
                aria-label="Reset rotation to original orientation"
                title="Reset to original diagonal angle"
                className="p-1 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Crop Focus Segmented Bar */}
          <div
            role="group"
            aria-label="Highlight plot crop region"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-lg overflow-x-auto max-w-full"
          >
            {quickCropOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectCrop(opt.id)}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCropId === opt.id
                    ? 'bg-white text-[#17202a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Camera Preset Selector */}
          <div
            role="group"
            aria-label="3D Camera View"
            className="flex items-center gap-0.5 p-0.5 bg-slate-200/80 rounded-lg shrink-0"
          >
            {(
              [
                { id: 'isometric', label: 'Isometric' },
                { id: 'top-down', label: 'Top-Down' },
                { id: 'detail', label: 'Detail' },
              ] as Array<{ id: CameraPreset; label: string }>
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCamera(cam.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cameraPreset === cam.id
                    ? 'bg-white text-[#17202a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
