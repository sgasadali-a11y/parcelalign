import type { PlotSourceData } from '../types/plot';
import type {
  ComplianceCheckStatus,
  MassingAssumptions,
  PreliminaryEnvelopeEstimate,
} from './buildReadiness';
import {
  SQM_TO_SQFT,
  type AffectionPlanAllowances,
  type HardMathematicalLimits,
} from './massingEngine';
import type { UnitMixConfig, UnitTypeKey } from './unitMixOptimizer';

export type ScorecardCheckId =
  | 'podium-coverage'
  | 'tower-coverage'
  | 'total-gfa-far'
  | 'retail-gfa-share'
  | 'residential-gfa-share'
  | 'parking-balance'
  | 'total-height-dcaa';

export interface ScorecardAuditRow {
  id: ScorecardCheckId;
  parameter: string;
  allowedLabel: string;
  proposedLabel: string;
  varianceLabel: string;
  status: ComplianceCheckStatus;
  provenanceNote: string;
}

export interface AuthorityVerificationItem {
  id: string;
  title: string;
  authority: string;
  reason: string;
}

export interface EngineeringGateStatus {
  conceptGate: {
    status: 'READY' | 'ACTION_REQUIRED';
    headline: string;
    summary: string;
  };
  authorityGate: {
    status: 'PENDING_VERIFICATION';
    headline: string;
    summary: string;
    items: AuthorityVerificationItem[];
  };
}

export interface ComplianceScorecardResult {
  rows: ScorecardAuditRow[];
  passCount: number;
  warnCount: number;
  failCount: number;
  gates: EngineeringGateStatus;
}

export interface FloorScheduleRow {
  levelCode: string;
  zone: 'Substructure' | 'Podium' | 'Amenity' | 'Tower';
  primaryUse: string;
  elevationM: number;
  floorHeightM: number;
  gfaSqm: number;
  gfaSqft: number;
  nsaSqm: number;
  nsaSqft: number;
  buaSqm: number;
  buaSqft: number;
  studioUnits: number;
  oneBrUnits: number;
  twoBrUnits: number;
  threeBrUnits: number;
  retailShops: number;
  totalUnits: number;
  parkingBaysProvided: number;
}

export interface FloorScheduleTotals {
  floorCount: number;
  totalHeightM: number;
  gfaSqm: number;
  gfaSqft: number;
  nsaSqm: number;
  nsaSqft: number;
  buaSqm: number;
  buaSqft: number;
  studioUnits: number;
  oneBrUnits: number;
  twoBrUnits: number;
  threeBrUnits: number;
  retailShops: number;
  totalUnits: number;
  parkingBaysProvided: number;
}

export interface FloorStackSchedule {
  rows: FloorScheduleRow[];
  totals: FloorScheduleTotals;
}

export interface AreaReconciliationRow {
  category: string;
  gfaSqm: number;
  gfaSqft: number;
  nsaSqm: number;
  nsaSqft: number;
  buaSqm: number;
  buaSqft: number;
  efficiencyPct: number | null;
  shareOfGfaPct: number | null;
}

export interface AreaReconciliationSummary {
  rows: AreaReconciliationRow[];
  totalGfaSqm: number;
  totalGfaSqft: number;
  totalNsaSqm: number;
  totalNsaSqft: number;
  totalBuaSqm: number;
  totalBuaSqft: number;
  overallEfficiencyPct: number;
  gfaToBuaRatioPct: number;
}

export interface ConceptBriefExportPayload {
  plot: PlotSourceData;
  allowances: AffectionPlanAllowances;
  limits: HardMathematicalLimits;
  assumptions: MassingAssumptions;
  envelope: PreliminaryEnvelopeEstimate;
  unitMixConfig: UnitMixConfig;
  scorecard: ComplianceScorecardResult;
  schedule: FloorStackSchedule;
  reconciliation: AreaReconciliationSummary;
  snapshotDataUrl: string | null;
  generatedAtIso: string;
}

function fmtNum(n: number, decimals = 0): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Distributes an integer total across N buckets as evenly as possible
 * (floor + 1 on first remainder buckets), guaranteeing exact sum conservation.
 */
function distributeInteger(total: number, buckets: number): number[] {
  if (buckets <= 0) return [];
  const safeTotal = Math.max(0, Math.round(total));
  const base = Math.floor(safeTotal / buckets);
  const rem = safeTotal - base * buckets;
  const result: number[] = [];
  for (let i = 0; i < buckets; i++) {
    result.push(base + (i < rem ? 1 : 0));
  }
  return result;
}

/**
 * Distributes an integer total across N buckets proportionally to positive weights,
 * guaranteeing exact sum conservation via Hamilton's largest-remainder method.
 */
function distributeIntegerWeighted(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const safeTotal = Math.max(0, Math.round(total));
  const sumW = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (sumW <= 0) return distributeInteger(safeTotal, weights.length);

  const exact = weights.map((w) => (Math.max(0, w) / sumW) * safeTotal);
  const floors = exact.map((v) => Math.floor(v));
  let rem = safeTotal - floors.reduce((s, v) => s + v, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < rem; i++) {
    floors[order[i % order.length].idx] += 1;
  }
  return floors;
}

/**
 * Evaluates the 7-point Compliance Audit Matrix comparing Affection Plan allowances
 * against the live proposed massing model, plus the split Dual-Gate Engineering Status.
 */
export function evaluateComplianceScorecard(
  allowances: AffectionPlanAllowances,
  limits: HardMathematicalLimits,
  assumptions: MassingAssumptions,
  envelope: PreliminaryEnvelopeEstimate
): ComplianceScorecardResult {
  const plotArea = Math.max(1, allowances.plotAreaSqm.value);

  // 1. Plot Coverage (Podium %)
  const allowedPodiumPct = allowances.maxPodiumCoveragePct.value;
  const proposedPodiumPct = round1((envelope.netPodiumFootprintSqm / plotArea) * 100);
  const podiumDelta = round1(proposedPodiumPct - allowedPodiumPct);
  const podiumStatus: ComplianceCheckStatus =
    proposedPodiumPct > allowedPodiumPct + 0.1 ? 'FAIL' : 'PASS';

  // 2. Plot Coverage (Tower %)
  const allowedTowerPct = allowances.maxTowerCoveragePct.value;
  const proposedTowerPct = round1((envelope.governingTowerFootprintSqm / plotArea) * 100);
  const towerDelta = round1(proposedTowerPct - allowedTowerPct);
  const towerStatus: ComplianceCheckStatus =
    proposedTowerPct > allowedTowerPct + 0.1 ? 'FAIL' : 'PASS';

  // 3. Total GFA vs. FAR Allowance
  const allowedGfaSqm = limits.totalAllowedGfaSqm;
  const proposedGfaSqm = envelope.estimatedTotalGfaSqm;
  const proposedFar = round2(proposedGfaSqm / plotArea);
  const gfaDeltaSqm = round1(proposedGfaSqm - allowedGfaSqm);
  const isFarLocked = allowances.maxFar.locked || allowances.directMaxGfaSqm.locked;
  let gfaStatus: ComplianceCheckStatus;
  if (proposedGfaSqm > allowedGfaSqm * 1.005) {
    gfaStatus = 'FAIL';
  } else if (!isFarLocked) {
    gfaStatus = 'WARN';
  } else {
    gfaStatus = 'PASS';
  }

  // 4. Retail GFA Share (exact % match)
  const allowedRetailPct = allowances.retailGfaSharePct.value;
  const proposedRetailPct = round1(
    (envelope.retailGfaSqm / Math.max(1, proposedGfaSqm)) * 100
  );
  const retailDeltaPct = round1(proposedRetailPct - allowedRetailPct);
  let retailStatus: ComplianceCheckStatus;
  if (Math.abs(retailDeltaPct) <= 0.15) {
    retailStatus = 'PASS';
  } else if (Math.abs(retailDeltaPct) <= 1.0) {
    retailStatus = 'WARN';
  } else {
    retailStatus = 'FAIL';
  }

  // 5. Residential GFA Share (within allowed non-retail allocation)
  const allowedResPct = allowances.residentialGfaSharePct.value;
  const proposedResPct = round1(
    (envelope.residentialGfaSqm / Math.max(1, proposedGfaSqm)) * 100
  );
  const proposedNonRetailPct = round1(
    (envelope.primaryUsesGfaSqm / Math.max(1, proposedGfaSqm)) * 100
  );
  const secondaryTowerPct = round1(
    ((envelope.hotelGfaSqm + envelope.officeGfaSqm) / Math.max(1, proposedGfaSqm)) * 100
  );
  let residentialStatus: ComplianceCheckStatus;
  if (proposedNonRetailPct > allowedResPct + 0.5) {
    residentialStatus = 'FAIL';
  } else if (secondaryTowerPct > 0.1 && proposedResPct < allowedResPct - 0.5) {
    residentialStatus = 'PASS';
  } else {
    residentialStatus = 'PASS';
  }

  // 6. Required Parking Bays vs. Provided Parking Bays
  const requiredBays = envelope.requiredParkingBays;
  const providedBays = envelope.parkingCapacityBays;
  const baySurplus = providedBays - requiredBays;
  const tightMarginThreshold = Math.max(4, Math.ceil(requiredBays * 0.04));
  let parkingStatus: ComplianceCheckStatus;
  if (baySurplus < 0) {
    parkingStatus = 'FAIL';
  } else if (baySurplus < tightMarginThreshold) {
    parkingStatus = 'WARN';
  } else {
    parkingStatus = 'PASS';
  }

  // 7. Total Height vs. DCAA / Master Developer Limit
  const activeCapM =
    assumptions.dcaaHeightCapM !== null
      ? Math.min(assumptions.dcaaHeightCapM, allowances.maxHeightMeters.value)
      : allowances.maxHeightMeters.value;
  const proposedHeightM = round1(envelope.totalHeightM);
  const heightDeltaM = round1(proposedHeightM - activeCapM);
  const isUnlimitedPendingNoc =
    assumptions.dcaaHeightCapM === null && !allowances.maxHeightMeters.locked;
  let heightStatus: ComplianceCheckStatus;
  if (proposedHeightM > activeCapM + 0.1) {
    heightStatus = 'FAIL';
  } else if (isUnlimitedPendingNoc) {
    heightStatus = 'WARN';
  } else {
    heightStatus = 'PASS';
  }

  const rows: ScorecardAuditRow[] = [
    {
      id: 'podium-coverage',
      parameter: 'Plot Coverage (Podium %)',
      allowedLabel: `≤ ${allowedPodiumPct.toFixed(0)}% (${fmtNum(limits.maxPodiumFootprintSqm, 0)} m²)`,
      proposedLabel: `${proposedPodiumPct.toFixed(1)}% (${fmtNum(envelope.netPodiumFootprintSqm, 0)} m²)`,
      varianceLabel:
        podiumDelta <= 0 ? `${podiumDelta.toFixed(1)}% headroom` : `+${podiumDelta.toFixed(1)}% over`,
      status: podiumStatus,
      provenanceNote: allowances.maxPodiumCoveragePct.locked
        ? 'Locked from Affection Plan'
        : 'Editable coverage assumption',
    },
    {
      id: 'tower-coverage',
      parameter: 'Plot Coverage (Tower %)',
      allowedLabel: `≤ ${allowedTowerPct.toFixed(0)}% (${fmtNum(limits.maxTowerFootprintSqm, 0)} m²)`,
      proposedLabel: `${proposedTowerPct.toFixed(1)}% (${fmtNum(envelope.governingTowerFootprintSqm, 0)} m²)`,
      varianceLabel:
        towerDelta <= 0 ? `${towerDelta.toFixed(1)}% headroom` : `+${towerDelta.toFixed(1)}% over`,
      status: towerStatus,
      provenanceNote: allowances.maxTowerCoveragePct.locked
        ? 'Locked from Affection Plan'
        : 'Editable coverage assumption',
    },
    {
      id: 'total-gfa-far',
      parameter: 'Total GFA vs. FAR Allowance',
      allowedLabel: `≤ ${fmtNum(allowedGfaSqm, 0)} m² (${limits.effectiveFar.toFixed(2)}× FAR)`,
      proposedLabel: `${fmtNum(proposedGfaSqm, 0)} m² (${proposedFar.toFixed(2)}× FAR)`,
      varianceLabel:
        Math.abs(gfaDeltaSqm) < 1
          ? 'Exact match (pending DCR FAR)'
          : gfaDeltaSqm > 0
            ? `+${fmtNum(gfaDeltaSqm, 0)} m² over cap`
            : `${fmtNum(gfaDeltaSqm, 0)} m² under cap`,
      status: gfaStatus,
      provenanceNote: isFarLocked
        ? 'Locked from Affection Plan'
        : 'Assumed FAR — verify via Master Developer DCR',
    },
    {
      id: 'retail-gfa-share',
      parameter: 'Retail GFA Share (Exact % Match)',
      allowedLabel: `${allowedRetailPct.toFixed(1)}% (${fmtNum(limits.allowedRetailGfaSqm, 0)} m²)`,
      proposedLabel: `${proposedRetailPct.toFixed(1)}% (${fmtNum(envelope.retailGfaSqm, 0)} m²)`,
      varianceLabel:
        Math.abs(retailDeltaPct) <= 0.15
          ? 'Exact % match'
          : `${retailDeltaPct > 0 ? '+' : ''}${retailDeltaPct.toFixed(1)}% drift`,
      status: retailStatus,
      provenanceNote: allowances.retailGfaSharePct.locked
        ? 'Mandatory PDF split locked'
        : 'Editable split assumption',
    },
    {
      id: 'residential-gfa-share',
      parameter: 'Residential GFA Share',
      allowedLabel: `≤ ${allowedResPct.toFixed(1)}% non-retail (${fmtNum(limits.allowedResidentialGfaSqm, 0)} m²)`,
      proposedLabel:
        secondaryTowerPct > 0.1
          ? `${proposedResPct.toFixed(1)}% Res + ${secondaryTowerPct.toFixed(1)}% Hotel/Off (${fmtNum(envelope.primaryUsesGfaSqm, 0)} m²)`
          : `${proposedResPct.toFixed(1)}% (${fmtNum(envelope.residentialGfaSqm, 0)} m²)`,
      varianceLabel:
        proposedNonRetailPct > allowedResPct + 0.5
          ? `+${(proposedNonRetailPct - allowedResPct).toFixed(1)}% over`
          : `${proposedNonRetailPct.toFixed(1)}% of ${allowedResPct.toFixed(1)}% cap`,
      status: residentialStatus,
      provenanceNote:
        secondaryTowerPct > 0.1
          ? `Non-retail split: ${assumptions.primaryUseSplit.residentialPct}% Res / ${assumptions.primaryUseSplit.hotelPct}% Hotel / ${assumptions.primaryUseSplit.officePct}% Off`
          : '100% of non-retail allowance allocated to Residential',
    },
    {
      id: 'parking-balance',
      parameter: 'Required Parking Bays vs. Provided',
      allowedLabel: `≥ ${requiredBays} bays required`,
      proposedLabel: `${providedBays} bays (${envelope.resolvedBasementLevels}B + ${envelope.resolvedPodiumLevels}P)`,
      varianceLabel:
        baySurplus >= 0
          ? `+${baySurplus} bay surplus`
          : `${baySurplus} bay shortfall`,
      status: parkingStatus,
      provenanceNote: envelope.unitMixResult
        ? 'Dubai unit-based standard + Retail + 10% visitor'
        : 'Trakhees GFA-based standard + 10% visitor',
    },
    {
      id: 'total-height-dcaa',
      parameter: 'Total Height vs. DCAA / Master Limit',
      allowedLabel: isUnlimitedPendingNoc
        ? `Unlimited (test ≤ ${activeCapM.toFixed(0)} m)`
        : `≤ ${activeCapM.toFixed(0)} m cap`,
      proposedLabel: `${proposedHeightM.toFixed(1)} m (${envelope.floorFormula})`,
      varianceLabel:
        heightDeltaM > 0.1
          ? `+${heightDeltaM.toFixed(1)} m breach`
          : isUnlimitedPendingNoc
            ? 'Requires DCAA Aviation NOC'
            : `${Math.abs(heightDeltaM).toFixed(1)} m clearance`,
      status: heightStatus,
      provenanceNote: isUnlimitedPendingNoc
        ? 'Affection Plan states Unlimited subject to DCAA NOC'
        : 'Checked against active DCAA / zoning cap',
    },
  ];

  const passCount = rows.filter((r) => r.status === 'PASS').length;
  const warnCount = rows.filter((r) => r.status === 'WARN').length;
  const failCount = rows.filter((r) => r.status === 'FAIL').length;

  const gates: EngineeringGateStatus = {
    conceptGate:
      failCount === 0
        ? {
            status: 'READY',
            headline: 'Concept Massing & Feasibility Ready',
            summary: `Derived from Affection Plan ${allowances.plotNumber.value} — ${passCount} PASS, ${warnCount} advisory WARN, 0 hard FAIL checks.`,
          }
        : {
            status: 'ACTION_REQUIRED',
            headline: `Concept Compliance Review Needed (${failCount} FAIL)`,
            summary: `${failCount} hard parameter${failCount > 1 ? 's exceed' : ' exceeds'} Affection Plan or active cap limits. Adjust FAR, unit mix, or height cap before issue.`,
          },
    authorityGate: {
      status: 'PENDING_VERIFICATION',
      headline: 'Pending Authority Verification',
      summary:
        'Mandatory statutory confirmations required before Detailed Design & Building Permit submission.',
      items: [
        {
          id: 'far-confirmation',
          title: 'FAR Confirmation Letter',
          authority: 'Master Developer (Nakheel / DCR)',
          reason: 'Confirms official permitted Total GFA and commercial/residential split.',
        },
        {
          id: 'dcaa-noc',
          title: 'DCAA Height NOC',
          authority: 'Dubai Civil Aviation Authority',
          reason: 'Establishes binding maximum elevation above DMD for tower crown.',
        },
        {
          id: 'soil-report',
          title: 'Geotechnical Soil Report',
          authority: 'Accredited Geo-Lab / Trakhees',
          reason: `Validates shoring, dewatering, and piling for ${envelope.resolvedBasementLevels}B substructure.`,
        },
        {
          id: 'dewa-rta-tis',
          title: 'DEWA / RTA Traffic Impact Study',
          authority: 'DEWA & RTA Dubai',
          reason: `Confirms utility load allocation and ingress/egress for ${envelope.parkingCapacityBays} bays.`,
        },
      ],
    },
  };

  return {
    rows,
    passCount,
    warnCount,
    failCount,
    gates,
  };
}

/**
 * Generates a canonical, 100%-reconciled floor-by-floor stack schedule ordered
 * bottom-to-top (Basements -> Ground -> Podiums -> Amenity -> Tower Floors)
 * shared by both the Print/PDF Brief and the Excel CSV export.
 */
export function buildFloorStackSchedule(
  _plot: PlotSourceData,
  assumptions: MassingAssumptions,
  envelope: PreliminaryEnvelopeEstimate,
  unitMixConfig: UnitMixConfig
): FloorStackSchedule {
  const rows: FloorScheduleRow[] = [];

  const basements = Math.max(0, envelope.resolvedBasementLevels);
  const podiums = Math.max(0, envelope.resolvedPodiumLevels);
  const towerFloors = Math.max(1, envelope.towerFloors);
  const basementHeightM = 3.2;

  // Allocate exact integer parking bays across basements + podium parking levels
  const podiumRetailFloors =
    podiums > 0 && envelope.podiumRetailGfaSqm > 50 ? 1 : 0;
  const podiumParkingFloors = Math.max(0, podiums - podiumRetailFloors);
  const parkingLevelWeights: number[] = [];
  for (let i = 0; i < basements; i++) {
    parkingLevelWeights.push(envelope.basementFootprintSqm * 0.92);
  }
  for (let i = 0; i < podiumParkingFloors; i++) {
    parkingLevelWeights.push(envelope.netPodiumFootprintSqm * 0.88);
  }
  // If podiums = 1 and it has retail + partial parking, allow leftover parking bays on P1
  const includeP1Parking = podiumParkingFloors === 0 && podiums > 0;
  if (includeP1Parking) {
    parkingLevelWeights.push(envelope.netPodiumFootprintSqm * 0.45);
  }

  const distributedBays = distributeIntegerWeighted(
    envelope.parkingCapacityBays,
    parkingLevelWeights
  );

  // 1. Substructure Basements (deepest first: B4 .. B1)
  for (let b = basements; b >= 1; b--) {
    const idx = basements - b;
    const buaSqm = round1(envelope.basementFootprintSqm);
    rows.push({
      levelCode: `B${b}`,
      zone: 'Substructure',
      primaryUse: 'Basement Parking & MEP',
      elevationM: round1(-b * basementHeightM),
      floorHeightM: basementHeightM,
      gfaSqm: 0,
      gfaSqft: 0,
      nsaSqm: 0,
      nsaSqft: 0,
      buaSqm,
      buaSqft: round1(buaSqm * SQM_TO_SQFT),
      studioUnits: 0,
      oneBrUnits: 0,
      twoBrUnits: 0,
      threeBrUnits: 0,
      retailShops: 0,
      totalUnits: 0,
      parkingBaysProvided: distributedBays[idx] ?? 0,
    });
  }

  // Retail shop distribution across Ground + Podium retail (exact sum conservation)
  const totalRetailShops =
    envelope.unitMixResult?.retailUnitsCount ??
    Math.max(
      1,
      Math.round((envelope.retailGfaSqm * 0.85) / Math.max(20, unitMixConfig.avgRetailShopSqm))
    );
  const retailGfaBuckets =
    podiumRetailFloors > 0
      ? [envelope.groundRetailGfaSqm, envelope.podiumRetailGfaSqm]
      : [envelope.retailGfaSqm];
  const distributedRetailShops = distributeIntegerWeighted(
    totalRetailShops,
    retailGfaBuckets
  );

  const retailEfficiency = 0.85;
  let runningElevationM = 0;

  // 2. Ground Retail Floor (G)
  const groundGfaSqm = round1(
    podiumRetailFloors > 0 ? envelope.groundRetailGfaSqm : envelope.retailGfaSqm
  );
  const groundNsaSqm = round1(groundGfaSqm * retailEfficiency);
  const groundBuaSqm = round1(Math.max(envelope.netPodiumFootprintSqm, groundGfaSqm));
  const groundShops = distributedRetailShops[0] ?? 0;

  rows.push({
    levelCode: 'G',
    zone: 'Podium',
    primaryUse: 'Ground Commercial Retail & Lobby',
    elevationM: round1(runningElevationM),
    floorHeightM: assumptions.floorToFloorGroundRetailM,
    gfaSqm: groundGfaSqm,
    gfaSqft: round1(groundGfaSqm * SQM_TO_SQFT),
    nsaSqm: groundNsaSqm,
    nsaSqft: round1(groundNsaSqm * SQM_TO_SQFT),
    buaSqm: groundBuaSqm,
    buaSqft: round1(groundBuaSqm * SQM_TO_SQFT),
    studioUnits: 0,
    oneBrUnits: 0,
    twoBrUnits: 0,
    threeBrUnits: 0,
    retailShops: groundShops,
    totalUnits: groundShops,
    parkingBaysProvided: 0,
  });
  runningElevationM += assumptions.floorToFloorGroundRetailM;

  // 3. Podium Floors (P1 .. Pn)
  for (let p = 1; p <= podiums; p++) {
    const isRetailPodium = p === 1 && podiumRetailFloors === 1;
    const pGfaSqm = isRetailPodium ? round1(envelope.podiumRetailGfaSqm) : 0;
    const pNsaSqm = isRetailPodium ? round1(pGfaSqm * retailEfficiency) : 0;
    const pBuaSqm = round1(envelope.netPodiumFootprintSqm);
    const pShops = isRetailPodium ? (distributedRetailShops[1] ?? 0) : 0;
    let pBays = 0;
    if (isRetailPodium && includeP1Parking) {
      pBays = distributedBays[basements] ?? 0;
    } else if (!isRetailPodium) {
      const parkIdx = basements + (p - 1 - podiumRetailFloors);
      pBays = distributedBays[parkIdx] ?? 0;
    }

    rows.push({
      levelCode: `P${p}`,
      zone: 'Podium',
      primaryUse: isRetailPodium
        ? pBays > 0
          ? 'Podium Retail & Structured Parking'
          : 'Podium Retail Gallery'
        : 'Structured Podium Parking',
      elevationM: round1(runningElevationM),
      floorHeightM: assumptions.floorToFloorPodiumM,
      gfaSqm: pGfaSqm,
      gfaSqft: round1(pGfaSqm * SQM_TO_SQFT),
      nsaSqm: pNsaSqm,
      nsaSqft: round1(pNsaSqm * SQM_TO_SQFT),
      buaSqm: pBuaSqm,
      buaSqft: round1(pBuaSqm * SQM_TO_SQFT),
      studioUnits: 0,
      oneBrUnits: 0,
      twoBrUnits: 0,
      threeBrUnits: 0,
      retailShops: pShops,
      totalUnits: pShops,
      parkingBaysProvided: pBays,
    });
    runningElevationM += assumptions.floorToFloorPodiumM;
  }

  // 4. Amenity / Landscape Transfer Deck
  const amenityBuaSqm = round1(envelope.netPodiumFootprintSqm * 0.25);
  rows.push({
    levelCode: 'AMN',
    zone: 'Amenity',
    primaryUse: 'Amenity Deck, Pool & Transfer Slab',
    elevationM: round1(runningElevationM),
    floorHeightM: assumptions.floorToFloorAmenityM,
    gfaSqm: 0,
    gfaSqft: 0,
    nsaSqm: 0,
    nsaSqft: 0,
    buaSqm: amenityBuaSqm,
    buaSqft: round1(amenityBuaSqm * SQM_TO_SQFT),
    studioUnits: 0,
    oneBrUnits: 0,
    twoBrUnits: 0,
    threeBrUnits: 0,
    retailShops: 0,
    totalUnits: 0,
    parkingBaysProvided: 0,
  });
  runningElevationM += assumptions.floorToFloorAmenityM;

  // 5. Tower Floors (F1 .. Fn)
  const coreEfficiency = 1 - unitMixConfig.coreAreaPct / 100;
  const resFloors = envelope.unitMixResult
    ? Math.min(towerFloors, Math.max(0, envelope.unitMixResult.residentialTowerFloors))
    : Math.max(
        1,
        Math.round(
          towerFloors *
            (envelope.residentialGfaSqm / Math.max(1, envelope.primaryUsesGfaSqm))
        )
      );

  const nonResTowerFloors = Math.max(0, towerFloors - resFloors);
  const hotelFloors =
    nonResTowerFloors > 0 && envelope.hotelGfaSqm + envelope.officeGfaSqm > 0
      ? Math.round(
          nonResTowerFloors *
            (envelope.hotelGfaSqm /
              Math.max(1, envelope.hotelGfaSqm + envelope.officeGfaSqm))
        )
      : 0;
  const officeFloors = Math.max(0, nonResTowerFloors - hotelFloors);

  const getMixTotal = (key: UnitTypeKey): number => {
    const row = envelope.unitMixResult?.unitRows.find((r) => r.key === key);
    return row ? row.totalTowerUnits : 0;
  };

  const studioByFloor = distributeInteger(getMixTotal('studio'), resFloors);
  const oneBrByFloor = distributeInteger(getMixTotal('oneBr'), resFloors);
  const twoBrByFloor = distributeInteger(getMixTotal('twoBr'), resFloors);
  const threeBrByFloor = distributeInteger(getMixTotal('threeBr'), resFloors);

  const typicalTowerGfaSqm = envelope.towerGfaSqm / towerFloors;
  const towerBuaFactor = 1.06;

  // Track exact running sums so the final tower floor absorbs sub-m² rounding cleanly
  let towerGfaUsed = 0;
  const targetTowerNsa = Math.max(
    0,
    envelope.netSellableAreaSqm - (groundNsaSqm + (podiumRetailFloors > 0 ? round1(envelope.podiumRetailGfaSqm * retailEfficiency) : 0))
  );
  let towerNsaUsed = 0;

  // Compute remaining BUA budget across tower floors so total BUA reconciles tightly
  const preTowerBua = rows.reduce((s, r) => s + r.buaSqm, 0);
  const targetTowerBuaTotal = Math.max(
    envelope.towerGfaSqm,
    envelope.totalBuaSqm - preTowerBua
  );
  let towerBuaUsed = 0;

  for (let f = 1; f <= towerFloors; f++) {
    const isLastTowerFloor = f === towerFloors;
    const gfaSqm = isLastTowerFloor
      ? round1(Math.max(0, envelope.towerGfaSqm - towerGfaUsed))
      : round1(typicalTowerGfaSqm);
    towerGfaUsed += gfaSqm;

    const idealNsa = round1(gfaSqm * coreEfficiency);
    const nsaSqm = isLastTowerFloor
      ? round1(Math.max(0, targetTowerNsa - towerNsaUsed))
      : idealNsa;
    towerNsaUsed += nsaSqm;

    const idealBua = round1(targetTowerBuaTotal / towerFloors);
    const buaSqm = isLastTowerFloor
      ? round1(Math.max(gfaSqm, targetTowerBuaTotal - towerBuaUsed))
      : round1(Math.max(gfaSqm * towerBuaFactor, idealBua));
    towerBuaUsed += buaSqm;

    let primaryUse: string;
    let studio = 0;
    let oneBr = 0;
    let twoBr = 0;
    let threeBr = 0;

    if (f <= officeFloors) {
      primaryUse = 'Tower Commercial Office';
    } else if (f <= officeFloors + hotelFloors) {
      primaryUse = 'Tower Serviced Hotel';
    } else {
      const resIdx = f - (officeFloors + hotelFloors) - 1;
      primaryUse = 'Tower Typical Residential';
      studio = studioByFloor[resIdx] ?? 0;
      oneBr = oneBrByFloor[resIdx] ?? 0;
      twoBr = twoBrByFloor[resIdx] ?? 0;
      threeBr = threeBrByFloor[resIdx] ?? 0;
    }

    const totalUnits = studio + oneBr + twoBr + threeBr;
    rows.push({
      levelCode: `F${f}`,
      zone: 'Tower',
      primaryUse,
      elevationM: round1(runningElevationM),
      floorHeightM: assumptions.floorToFloorTowerM,
      gfaSqm,
      gfaSqft: round1(gfaSqm * SQM_TO_SQFT),
      nsaSqm,
      nsaSqft: round1(nsaSqm * SQM_TO_SQFT),
      buaSqm,
      buaSqft: round1(buaSqm * SQM_TO_SQFT),
      studioUnits: studio,
      oneBrUnits: oneBr,
      twoBrUnits: twoBr,
      threeBrUnits: threeBr,
      retailShops: 0,
      totalUnits,
      parkingBaysProvided: 0,
    });
    runningElevationM += assumptions.floorToFloorTowerM;
  }

  const totals: FloorScheduleTotals = {
    floorCount: rows.length,
    totalHeightM: round1(envelope.totalHeightM),
    gfaSqm: round1(rows.reduce((s, r) => s + r.gfaSqm, 0)),
    gfaSqft: round1(rows.reduce((s, r) => s + r.gfaSqft, 0)),
    nsaSqm: round1(rows.reduce((s, r) => s + r.nsaSqm, 0)),
    nsaSqft: round1(rows.reduce((s, r) => s + r.nsaSqft, 0)),
    buaSqm: round1(rows.reduce((s, r) => s + r.buaSqm, 0)),
    buaSqft: round1(rows.reduce((s, r) => s + r.buaSqft, 0)),
    studioUnits: rows.reduce((s, r) => s + r.studioUnits, 0),
    oneBrUnits: rows.reduce((s, r) => s + r.oneBrUnits, 0),
    twoBrUnits: rows.reduce((s, r) => s + r.twoBrUnits, 0),
    threeBrUnits: rows.reduce((s, r) => s + r.threeBrUnits, 0),
    retailShops: rows.reduce((s, r) => s + r.retailShops, 0),
    totalUnits: rows.reduce((s, r) => s + r.totalUnits, 0),
    parkingBaysProvided: rows.reduce((s, r) => s + r.parkingBaysProvided, 0),
  };

  return { rows, totals };
}

/**
 * Builds the executive Area Reconciliation (GFA / NSA / BUA) summary table
 * across Retail, Residential, Hotel, Office, and Non-GFA Parking/Substructure BUA.
 */
export function buildAreaReconciliation(
  envelope: PreliminaryEnvelopeEstimate,
  unitMixConfig: UnitMixConfig
): AreaReconciliationSummary {
  const totalGfaSqm = round1(envelope.estimatedTotalGfaSqm);
  const resEff = 1 - unitMixConfig.coreAreaPct / 100;

  const retailGfa = round1(envelope.retailGfaSqm);
  const retailNsa = round1(retailGfa * 0.85);
  const retailBua = round1(retailGfa * 1.12);

  const resGfa = round1(envelope.residentialGfaSqm);
  const resNsa = round1(resGfa * resEff);
  const resBua = round1(resGfa * 1.08);

  const hotelGfa = round1(envelope.hotelGfaSqm);
  const hotelNsa = round1(hotelGfa * 0.78);
  const hotelBua = round1(hotelGfa * 1.1);

  const officeGfa = round1(envelope.officeGfaSqm);
  const officeNsa = round1(officeGfa * 0.82);
  const officeBua = round1(officeGfa * 1.08);

  const nonGfaParkingBua = round1(
    Math.max(0, envelope.totalBuaSqm - (retailBua + resBua + hotelBua + officeBua))
  );

  const makeRow = (
    category: string,
    gfaSqm: number,
    nsaSqm: number,
    buaSqm: number
  ): AreaReconciliationRow => ({
    category,
    gfaSqm,
    gfaSqft: round1(gfaSqm * SQM_TO_SQFT),
    nsaSqm,
    nsaSqft: round1(nsaSqm * SQM_TO_SQFT),
    buaSqm,
    buaSqft: round1(buaSqm * SQM_TO_SQFT),
    efficiencyPct: gfaSqm > 0 ? round1((nsaSqm / gfaSqm) * 100) : null,
    shareOfGfaPct: totalGfaSqm > 0 && gfaSqm > 0 ? round1((gfaSqm / totalGfaSqm) * 100) : null,
  });

  const rows: AreaReconciliationRow[] = [
    makeRow('Commercial Retail (Ground + Podium)', retailGfa, retailNsa, retailBua),
    makeRow('Residential Tower Apartments', resGfa, resNsa, resBua),
  ];

  if (hotelGfa > 0) {
    rows.push(makeRow('Serviced Hotel Suites', hotelGfa, hotelNsa, hotelBua));
  }
  if (officeGfa > 0) {
    rows.push(makeRow('Commercial Office Floors', officeGfa, officeNsa, officeBua));
  }

  rows.push(
    makeRow(
      `Parking, Core, Amenity & MEP (Non-GFA BUA)`,
      0,
      0,
      nonGfaParkingBua
    )
  );

  const totalNsaSqm = round1(rows.reduce((s, r) => s + r.nsaSqm, 0));
  const totalBuaSqm = round1(rows.reduce((s, r) => s + r.buaSqm, 0));

  return {
    rows,
    totalGfaSqm,
    totalGfaSqft: round1(totalGfaSqm * SQM_TO_SQFT),
    totalNsaSqm,
    totalNsaSqft: round1(totalNsaSqm * SQM_TO_SQFT),
    totalBuaSqm,
    totalBuaSqft: round1(totalBuaSqm * SQM_TO_SQFT),
    overallEfficiencyPct:
      totalGfaSqm > 0 ? round1((totalNsaSqm / totalGfaSqm) * 100) : 0,
    gfaToBuaRatioPct:
      totalBuaSqm > 0 ? round1((totalGfaSqm / totalBuaSqm) * 100) : 0,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an Excel-ready UTF-8 BOM RFC-4180 CSV containing floor-by-floor GFA,
 * NSA, BUA in both m² and sq. ft., plus Studio / 1-BR / 2-BR / 3-BR / Retail
 * unit counts and provided parking bays, ending with a reconciled TOTAL row.
 */
export function buildScheduleCsv(
  schedule: FloorStackSchedule,
  plot: PlotSourceData,
  envelope: PreliminaryEnvelopeEstimate
): string {
  const headers = [
    'Plot ID',
    'Level',
    'Zone',
    'Primary Use',
    'Elevation (m)',
    'Floor Height (m)',
    'GFA (m2)',
    'GFA (sq. ft.)',
    'NSA (m2)',
    'NSA (sq. ft.)',
    'BUA (m2)',
    'BUA (sq. ft.)',
    'Studio Units',
    '1-BR Units',
    '2-BR Units',
    '3-BR Units',
    'Retail Shops',
    'Total Units',
    'Parking Bays Provided',
  ];

  const plotId = plot.plotNumber ?? plot.name;
  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const row of schedule.rows) {
    lines.push(
      [
        plotId,
        row.levelCode,
        row.zone,
        row.primaryUse,
        row.elevationM.toFixed(1),
        row.floorHeightM.toFixed(1),
        row.gfaSqm.toFixed(1),
        row.gfaSqft.toFixed(1),
        row.nsaSqm.toFixed(1),
        row.nsaSqft.toFixed(1),
        row.buaSqm.toFixed(1),
        row.buaSqft.toFixed(1),
        row.studioUnits,
        row.oneBrUnits,
        row.twoBrUnits,
        row.threeBrUnits,
        row.retailShops,
        row.totalUnits,
        row.parkingBaysProvided,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const t = schedule.totals;
  lines.push(
    [
      plotId,
      'TOTAL',
      envelope.floorFormula,
      `${t.floorCount} Structural Levels`,
      '',
      t.totalHeightM.toFixed(1),
      t.gfaSqm.toFixed(1),
      t.gfaSqft.toFixed(1),
      t.nsaSqm.toFixed(1),
      t.nsaSqft.toFixed(1),
      t.buaSqm.toFixed(1),
      t.buaSqft.toFixed(1),
      t.studioUnits,
      t.oneBrUnits,
      t.twoBrUnits,
      t.threeBrUnits,
      t.retailShops,
      t.totalUnits,
      t.parkingBaysProvided,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  // Prefix UTF-8 BOM so Microsoft Excel parses m² / special characters cleanly
  return '\uFEFF' + lines.join('\r\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a standalone, print-ready HTML Concept Massing Brief containing
 * the live 3D snapshot, Engineering Gate Status, Compliance Scorecard,
 * Area Reconciliation, Floor Stack Schedule, and Unit Mix table.
 */
export function buildStandaloneBriefHtml(payload: ConceptBriefExportPayload): string {
  const {
    plot,
    allowances,
    envelope,
    scorecard,
    schedule,
    reconciliation,
    snapshotDataUrl,
    generatedAtIso,
  } = payload;

  const plotTitle = escapeHtml(allowances.plotNumber.value || plot.name);
  const dateLabel = escapeHtml(generatedAtIso.slice(0, 10));
  const unitMixRows = envelope.unitMixResult?.unitRows ?? [];

  const statusColor = (s: ComplianceCheckStatus) =>
    s === 'PASS'
      ? 'background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;'
      : s === 'WARN'
        ? 'background:#fffbeb;color:#92400e;border:1px solid #fde68a;'
        : 'background:#fef2f2;color:#991b1b;border:1px solid #fecaca;';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Concept Massing Brief — ${plotTitle}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #ffffff; margin: 0; padding: 24px; font-size: 11px; line-height: 1.45; }
  .sheet { max-width: 960px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 4px 0; letter-spacing: -0.02em; }
  h2 { font-size: 13px; margin: 20px 0 8px 0; padding-bottom: 4px; border-bottom: 1px solid #cbd5e1; text-transform: none; }
  .meta { color: #475569; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; }
  .gates { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 14px 0; }
  .gate { padding: 10px 12px; border-radius: 6px; border: 1px solid #cbd5e1; }
  .gate-green { background: #ecfdf5; border-color: #6ee7b7; }
  .gate-red { background: #fef2f2; border-color: #fca5a5; }
  .gate-amber { background: #fffbeb; border-color: #fcd34d; }
  .snapshot { width: 100%; max-height: 280px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 6px; background: #cfd8e0; margin: 10px 0; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 10px; }
  th, td { padding: 5px 7px; border-bottom: 1px solid #e2e8f0; text-align: left; }
  th { background: #f8fafc; font-weight: 600; color: #334155; }
  td.num, th.num { text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
  tr.total td { font-weight: 700; background: #f1f5f9; border-top: 1.5px solid #94a3b8; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-family: ui-monospace, monospace; font-size: 9px; }
</style>
</head>
<body>
<div class="sheet">
  <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:10px;">
    <div>
      <div class="meta">ParcelAlign · Architectural Feasibility &amp; Compliance Brief</div>
      <h1>Concept Massing Brief — ${plotTitle}</h1>
      <div class="meta">Plot Area: ${fmtNum(allowances.plotAreaSqm.value, 2)} m² (${fmtNum(allowances.plotAreaSqm.value * SQM_TO_SQFT, 0)} sq. ft.) · Stack: ${escapeHtml(envelope.floorFormula)} · Total Height: ${envelope.totalHeightM.toFixed(1)} m</div>
    </div>
    <div class="meta">Issued ${dateLabel}</div>
  </div>

  <div class="gates">
    <div class="gate ${scorecard.gates.conceptGate.status === 'READY' ? 'gate-green' : 'gate-red'}">
      <strong>${escapeHtml(scorecard.gates.conceptGate.headline)}</strong>
      <div style="margin-top:4px;color:#334155;">${escapeHtml(scorecard.gates.conceptGate.summary)}</div>
    </div>
    <div class="gate gate-amber">
      <strong>${escapeHtml(scorecard.gates.authorityGate.headline)}</strong>
      <div style="margin-top:4px;color:#334155;">${scorecard.gates.authorityGate.items.map((i) => escapeHtml(i.title)).join(' · ')}</div>
    </div>
  </div>

  ${snapshotDataUrl ? `<h2>01. Live 3D Compliant Massing Snapshot</h2><img class="snapshot" src="${snapshotDataUrl}" alt="3D Compliant Massing Model for ${plotTitle}" />` : ''}

  <h2>02. Compliance Audit Matrix (Allowed vs. Proposed)</h2>
  <table>
    <thead>
      <tr><th>Parameter</th><th>Allowed (Affection Plan)</th><th>Proposed (Current Model)</th><th>Variance</th><th>Status</th></tr>
    </thead>
    <tbody>
      ${scorecard.rows
        .map(
          (r) =>
            `<tr><td><strong>${escapeHtml(r.parameter)}</strong></td><td>${escapeHtml(r.allowedLabel)}</td><td>${escapeHtml(r.proposedLabel)}</td><td>${escapeHtml(r.varianceLabel)}</td><td><span class="badge" style="${statusColor(r.status)}">${r.status}</span></td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <h2>03. Area Reconciliation (GFA / NSA / BUA)</h2>
  <table>
    <thead>
      <tr><th>Component</th><th class="num">GFA (m²)</th><th class="num">GFA (sq. ft.)</th><th class="num">NSA (m²)</th><th class="num">BUA (m²)</th><th class="num">Efficiency</th></tr>
    </thead>
    <tbody>
      ${reconciliation.rows
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.category)}</td><td class="num">${fmtNum(r.gfaSqm, 0)}</td><td class="num">${fmtNum(r.gfaSqft, 0)}</td><td class="num">${fmtNum(r.nsaSqm, 0)}</td><td class="num">${fmtNum(r.buaSqm, 0)}</td><td class="num">${r.efficiencyPct !== null ? `${r.efficiencyPct.toFixed(0)}%` : '—'}</td></tr>`
        )
        .join('')}
      <tr class="total"><td>Total Project Area</td><td class="num">${fmtNum(reconciliation.totalGfaSqm, 0)}</td><td class="num">${fmtNum(reconciliation.totalGfaSqft, 0)}</td><td class="num">${fmtNum(reconciliation.totalNsaSqm, 0)}</td><td class="num">${fmtNum(reconciliation.totalBuaSqm, 0)}</td><td class="num">${reconciliation.overallEfficiencyPct.toFixed(0)}%</td></tr>
    </tbody>
  </table>

  <h2>04. Unit Mix &amp; Parking Schedule</h2>
  <table>
    <thead>
      <tr><th>Unit Type</th><th class="num">Mix %</th><th class="num">Avg NSA (m²)</th><th class="num">Units / Floor</th><th class="num">Total Units</th><th class="num">Parking Bays</th></tr>
    </thead>
    <tbody>
      ${unitMixRows
        .map(
          (u) =>
            `<tr><td>${escapeHtml(u.label)}</td><td class="num">${u.mixPct}%</td><td class="num">${fmtNum(u.avgSizeSqm, 0)}</td><td class="num">${u.unitsPerTypicalFloor}</td><td class="num">${u.totalTowerUnits}</td><td class="num">${u.parkingBaysRequired.toFixed(1)}</td></tr>`
        )
        .join('')}
      <tr><td>Retail Shops (30% Locked GFA)</td><td class="num">30%</td><td class="num">${fmtNum(payload.unitMixConfig.avgRetailShopSqm, 0)}</td><td class="num">—</td><td class="num">${schedule.totals.retailShops}</td><td class="num">${envelope.parkingBreakdown.retailBays}</td></tr>
      <tr class="total"><td>Total Units &amp; Required Bays (incl. 10% Visitor)</td><td class="num">100%</td><td class="num">—</td><td class="num">${envelope.unitMixResult?.totalUnitsPerFloor ?? '—'}</td><td class="num">${schedule.totals.totalUnits}</td><td class="num">${envelope.requiredParkingBays} req / ${envelope.parkingCapacityBays} prov</td></tr>
    </tbody>
  </table>

  <h2>05. Floor Stack Schedule (Floor-by-Floor)</h2>
  <table>
    <thead>
      <tr><th>Level</th><th>Zone</th><th>Primary Use</th><th class="num">Elev (m)</th><th class="num">GFA (m²)</th><th class="num">NSA (m²)</th><th class="num">BUA (m²)</th><th class="num">Units</th><th class="num">Bays</th></tr>
    </thead>
    <tbody>
      ${schedule.rows
        .map(
          (f) =>
            `<tr><td><strong>${escapeHtml(f.levelCode)}</strong></td><td>${escapeHtml(f.zone)}</td><td>${escapeHtml(f.primaryUse)}</td><td class="num">${f.elevationM.toFixed(1)}</td><td class="num">${fmtNum(f.gfaSqm, 0)}</td><td class="num">${fmtNum(f.nsaSqm, 0)}</td><td class="num">${fmtNum(f.buaSqm, 0)}</td><td class="num">${f.totalUnits}</td><td class="num">${f.parkingBaysProvided}</td></tr>`
        )
        .join('')}
      <tr class="total"><td colspan="4">TOTAL (${escapeHtml(envelope.floorFormula)})</td><td class="num">${fmtNum(schedule.totals.gfaSqm, 0)}</td><td class="num">${fmtNum(schedule.totals.nsaSqm, 0)}</td><td class="num">${fmtNum(schedule.totals.buaSqm, 0)}</td><td class="num">${schedule.totals.totalUnits}</td><td class="num">${schedule.totals.parkingBaysProvided}</td></tr>
    </tbody>
  </table>
</div>
</body>
</html>`;
}
