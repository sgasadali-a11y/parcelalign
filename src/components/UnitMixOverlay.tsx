import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Lock,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import type { PlotSourceData } from '../types/plot';
import type {
  MassingAssumptions,
  PreliminaryEnvelopeEstimate,
} from '../utils/buildReadiness';
import {
  createDefaultUnitMixConfig,
  displayAreaToSqm,
  formatAreaValue,
  sqmToDisplayArea,
  UNIT_TYPE_METADATA,
  updateUnitMixPercentage,
  type AreaUnit,
  type UnitMixConfig,
  type UnitTypeKey,
} from '../utils/unitMixOptimizer';
import { TypicalFloorDiagram } from './TypicalFloorDiagram';

interface UnitMixOverlayProps {
  plot: PlotSourceData;
  rotationDeg: number;
  massingAssumptions: MassingAssumptions;
  envelope: PreliminaryEnvelopeEstimate;
  unitMixConfig: UnitMixConfig;
  onChangeUnitMixConfig: (next: UnitMixConfig) => void;
  onChangeMassingAssumptions: (next: MassingAssumptions) => void;
  onReturnTo3D: () => void;
}

export function UnitMixOverlay({
  plot,
  rotationDeg,
  massingAssumptions,
  envelope,
  unitMixConfig,
  onChangeUnitMixConfig,
  onChangeMassingAssumptions,
  onReturnTo3D,
}: UnitMixOverlayProps) {
  const [highlightedType, setHighlightedType] = useState<UnitTypeKey | null>(null);
  const opt = envelope.unitMixResult;

  if (!opt) return null;

  const { areaUnit } = unitMixConfig;
  const unitSuffix = areaUnit === 'sqft' ? 'sq. ft.' : 'm²';

  const handleMixSliderChange = (key: UnitTypeKey, rawPct: number) => {
    const nextMix = updateUnitMixPercentage(unitMixConfig.mixPct, key, rawPct);
    onChangeUnitMixConfig({
      ...unitMixConfig,
      mixPct: nextMix,
    });
  };

  const handleUnitSizeChange = (key: UnitTypeKey, rawInput: string) => {
    const parsed = parseFloat(rawInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const meta = UNIT_TYPE_METADATA.find((m) => m.key === key)!;
    const inSqm = displayAreaToSqm(parsed, areaUnit);
    const clampedSqm = Math.max(meta.minSizeSqm, Math.min(meta.maxSizeSqm, inSqm));
    onChangeUnitMixConfig({
      ...unitMixConfig,
      avgSizeSqm: {
        ...unitMixConfig.avgSizeSqm,
        [key]: clampedSqm,
      },
    });
  };

  const handleRetailShopSizeChange = (rawInput: string) => {
    const parsed = parseFloat(rawInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const inSqm = displayAreaToSqm(parsed, areaUnit);
    const clampedSqm = Math.max(20, Math.min(1000, inSqm));
    onChangeUnitMixConfig({
      ...unitMixConfig,
      avgRetailShopSqm: clampedSqm,
    });
  };

  const handleSetAreaUnit = (nextUnit: AreaUnit) => {
    if (nextUnit === areaUnit) return;
    onChangeUnitMixConfig({ ...unitMixConfig, areaUnit: nextUnit });
  };

  const handleToggleAutoStack = (autoBalanceParkingStack: boolean) => {
    onChangeUnitMixConfig({ ...unitMixConfig, autoBalanceParkingStack });
  };

  const handleResetDefaults = () => {
    onChangeUnitMixConfig({
      ...createDefaultUnitMixConfig(),
      areaUnit: unitMixConfig.areaUnit,
    });
  };

  const isParkingShort = envelope.parkingShortfallBays > 0;
  const isDcaaBreached =
    massingAssumptions.dcaaHeightCapM !== null &&
    envelope.totalHeightM > massingAssumptions.dcaaHeightCapM;

  return (
    <main className="fixed inset-x-0 top-14 bottom-0 z-20 overflow-y-auto bg-[#f4f7fa] text-[#17202a] px-4 sm:px-8 py-6">
      <div className="max-w-[1320px] mx-auto space-y-6 pb-12">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-900/10 pb-4">
          <div>
            <p className="text-xs font-medium text-[#1d5b8a]">
              Closed-Loop Residential, Retail &amp; Parking Feasibility
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#17202a] mt-1 text-balance">
              Unit Mix &amp; Typical Floor Optimizer
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 font-mono tabular-nums">
              <span className="text-[#17202a] font-semibold">
                {plot.plotNumber ?? plot.name}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatAreaValue(opt.typicalFloorGrossSqm, areaUnit, 0)} Tower Plate</span>
              <span aria-hidden="true">·</span>
              <span>{opt.residentialTowerFloors} Residential Floors</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#1d5b8a] font-semibold">{envelope.floorFormula}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Area Unit Segmented Switch */}
            <div
              role="group"
              aria-label="Area measurement unit"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/80"
            >
              <button
                type="button"
                onClick={() => handleSetAreaUnit('sqm')}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  areaUnit === 'sqm'
                    ? 'bg-white text-[#17202a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                m²
              </button>
              <button
                type="button"
                onClick={() => handleSetAreaUnit('sqft')}
                className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  areaUnit === 'sqft'
                    ? 'bg-white text-[#17202a] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                sq. ft.
              </button>
            </div>

            {/* Auto-Stack Toggle */}
            <div
              role="group"
              aria-label="Parking stack auto-balance mode"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/80"
            >
              <button
                type="button"
                onClick={() => handleToggleAutoStack(true)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  unitMixConfig.autoBalanceParkingStack
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 border border-transparent'
                }`}
              >
                Auto-Stack On
              </button>
              <button
                type="button"
                onClick={() => handleToggleAutoStack(false)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !unitMixConfig.autoBalanceParkingStack
                    ? 'bg-white text-[#17202a] border border-slate-200 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 border border-transparent'
                }`}
              >
                Manual Lock
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Mix</span>
            </button>

            <button
              type="button"
              onClick={onReturnTo3D}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View 3D Massing</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 4-Column Executive KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-900/10 rounded-xl bg-white border border-slate-900/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)]">
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Total Residential Units</div>
            <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-[#17202a]">
              {opt.totalResidentialUnits.toLocaleString()}
              <span className="ml-1.5 text-xs font-normal text-slate-500">units</span>
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums font-medium text-[#1d5b8a]">
              {opt.totalUnitsPerFloor} / typical floor · avg {formatAreaValue(opt.weightedAvgUnitSqm, areaUnit, 0)}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Retail Units (30% Locked GFA)</div>
            <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-800">
              {opt.retailUnitsCount.toLocaleString()}
              <span className="ml-1.5 text-xs font-normal text-slate-500">shops</span>
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
              {formatAreaValue(opt.retailNsaSqm, areaUnit, 0)} NSA · avg {formatAreaValue(opt.avgRetailShopSqm, areaUnit, 0)}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Unit-Based Parking Balance</div>
            <div
              className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
                isParkingShort ? 'text-rose-700' : 'text-emerald-700'
              }`}
            >
              {envelope.parkingCapacityBays} / {envelope.requiredParkingBays}
              <span className="ml-1.5 text-xs font-normal text-slate-500">bays</span>
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
              {Math.ceil(opt.residentialParkingBays)} res + {Math.ceil(opt.retailParkingBays)} retail + 10% visitor
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Live 3D Building Stack</div>
            <div
              className={`mt-2 font-mono text-base xl:text-[17px] font-bold tabular-nums whitespace-nowrap ${
                isDcaaBreached ? 'text-rose-700' : 'text-[#17202a]'
              }`}
            >
              {envelope.floorFormula}
            </div>
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-600">
              {envelope.totalHeightM.toFixed(1)} m total height ·{' '}
              {massingAssumptions.dcaaHeightCapM !== null
                ? `DCAA ≤ ${massingAssumptions.dcaaHeightCapM} m`
                : 'DCAA Unlimited'}
            </div>
          </div>
        </div>

        {/* Closed-Loop Auto-Stack Readout Bar */}
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl border text-xs ${
            isParkingShort || isDcaaBreached
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-white border-slate-900/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)] text-[#17202a]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isParkingShort || isDcaaBreached ? (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            )}
            <span className="font-semibold text-[#17202a] shrink-0">
              Closed-Loop Parking Engine:
            </span>
            <span className="font-mono text-slate-700 truncate">
              {opt.stackSolution.autoStackSummary}
            </span>
          </div>
          <div className="font-mono text-[11px] tabular-nums text-slate-600 shrink-0">
            Rule: Podiums first (≤ {opt.stackSolution.maxPodiumsAllowedByDcaa}P) → Basement spill (≤ 4B)
          </div>
        </div>

        {/* Main 2-Column Workspace: Controls (Left) + Live 2D Floor Diagram (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Panel: Unit Mix Sliders, Average Unit Sizes, Retail Size & Core Efficiency */}
          <div className="lg:col-span-5 rounded-xl bg-white border border-slate-900/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 flex flex-col justify-between space-y-5">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-900/8">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#1d5b8a]" aria-hidden="true" />
                  <h2 className="font-display text-base font-semibold text-[#17202a]">
                    Residential Unit Mix &amp; Sizes
                  </h2>
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-semibold tabular-nums bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Sum: 100%
                </span>
              </div>

              {/* 4 Coupled Unit Mix Sliders + Editable Avg Size Inputs */}
              <div className="mt-4 space-y-3.5">
                {UNIT_TYPE_METADATA.map((meta) => {
                  const pct = opt.normalizedMixPct[meta.key];
                  const sizeSqm = unitMixConfig.avgSizeSqm[meta.key];
                  const displaySize = Math.round(sqmToDisplayArea(sizeSqm, areaUnit));
                  const row = opt.unitRows.find((r) => r.key === meta.key)!;
                  const isHighlighted = highlightedType === meta.key;

                  return (
                    <div
                      key={meta.key}
                      onMouseEnter={() => setHighlightedType(meta.key)}
                      onMouseLeave={() => setHighlightedType(null)}
                      className={`p-3 rounded-lg border transition-colors ${
                        isHighlighted
                          ? 'bg-sky-50/70 border-sky-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs border shrink-0"
                            style={{
                              backgroundColor: meta.fillHex,
                              borderColor: meta.strokeHex,
                            }}
                          />
                          <span className="text-sm font-semibold text-[#17202a]">
                            {meta.label}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {meta.parkingBaysPerUnit.toFixed(1)} bay/unit
                          </span>
                        </div>
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#17202a]">
                          {pct}%
                        </span>
                      </div>

                      <input
                        type="range"
                        aria-label={`${meta.label} mix percentage`}
                        min={0}
                        max={100}
                        step={1}
                        value={pct}
                        onChange={(e) =>
                          handleMixSliderChange(meta.key, parseInt(e.target.value, 10))
                        }
                        className="survey-slider mt-2.5 w-full"
                      />

                      <div className="mt-2 flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 text-xs text-slate-600">
                          <span>Avg NSA</span>
                          <input
                            type="number"
                            aria-label={`${meta.label} average size in ${unitSuffix}`}
                            value={displaySize}
                            min={Math.round(sqmToDisplayArea(meta.minSizeSqm, areaUnit))}
                            max={Math.round(sqmToDisplayArea(meta.maxSizeSqm, areaUnit))}
                            step={areaUnit === 'sqft' ? 25 : 2}
                            onChange={(e) => handleUnitSizeChange(meta.key, e.target.value)}
                            className="w-20 px-2 py-1 rounded-lg bg-white border border-slate-300 text-right font-mono text-xs tabular-nums text-[#17202a] focus:outline-none focus:border-[#1d5b8a]"
                          />
                          <span className="font-mono text-[11px] text-slate-500">
                            {unitSuffix}
                          </span>
                        </label>

                        <span className="font-mono text-[11px] tabular-nums text-slate-600 font-medium">
                          {row.unitsPerTypicalFloor}/flr · {row.totalTowerUnits} total
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Retail Shop Size, Core Area Ratio & Live FAR / DCAA Stack Controls */}
            <div className="pt-4 border-t border-slate-900/8 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Editable Retail Shop Avg Size */}
                <label className="block p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">Avg Retail Shop</span>
                    <span className="font-mono font-semibold text-amber-800 tabular-nums">
                      {opt.retailUnitsCount} shops
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      aria-label={`Average retail shop size in ${unitSuffix}`}
                      value={Math.round(sqmToDisplayArea(unitMixConfig.avgRetailShopSqm, areaUnit))}
                      min={Math.round(sqmToDisplayArea(20, areaUnit))}
                      max={Math.round(sqmToDisplayArea(1000, areaUnit))}
                      step={areaUnit === 'sqft' ? 50 : 5}
                      onChange={(e) => handleRetailShopSizeChange(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-right font-mono text-xs tabular-nums text-[#17202a] focus:outline-none focus:border-[#1d5b8a]"
                    />
                    <span className="font-mono text-[11px] text-slate-500 shrink-0">
                      {unitSuffix}
                    </span>
                  </div>
                </label>

                {/* Core & Circulation Area Slider (15%-20%) */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">Core &amp; Circulation</span>
                    <span className="font-mono font-semibold text-[#17202a] tabular-nums">
                      {opt.coreAreaPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Core and circulation area percentage"
                    min={15}
                    max={20}
                    step={0.5}
                    value={unitMixConfig.coreAreaPct}
                    onChange={(e) =>
                      onChangeUnitMixConfig({
                        ...unitMixConfig,
                        coreAreaPct: parseFloat(e.target.value),
                      })
                    }
                    className="survey-slider mt-2.5 w-full"
                  />
                  <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500">
                    Efficiency: {opt.sellableEfficiencyPct}% NSA
                  </div>
                </div>
              </div>

              {/* Synced Stack Parameters (FAR + DCAA Aviation Cap) for Instant Closed-Loop Testing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">Assumed FAR</span>
                    <span className="font-mono font-semibold text-[#1d5b8a] tabular-nums">
                      {massingAssumptions.assumedFar.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Assumed Floor Area Ratio"
                    min={2.5}
                    max={12}
                    step={0.5}
                    value={massingAssumptions.assumedFar}
                    onChange={(e) =>
                      onChangeMassingAssumptions({
                        ...massingAssumptions,
                        assumedFar: parseFloat(e.target.value),
                      })
                    }
                    className="survey-slider mt-2.5 w-full"
                  />
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium">DCAA Height Cap</span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeMassingAssumptions({
                          ...massingAssumptions,
                          dcaaHeightCapM:
                            massingAssumptions.dcaaHeightCapM === null ? 55 : null,
                        })
                      }
                      className="font-mono text-[11px] font-semibold text-[#1d5b8a] hover:text-[#16476d] underline cursor-pointer"
                    >
                      {massingAssumptions.dcaaHeightCapM === null ? 'Set Cap' : 'Unlimited'}
                    </button>
                  </div>
                  {massingAssumptions.dcaaHeightCapM !== null ? (
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        aria-label="DCAA aviation height cap in meters"
                        min={30}
                        max={250}
                        step={2}
                        value={massingAssumptions.dcaaHeightCapM}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v) && v >= 25) {
                            onChangeMassingAssumptions({
                              ...massingAssumptions,
                              dcaaHeightCapM: Math.min(300, v),
                            });
                          }
                        }}
                        className="w-full px-2 py-1 rounded-lg bg-white border border-slate-300 text-right font-mono text-xs tabular-nums text-[#17202a] focus:outline-none focus:border-[#1d5b8a]"
                      />
                      <span className="font-mono text-[11px] text-slate-500">m</span>
                    </div>
                  ) : (
                    <div className="mt-2.5 text-xs font-mono text-slate-500">
                      Unlimited (Podiums scale freely)
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: 2D Schematic Typical Tower Floor Diagram */}
          <div className="lg:col-span-7 rounded-xl bg-white border border-slate-900/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)] p-5 flex flex-col">
            <TypicalFloorDiagram
              plot={plot}
              rotationDeg={rotationDeg}
              plotAreaSqm={envelope.plotAreaSqm}
              optimization={opt}
              areaUnit={areaUnit}
              highlightedType={highlightedType}
              onHoverType={setHighlightedType}
            />
          </div>
        </div>

        {/* Full-Width Apartment & Retail Schedule + Parking Loop Table */}
        <div className="rounded-xl bg-white border border-slate-900/10 shadow-[0_1px_3px_rgba(15,23,42,0.06)] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-900/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#17202a]">
                Unit Schedule &amp; Closed-Loop Dubai Parking Matrix
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Hover any residential row to highlight those apartment blocks on the Typical Tower Floor Diagram
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-auto">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Retail locked at {envelope.retailGfaSharePct}% of Total GFA</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-mono text-slate-600 bg-slate-50">
                  <th className="py-3 px-5 font-medium">Component / Unit Type</th>
                  <th className="py-3 px-4 font-medium text-right">Mix</th>
                  <th className="py-3 px-4 font-medium text-right">Avg Size</th>
                  <th className="py-3 px-4 font-medium text-right">Units / Floor</th>
                  <th className="py-3 px-4 font-medium text-right">Total Units</th>
                  <th className="py-3 px-4 font-medium text-right">Total NSA</th>
                  <th className="py-3 px-4 font-medium text-right">Parking Rule</th>
                  <th className="py-3 px-5 font-medium text-right">Required Bays</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-xs">
                {opt.unitRows.map((row) => {
                  const meta = UNIT_TYPE_METADATA.find((m) => m.key === row.key)!;
                  const active = highlightedType === row.key;
                  return (
                    <tr
                      key={row.key}
                      onMouseEnter={() => setHighlightedType(row.key)}
                      onMouseLeave={() => setHighlightedType(null)}
                      className={`transition-colors cursor-pointer ${
                        active ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-5 font-medium text-[#17202a]">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs border shrink-0"
                            style={{
                              backgroundColor: meta.fillHex,
                              borderColor: meta.strokeHex,
                            }}
                          />
                          <span>{row.label}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.mixPct}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatAreaValue(row.avgSizeSqm, areaUnit, 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.unitsPerTypicalFloor}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#17202a]">
                        {row.totalTowerUnits}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatAreaValue(row.totalTowerNsaSqm, areaUnit, 0)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                        {row.parkingBaysPerUnit.toFixed(1)} / unit
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-[#1d5b8a]">
                        {row.parkingBaysRequired.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}

                {/* Retail Row */}
                <tr className="bg-amber-50/50">
                  <td className="py-3 px-5 font-medium text-amber-950">
                    Retail Shops (Ground + Podium)
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-amber-800">
                    {envelope.retailGfaSharePct}% GFA
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatAreaValue(opt.avgRetailShopSqm, areaUnit, 0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                    —
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-900">
                    {opt.retailUnitsCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatAreaValue(opt.retailNsaSqm, areaUnit, 0)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                    1 / 50 m² GFA
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-amber-800">
                    {opt.retailParkingBays.toFixed(1)}
                  </td>
                </tr>

                {/* Hotel & Office + 10% Visitor Buffer */}
                <tr className="text-slate-600">
                  <td className="py-3 px-5">
                    Hotel, Office &amp; 10% Visitor Parking Buffer
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    Non-Res
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">—</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">—</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">—</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatAreaValue(
                      (envelope.hotelGfaSqm + envelope.officeGfaSqm) *
                        (opt.sellableEfficiencyPct / 100),
                      areaUnit,
                      0
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    1/90H · 1/50O · +10%
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums font-medium text-[#17202a]">
                    {(
                      opt.hotelParkingBays +
                      opt.officeParkingBays +
                      opt.visitorBufferBays
                    ).toFixed(1)}
                  </td>
                </tr>

                {/* Grand Total Row */}
                <tr className="bg-slate-50 font-semibold text-[#17202a] border-t border-slate-300">
                  <td className="py-3.5 px-5">
                    Total Project Yield &amp; Parking Requirement
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">100%</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-500">
                    —
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {opt.totalUnitsPerFloor} res
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {opt.totalResidentialUnits} res · {opt.retailUnitsCount} ret
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {formatAreaValue(envelope.netSellableAreaSqm, areaUnit, 0)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                    {envelope.resolvedBasementLevels}B + {envelope.resolvedPodiumLevels}P ({envelope.parkingCapacityBays} cap)
                  </td>
                  <td
                    className={`py-3.5 px-5 text-right font-mono tabular-nums ${
                      isParkingShort ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {envelope.requiredParkingBays} bays
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}
