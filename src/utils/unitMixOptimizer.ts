export type UnitTypeKey = 'studio' | 'oneBr' | 'twoBr' | 'threeBr';
export type AreaUnit = 'sqm' | 'sqft';

export const SQFT_PER_SQM = 10.7639104;

export interface UnitMixPercentages {
  studio: number;
  oneBr: number;
  twoBr: number;
  threeBr: number;
}

export interface UnitAvgSizesSqm {
  studio: number;
  oneBr: number;
  twoBr: number;
  threeBr: number;
}

export interface UnitMixConfig {
  mixPct: UnitMixPercentages;
  avgSizeSqm: UnitAvgSizesSqm;
  avgRetailShopSqm: number;
  coreAreaPct: number;
  areaUnit: AreaUnit;
  autoBalanceParkingStack: boolean;
}

export interface UnitTypeMetadata {
  key: UnitTypeKey;
  label: string;
  shortLabel: string;
  parkingBaysPerUnit: number;
  defaultMixPct: number;
  defaultAvgSizeSqm: number;
  minSizeSqm: number;
  maxSizeSqm: number;
  accentHex: string;
  fillHex: string;
  strokeHex: string;
}

export const UNIT_TYPE_METADATA: UnitTypeMetadata[] = [
  {
    key: 'studio',
    label: 'Studio',
    shortLabel: 'Studio',
    parkingBaysPerUnit: 1.0,
    defaultMixPct: 25,
    defaultAvgSizeSqm: 42,
    minSizeSqm: 26,
    maxSizeSqm: 75,
    accentHex: '#d97706',
    fillHex: '#fef3c7',
    strokeHex: '#d97706',
  },
  {
    key: 'oneBr',
    label: '1-Bedroom',
    shortLabel: '1-BR',
    parkingBaysPerUnit: 1.0,
    defaultMixPct: 40,
    defaultAvgSizeSqm: 72,
    minSizeSqm: 48,
    maxSizeSqm: 130,
    accentHex: '#1d5b8a',
    fillHex: '#dbeafe',
    strokeHex: '#1d5b8a',
  },
  {
    key: 'twoBr',
    label: '2-Bedroom',
    shortLabel: '2-BR',
    parkingBaysPerUnit: 1.5,
    defaultMixPct: 25,
    defaultAvgSizeSqm: 112,
    minSizeSqm: 80,
    maxSizeSqm: 200,
    accentHex: '#0f766e',
    fillHex: '#ccfbf1',
    strokeHex: '#0f766e',
  },
  {
    key: 'threeBr',
    label: '3-Bedroom',
    shortLabel: '3-BR',
    parkingBaysPerUnit: 2.0,
    defaultMixPct: 10,
    defaultAvgSizeSqm: 155,
    minSizeSqm: 115,
    maxSizeSqm: 340,
    accentHex: '#4338ca',
    fillHex: '#e0e7ff',
    strokeHex: '#4338ca',
  },
];

export const UNIT_TYPE_KEYS: UnitTypeKey[] = ['studio', 'oneBr', 'twoBr', 'threeBr'];

export const DUBAI_PARKING_BAYS_PER_UNIT: Record<UnitTypeKey, number> = {
  studio: 1.0,
  oneBr: 1.0,
  twoBr: 1.5,
  threeBr: 2.0,
};

export interface UnitTypeScheduleRow {
  key: UnitTypeKey;
  label: string;
  shortLabel: string;
  mixPct: number;
  avgSizeSqm: number;
  parkingBaysPerUnit: number;
  unitsPerTypicalFloor: number;
  totalTowerUnits: number;
  typicalFloorNsaSqm: number;
  totalTowerNsaSqm: number;
  parkingBaysRequired: number;
}

export interface TypicalFloorBlockSpec {
  id: string;
  typeKey: UnitTypeKey;
  shortLabel: string;
  areaSqm: number;
  weight: number;
  indexWithinType: number;
}

export interface ClosedLoopStackSolution {
  resolvedPodiumLevels: number;
  resolvedBasementLevels: number;
  podiumDeltaFromBaseline: number;
  basementDeltaFromBaseline: number;
  spilledToBasementForDcaa: boolean;
  spilledToBasementForPodiumCap: boolean;
  maxPodiumsAllowedByDcaa: number;
  autoStackSummary: string;
}

export interface UnitMixOptimizationResult {
  normalizedMixPct: UnitMixPercentages;
  coreAreaPct: number;
  sellableEfficiencyPct: number;
  typicalFloorGrossSqm: number;
  coreAreaSqm: number;
  sellableFloorAreaSqm: number;
  allocatedFloorNsaSqm: number;
  floorPlateUtilizationPct: number;
  weightedAvgUnitSqm: number;
  residentialTowerFloors: number;
  totalUnitsPerFloor: number;
  totalResidentialUnits: number;
  unitRows: UnitTypeScheduleRow[];
  typicalFloorBlocks: TypicalFloorBlockSpec[];
  retailNsaSqm: number;
  avgRetailShopSqm: number;
  retailUnitsCount: number;
  residentialParkingBays: number;
  retailParkingBays: number;
  hotelParkingBays: number;
  officeParkingBays: number;
  visitorBufferBays: number;
  totalRequiredParkingBays: number;
  requiredParkingBuaSqm: number;
  stackSolution: ClosedLoopStackSolution;
}

export function createDefaultUnitMixConfig(): UnitMixConfig {
  return {
    mixPct: {
      studio: 25,
      oneBr: 40,
      twoBr: 25,
      threeBr: 10,
    },
    avgSizeSqm: {
      studio: 42,
      oneBr: 72,
      twoBr: 112,
      threeBr: 155,
    },
    avgRetailShopSqm: 85,
    coreAreaPct: 17,
    areaUnit: 'sqm',
    autoBalanceParkingStack: true,
  };
}

export function sqmToDisplayArea(sqm: number, unit: AreaUnit): number {
  return unit === 'sqft' ? sqm * SQFT_PER_SQM : sqm;
}

export function displayAreaToSqm(value: number, unit: AreaUnit): number {
  return unit === 'sqft' ? value / SQFT_PER_SQM : value;
}

export function formatAreaValue(sqm: number, unit: AreaUnit, decimals = 0): string {
  const val = sqmToDisplayArea(sqm, unit);
  const formatted = val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return unit === 'sqft' ? `${formatted} sq. ft.` : `${formatted} m²`;
}

/**
 * Normalizes any four unit-mix weights into integer percentages that sum strictly to 100.
 */
export function normalizeUnitMixPercentages(mix: UnitMixPercentages): UnitMixPercentages {
  const raw = UNIT_TYPE_KEYS.map((k) => Math.max(0, Number.isFinite(mix[k]) ? mix[k] : 0));
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum <= 0.001) {
    return { studio: 25, oneBr: 40, twoBr: 25, threeBr: 10 };
  }

  const exact = raw.map((v) => (v / sum) * 100);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i++) {
    floors[order[i].idx] += 1;
    remainder -= 1;
  }

  return {
    studio: floors[0],
    oneBr: floors[1],
    twoBr: floors[2],
    threeBr: floors[3],
  };
}

/**
 * Updates one unit-mix slider to `nextPct` (0..100) and proportionally redistributes
 * the remaining percentage across the other three unit types so the sum always equals 100%.
 */
export function updateUnitMixPercentage(
  current: UnitMixPercentages,
  changedKey: UnitTypeKey,
  nextPct: number
): UnitMixPercentages {
  const clamped = Math.max(0, Math.min(100, Math.round(nextPct)));
  const remaining = 100 - clamped;
  const otherKeys = UNIT_TYPE_KEYS.filter((k) => k !== changedKey);
  const otherSum = otherKeys.reduce((acc, k) => acc + Math.max(0, current[k]), 0);

  const next: UnitMixPercentages = {
    studio: current.studio,
    oneBr: current.oneBr,
    twoBr: current.twoBr,
    threeBr: current.threeBr,
  };
  next[changedKey] = clamped;

  if (remaining === 0) {
    for (const k of otherKeys) next[k] = 0;
    return next;
  }

  if (otherSum <= 0) {
    const base = Math.floor(remaining / otherKeys.length);
    let rem = remaining - base * otherKeys.length;
    for (const k of otherKeys) {
      next[k] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    return next;
  }

  const exacts = otherKeys.map((k) => ({
    key: k,
    exact: (Math.max(0, current[k]) / otherSum) * remaining,
  }));
  const floors = exacts.map((item) => ({
    key: item.key,
    val: Math.floor(item.exact),
    frac: item.exact - Math.floor(item.exact),
  }));

  let rem = remaining - floors.reduce((a, b) => a + b.val, 0);
  const byFrac = [...floors].sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < byFrac.length && rem > 0; i++) {
    byFrac[i].val += 1;
    rem -= 1;
  }

  for (const item of floors) {
    next[item.key] = item.val;
  }
  return next;
}

/**
 * Allocates integer counts across the four unit types using Hamilton's largest-remainder method
 * so every active mix type receives proportional whole units summing exactly to `totalCount`.
 */
function allocateIntegerUnits(
  totalCount: number,
  mix: UnitMixPercentages
): Record<UnitTypeKey, number> {
  const result: Record<UnitTypeKey, number> = {
    studio: 0,
    oneBr: 0,
    twoBr: 0,
    threeBr: 0,
  };
  if (totalCount <= 0) return result;

  const exacts = UNIT_TYPE_KEYS.map((key) => ({
    key,
    exact: (mix[key] / 100) * totalCount,
  }));

  let allocated = 0;
  for (const item of exacts) {
    const f = Math.floor(item.exact);
    result[item.key] = f;
    allocated += f;
  }

  let rem = totalCount - allocated;
  const remainders = exacts
    .filter((item) => mix[item.key] > 0)
    .map((item) => ({ key: item.key, frac: item.exact - result[item.key] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainders.length && rem > 0; i++) {
    result[remainders[i].key] += 1;
    rem -= 1;
  }

  return result;
}

export interface UnitMixOptimizerInputs {
  plotAreaSqm: number;
  netPodiumFootprintSqm: number;
  governingTowerFootprintSqm: number;
  retailGfaSqm: number;
  podiumRetailGfaSqm: number;
  residentialGfaSqm: number;
  hotelGfaSqm: number;
  officeGfaSqm: number;
  towerFloors: number;
  baselineBasementLevels: number;
  baselinePodiumLevels: number;
  floorToFloorGroundRetailM: number;
  floorToFloorPodiumM: number;
  floorToFloorAmenityM: number;
  floorToFloorTowerM: number;
  dcaaHeightCapM: number | null;
}

/**
 * Computes closed-loop Residential unit counts (per typical floor & total tower),
 * Retail shop counts, Dubai unit-based parking bays, and automatic Podium-first -> Basement-spill
 * stack levels wired directly back into the Building Stack and 3D Massing engine.
 */
export function computeUnitMixOptimization(
  inputs: UnitMixOptimizerInputs,
  config: UnitMixConfig
): UnitMixOptimizationResult {
  const normalizedMixPct = normalizeUnitMixPercentages(config.mixPct);
  const coreAreaPct = Math.max(12, Math.min(24, config.coreAreaPct));
  const sellableEfficiencyPct = 100 - coreAreaPct;
  const efficiencyFactor = sellableEfficiencyPct / 100;

  const avgSizeSqm: UnitAvgSizesSqm = {
    studio: Math.max(20, Math.min(120, config.avgSizeSqm.studio)),
    oneBr: Math.max(35, Math.min(200, config.avgSizeSqm.oneBr)),
    twoBr: Math.max(60, Math.min(280, config.avgSizeSqm.twoBr)),
    threeBr: Math.max(90, Math.min(450, config.avgSizeSqm.threeBr)),
  };

  const typicalFloorGrossSqm = Math.max(1, inputs.governingTowerFootprintSqm);
  const coreAreaSqm = typicalFloorGrossSqm * (coreAreaPct / 100);
  const sellableFloorAreaSqm = Math.max(1, typicalFloorGrossSqm - coreAreaSqm);

  const weightedAvgUnitSqm = Math.max(
    20,
    (normalizedMixPct.studio * avgSizeSqm.studio +
      normalizedMixPct.oneBr * avgSizeSqm.oneBr +
      normalizedMixPct.twoBr * avgSizeSqm.twoBr +
      normalizedMixPct.threeBr * avgSizeSqm.threeBr) /
      100
  );

  // Typical floor integer unit count fitting cleanly inside the sellable plate area
  const hasResidential = inputs.residentialGfaSqm > 10 && inputs.towerFloors > 0;
  let totalUnitsPerFloor = hasResidential
    ? Math.max(1, Math.floor(sellableFloorAreaSqm / weightedAvgUnitSqm))
    : 0;
  let perFloorCounts = allocateIntegerUnits(totalUnitsPerFloor, normalizedMixPct);

  // Guard against rounding overflow: ensure allocated NSA stays <= 102% of sellable plate
  const computeAllocatedFloorArea = (counts: Record<UnitTypeKey, number>) =>
    UNIT_TYPE_KEYS.reduce((sum, k) => sum + counts[k] * avgSizeSqm[k], 0);

  if (totalUnitsPerFloor > 1 && computeAllocatedFloorArea(perFloorCounts) > sellableFloorAreaSqm * 1.02) {
    totalUnitsPerFloor -= 1;
    perFloorCounts = allocateIntegerUnits(totalUnitsPerFloor, normalizedMixPct);
  }

  // Residential tower floor share out of total tower floors
  const primaryTotalGfa = inputs.residentialGfaSqm + inputs.hotelGfaSqm + inputs.officeGfaSqm;
  const residentialShareOfTower =
    primaryTotalGfa > 1 ? inputs.residentialGfaSqm / primaryTotalGfa : 0;
  const residentialTowerFloors = hasResidential
    ? Math.max(1, Math.round(inputs.towerFloors * residentialShareOfTower))
    : 0;

  // Total units across the residential tower floors (proportional to exact residential NSA, reconciled to whole units)
  const exactResidentialNsaSqm = inputs.residentialGfaSqm * efficiencyFactor;
  const totalResidentialUnits = hasResidential
    ? Math.max(totalUnitsPerFloor, Math.round(exactResidentialNsaSqm / weightedAvgUnitSqm))
    : 0;
  const totalTowerCounts = allocateIntegerUnits(totalResidentialUnits, normalizedMixPct);

  const unitRows: UnitTypeScheduleRow[] = UNIT_TYPE_METADATA.map((meta) => {
    const perFloor = perFloorCounts[meta.key];
    const totalUnits = totalTowerCounts[meta.key];
    const avgSqm = avgSizeSqm[meta.key];
    return {
      key: meta.key,
      label: meta.label,
      shortLabel: meta.shortLabel,
      mixPct: normalizedMixPct[meta.key],
      avgSizeSqm: avgSqm,
      parkingBaysPerUnit: meta.parkingBaysPerUnit,
      unitsPerTypicalFloor: perFloor,
      totalTowerUnits: totalUnits,
      typicalFloorNsaSqm: perFloor * avgSqm,
      totalTowerNsaSqm: totalUnits * avgSqm,
      parkingBaysRequired: totalUnits * meta.parkingBaysPerUnit,
    };
  });

  const allocatedFloorNsaSqm = unitRows.reduce((s, r) => s + r.typicalFloorNsaSqm, 0);
  const floorPlateUtilizationPct =
    sellableFloorAreaSqm > 1 ? Math.min(100, (allocatedFloorNsaSqm / sellableFloorAreaSqm) * 100) : 0;

  // Build ordered schematic blocks for the 2D Typical Tower Floor Diagram
  // Order largest corner units first (3BR, 2BR) then 1BR & Studios for clean architectural corner placement
  const schematicOrder: UnitTypeKey[] = ['threeBr', 'twoBr', 'oneBr', 'studio'];
  const typicalFloorBlocks: TypicalFloorBlockSpec[] = [];
  for (const key of schematicOrder) {
    const meta = UNIT_TYPE_METADATA.find((m) => m.key === key)!;
    const count = perFloorCounts[key];
    for (let i = 0; i < count; i++) {
      typicalFloorBlocks.push({
        id: `${key}-${i + 1}`,
        typeKey: key,
        shortLabel: meta.shortLabel,
        areaSqm: avgSizeSqm[key],
        weight: avgSizeSqm[key],
        indexWithinType: i + 1,
      });
    }
  }

  // Retail shop schedule (85% net-to-gross retail efficiency)
  const avgRetailShopSqm = Math.max(15, Math.min(2000, config.avgRetailShopSqm));
  const retailNsaSqm = inputs.retailGfaSqm * 0.85;
  const retailUnitsCount =
    retailNsaSqm > 5 ? Math.max(1, Math.round(retailNsaSqm / avgRetailShopSqm)) : 0;

  // Unit-based Dubai/Trakhees parking calculation
  const residentialParkingBays = unitRows.reduce((s, r) => s + r.parkingBaysRequired, 0);
  const retailParkingBays = inputs.retailGfaSqm / 50;
  const hotelParkingBays = inputs.hotelGfaSqm / 90;
  const officeParkingBays = inputs.officeGfaSqm / 50;
  const baseRequiredBays =
    residentialParkingBays + retailParkingBays + hotelParkingBays + officeParkingBays;
  const visitorBufferBays = baseRequiredBays * 0.1;
  const totalRequiredParkingBays = Math.ceil(baseRequiredBays + visitorBufferBays);
  const requiredParkingBuaSqm = totalRequiredParkingBays * 35;

  // Closed-Loop Stack Solver: Auto-add Podium levels first, then spill to Basements if DCAA-capped or > 6P
  const baseB = Math.max(0, Math.min(4, Math.round(inputs.baselineBasementLevels)));
  const baseP = Math.max(0, Math.min(6, Math.round(inputs.baselinePodiumLevels)));
  const podiumRetailGrossSqm = inputs.podiumRetailGfaSqm / 0.85;
  const safeNetPodium = Math.max(1, inputs.netPodiumFootprintSqm);

  const roofMechanicalAllowanceM = 4.5;
  const nonPodiumHeightM =
    inputs.floorToFloorGroundRetailM +
    inputs.floorToFloorAmenityM +
    inputs.towerFloors * inputs.floorToFloorTowerM +
    roofMechanicalAllowanceM;

  const maxPodiumsAllowedByDcaa =
    inputs.dcaaHeightCapM !== null
      ? Math.max(
          0,
          Math.min(
            6,
            Math.floor(
              (inputs.dcaaHeightCapM - nonPodiumHeightM) /
                Math.max(2.4, inputs.floorToFloorPodiumM)
            )
          )
        )
      : 6;

  const capacityForLevels = (b: number, p: number): number => {
    const basementArea = inputs.plotAreaSqm * 0.9 * b;
    const podiumDeckArea = safeNetPodium * p;
    const podiumParkingArea = Math.max(0, podiumDeckArea - podiumRetailGrossSqm);
    return Math.floor((basementArea + podiumParkingArea) / 35);
  };

  let resolvedP = baseP;
  let resolvedB = baseB;
  let spilledToBasementForDcaa = false;
  let spilledToBasementForPodiumCap = false;
  let autoStackSummary = `Manual lock at ${baseB}B + ${baseP}P`;

  if (config.autoBalanceParkingStack) {
    // 1. Find minimum podium levels needed with baseline basements (capped by DCAA and 6P max)
    const maxP = Math.min(6, maxPodiumsAllowedByDcaa);
    let candidateP = 0;
    while (candidateP < maxP && capacityForLevels(baseB, candidateP) < totalRequiredParkingBays) {
      candidateP += 1;
    }

    // Ensure podium retail itself fits if possible within maxP
    const minPodiumForRetail = Math.min(
      maxP,
      Math.ceil(podiumRetailGrossSqm / safeNetPodium)
    );
    resolvedP = Math.max(candidateP, minPodiumForRetail);
    resolvedB = baseB;

    // 2. If parking is STILL short after maxing allowed podium levels, spill into additional Basements (up to 4B)
    if (capacityForLevels(resolvedB, resolvedP) < totalRequiredParkingBays) {
      if (inputs.dcaaHeightCapM !== null && maxPodiumsAllowedByDcaa < 6) {
        spilledToBasementForDcaa = true;
      } else {
        spilledToBasementForPodiumCap = true;
      }
      while (resolvedB < 4 && capacityForLevels(resolvedB, resolvedP) < totalRequiredParkingBays) {
        resolvedB += 1;
      }
    }

    const pDelta = resolvedP - baseP;
    const bDelta = resolvedB - baseB;
    const achievedBays = capacityForLevels(resolvedB, resolvedP);

    if (achievedBays < totalRequiredParkingBays) {
      autoStackSummary = `Maxed at ${resolvedB}B + ${resolvedP}P (${totalRequiredParkingBays - achievedBays} bays short — reduce FAR or studios)`;
    } else if (spilledToBasementForDcaa && bDelta > 0) {
      autoStackSummary = `DCAA ${inputs.dcaaHeightCapM?.toFixed(0)} m cap active · Spilled +${bDelta}B (${resolvedB}B + ${resolvedP}P) to preserve height`;
    } else if (spilledToBasementForPodiumCap && bDelta > 0) {
      autoStackSummary = `Podium at 6P limit · Spilled +${bDelta}B (${resolvedB}B + ${resolvedP}P) to balance parking`;
    } else if (pDelta > 0) {
      autoStackSummary = `Auto-added +${pDelta}P (${resolvedB}B + ${resolvedP}P) to satisfy ${totalRequiredParkingBays} unit-based bays`;
    } else if (pDelta < 0) {
      autoStackSummary = `Optimized down to ${resolvedB}B + ${resolvedP}P (${Math.abs(pDelta)}P saved)`;
    } else {
      autoStackSummary = `Balanced at ${resolvedB}B + ${resolvedP}P (${achievedBays - totalRequiredParkingBays} bay surplus)`;
    }
  }

  return {
    normalizedMixPct,
    coreAreaPct,
    sellableEfficiencyPct,
    typicalFloorGrossSqm,
    coreAreaSqm,
    sellableFloorAreaSqm,
    allocatedFloorNsaSqm,
    floorPlateUtilizationPct,
    weightedAvgUnitSqm,
    residentialTowerFloors,
    totalUnitsPerFloor,
    totalResidentialUnits,
    unitRows,
    typicalFloorBlocks,
    retailNsaSqm,
    avgRetailShopSqm,
    retailUnitsCount,
    residentialParkingBays,
    retailParkingBays,
    hotelParkingBays,
    officeParkingBays,
    visitorBufferBays,
    totalRequiredParkingBays,
    requiredParkingBuaSqm,
    stackSolution: {
      resolvedPodiumLevels: resolvedP,
      resolvedBasementLevels: resolvedB,
      podiumDeltaFromBaseline: resolvedP - baseP,
      basementDeltaFromBaseline: resolvedB - baseB,
      spilledToBasementForDcaa,
      spilledToBasementForPodiumCap,
      maxPodiumsAllowedByDcaa,
      autoStackSummary,
    },
  };
}
