import type { PlotMetrics, PlotSourceData, Point2D } from '../types/plot';

export const SQM_TO_SQFT = 10.7639104167;

export type FieldProvenance = 'FROM_PDF' | 'FROM_DRIVE' | 'ASSUMPTION_EDITABLE';

export type GfaInputMode = 'far' | 'direct-gfa';

export interface TaggedField<T> {
  value: T;
  provenance: FieldProvenance;
  locked: boolean;
  sourceNote: string;
  sourceFilename?: string;
  sourcePage?: number;
}

export interface SetbackDirectionFields {
  front: TaggedField<number>;
  rear: TaggedField<number>;
  left: TaggedField<number>;
  right: TaggedField<number>;
}

export interface AffectionPlanAllowances {
  plotNumber: TaggedField<string>;
  plotAreaSqm: TaggedField<number>;
  permittedLandUse: TaggedField<string>;
  retailGfaSharePct: TaggedField<number>;
  residentialGfaSharePct: TaggedField<number>;
  maxPodiumCoveragePct: TaggedField<number>;
  maxTowerCoveragePct: TaggedField<number>;
  podiumSetbacks: SetbackDirectionFields;
  towerSetbacks: SetbackDirectionFields;
  heightRestrictionRule: TaggedField<string>;
  maxHeightMeters: TaggedField<number>;
  gfaInputMode: GfaInputMode;
  maxFar: TaggedField<number>;
  directMaxGfaSqm: TaggedField<number>;
}

export interface HardMathematicalLimits {
  plotAreaSqm: number;
  plotAreaSqft: number;
  maxPodiumFootprintSqm: number;
  maxPodiumFootprintSqft: number;
  maxTowerFootprintSqm: number;
  maxTowerFootprintSqft: number;
  totalAllowedGfaSqm: number;
  totalAllowedGfaSqft: number;
  effectiveFar: number;
  allowedRetailGfaSqm: number;
  allowedRetailGfaSqft: number;
  allowedResidentialGfaSqm: number;
  allowedResidentialGfaSqft: number;
  plotBoundingWidthM: number;
  plotBoundingDepthM: number;
  setbackNetPodiumWidthM: number;
  setbackNetPodiumDepthM: number;
  setbackNetPodiumFootprintSqm: number;
  governingPodiumFootprintSqm: number;
  podiumConstrainedBy: 'coverage' | 'setbacks';
  setbackNetTowerWidthM: number;
  setbackNetTowerDepthM: number;
  setbackNetTowerFootprintSqm: number;
  governingTowerFootprintSqm: number;
  towerConstrainedBy: 'coverage' | 'setbacks';
  estimatedPodiumFloors: number;
  estimatedTowerFloors: number;
  estimatedBuildingHeightM: number;
  maxTowerFloorsWithinHeightCap: number;
  exceedsHeightCap: boolean;
  lockedFromPdfCount: number;
  editableAssumptionCount: number;
}

export function sqmToSqft(sqm: number): number {
  return sqm * SQM_TO_SQFT;
}

export function sqftToSqm(sqft: number): number {
  return sqft / SQM_TO_SQFT;
}

/**
 * Extracts and locks every Affection Plan allowance parameter from the active PlotSourceData.
 * Any value explicitly printed in the PDF text layer is tagged FROM_PDF and locked;
 * omitted/deferred values (such as FAR, DCAA max height in meters, or directional setbacks)
 * are tagged ASSUMPTION_EDITABLE with domain-realistic defaults.
 */
export function extractAffectionPlanAllowances(
  plot: PlotSourceData,
  metrics: PlotMetrics
): AffectionPlanAllowances {
  const reg = plot.regulatoryData;
  const isPdf = plot.sourceType === 'pdf';

  const hasPlotNumberFromPdf = Boolean(isPdf && (reg?.plotNumber ?? plot.plotNumber));
  const plotNumberValue = reg?.plotNumber ?? plot.plotNumber ?? plot.name;

  const hasAreaFromPdf = Boolean(isPdf && (reg?.officialAreaSqMeters ?? plot.officialAreaSqMeters));
  const plotAreaSqmValue = reg?.officialAreaSqMeters ?? plot.officialAreaSqMeters ?? metrics.areaSqMeters;

  const hasLandUseFromPdf = Boolean(isPdf && reg?.landUse);
  const landUseValue = reg?.landUse ?? 'Mixed Use (Residential + Commercial Retail)';

  const hasRetailSplitFromPdf = Boolean(isPdf && reg?.retailGfaSharePct !== undefined);
  const retailPct = reg?.retailGfaSharePct ?? 30;
  const residentialPct = Math.max(0, 100 - retailPct);

  const hasPodiumCovFromPdf = Boolean(isPdf && reg?.podiumCoveragePct !== undefined);
  const podiumCovPct = reg?.podiumCoveragePct ?? 100;

  const hasTowerCovFromPdf = Boolean(isPdf && reg?.towerCoveragePct !== undefined);
  const towerCovPct = reg?.towerCoveragePct ?? 50;

  const citations = reg?.driveCitations;
  const formatDriveNote = (
    key: string,
    fallback: string
  ): { provenance: FieldProvenance; locked: boolean; sourceNote: string; sourceFilename?: string; sourcePage?: number } | null => {
    const cite = citations?.[key];
    if (!cite) return null;
    const pageSuffix = cite.page ? ` (p. ${cite.page})` : '';
    return {
      provenance: 'FROM_DRIVE',
      locked: true,
      sourceNote: `${fallback} — ${cite.filename}${pageSuffix}`,
      sourceFilename: cite.filename,
      sourcePage: cite.page,
    };
  };

  const makeSetbackField = (
    tierKey: 'podiumSetbacks' | 'towerSetbacks',
    sideKey: 'front' | 'rear' | 'left' | 'right',
    extractedValue: number | undefined,
    fallbackDefault: number,
    deferredNote: string
  ): TaggedField<number> => {
    const driveMeta =
      formatDriveNote(`${tierKey}.${sideKey}`, 'Verified from Drive DCR') ??
      formatDriveNote(tierKey, 'Verified from Drive DCR');
    if (driveMeta && extractedValue !== undefined) {
      return {
        value: extractedValue,
        ...driveMeta,
      };
    }
    if (isPdf && extractedValue !== undefined) {
      return {
        value: extractedValue,
        provenance: 'FROM_PDF',
        locked: true,
        sourceNote: 'Extracted directly from Affection Plan setback schedule',
      };
    }
    return {
      value: fallbackDefault,
      provenance: 'ASSUMPTION_EDITABLE',
      locked: false,
      sourceNote: deferredNote,
    };
  };

  const setbackDeferredNote = reg?.setbackNote
    ? 'Deferred on sheet to Trakhees Building & Design Regulations + Master Developer DCR'
    : 'Not stated on sheet — editable assumption';

  // For 100% podium coverage parcels (e.g. JVC Trakhees), typical podium baseline starts at 0.0m
  // while tower setbacks default to standard urban tower separation (6.0m front/rear, 4.5m sides).
  const podiumDefault = podiumCovPct >= 100 ? 0 : 3.0;
  const podiumSetbacks: SetbackDirectionFields = {
    front: makeSetbackField('podiumSetbacks', 'front', reg?.podiumSetbacks?.front, podiumDefault, setbackDeferredNote),
    rear: makeSetbackField('podiumSetbacks', 'rear', reg?.podiumSetbacks?.rear, podiumDefault, setbackDeferredNote),
    left: makeSetbackField('podiumSetbacks', 'left', reg?.podiumSetbacks?.left, podiumDefault, setbackDeferredNote),
    right: makeSetbackField('podiumSetbacks', 'right', reg?.podiumSetbacks?.right, podiumDefault, setbackDeferredNote),
  };

  const towerSetbacks: SetbackDirectionFields = {
    front: makeSetbackField('towerSetbacks', 'front', reg?.towerSetbacks?.front, 6.0, setbackDeferredNote),
    rear: makeSetbackField('towerSetbacks', 'rear', reg?.towerSetbacks?.rear, 6.0, setbackDeferredNote),
    left: makeSetbackField('towerSetbacks', 'left', reg?.towerSetbacks?.left, 4.5, setbackDeferredNote),
    right: makeSetbackField('towerSetbacks', 'right', reg?.towerSetbacks?.right, 4.5, setbackDeferredNote),
  };

  const hasHeightRuleFromPdf = Boolean(isPdf && reg?.buildingHeight);
  const heightRuleValue =
    reg?.buildingHeight ?? 'Subject to local zoning height envelope and aviation clearance';

  const maxHeightDrive = formatDriveNote('maxHeightMeters', 'DCAA approved max height');
  const hasNumericHeightFromPdf = Boolean(isPdf && reg?.maxHeightMeters !== undefined);
  const maxHeightMetersValue = reg?.maxHeightMeters ?? 150;

  const maxFarDrive = formatDriveNote('maxFar', 'Permitted Max FAR from Drive');
  const maxGfaDrive = formatDriveNote('maxAllowedGfaSqMeters', 'Permitted Max GFA from Drive');
  const hasFarFromPdf = Boolean(isPdf && reg?.maxFar !== undefined);
  const hasDirectGfaFromPdf = Boolean(isPdf && reg?.maxAllowedGfaSqMeters !== undefined);

  const defaultFar = reg?.maxFar ?? ((hasDirectGfaFromPdf || Boolean(maxGfaDrive)) && reg?.maxAllowedGfaSqMeters
    ? Number((reg.maxAllowedGfaSqMeters / Math.max(1, plotAreaSqmValue)).toFixed(2))
    : 6.0);

  const defaultDirectGfa = reg?.maxAllowedGfaSqMeters ?? Number((plotAreaSqmValue * defaultFar).toFixed(2));

  const retailDrive = formatDriveNote('retailGfaSharePct', 'Mandated retail GFA share');
  const podiumCovDrive = formatDriveNote('podiumCoveragePct', 'Max podium coverage');
  const towerCovDrive = formatDriveNote('towerCoveragePct', 'Max tower coverage');

  return {
    plotNumber: {
      value: plotNumberValue,
      provenance: hasPlotNumberFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
      locked: hasPlotNumberFromPdf,
      sourceNote: hasPlotNumberFromPdf
        ? `Extracted from Affection Plan / Site Plan (${reg?.drawingNo ?? 'PDF text layer'})`
        : 'Parcel identifier from active workspace sheet',
    },
    plotAreaSqm: {
      value: Number(plotAreaSqmValue.toFixed(2)),
      provenance: hasAreaFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
      locked: hasAreaFromPdf,
      sourceNote: hasAreaFromPdf
        ? 'Official PLOT AREA printed on Site Plan title block'
        : 'Calibrated from parcel geometry — editable until official survey area is entered',
    },
    permittedLandUse: {
      value: landUseValue,
      provenance: hasLandUseFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
      locked: hasLandUseFromPdf,
      sourceNote: hasLandUseFromPdf
        ? 'Extracted from PLOT PLANNING INFORMATION / LAND USE clause'
        : 'Editable land-use classification',
    },
    retailGfaSharePct: retailDrive
      ? { value: retailPct, ...retailDrive }
      : {
          value: retailPct,
          provenance: hasRetailSplitFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasRetailSplitFromPdf,
          sourceNote: hasRetailSplitFromPdf
            ? `Mandated "${retailPct}% of GFA as Retail" in Land Use clause`
            : 'Editable retail GFA share assumption',
        },
    residentialGfaSharePct: retailDrive
      ? {
          value: residentialPct,
          provenance: 'FROM_DRIVE',
          locked: true,
          sourceNote: `Derived balance (${100 - retailPct}%) from ${retailDrive.sourceFilename}`,
          sourceFilename: retailDrive.sourceFilename,
          sourcePage: retailDrive.sourcePage,
        }
      : {
          value: residentialPct,
          provenance: hasRetailSplitFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasRetailSplitFromPdf,
          sourceNote: hasRetailSplitFromPdf
            ? `Derived balance (${100 - retailPct}%) for Residential / Hotel / Office primary uses`
            : 'Remaining GFA balance (100% − Retail %)',
        },
    maxPodiumCoveragePct: podiumCovDrive
      ? { value: podiumCovPct, ...podiumCovDrive }
      : {
          value: podiumCovPct,
          provenance: hasPodiumCovFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasPodiumCovFromPdf,
          sourceNote: hasPodiumCovFromPdf
            ? `Extracted from PLOT COVERAGE: "For podium: ${podiumCovPct}% of total plot area"`
            : 'Editable podium / ground coverage assumption',
        },
    maxTowerCoveragePct: towerCovDrive
      ? { value: towerCovPct, ...towerCovDrive }
      : {
          value: towerCovPct,
          provenance: hasTowerCovFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasTowerCovFromPdf,
          sourceNote: hasTowerCovFromPdf
            ? `Extracted from PLOT COVERAGE: "For tower: maximum ${towerCovPct}% of total plot area"`
            : 'Editable tower coverage assumption',
        },
    podiumSetbacks,
    towerSetbacks,
    heightRestrictionRule: {
      value: heightRuleValue,
      provenance: hasHeightRuleFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
      locked: hasHeightRuleFromPdf,
      sourceNote: hasHeightRuleFromPdf
        ? 'Extracted from BUILDING HEIGHT clause on Site Plan'
        : 'Editable height rule description',
    },
    maxHeightMeters: maxHeightDrive
      ? { value: maxHeightMetersValue, ...maxHeightDrive }
      : {
          value: maxHeightMetersValue,
          provenance: hasNumericHeightFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasNumericHeightFromPdf,
          sourceNote: hasNumericHeightFromPdf
            ? 'Explicit maximum elevation in meters stated on Affection Plan'
            : 'DCAA Aviation NOC numeric cap not printed on sheet — editable assumption (m)',
        },
    gfaInputMode:
      (hasDirectGfaFromPdf || Boolean(maxGfaDrive)) && !(hasFarFromPdf || Boolean(maxFarDrive))
        ? 'direct-gfa'
        : 'far',
    maxFar: maxFarDrive
      ? { value: defaultFar, ...maxFarDrive }
      : {
          value: defaultFar,
          provenance: hasFarFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasFarFromPdf,
          sourceNote: hasFarFromPdf
            ? 'Explicit FAR extracted from Affection Plan'
            : 'FAR omitted on Affection Plan — confirm with Master Developer DCR',
        },
    directMaxGfaSqm: maxGfaDrive
      ? { value: defaultDirectGfa, ...maxGfaDrive }
      : {
          value: defaultDirectGfa,
          provenance: hasDirectGfaFromPdf ? 'FROM_PDF' : 'ASSUMPTION_EDITABLE',
          locked: hasDirectGfaFromPdf,
          sourceNote: hasDirectGfaFromPdf
            ? 'Explicit Max Allowed GFA extracted from Affection Plan'
            : 'Max Allowed GFA omitted on sheet — enter directly or compute from FAR',
        },
  };
}

/**
 * Computes vertically aligned polygon coordinates in meters (centered at origin)
 * for accurate CAD-style footprint rendering in the Compliant Massing Engine.
 */
export function computeAlignedPolygonMeters(
  plot: PlotSourceData,
  rotationDeg: number
): { points: Point2D[]; widthM: number; depthM: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = plot.width / 2;
  const cy = plot.height / 2;

  const rawRotated = plot.corners.map((pt) => {
    const dx = pt.x * plot.width - cx;
    const dy = pt.y * plot.height - cy;
    return {
      x: (dx * cos - dy * sin) * plot.metersPerPixel,
      y: (dx * sin + dy * cos) * plot.metersPerPixel,
    };
  });

  if (rawRotated.length === 0) {
    return { points: [], widthM: 40, depthM: 40 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of rawRotated) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  const widthM = Math.max(1, maxX - minX);
  const depthM = Math.max(1, maxY - minY);

  return {
    points: rawRotated.map((p) => ({ x: p.x - midX, y: p.y - midY })),
    widthM,
    depthM,
  };
}

/**
 * Computes and locks all hard mathematical development limits from the parsed/edited
 * Affection Plan allowances.
 */
export function computeHardMathematicalLimits(
  allowances: AffectionPlanAllowances,
  plot: PlotSourceData,
  rotationDeg: number
): HardMathematicalLimits {
  const plotAreaSqm = Math.max(1, allowances.plotAreaSqm.value);
  const plotAreaSqft = sqmToSqft(plotAreaSqm);

  const podiumCovFraction = Math.max(0, Math.min(100, allowances.maxPodiumCoveragePct.value)) / 100;
  const towerCovFraction = Math.max(0, Math.min(100, allowances.maxTowerCoveragePct.value)) / 100;

  const maxPodiumFootprintSqm = plotAreaSqm * podiumCovFraction;
  const maxPodiumFootprintSqft = sqmToSqft(maxPodiumFootprintSqm);

  const maxTowerFootprintSqm = plotAreaSqm * towerCovFraction;
  const maxTowerFootprintSqft = sqmToSqft(maxTowerFootprintSqm);

  const totalAllowedGfaSqm =
    allowances.gfaInputMode === 'far'
      ? plotAreaSqm * Math.max(0, allowances.maxFar.value)
      : Math.max(0, allowances.directMaxGfaSqm.value);
  const totalAllowedGfaSqft = sqmToSqft(totalAllowedGfaSqm);
  const effectiveFar = plotAreaSqm > 0 ? totalAllowedGfaSqm / plotAreaSqm : 0;

  const retailShare = Math.max(0, Math.min(100, allowances.retailGfaSharePct.value)) / 100;
  const residentialShare = Math.max(0, Math.min(100, allowances.residentialGfaSharePct.value)) / 100;

  const allowedRetailGfaSqm = totalAllowedGfaSqm * retailShare;
  const allowedRetailGfaSqft = sqmToSqft(allowedRetailGfaSqm);

  const allowedResidentialGfaSqm = totalAllowedGfaSqm * residentialShare;
  const allowedResidentialGfaSqft = sqmToSqft(allowedResidentialGfaSqm);

  // Derive parcel bounding dimensions in meters (scaled accurately to official plot area)
  const aligned = computeAlignedPolygonMeters(plot, rotationDeg);
  const boundingRectArea = aligned.widthM * aligned.depthM;
  const fillFactor = Math.min(1, Math.max(0.65, plotAreaSqm / Math.max(1, boundingRectArea)));

  // Podium setback net envelope
  const setbackNetPodiumWidthM = Math.max(
    0,
    aligned.widthM - allowances.podiumSetbacks.left.value - allowances.podiumSetbacks.right.value
  );
  const setbackNetPodiumDepthM = Math.max(
    0,
    aligned.depthM - allowances.podiumSetbacks.front.value - allowances.podiumSetbacks.rear.value
  );
  const setbackNetPodiumFootprintSqm =
    setbackNetPodiumWidthM * setbackNetPodiumDepthM * fillFactor;

  const podiumConstrainedBy =
    setbackNetPodiumFootprintSqm + 0.5 < maxPodiumFootprintSqm ? 'setbacks' : 'coverage';
  const governingPodiumFootprintSqm = Math.min(
    maxPodiumFootprintSqm,
    setbackNetPodiumFootprintSqm
  );

  // Tower setback net envelope
  const setbackNetTowerWidthM = Math.max(
    0,
    aligned.widthM - allowances.towerSetbacks.left.value - allowances.towerSetbacks.right.value
  );
  const setbackNetTowerDepthM = Math.max(
    0,
    aligned.depthM - allowances.towerSetbacks.front.value - allowances.towerSetbacks.rear.value
  );
  const setbackNetTowerFootprintSqm =
    setbackNetTowerWidthM * setbackNetTowerDepthM * fillFactor;

  const towerConstrainedBy =
    setbackNetTowerFootprintSqm + 0.5 < maxTowerFootprintSqm ? 'setbacks' : 'coverage';
  const governingTowerFootprintSqm = Math.min(
    maxTowerFootprintSqm,
    setbackNetTowerFootprintSqm
  );

  // Height & vertical stacking compliance check (assume 2 retail/amenity podium levels at 5.0m + 3.4m typical tower + 6m mechanical roof)
  const podiumFloorHeightM = 5.0;
  const towerFloorHeightM = 3.4;
  const mechanicalRoofM = 6.0;

  const podiumGfaCapacityPerFloor = governingPodiumFootprintSqm * 0.85;
  const estimatedPodiumFloors =
    podiumGfaCapacityPerFloor > 1
      ? Math.max(1, Math.min(4, Math.ceil(allowedRetailGfaSqm / podiumGfaCapacityPerFloor)))
      : 1;
  const podiumUsedGfaSqm = Math.min(
    totalAllowedGfaSqm,
    estimatedPodiumFloors * podiumGfaCapacityPerFloor
  );
  const remainingTowerGfaSqm = Math.max(0, totalAllowedGfaSqm - podiumUsedGfaSqm);

  const estimatedTowerFloors =
    governingTowerFootprintSqm > 1
      ? Math.ceil(remainingTowerGfaSqm / governingTowerFootprintSqm)
      : 0;

  const estimatedBuildingHeightM =
    estimatedPodiumFloors * podiumFloorHeightM +
    estimatedTowerFloors * towerFloorHeightM +
    mechanicalRoofM;

  const maxHeightCapM = Math.max(10, allowances.maxHeightMeters.value);
  const maxTowerFloorsWithinHeightCap = Math.max(
    0,
    Math.floor((maxHeightCapM - estimatedPodiumFloors * podiumFloorHeightM - mechanicalRoofM) / towerFloorHeightM)
  );
  const exceedsHeightCap = estimatedBuildingHeightM > maxHeightCapM;

  // Count field provenance summary across the 9 core parameter categories
  const isVerified = (p: FieldProvenance) => p === 'FROM_PDF' || p === 'FROM_DRIVE';
  const categoryProvenances: FieldProvenance[] = [
    allowances.plotNumber.provenance,
    allowances.plotAreaSqm.provenance,
    allowances.permittedLandUse.provenance,
    allowances.retailGfaSharePct.provenance,
    allowances.maxPodiumCoveragePct.provenance,
    allowances.maxTowerCoveragePct.provenance,
    isVerified(allowances.podiumSetbacks.front.provenance) &&
    isVerified(allowances.towerSetbacks.front.provenance)
      ? allowances.podiumSetbacks.front.provenance
      : 'ASSUMPTION_EDITABLE',
    allowances.heightRestrictionRule.provenance,
    allowances.gfaInputMode === 'far'
      ? allowances.maxFar.provenance
      : allowances.directMaxGfaSqm.provenance,
  ];

  const lockedFromPdfCount = categoryProvenances.filter((p) => isVerified(p)).length;
  const editableAssumptionCount = categoryProvenances.length - lockedFromPdfCount;

  return {
    plotAreaSqm,
    plotAreaSqft,
    maxPodiumFootprintSqm,
    maxPodiumFootprintSqft,
    maxTowerFootprintSqm,
    maxTowerFootprintSqft,
    totalAllowedGfaSqm,
    totalAllowedGfaSqft,
    effectiveFar,
    allowedRetailGfaSqm,
    allowedRetailGfaSqft,
    allowedResidentialGfaSqm,
    allowedResidentialGfaSqft,
    plotBoundingWidthM: aligned.widthM,
    plotBoundingDepthM: aligned.depthM,
    setbackNetPodiumWidthM,
    setbackNetPodiumDepthM,
    setbackNetPodiumFootprintSqm,
    governingPodiumFootprintSqm,
    podiumConstrainedBy,
    setbackNetTowerWidthM,
    setbackNetTowerDepthM,
    setbackNetTowerFootprintSqm,
    governingTowerFootprintSqm,
    towerConstrainedBy,
    estimatedPodiumFloors,
    estimatedTowerFloors,
    estimatedBuildingHeightM,
    maxTowerFloorsWithinHeightCap,
    exceedsHeightCap,
    lockedFromPdfCount,
    editableAssumptionCount,
  };
}

/**
 * Serializes the locked Affection Plan parameters and computed hard limits into clean JSON.
 */
export function buildAllowanceExportJson(
  allowances: AffectionPlanAllowances,
  limits: HardMathematicalLimits
): string {
  return JSON.stringify(
    {
      schema: 'ParcelAlign.CompliantMassingAllowances.v1',
      extractedParameters: {
        plotNumber: allowances.plotNumber,
        plotAreaSqm: allowances.plotAreaSqm,
        plotAreaSqft: Number(limits.plotAreaSqft.toFixed(2)),
        permittedLandUse: allowances.permittedLandUse,
        mandatoryUsageSplit: {
          retailGfaSharePct: allowances.retailGfaSharePct,
          residentialGfaSharePct: allowances.residentialGfaSharePct,
        },
        maxPodiumCoveragePct: allowances.maxPodiumCoveragePct,
        maxTowerCoveragePct: allowances.maxTowerCoveragePct,
        setbacksMeters: {
          podium: allowances.podiumSetbacks,
          tower: allowances.towerSetbacks,
        },
        heightRestriction: {
          rule: allowances.heightRestrictionRule,
          dcaaCapMeters: allowances.maxHeightMeters,
        },
        densityAllowance: {
          mode: allowances.gfaInputMode,
          maxFar: allowances.maxFar,
          directMaxGfaSqm: allowances.directMaxGfaSqm,
        },
      },
      hardMathematicalLimits: {
        maxPodiumFootprintSqm: Number(limits.maxPodiumFootprintSqm.toFixed(2)),
        maxPodiumFootprintSqft: Number(limits.maxPodiumFootprintSqft.toFixed(2)),
        maxTowerFootprintSqm: Number(limits.maxTowerFootprintSqm.toFixed(2)),
        maxTowerFootprintSqft: Number(limits.maxTowerFootprintSqft.toFixed(2)),
        totalAllowedGfaSqm: Number(limits.totalAllowedGfaSqm.toFixed(2)),
        totalAllowedGfaSqft: Number(limits.totalAllowedGfaSqft.toFixed(2)),
        effectiveFar: Number(limits.effectiveFar.toFixed(3)),
        allowedRetailGfaSqm: Number(limits.allowedRetailGfaSqm.toFixed(2)),
        allowedRetailGfaSqft: Number(limits.allowedRetailGfaSqft.toFixed(2)),
        allowedResidentialGfaSqm: Number(limits.allowedResidentialGfaSqm.toFixed(2)),
        allowedResidentialGfaSqft: Number(limits.allowedResidentialGfaSqft.toFixed(2)),
        governingPodiumFootprintSqm: Number(limits.governingPodiumFootprintSqm.toFixed(2)),
        governingTowerFootprintSqm: Number(limits.governingTowerFootprintSqm.toFixed(2)),
        estimatedBuildingHeightM: Number(limits.estimatedBuildingHeightM.toFixed(1)),
        exceedsHeightCap: limits.exceedsHeightCap,
      },
    },
    null,
    2
  );
}
