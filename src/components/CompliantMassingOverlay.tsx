import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  FolderSync,
  Loader2,
  Lock,
  PencilLine,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-react';
import type { PlotMetrics, PlotSourceData } from '../types/plot';
import type {
  ComplianceCheckStatus,
  MassingAssumptions,
  PreliminaryEnvelopeEstimate,
} from '../utils/buildReadiness';
import type { UnitMixConfig } from '../utils/unitMixOptimizer';
import type { DataRoomExportArtifact } from '../utils/googleDriveClient';
import {
  buildAllowanceExportJson,
  computeAlignedPolygonMeters,
  computeHardMathematicalLimits,
  extractAffectionPlanAllowances,
  type AffectionPlanAllowances,
  type FieldProvenance,
  type GfaInputMode,
  type SetbackDirectionFields,
} from '../utils/massingEngine';
import {
  buildAreaReconciliation,
  buildFloorStackSchedule,
  buildScheduleCsv,
  evaluateComplianceScorecard,
  type ConceptBriefExportPayload,
} from '../utils/complianceExport';
import { ConceptBriefModal } from './ConceptBriefModal';

interface CompliantMassingOverlayProps {
  plot: PlotSourceData;
  rotationDeg: number;
  metrics: PlotMetrics;
  massingAssumptions: MassingAssumptions;
  envelope: PreliminaryEnvelopeEstimate;
  unitMixConfig: UnitMixConfig;
  canSaveToDrive?: boolean;
  onSaveExportsToDrive?: (artifacts: DataRoomExportArtifact[]) => Promise<void>;
  onCapture3DSnapshot: () => string | null;
  onTriggerUpload: () => void;
  onReturnTo3D: () => void;
}

function fmt(n: number, decimals = 2): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function ProvenanceTag({
  provenance,
  compact = false,
  sourceFilename,
  sourcePage,
}: {
  provenance: FieldProvenance;
  compact?: boolean;
  sourceFilename?: string;
  sourcePage?: number;
}) {
  if (provenance === 'FROM_DRIVE') {
    const citationLabel = sourceFilename
      ? `${sourceFilename}${sourcePage ? ` p.${sourcePage}` : ''}`
      : undefined;
    return (
      <span
        title={citationLabel ? `Verified from Google Drive: ${citationLabel}` : 'Verified from Google Drive'}
        className={`inline-flex items-center gap-1 font-mono font-semibold tracking-wide bg-sky-50 text-[#1d5b8a] border border-[#1d5b8a]/30 rounded whitespace-nowrap shrink-0 max-w-full ${
          compact ? 'text-[10px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'
        }`}
      >
        <FolderSync className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>[FROM DRIVE]</span>
        {!compact && citationLabel && (
          <span className="font-normal text-[10px] opacity-80 truncate max-w-[160px]">
            · {citationLabel}
          </span>
        )}
      </span>
    );
  }

  if (provenance === 'FROM_PDF') {
    return (
      <span
        className={`inline-flex items-center gap-1 font-mono font-semibold tracking-wide bg-emerald-50 text-emerald-800 border border-emerald-200 rounded whitespace-nowrap shrink-0 ${
          compact ? 'text-[10px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'
        }`}
      >
        <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>[FROM PDF]</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono font-semibold tracking-wide bg-amber-50 text-amber-800 border border-amber-200 rounded whitespace-nowrap shrink-0 ${
        compact ? 'text-[10px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'
      }`}
    >
      <PencilLine className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>[ASSUMPTION - EDITABLE]</span>
    </span>
  );
}

function ScorecardBadge({ status }: { status: ComplianceCheckStatus }) {
  if (status === 'PASS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>PASS</span>
      </span>
    );
  }
  if (status === 'WARN') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>WARN</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200 whitespace-nowrap">
      <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>FAIL</span>
    </span>
  );
}

export function CompliantMassingOverlay({
  plot,
  rotationDeg,
  metrics,
  massingAssumptions,
  envelope,
  unitMixConfig,
  canSaveToDrive = false,
  onSaveExportsToDrive,
  onCapture3DSnapshot,
  onTriggerUpload,
  onReturnTo3D,
}: CompliantMassingOverlayProps) {
  const baselineAllowances = useMemo(
    () => extractAffectionPlanAllowances(plot, metrics),
    [plot, metrics]
  );

  const [allowances, setAllowances] =
    useState<AffectionPlanAllowances>(baselineAllowances);
  const [exportedJson, setExportedJson] = useState(false);
  const [exportedCsv, setExportedCsv] = useState(false);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [savedToDrive, setSavedToDrive] = useState(false);
  const [briefPayload, setBriefPayload] = useState<ConceptBriefExportPayload | null>(
    null
  );

  // Re-extract and lock parameters whenever the user switches plots or uploads a new PDF
  useEffect(() => {
    setAllowances(baselineAllowances);
  }, [baselineAllowances]);

  const limits = useMemo(
    () => computeHardMathematicalLimits(allowances, plot, rotationDeg),
    [allowances, plot, rotationDeg]
  );

  const alignedPoly = useMemo(
    () => computeAlignedPolygonMeters(plot, rotationDeg),
    [plot, rotationDeg]
  );

  const scorecard = useMemo(
    () => evaluateComplianceScorecard(allowances, limits, massingAssumptions, envelope),
    [allowances, limits, massingAssumptions, envelope]
  );

  const floorSchedule = useMemo(
    () => buildFloorStackSchedule(plot, massingAssumptions, envelope, unitMixConfig),
    [plot, massingAssumptions, envelope, unitMixConfig]
  );

  const areaReconciliation = useMemo(
    () => buildAreaReconciliation(envelope, unitMixConfig),
    [envelope, unitMixConfig]
  );

  const handleOpenBriefPreview = () => {
    const snapshotDataUrl = onCapture3DSnapshot();
    setBriefPayload({
      plot,
      allowances,
      limits,
      assumptions: massingAssumptions,
      envelope,
      unitMixConfig,
      scorecard,
      schedule: floorSchedule,
      reconciliation: areaReconciliation,
      snapshotDataUrl,
      generatedAtIso: new Date().toISOString(),
    });
  };

  const handleExportScheduleCsv = () => {
    const csv = buildScheduleCsv(floorSchedule, plot, envelope);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = (allowances.plotNumber.value || plot.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug}-floor-schedule.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setExportedCsv(true);
    window.setTimeout(() => setExportedCsv(false), 2400);
  };

  const handleResetAssumptions = () => {
    setAllowances(baselineAllowances);
  };

  const handleUpdateSetback = (
    tier: 'podiumSetbacks' | 'towerSetbacks',
    side: keyof SetbackDirectionFields,
    rawVal: string
  ) => {
    const parsed = parseFloat(rawVal);
    const safeVal = Number.isFinite(parsed) ? Math.max(0, Math.min(30, parsed)) : 0;
    setAllowances((prev) => {
      if (prev[tier][side].locked) return prev;
      return {
        ...prev,
        [tier]: {
          ...prev[tier],
          [side]: {
            ...prev[tier][side],
            value: safeVal,
          },
        },
      };
    });
  };

  const handleUpdateGfaMode = (mode: GfaInputMode) => {
    setAllowances((prev) => {
      if (mode === 'direct-gfa') {
        const syncedGfa = Number(
          (prev.plotAreaSqm.value * prev.maxFar.value).toFixed(2)
        );
        return {
          ...prev,
          gfaInputMode: mode,
          directMaxGfaSqm: prev.directMaxGfaSqm.locked
            ? prev.directMaxGfaSqm
            : { ...prev.directMaxGfaSqm, value: syncedGfa },
        };
      }
      const syncedFar = Number(
        (prev.directMaxGfaSqm.value / Math.max(1, prev.plotAreaSqm.value)).toFixed(2)
      );
      return {
        ...prev,
        gfaInputMode: mode,
        maxFar: prev.maxFar.locked
          ? prev.maxFar
          : { ...prev.maxFar, value: Math.max(0.5, syncedFar) },
      };
    });
  };

  const handleUpdateFar = (rawVal: string) => {
    const parsed = parseFloat(rawVal);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(0.5, Math.min(25, parsed));
    setAllowances((prev) => {
      if (prev.maxFar.locked) return prev;
      return {
        ...prev,
        gfaInputMode: 'far',
        maxFar: { ...prev.maxFar, value: clamped },
        directMaxGfaSqm: prev.directMaxGfaSqm.locked
          ? prev.directMaxGfaSqm
          : {
              ...prev.directMaxGfaSqm,
              value: Number((prev.plotAreaSqm.value * clamped).toFixed(2)),
            },
      };
    });
  };

  const handleUpdateDirectGfa = (rawVal: string) => {
    const parsed = parseFloat(rawVal);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(100, Math.min(500000, parsed));
    setAllowances((prev) => {
      if (prev.directMaxGfaSqm.locked) return prev;
      return {
        ...prev,
        gfaInputMode: 'direct-gfa',
        directMaxGfaSqm: { ...prev.directMaxGfaSqm, value: clamped },
        maxFar: prev.maxFar.locked
          ? prev.maxFar
          : {
              ...prev.maxFar,
              value: Number((clamped / Math.max(1, prev.plotAreaSqm.value)).toFixed(2)),
            },
      };
    });
  };

  const handleUpdateMaxHeight = (rawVal: string) => {
    const parsed = parseFloat(rawVal);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(10, Math.min(600, parsed));
    setAllowances((prev) => {
      if (prev.maxHeightMeters.locked) return prev;
      return {
        ...prev,
        maxHeightMeters: { ...prev.maxHeightMeters, value: clamped },
      };
    });
  };

  const handleUpdateEditableCoverage = (
    key: 'maxPodiumCoveragePct' | 'maxTowerCoveragePct',
    rawVal: string
  ) => {
    const parsed = parseFloat(rawVal);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(5, Math.min(100, parsed));
    setAllowances((prev) => {
      if (prev[key].locked) return prev;
      return {
        ...prev,
        [key]: { ...prev[key], value: clamped },
      };
    });
  };

  const handleUpdateEditableRetailPct = (rawVal: string) => {
    const parsed = parseFloat(rawVal);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(0, Math.min(100, parsed));
    setAllowances((prev) => {
      if (prev.retailGfaSharePct.locked) return prev;
      return {
        ...prev,
        retailGfaSharePct: { ...prev.retailGfaSharePct, value: clamped },
        residentialGfaSharePct: {
          ...prev.residentialGfaSharePct,
          value: Number((100 - clamped).toFixed(1)),
        },
      };
    });
  };

  const handleUpdateEditableArea = (rawVal: string) => {
    const parsed = parseFloat(rawVal);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(50, Math.min(500000, parsed));
    setAllowances((prev) => {
      if (prev.plotAreaSqm.locked) return prev;
      return {
        ...prev,
        plotAreaSqm: { ...prev.plotAreaSqm, value: clamped },
      };
    });
  };

  const handleExportJson = () => {
    const json = buildAllowanceExportJson(allowances, limits);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = allowances.plotNumber.value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug}-compliant-massing-limits.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setExportedJson(true);
    window.setTimeout(() => setExportedJson(false), 2400);
  };

  // Compute SVG CAD coordinate projection for the aligned parcel & setback envelopes
  const svgW = 420;
  const svgH = 310;
  const padSvg = 44;
  const scaleSvg = Math.min(
    (svgW - padSvg * 2) / Math.max(1, alignedPoly.widthM),
    (svgH - padSvg * 2) / Math.max(1, alignedPoly.depthM)
  );
  const cxSvg = svgW / 2;
  const cySvg = svgH / 2;

  const parcelPolygonPoints = alignedPoly.points
    .map((p) => `${(cxSvg + p.x * scaleSvg).toFixed(1)},${(cySvg + p.y * scaleSvg).toFixed(1)}`)
    .join(' ');

  // Podium setback inset rectangle (clipped cleanly to parcel polygon in SVG)
  const plotLeftSvg = cxSvg - (alignedPoly.widthM / 2) * scaleSvg;
  const plotTopSvg = cySvg - (alignedPoly.depthM / 2) * scaleSvg;
  const podiumRectX = plotLeftSvg + allowances.podiumSetbacks.left.value * scaleSvg;
  const podiumRectY = plotTopSvg + allowances.podiumSetbacks.front.value * scaleSvg;
  const podiumRectW = Math.max(0, limits.setbackNetPodiumWidthM * scaleSvg);
  const podiumRectH = Math.max(0, limits.setbackNetPodiumDepthM * scaleSvg);

  // Tower setback inset rectangle (further scaled if 50% coverage governs over setbacks)
  const towerSetbackX = plotLeftSvg + allowances.towerSetbacks.left.value * scaleSvg;
  const towerSetbackY = plotTopSvg + allowances.towerSetbacks.front.value * scaleSvg;
  const towerSetbackW = Math.max(0, limits.setbackNetTowerWidthM * scaleSvg);
  const towerSetbackH = Math.max(0, limits.setbackNetTowerDepthM * scaleSvg);

  const towerAreaRatio =
    limits.setbackNetTowerFootprintSqm > 1
      ? Math.min(1, limits.governingTowerFootprintSqm / limits.setbackNetTowerFootprintSqm)
      : 1;
  const towerLinearScale = Math.sqrt(Math.max(0.15, towerAreaRatio));
  const towerPlateW = towerSetbackW * towerLinearScale;
  const towerPlateH = towerSetbackH * towerLinearScale;
  const towerPlateX = towerSetbackX + (towerSetbackW - towerPlateW) / 2;
  const towerPlateY = towerSetbackY + (towerSetbackH - towerPlateH) / 2;

  const podiumSetbacksAllFromPdf = Object.values(allowances.podiumSetbacks).every(
    (f) => f.provenance === 'FROM_PDF'
  );
  const towerSetbacksAllFromPdf = Object.values(allowances.towerSetbacks).every(
    (f) => f.provenance === 'FROM_PDF'
  );

  const handleSaveBundleToDrive = async () => {
    if (!onSaveExportsToDrive) return;
    setSavingToDrive(true);
    try {
      const slug = (allowances.plotNumber.value || plot.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const jsonContent = buildAllowanceExportJson(allowances, limits);
      const csvContent = buildScheduleCsv(floorSchedule, plot, envelope);
      await onSaveExportsToDrive([
        {
          filename: `${slug}-compliant-massing-limits.json`,
          mimeType: 'application/json',
          content: jsonContent,
        },
        {
          filename: `${slug}-floor-schedule.csv`,
          mimeType: 'text/csv',
          content: csvContent,
        },
      ]);
      setSavedToDrive(true);
      window.setTimeout(() => setSavedToDrive(false), 2800);
    } finally {
      setSavingToDrive(false);
    }
  };

  return (
    <main className="fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto bg-[#f4f7fa] text-[#17202a] px-4 sm:px-8 py-6">
      <div className="mx-auto max-w-[1320px] space-y-6 pb-12">
        {/* Executive Dashboard Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-slate-900/10">
          <div>
            <p className="text-xs font-medium text-[#1d5b8a] tracking-wide">
              Affection Plan Allowance Parser &amp; Hard Limit Lock Engine
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#17202a] text-balance">
              Compliant Massing Engine
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-600">
              <span className="font-mono font-semibold text-[#17202a]">
                {allowances.plotNumber.value}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700">
                {fmt(limits.plotAreaSqm, 2)} m² ({fmt(limits.plotAreaSqft, 0)} sq. ft.)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700">
                {limits.lockedFromPdfCount} Verified (PDF / Drive)
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-medium text-amber-700">
                {limits.editableAssumptionCount} Editable Assumptions
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload Affection Plan</span>
            </button>

            <button
              type="button"
              onClick={handleResetAssumptions}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Assumptions</span>
            </button>

            <button
              type="button"
              onClick={onReturnTo3D}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              3D Survey
            </button>

            {onSaveExportsToDrive && (
              <button
                type="button"
                onClick={handleSaveBundleToDrive}
                disabled={savingToDrive}
                title={
                  canSaveToDrive
                    ? 'Save Allowance Limits JSON & Floor Schedule CSV to /ParcelAlign Exports in Google Drive'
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
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {exportedJson ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>JSON Exported</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Export Limits JSON</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Section 1: Computed & Locked Hard Mathematical Limits (5-Column Executive Strip) */}
        <section
          aria-labelledby="hard-limits-heading"
          className="bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-900/8">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <h2
                id="hard-limits-heading"
                className="font-display text-base sm:text-lg font-semibold text-[#17202a]"
              >
                Locked Hard Mathematical Limits
              </h2>
            </div>
            <p className="text-xs font-mono tabular-nums text-slate-500">
              Auto-recomputed in real time · Hard caps enforced for downstream massing
            </p>
          </div>

          <div
            data-testid="hard-limits-strip"
            className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 lg:gap-0 lg:divide-x lg:divide-slate-900/10"
          >
            {/* 1. Max Podium Footprint */}
            <div className="lg:pr-5">
              <p className="text-xs text-slate-500">Max Podium Footprint</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#17202a]">
                {fmt(limits.maxPodiumFootprintSqm, 2)} m²
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                {fmt(limits.maxPodiumFootprintSqft, 0)} sq. ft.
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-emerald-700 font-medium">
                {fmt(limits.plotAreaSqm, 2)} × {allowances.maxPodiumCoveragePct.value}%
              </p>
            </div>

            {/* 2. Max Tower Footprint */}
            <div className="lg:px-5">
              <p className="text-xs text-slate-500">Max Tower Footprint</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#17202a]">
                {fmt(limits.maxTowerFootprintSqm, 2)} m²
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                {fmt(limits.maxTowerFootprintSqft, 0)} sq. ft.
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-emerald-700 font-medium">
                {fmt(limits.plotAreaSqm, 2)} × {allowances.maxTowerCoveragePct.value}%
              </p>
            </div>

            {/* 3. Total Allowed GFA */}
            <div className="lg:px-5">
              <p className="text-xs text-slate-500">Total Allowed GFA</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#1d5b8a]">
                {fmt(limits.totalAllowedGfaSqm, 2)} m²
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                {fmt(limits.totalAllowedGfaSqft, 0)} sq. ft.
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-slate-600">
                {allowances.gfaInputMode === 'far'
                  ? `${fmt(limits.plotAreaSqm, 2)} × ${limits.effectiveFar.toFixed(2)} FAR`
                  : `Direct GFA · Implied ${limits.effectiveFar.toFixed(2)} FAR`}
              </p>
            </div>

            {/* 4. Allowed Retail GFA */}
            <div className="lg:px-5">
              <p className="text-xs text-slate-500">Allowed Retail GFA</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#17202a]">
                {fmt(limits.allowedRetailGfaSqm, 2)} m²
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                {fmt(limits.allowedRetailGfaSqft, 0)} sq. ft.
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-emerald-700 font-medium">
                Total GFA × {allowances.retailGfaSharePct.value}% Retail
              </p>
            </div>

            {/* 5. Allowed Residential GFA */}
            <div className="lg:pl-5">
              <p className="text-xs text-slate-500">Allowed Residential GFA</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#17202a]">
                {fmt(limits.allowedResidentialGfaSqm, 2)} m²
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                {fmt(limits.allowedResidentialGfaSqft, 0)} sq. ft.
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-emerald-700 font-medium">
                Total GFA × {allowances.residentialGfaSharePct.value}% Residential
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: 12-Column Main Split — Strict Allowance Parameter Panel + Envelope CAD Visualizer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Strict Affection Plan Allowance Parser & Parameter Panel */}
          <section
            aria-labelledby="allowance-parser-heading"
            className="lg:col-span-7 bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-900/8">
              <div>
                <h2
                  id="allowance-parser-heading"
                  className="font-display text-lg font-semibold text-[#17202a]"
                >
                  Affection Plan Allowance Parser &amp; Parameter Panel
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Fields parsed from the uploaded PDF are locked. Omitted regulatory fields stay editable until verified against Master Developer DCR.
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-900/8">
              {/* Field 1: Plot Number */}
              <div className="py-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      01. Plot Number
                    </span>
                    <ProvenanceTag provenance={allowances.plotNumber.provenance} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {allowances.plotNumber.sourceNote}
                  </p>
                </div>
                <div className="font-mono text-sm font-semibold text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                  {allowances.plotNumber.value}
                </div>
              </div>

              {/* Field 2: Plot Area (m² & sq. ft.) */}
              <div className="py-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      02. Plot Area (m² &amp; sq. ft.)
                    </span>
                    <ProvenanceTag provenance={allowances.plotAreaSqm.provenance} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {allowances.plotAreaSqm.sourceNote}
                  </p>
                </div>
                <div className="text-right">
                  {allowances.plotAreaSqm.locked ? (
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                      {fmt(limits.plotAreaSqm, 2)} m²
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        min="50"
                        value={allowances.plotAreaSqm.value}
                        onChange={(e) => handleUpdateEditableArea(e.target.value)}
                        aria-label="Editable Plot Area in square meters"
                        className="w-28 font-mono text-sm tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] rounded-lg px-2.5 py-1.5 focus:outline-none"
                      />
                      <span className="font-mono text-xs text-slate-500">m²</span>
                    </div>
                  )}
                  <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
                    {fmt(limits.plotAreaSqft, 2)} sq. ft.
                  </p>
                </div>
              </div>

              {/* Field 3: Permitted Land Use */}
              <div className="py-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      03. Permitted Land Use
                    </span>
                    <ProvenanceTag provenance={allowances.permittedLandUse.provenance} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {allowances.permittedLandUse.sourceNote}
                  </p>
                </div>
                <div className="max-w-xs text-right text-xs sm:text-sm font-medium text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                  {allowances.permittedLandUse.value}
                </div>
              </div>

              {/* Field 4: Mandatory Usage Split */}
              <div className="py-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      04. Mandatory Usage Split
                    </span>
                    <ProvenanceTag provenance={allowances.retailGfaSharePct.provenance} />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {allowances.retailGfaSharePct.sourceNote}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {allowances.retailGfaSharePct.locked ? (
                    <div className="font-mono text-xs sm:text-sm tabular-nums font-semibold text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
                      {allowances.retailGfaSharePct.value}% Retail /{' '}
                      {allowances.residentialGfaSharePct.value}% Residential
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <label className="text-slate-600" htmlFor="retail-pct-input">
                        Retail %
                      </label>
                      <input
                        id="retail-pct-input"
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={allowances.retailGfaSharePct.value}
                        onChange={(e) => handleUpdateEditableRetailPct(e.target.value)}
                        className="w-16 text-right tabular-nums text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] rounded-lg px-2 py-1 focus:outline-none"
                      />
                      <span className="text-slate-600 tabular-nums">
                        / {allowances.residentialGfaSharePct.value}% Res.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Field 5 & 6: Podium & Tower Coverage % */}
              <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      05. Max Podium / Ground Coverage
                    </span>
                    <ProvenanceTag
                      provenance={allowances.maxPodiumCoveragePct.provenance}
                      compact
                    />
                  </div>
                  <p className="text-xs text-slate-600">
                    {allowances.maxPodiumCoveragePct.sourceNote}
                  </p>
                  <div className="pt-1 flex items-center gap-2">
                    {allowances.maxPodiumCoveragePct.locked ? (
                      <span className="font-mono text-base font-semibold tabular-nums text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1 rounded-lg">
                        {allowances.maxPodiumCoveragePct.value}%
                      </span>
                    ) : (
                      <input
                        type="number"
                        min="5"
                        max="100"
                        step="1"
                        value={allowances.maxPodiumCoveragePct.value}
                        onChange={(e) =>
                          handleUpdateEditableCoverage('maxPodiumCoveragePct', e.target.value)
                        }
                        aria-label="Max Podium Coverage Percentage"
                        className="w-20 font-mono text-sm tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] rounded-lg px-2.5 py-1 focus:outline-none"
                      />
                    )}
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      = {fmt(limits.maxPodiumFootprintSqm, 2)} m² max
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      06. Max Tower Coverage
                    </span>
                    <ProvenanceTag
                      provenance={allowances.maxTowerCoveragePct.provenance}
                      compact
                    />
                  </div>
                  <p className="text-xs text-slate-600">
                    {allowances.maxTowerCoveragePct.sourceNote}
                  </p>
                  <div className="pt-1 flex items-center gap-2">
                    {allowances.maxTowerCoveragePct.locked ? (
                      <span className="font-mono text-base font-semibold tabular-nums text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1 rounded-lg">
                        {allowances.maxTowerCoveragePct.value}%
                      </span>
                    ) : (
                      <input
                        type="number"
                        min="5"
                        max="100"
                        step="1"
                        value={allowances.maxTowerCoveragePct.value}
                        onChange={(e) =>
                          handleUpdateEditableCoverage('maxTowerCoveragePct', e.target.value)
                        }
                        aria-label="Max Tower Coverage Percentage"
                        className="w-20 font-mono text-sm tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] rounded-lg px-2.5 py-1 focus:outline-none"
                      />
                    )}
                    <span className="font-mono text-xs tabular-nums text-slate-500">
                      = {fmt(limits.maxTowerFootprintSqm, 2)} m² max
                    </span>
                  </div>
                </div>
              </div>

              {/* Field 7: Directional Setbacks (Front, Rear, Left, Right — Podium & Tower) */}
              <div className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      07. Setbacks (Front, Rear, Left, Right — Podium &amp; Tower)
                    </span>
                    <ProvenanceTag
                      provenance={
                        allowances.podiumSetbacks.front.provenance === 'FROM_DRIVE' ||
                        allowances.towerSetbacks.front.provenance === 'FROM_DRIVE'
                          ? 'FROM_DRIVE'
                          : podiumSetbacksAllFromPdf && towerSetbacksAllFromPdf
                            ? 'FROM_PDF'
                            : 'ASSUMPTION_EDITABLE'
                      }
                      sourceFilename={
                        allowances.towerSetbacks.front.sourceFilename ??
                        allowances.podiumSetbacks.front.sourceFilename
                      }
                      sourcePage={
                        allowances.towerSetbacks.front.sourcePage ??
                        allowances.podiumSetbacks.front.sourcePage
                      }
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  {allowances.towerSetbacks.front.sourceNote}
                </p>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-2 px-3 font-medium">Massing Tier</th>
                        <th className="py-2 px-2 font-medium text-right">Front (m)</th>
                        <th className="py-2 px-2 font-medium text-right">Rear (m)</th>
                        <th className="py-2 px-2 font-medium text-right">Left (m)</th>
                        <th className="py-2 px-3 font-medium text-right">Right (m)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 bg-white">
                      {(
                        [
                          { key: 'podiumSetbacks', label: 'Podium Setbacks' },
                          { key: 'towerSetbacks', label: 'Tower Setbacks' },
                        ] as const
                      ).map((row) => (
                        <tr key={row.key}>
                          <td className="py-2.5 px-3 font-medium text-[#17202a] whitespace-nowrap">
                            {row.label}
                          </td>
                          {(['front', 'rear', 'left', 'right'] as const).map((side) => {
                            const field = allowances[row.key][side];
                            return (
                              <td key={side} className="py-2 px-2 text-right">
                                {field.locked ? (
                                  <span className="inline-block font-mono tabular-nums font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded">
                                    {field.value.toFixed(1)}
                                  </span>
                                ) : (
                                  <input
                                    type="number"
                                    min="0"
                                    max="30"
                                    step="0.5"
                                    value={field.value}
                                    onChange={(e) =>
                                      handleUpdateSetback(row.key, side, e.target.value)
                                    }
                                    aria-label={`${row.label} ${side} in meters`}
                                    className="w-16 font-mono tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] rounded-lg px-2 py-1 focus:outline-none"
                                  />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Field 8: Height Restriction & DCAA Numeric Cap */}
              <div className="py-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#17202a]">
                        08. Height Restriction
                      </span>
                      <ProvenanceTag
                        provenance={allowances.heightRestrictionRule.provenance}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {allowances.heightRestrictionRule.value}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="dcaa-height-input"
                      className="text-xs font-medium text-slate-700"
                    >
                      DCAA / Zoning Max Height Cap (m)
                    </label>
                    <ProvenanceTag
                      provenance={allowances.maxHeightMeters.provenance}
                      sourceFilename={allowances.maxHeightMeters.sourceFilename}
                      sourcePage={allowances.maxHeightMeters.sourcePage}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {allowances.maxHeightMeters.locked ? (
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#17202a] bg-slate-50 border border-slate-200 px-3 py-1 rounded-lg">
                        {allowances.maxHeightMeters.value} m
                      </span>
                    ) : (
                      <>
                        <input
                          id="dcaa-height-input"
                          type="number"
                          min="10"
                          max="600"
                          step="5"
                          value={allowances.maxHeightMeters.value}
                          onChange={(e) => handleUpdateMaxHeight(e.target.value)}
                          className="w-24 font-mono text-sm tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] rounded-lg px-2.5 py-1.5 focus:outline-none"
                        />
                        <span className="font-mono text-xs text-slate-500">m</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Field 9: Max FAR or Max Allowed GFA */}
              <div className="pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#17202a]">
                      09. Max FAR / Max Allowed GFA
                    </span>
                    <ProvenanceTag
                      provenance={
                        allowances.gfaInputMode === 'far'
                          ? allowances.maxFar.provenance
                          : allowances.directMaxGfaSqm.provenance
                      }
                      sourceFilename={
                        allowances.gfaInputMode === 'far'
                          ? allowances.maxFar.sourceFilename
                          : allowances.directMaxGfaSqm.sourceFilename
                      }
                      sourcePage={
                        allowances.gfaInputMode === 'far'
                          ? allowances.maxFar.sourcePage
                          : allowances.directMaxGfaSqm.sourcePage
                      }
                    />
                  </div>

                  {/* Segmented Input Mode Switch */}
                  <div
                    role="tablist"
                    aria-label="Density input mode"
                    className="inline-flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={allowances.gfaInputMode === 'far'}
                      onClick={() => handleUpdateGfaMode('far')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        allowances.gfaInputMode === 'far'
                          ? 'bg-white text-[#17202a] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      By FAR
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={allowances.gfaInputMode === 'direct-gfa'}
                      onClick={() => handleUpdateGfaMode('direct-gfa')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        allowances.gfaInputMode === 'direct-gfa'
                          ? 'bg-white text-[#17202a] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Direct Max GFA
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  {allowances.gfaInputMode === 'far'
                    ? allowances.maxFar.sourceNote
                    : allowances.directMaxGfaSqm.sourceNote}
                </p>

                {allowances.gfaInputMode === 'far' ? (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <input
                      type="range"
                      min="1.0"
                      max="14.0"
                      step="0.25"
                      disabled={allowances.maxFar.locked}
                      value={allowances.maxFar.value}
                      onChange={(e) => handleUpdateFar(e.target.value)}
                      aria-label="Floor Area Ratio Slider"
                      className="survey-slider flex-1 min-w-[160px]"
                    />
                    <div className="flex items-center gap-1.5">
                      <input
                        id="far-numeric-input"
                        type="number"
                        min="0.5"
                        max="25"
                        step="0.25"
                        disabled={allowances.maxFar.locked}
                        value={allowances.maxFar.value}
                        onChange={(e) => handleUpdateFar(e.target.value)}
                        aria-label="Max FAR numeric input"
                        className="w-24 font-mono text-sm tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] disabled:bg-slate-50 disabled:border-slate-200 disabled:text-emerald-800 rounded-lg px-2.5 py-1.5 focus:outline-none"
                      />
                      <span className="font-mono text-xs text-slate-500">FAR</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      Implied FAR: {limits.effectiveFar.toFixed(2)}×
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="direct-gfa-input"
                        type="number"
                        min="100"
                        max="500000"
                        step="50"
                        disabled={allowances.directMaxGfaSqm.locked}
                        value={allowances.directMaxGfaSqm.value}
                        onChange={(e) => handleUpdateDirectGfa(e.target.value)}
                        aria-label="Direct Max Allowed GFA in square meters"
                        className="w-32 font-mono text-sm tabular-nums text-right text-[#17202a] bg-white border border-slate-300 focus:border-[#1d5b8a] disabled:bg-slate-50 disabled:border-slate-200 disabled:text-emerald-800 rounded-lg px-2.5 py-1.5 focus:outline-none"
                      />
                      <span className="font-mono text-xs text-slate-500">m²</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Right 5 Columns: Live Compliant Envelope CAD Diagram + Governing Constraints Ledger */}
          <section
            aria-labelledby="envelope-visualizer-heading"
            className="lg:col-span-5 bg-white border border-slate-900/10 rounded-xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/8">
              <div>
                <h2
                  id="envelope-visualizer-heading"
                  className="font-display text-lg font-semibold text-[#17202a]"
                >
                  Compliant Footprint &amp; Envelope Check
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Vertically aligned {plot.corners.length}-sided parcel geometry with live setback &amp; coverage caps
                </p>
              </div>
            </div>

            {/* Architectural CAD Plan View SVG */}
            <div className="bg-[#f8fafc] border border-slate-200 rounded-lg p-3">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto block"
                role="img"
                aria-label={`Compliant podium and tower envelope diagram for ${allowances.plotNumber.value}`}
              >
                <defs>
                  <pattern
                    id="massing-cad-grid"
                    width="24"
                    height="24"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="rgba(15,23,42,0.06)"
                      strokeWidth="1"
                    />
                  </pattern>
                  <clipPath id="parcel-boundary-clip">
                    <polygon points={parcelPolygonPoints} />
                  </clipPath>
                </defs>

                <rect x="0" y="0" width={svgW} height={svgH} fill="url(#massing-cad-grid)" />

                {/* Parcel Fill & Affection Plan Boundary */}
                <polygon
                  points={parcelPolygonPoints}
                  fill="rgba(217, 119, 6, 0.08)"
                  stroke="#d97706"
                  strokeWidth="2"
                />

                {/* Podium Buildable Envelope (clipped to actual chamfered parcel) */}
                <rect
                  x={podiumRectX}
                  y={podiumRectY}
                  width={podiumRectW}
                  height={podiumRectH}
                  clipPath="url(#parcel-boundary-clip)"
                  fill="rgba(29, 91, 138, 0.12)"
                  stroke="#1d5b8a"
                  strokeWidth="1.5"
                  strokeDasharray="5 3"
                />

                {/* Tower Setback Bounding Frame */}
                <rect
                  x={towerSetbackX}
                  y={towerSetbackY}
                  width={towerSetbackW}
                  height={towerSetbackH}
                  clipPath="url(#parcel-boundary-clip)"
                  fill="none"
                  stroke="rgba(180, 83, 9, 0.55)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />

                {/* Governing Tower Floorplate (capped at min(50% coverage, setback envelope)) */}
                <rect
                  x={towerPlateX}
                  y={towerPlateY}
                  width={towerPlateW}
                  height={towerPlateH}
                  clipPath="url(#parcel-boundary-clip)"
                  fill="rgba(5, 150, 105, 0.18)"
                  stroke="#059669"
                  strokeWidth="2"
                />

                {/* Center Label */}
                <text
                  x={cxSvg}
                  y={cySvg - 4}
                  textAnchor="middle"
                  fill="#17202a"
                  fontSize="12"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {allowances.plotNumber.value}
                </text>
                <text
                  x={cxSvg}
                  y={cySvg + 13}
                  textAnchor="middle"
                  fill="#047857"
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  Tower ≤ {fmt(limits.governingTowerFootprintSqm, 0)} m²
                </text>

                {/* Directional Setback Annotations */}
                <text
                  x={cxSvg}
                  y="18"
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  FRONT · Podium {allowances.podiumSetbacks.front.value}m / Tower{' '}
                  {allowances.towerSetbacks.front.value}m
                </text>
                <text
                  x={cxSvg}
                  y={svgH - 10}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  REAR · Podium {allowances.podiumSetbacks.rear.value}m / Tower{' '}
                  {allowances.towerSetbacks.rear.value}m
                </text>
                <text
                  x="12"
                  y={cySvg}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  transform={`rotate(-90 12 ${cySvg})`}
                >
                  LEFT ({allowances.towerSetbacks.left.value}m)
                </text>
                <text
                  x={svgW - 12}
                  y={cySvg}
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  transform={`rotate(90 ${svgW - 12} ${cySvg})`}
                >
                  RIGHT ({allowances.towerSetbacks.right.value}m)
                </text>
              </svg>

              {/* Quiet CAD Legend */}
              <div className="mt-2.5 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-amber-600 inline-block" aria-hidden="true" />
                  Parcel ({fmt(limits.plotAreaSqm, 0)} m²)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-[#1d5b8a] inline-block" aria-hidden="true" />
                  Podium ({allowances.maxPodiumCoveragePct.value}%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-emerald-600 inline-block" aria-hidden="true" />
                  Tower ({allowances.maxTowerCoveragePct.value}%)
                </span>
              </div>
            </div>

            {/* Mandatory Usage Split Visual Ratio Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#17202a]">
                  Mandatory GFA Split Allocation
                </span>
                <span className="font-mono tabular-nums text-slate-600">
                  {allowances.retailGfaSharePct.value}% Retail /{' '}
                  {allowances.residentialGfaSharePct.value}% Residential
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200 flex">
                <div
                  className="bg-amber-500 h-full"
                  style={{ width: `${allowances.retailGfaSharePct.value}%` }}
                />
                <div
                  className="bg-[#1d5b8a] h-full"
                  style={{ width: `${allowances.residentialGfaSharePct.value}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                <span className="text-amber-800 font-medium">
                  Retail: {fmt(limits.allowedRetailGfaSqm, 0)} m²
                </span>
                <span className="text-[#1d5b8a] font-medium">
                  Residential: {fmt(limits.allowedResidentialGfaSqm, 0)} m²
                </span>
              </div>
            </div>

            {/* Governing Constraints & Height Compliance Ledger */}
            <div className="pt-3 border-t border-slate-900/10 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Governing Podium Plate</span>
                <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                  {fmt(limits.governingPodiumFootprintSqm, 1)} m²{' '}
                  <span className="text-slate-500 font-normal">
                    ({limits.podiumConstrainedBy === 'setbacks' ? 'Setback-limited' : 'Coverage-limited'})
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Governing Tower Plate</span>
                <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                  {fmt(limits.governingTowerFootprintSqm, 1)} m²{' '}
                  <span className="text-slate-500 font-normal">
                    ({limits.towerConstrainedBy === 'setbacks' ? 'Setback-limited' : 'Coverage-limited'})
                  </span>
                </span>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Indicative Vertical Stack</span>
                <span className="font-mono tabular-nums font-semibold text-[#17202a]">
                  {limits.estimatedPodiumFloors}P + {limits.estimatedTowerFloors}T (~
                  {fmt(limits.estimatedBuildingHeightM, 0)} m)
                </span>
              </div>

              <div className="pt-2.5 border-t border-slate-900/8 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">DCAA Height Compliance</span>
                {limits.exceedsHeightCap ? (
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-rose-700">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Exceeds {allowances.maxHeightMeters.value}m Cap (+
                      {fmt(limits.estimatedBuildingHeightM - allowances.maxHeightMeters.value, 0)}m)
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Compliant (≤ {allowances.maxHeightMeters.value}m · max{' '}
                      {limits.maxTowerFloorsWithinHeightCap}T)
                    </span>
                  </span>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Section 3: Compliance Scorecard & Concept Export */}
        <section
          aria-labelledby="compliance-scorecard-heading"
          className="rounded-xl bg-white border border-slate-900/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 sm:p-6 space-y-5"
        >
          {/* Header & Export Actions */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-900/8">
            <div>
              <p className="text-xs font-medium text-[#1d5b8a]">
                03. Regulatory Audit &amp; Deliverable Package
              </p>
              <h2
                id="compliance-scorecard-heading"
                className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#17202a] mt-0.5 text-balance"
              >
                Compliance Scorecard &amp; Concept Export
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Live comparison of locked Affection Plan limits against your active{' '}
                <span className="font-mono font-medium text-[#17202a]">{envelope.floorFormula}</span>{' '}
                3D massing and unit mix model.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleExportScheduleCsv}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {exportedCsv ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Schedule Exported (.CSV)</span>
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="w-4 h-4 text-[#1d5b8a]" aria-hidden="true" />
                    <span>Export Schedule (CSV)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleOpenBriefPreview}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Export Concept Massing Brief (PDF/Print)</span>
              </button>
            </div>
          </div>

          {/* Split Dual-Gate Engineering Gate Status Banner */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Gate 1: Green Concept Massing & Feasibility Ready (or Action Required if FAIL > 0) */}
            <div
              className={`rounded-lg border p-4 sm:p-5 space-y-2.5 ${
                scorecard.gates.conceptGate.status === 'READY'
                  ? 'bg-emerald-50/75 border-emerald-200'
                  : 'bg-rose-50/75 border-rose-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  {scorecard.gates.conceptGate.status === 'READY' ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="w-4 h-4 text-rose-700 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <h3
                    className={`text-sm font-semibold ${
                      scorecard.gates.conceptGate.status === 'READY'
                        ? 'text-emerald-950'
                        : 'text-rose-950'
                    }`}
                  >
                    {scorecard.gates.conceptGate.headline}
                  </h3>
                </div>
                <span className="font-mono text-[11px] tabular-nums font-medium text-slate-700 whitespace-nowrap shrink-0">
                  {scorecard.passCount} PASS · {scorecard.warnCount} WARN ·{' '}
                  {scorecard.failCount} FAIL
                </span>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {scorecard.gates.conceptGate.summary}
              </p>

              <div
                className={`pt-2 border-t flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-slate-600 ${
                  scorecard.gates.conceptGate.status === 'READY'
                    ? 'border-emerald-200/80'
                    : 'border-rose-200/80'
                }`}
              >
                <span>GFA {fmt(envelope.estimatedTotalGfaSqm, 0)} m²</span>
                <span aria-hidden="true">·</span>
                <span>NSA {fmt(areaReconciliation.totalNsaSqm, 0)} m²</span>
                <span aria-hidden="true">·</span>
                <span>BUA {fmt(areaReconciliation.totalBuaSqm, 0)} m²</span>
                <span aria-hidden="true">·</span>
                <span>{floorSchedule.totals.totalUnits} total units</span>
              </div>
            </div>

            {/* Gate 2: Amber Pending Authority Verification */}
            <div className="rounded-lg border border-amber-200 bg-amber-50/75 p-4 sm:p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className="w-4 h-4 text-amber-700 shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-semibold text-amber-950">
                    {scorecard.gates.authorityGate.headline}
                  </h3>
                </div>
                <span className="font-mono text-[11px] font-medium text-amber-800 whitespace-nowrap shrink-0">
                  Pre-Permit Gate
                </span>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {scorecard.gates.authorityGate.summary}
              </p>

              <div className="pt-2 border-t border-amber-200/80 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {scorecard.gates.authorityGate.items.map((item) => (
                  <div key={item.id} className="min-w-0">
                    <span className="font-medium text-[#17202a]">{item.title}</span>
                    <span className="text-slate-600"> · {item.authority}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 7-Row Compliance Audit Matrix */}
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-mono text-slate-600 bg-slate-50">
                  <th className="py-2.5 px-4 font-medium">Compliance Parameter</th>
                  <th className="py-2.5 px-4 font-medium">Allowed (Affection Plan)</th>
                  <th className="py-2.5 px-4 font-medium">Proposed (Current Model)</th>
                  <th className="py-2.5 px-4 font-medium">Variance / Note</th>
                  <th className="py-2.5 px-4 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {scorecard.rows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#17202a]">{row.parameter}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {row.provenanceNote}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {row.allowedLabel}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-[#17202a]">
                      {row.proposedLabel}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {row.varianceLabel}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <ScorecardBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {briefPayload && (
        <ConceptBriefModal
          payload={briefPayload}
          onClose={() => setBriefPayload(null)}
        />
      )}
    </main>
  );
}
