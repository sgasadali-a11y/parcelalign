import type { PlotMetrics, PlotSourceData } from '../types/plot';
import {
  computeUnitMixOptimization,
  type UnitMixConfig,
  type UnitMixOptimizationResult,
} from './unitMixOptimizer';

export type ProjectPhaseId =
  | 'phase-1-feasibility'
  | 'phase-2-design'
  | 'phase-3-approvals'
  | 'phase-4-construction';

export interface ProjectPhaseInfo {
  id: ProjectPhaseId;
  shortLabel: string;
  title: string;
  goal: string;
}

export const PROJECT_PHASES: ProjectPhaseInfo[] = [
  {
    id: 'phase-1-feasibility',
    shortLabel: '01. Feasibility',
    title: '01. Feasibility, Land Verification & Concept',
    goal: 'Confirm legal boundaries, DCR zoning limits, GFA/FAR yield, and financial viability before spending on engineering.',
  },
  {
    id: 'phase-2-design',
    shortLabel: '02. Technical Design',
    title: '02. Architectural & Engineering Design',
    goal: 'Convert the concept envelope into coordinated structural, geotechnical, MEP, and sustainability drawings.',
  },
  {
    id: 'phase-3-approvals',
    shortLabel: '03. Approvals & Tender',
    title: '03. Statutory NOCs, Permits & Tendering',
    goal: 'Secure authority permits (Civil Defense, Aviation, Traffic, Utilities) and price the build competitively.',
  },
  {
    id: 'phase-4-construction',
    shortLabel: '04. Construction',
    title: '04. Enabling, Construction & Handover',
    goal: 'Execute shoring, substructure, superstructure, fit-out, and authority inspections through Building Completion.',
  },
];

export interface DocumentAuditItem {
  id: string;
  parameter: string;
  valueInDocument: string;
  status: 'provided' | 'deferred' | 'expired' | 'missing';
  impact: string;
  requiredAction: string;
}

export interface ValidityCheckResult {
  issueDateIso: string | null;
  expiryDateIso: string | null;
  isExpired: boolean;
  label: string;
}

export interface SitePlanReadinessReport {
  canRunConceptFeasibility: boolean;
  canStartConstruction: boolean;
  verdictHeadline: string;
  verdictDetail: string;
  validity: ValidityCheckResult;
  providedItems: DocumentAuditItem[];
  missingBlockers: DocumentAuditItem[];
  plotAreaSqm: number;
  maxPodiumFootprintSqm: number | null;
  maxTowerFootprintSqm: number | null;
  retailGfaSharePct: number | null;
}

export interface MandatoryProfessionalDiscipline {
  id: string;
  roleTitle: string;
  category:
    | 'Developer & Commercial'
    | 'Architecture & Survey'
    | 'Engineering'
    | 'Statutory & Delivery';
  phaseId: ProjectPhaseId;
  mandatoryLevel: 'Mandatory' | 'Mandatory (High-Rise / Mixed-Use)';
  licensingNote: string;
  whyMandatoryForLandowner: string;
  plotSpecificTrigger: string;
  keySkills: string[];
  coreDeliverables: string[];
  typicalOrderIndex: number;
}

export interface PrimaryUseSplit {
  residentialPct: number;
  hotelPct: number;
  officePct: number;
}

export type ComplianceCheckStatus = 'PASS' | 'WARN' | 'FAIL';

export interface ComplianceCheckItem {
  id: 'podium-coverage' | 'tower-coverage' | 'retail-gfa-rule' | 'parking-balance' | 'dcaa-height-cap';
  label: string;
  status: ComplianceCheckStatus;
  actualValue: string;
  limitValue: string;
  detail: string;
}

export interface MassingAssumptions {
  assumedFar: number;
  podiumCoverageOverridePct: number;
  towerCoverageOverridePct: number;
  podiumSetbackM: number;
  towerSetbackM: number;
  dcaaHeightCapM: number | null;
  basementLevels: number;
  podiumLevels: number;
  primaryUseSplit: PrimaryUseSplit;
  floorToFloorGroundRetailM: number;
  floorToFloorPodiumM: number;
  floorToFloorAmenityM: number;
  floorToFloorTowerM: number;
}

export interface PreliminaryEnvelopeEstimate {
  plotAreaSqm: number;
  allowedPodiumCoveragePct: number;
  allowedTowerCoveragePct: number;
  effectivePodiumCoveragePct: number;
  effectiveTowerCoveragePct: number;
  maxPodiumFootprintSqm: number;
  netPodiumFootprintSqm: number;
  maxTowerFootprintSqm: number;
  netTowerFootprintSqm: number;
  governingTowerFootprintSqm: number;
  estimatedTotalGfaSqm: number;
  retailGfaSharePct: number;
  retailGfaSqm: number;
  groundRetailGfaSqm: number;
  podiumRetailGfaSqm: number;
  primaryUsesGfaSqm: number;
  residentialGfaSqm: number;
  hotelGfaSqm: number;
  officeGfaSqm: number;
  podiumGfaSqm: number;
  towerGfaSqm: number;
  towerFloors: number;
  /** Backwards-compatible alias for towerFloors */
  estimatedTowerFloors: number;
  floorFormula: string;
  totalHeightM: number;
  /** Backwards-compatible alias for totalHeightM */
  estimatedTotalHeightM: number;
  netSellableAreaSqm: number;
  totalBuaSqm: number;
  basementFootprintSqm: number;
  requiredParkingBays: number;
  /** Backwards-compatible alias for requiredParkingBays */
  indicativeParkingBays: number;
  requiredParkingBuaSqm: number;
  parkingCapacityBays: number;
  parkingShortfallBays: number;
  requiredParkingPodiumLevels: number;
  parkingBreakdown: {
    retailBays: number;
    residentialBays: number;
    hotelBays: number;
    officeBays: number;
    visitorBufferBays: number;
  };
  resolvedBasementLevels: number;
  resolvedPodiumLevels: number;
  unitMixResult: UnitMixOptimizationResult | null;
  complianceChecks: ComplianceCheckItem[];
}

export function createDefaultMassingAssumptions(
  plot?: PlotSourceData
): MassingAssumptions {
  const reg = plot?.regulatoryData;
  const maxPodiumPct = reg?.podiumCoveragePct ?? 100;
  const maxTowerPct = reg?.towerCoveragePct ?? 50;

  return {
    assumedFar: reg?.maxFar ?? 6.0,
    podiumCoverageOverridePct: maxPodiumPct,
    towerCoverageOverridePct: maxTowerPct,
    podiumSetbackM: maxPodiumPct >= 100 ? 0 : 3.0,
    towerSetbackM: 4.5,
    dcaaHeightCapM: reg?.maxHeightMeters ?? null,
    basementLevels: 2,
    podiumLevels: 3,
    primaryUseSplit: {
      residentialPct: 70,
      hotelPct: 20,
      officePct: 10,
    },
    floorToFloorGroundRetailM: 5.5,
    floorToFloorPodiumM: 3.4,
    floorToFloorAmenityM: 4.5,
    floorToFloorTowerM: 3.2,
  };
}

/**
 * Normalizes a 3-way primary-use percentage split so it always sums cleanly to 100%.
 */
export function normalizePrimaryUseSplit(split: PrimaryUseSplit): PrimaryUseSplit {
  const r = Math.max(0, split.residentialPct);
  const h = Math.max(0, split.hotelPct);
  const o = Math.max(0, split.officePct);
  const total = r + h + o;
  if (total <= 0) {
    return { residentialPct: 100, hotelPct: 0, officePct: 0 };
  }
  return {
    residentialPct: (r / total) * 100,
    hotelPct: (h / total) * 100,
    officePct: (o / total) * 100,
  };
}

/**
 * Parses a DMY date string like "6.9.2022" or "06/09/2022" into a UTC Date.
 */
export function parseIssueDateDmy(raw?: string): Date | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeValidityStatus(
  issueDateRaw?: string,
  validityYears?: number,
  referenceDate: Date = new Date()
): ValidityCheckResult {
  const issued = parseIssueDateDmy(issueDateRaw);
  if (!issued || !validityYears) {
    return {
      issueDateIso: issued ? formatUtcIsoDate(issued) : null,
      expiryDateIso: null,
      isExpired: false,
      label: 'Validity period not stated on sheet',
    };
  }

  const expiry = new Date(
    Date.UTC(
      issued.getUTCFullYear() + validityYears,
      issued.getUTCMonth(),
      issued.getUTCDate()
    )
  );
  const isExpired = referenceDate.getTime() > expiry.getTime();
  const issueIso = formatUtcIsoDate(issued);
  const expiryIso = formatUtcIsoDate(expiry);

  return {
    issueDateIso: issueIso,
    expiryDateIso: expiryIso,
    isExpired,
    label: isExpired
      ? `Expired on ${expiryIso} (issued ${issueIso}, valid ${validityYears} yrs)`
      : `Valid until ${expiryIso} (issued ${issueIso})`,
  };
}

/**
 * Evaluates whether the active site plan document provides sufficient detail to create a Build.
 */
export function evaluateSitePlanReadiness(
  plot: PlotSourceData,
  metrics: PlotMetrics,
  referenceDate: Date = new Date()
): SitePlanReadinessReport {
  const reg = plot.regulatoryData;
  const plotAreaSqm = plot.officialAreaSqMeters ?? metrics.areaSqMeters;

  const podiumPct = reg?.podiumCoveragePct ?? null;
  const towerPct = reg?.towerCoveragePct ?? null;
  const retailPct = reg?.retailGfaSharePct ?? null;

  const maxPodiumFootprintSqm =
    podiumPct !== null ? (plotAreaSqm * podiumPct) / 100 : null;
  const maxTowerFootprintSqm =
    towerPct !== null ? (plotAreaSqm * towerPct) / 100 : null;

  const validity = computeValidityStatus(
    reg?.issueDateRaw,
    reg?.validityYears,
    referenceDate
  );

  const providedItems: DocumentAuditItem[] = [
    {
      id: 'plot-identity',
      parameter: 'Plot Identification & Area',
      valueInDocument: `${reg?.plotNumber ?? plot.plotNumber ?? plot.name} · ${plotAreaSqm.toFixed(2)} m²${reg?.community ? ` (${reg.community})` : ''}`,
      status: 'provided',
      impact: 'Establishes parcel identity, official area baseline, and 5-edge geometry.',
      requiredAction: 'Verify title deed matches possessor name and latest affection plan.',
    },
  ];

  if (reg?.landUse) {
    providedItems.push({
      id: 'land-use',
      parameter: 'Permitted Land Use',
      valueInDocument: reg.landUse,
      status: 'provided',
      impact: 'Defines commercial program mix (Hotel, Residential, Offices, and Retail share).',
      requiredAction:
        'Confirm exact GFA split limits between Hotel, Residential, and Office in Master Developer DCR.',
    });
  }

  if (podiumPct !== null || towerPct !== null) {
    providedItems.push({
      id: 'plot-coverage',
      parameter: 'Podium & Tower Plot Coverage',
      valueInDocument: `Podium max ${podiumPct ?? '—'}% (${maxPodiumFootprintSqm ? `${maxPodiumFootprintSqm.toFixed(1)} m²` : '—'}) · Tower max ${towerPct ?? '—'}% (${maxTowerFootprintSqm ? `${maxTowerFootprintSqm.toFixed(1)} m²` : '—'})`,
      status: 'provided',
      impact: 'Allows immediate conceptual podium and tower floorplate massing.',
      requiredAction: 'Apply mandatory perimeter setbacks before finalizing net buildable podium footprint.',
    });
  }

  if (reg?.buildingHeight) {
    providedItems.push({
      id: 'building-height',
      parameter: 'Building Height Allowance',
      valueInDocument: reg.buildingHeight,
      status: 'provided',
      impact: 'Indicates high-rise potential rather than a low-rise cap, subject to aviation clearance.',
      requiredAction: 'Submit height coordinates to Dubai Civil Aviation Authority (DCAA) for formal max elevation NOC.',
    });
  }

  if (metrics.sideLengthsMeters.length >= 3) {
    providedItems.push({
      id: 'boundary-geometry',
      parameter: 'Boundary Edge Lengths & Access',
      valueInDocument: `${metrics.sideLengthsMeters.length} edges · Perimeter ~${metrics.perimeterMeters.toFixed(1)} m${reg?.hasAccessMarker ? ' · Primary access (*) marked on West edge' : ''}`,
      status: 'provided',
      impact: 'Sufficient for preliminary site orientation, drop-off planning, and chamfer massing.',
      requiredAction: 'Confirm exact legal corner coordinates via official demarcation survey.',
    });
  }

  const missingBlockers: DocumentAuditItem[] = [];

  if (validity.isExpired) {
    missingBlockers.push({
      id: 'blocker-expired',
      parameter: 'Renewed / Valid Site Plan',
      valueInDocument: validity.label,
      status: 'expired',
      impact: 'Authorities will reject building permit submissions backed by an expired site plan.',
      requiredAction: `Request an updated Site Plan / Affection Plan renewal from ${reg?.authority ?? 'the Planning Authority'} (ref. ${reg?.affectionPlanRef ?? 'Affection Plan'}).`,
    });
  }

  if (!reg?.gfaExplicitlyStated) {
    missingBlockers.push({
      id: 'blocker-gfa-far',
      parameter: 'Maximum Permissible GFA / FAR',
      valueInDocument: 'Not stated on sheet (only 30% Retail share & coverage % given)',
      status: 'missing',
      impact: 'Cannot calculate total buildable area, floor count, revenue yield, or construction budget.',
      requiredAction: `Obtain official Permitted GFA & Development Control Regulations (DCR) from ${reg?.masterDeveloper ?? 'the Master Developer'}.`,
    });
  }

  missingBlockers.push({
    id: 'blocker-setbacks-parking',
    parameter: 'Exact Setbacks & Parking Ratios',
    valueInDocument: reg?.setbackNote
      ? 'Deferred to Trakhees Regulations & Master Developer DCR'
      : 'Not specified on sheet',
    status: reg?.setbackNote ? 'deferred' : 'missing',
    impact: 'Directly controls basement/podium levels, ramp geometry, and buildable floorplate.',
    requiredAction:
      'Extract mandatory front/side/rear setbacks, tower separation, and parking ratios per unit/key/m² from DCR.',
  });

  missingBlockers.push({
    id: 'blocker-demarcation-coords',
    parameter: 'Certified Corner Coordinates & Topographic Levels',
    valueInDocument:
      reg?.scale === 'NTS' || reg?.coordinatesDeferred
        ? 'Scale NTS · Sheet directs owner to Planning Section for coordinates'
        : 'No certified survey coordinates attached',
    status: reg?.coordinatesDeferred ? 'deferred' : 'missing',
    impact: 'An NTS graphic sheet cannot legally set out piling, shoring, or property boundaries.',
    requiredAction:
      'Commission a licensed Land Surveyor for Plot Demarcation Certificate, DLTM coordinates, and DMD road levels.',
  });

  missingBlockers.push({
    id: 'blocker-geotech-soil',
    parameter: 'Geotechnical / Soil Investigation Report',
    valueInDocument: 'Not included in Site Plan',
    status: 'missing',
    impact: 'Structural foundation, piling depth, shoring wall, and groundwater dewatering cannot be engineered.',
    requiredAction: 'Appoint an accredited Geotechnical laboratory for deep boreholes and soil bearing report.',
  });

  missingBlockers.push({
    id: 'blocker-utility-nocs',
    parameter: 'Underground Utility & Authority NOCs',
    valueInDocument: reg?.servicesRelocationOnOwner
      ? 'Owner explicitly liable for checking or relocating in-plot services'
      : 'No utility layout or NOC clearance included',
    status: 'missing',
    impact: 'Existing cables, drainage, or district cooling lines inside the parcel can stall excavation.',
    requiredAction:
      'Secure NOCs from Power/Water (DEWA), Telecom, District Cooling, Roads/Traffic (RTA), Civil Aviation (DCAA), and Civil Defense (DCD).',
  });

  const canRunConceptFeasibility = plotAreaSqm > 10 && providedItems.length >= 2;

  const verdictHeadline =
    'Sufficient for Early Concept Feasibility — NOT Sufficient to Build or Obtain a Construction Permit';

  const verdictDetail = reg?.plotNumber
    ? `This ${reg.authority ? 'Trakhees ' : ''}Site Plan for ${reg.plotNumber} gives enough zoning geometry (${plotAreaSqm.toFixed(2)} m², ${podiumPct ?? 100}% podium / ${towerPct ?? 50}% tower coverage, ${reg.landUse ?? 'Mixed Use'}) for an architect to start a preliminary massing study. However, it is Not-To-Scale (NTS), ${validity.isExpired ? `expired in ${validity.expiryDateIso?.slice(0, 4)}` : 'time-limited'}, omits maximum GFA/FAR, defers setbacks and parking to the DCR, and lacks coordinates, soil testing, and utility NOCs required for engineering and building permits.`
    : 'A parcel outline or site plan alone allows preliminary orientation and footprint planning, but construction requires certified demarcation coordinates, zoning DCR/GFA verification, soil investigation, full architectural/engineering drawings, and statutory authority permits.';

  return {
    canRunConceptFeasibility,
    canStartConstruction: false,
    verdictHeadline,
    verdictDetail,
    validity,
    providedItems,
    missingBlockers,
    plotAreaSqm,
    maxPodiumFootprintSqm,
    maxTowerFootprintSqm,
    retailGfaSharePct: retailPct,
  };
}

/**
 * Returns the complete mandatory Developer & Architecture professional skill set
 * required to take raw land to a completed, permitted building.
 */
export function getMandatoryProfessionalsSkillSet(
  plot: PlotSourceData,
  metrics: PlotMetrics
): MandatoryProfessionalDiscipline[] {
  const reg = plot.regulatoryData;
  const areaText = `${(plot.officialAreaSqMeters ?? metrics.areaSqMeters).toFixed(0)} m²`;
  const authorityLabel = reg?.authority ? 'Trakhees / DM' : 'Local Municipality';
  const masterDevLabel = reg?.masterDeveloper ?? 'Master Developer';
  const isHighRiseMixedUse =
    Boolean(reg?.requiresAviationApproval) ||
    Boolean(reg?.towerCoveragePct && reg.towerCoveragePct <= 60) ||
    /mixed\s*use/i.test(reg?.landUse ?? '');

  return [
    {
      id: 'dev-manager',
      roleTitle: 'Development Manager & Real Estate Feasibility Analyst',
      category: 'Developer & Commercial',
      phaseId: 'phase-1-feasibility',
      mandatoryLevel: 'Mandatory',
      licensingNote:
        'Owner Representative / Developer Licensing (RERA / Escrow if selling off-plan)',
      whyMandatoryForLandowner:
        'Translates raw land into a bankable development brief: balances construction cost, GFA yield, sales/leasing mix, financing, and authority timelines.',
      plotSpecificTrigger: reg?.landUse
        ? `Optimizes the permitted ${reg.landUse} mix on ${areaText} and verifies allowed GFA with ${masterDevLabel}.`
        : `Defines highest-and-best-use program and budget viability for the ${areaText} parcel.`,
      keySkills: [
        'Development Pro Forma & IRR Modeling',
        'DCR & Master Community Zoning Interpretation',
        'Consultant Procurement & Design Brief Authorship',
        'Project Financing, Escrow & Off-Plan Regulatory Setup',
      ],
      coreDeliverables: [
        'Highest & Best Use (HBU) Feasibility Study',
        'Confirmed GFA / FAR & DCR Compliance Matrix',
        'Master Project Schedule & Consultant RFP Scope',
      ],
      typicalOrderIndex: 1,
    },
    {
      id: 'land-surveyor',
      roleTitle: 'Licensed Land & Topographic Surveyor',
      category: 'Architecture & Survey',
      phaseId: 'phase-1-feasibility',
      mandatoryLevel: 'Mandatory',
      licensingNote: `${authorityLabel} Approved Survey Firm`,
      whyMandatoryForLandowner:
        'Converts graphic site plans into legally binding coordinates, boundary pegs, and ground elevation benchmarks so you never encroach on adjacent plots or road corridors.',
      plotSpecificTrigger: reg?.coordinatesDeferred
        ? `Explicitly required: sheet is SCALE: NTS and directs owner to Planning Section for dimensions and coordinates.`
        : `Sets out exact ${plot.corners.length}-corner legal boundary pegs and site levels before excavation.`,
      keySkills: [
        'Plot Demarcation & Boundary Pegging',
        'DLTM / UTM Coordinate Verification',
        'Topographic Contour & Road Gate-Level Surveying',
        'Existing Surface & Underground Feature Mapping',
      ],
      coreDeliverables: [
        'Official Plot Demarcation Certificate',
        'CAD Topographic Survey with Benchmarks (DMD)',
        'Verified Legal Coordinate Schedule (Corners A–E)',
      ],
      typicalOrderIndex: 2,
    },
    {
      id: 'lead-architect',
      roleTitle: 'Lead Architect / Architect of Record (AOR)',
      category: 'Architecture & Survey',
      phaseId: 'phase-1-feasibility',
      mandatoryLevel: 'Mandatory',
      licensingNote: `Licensed Engineering Consultancy (${authorityLabel} Unlimited-Height Category)`,
      whyMandatoryForLandowner:
        'Legally submits and stamps drawings with the building authority, maximizes sellable/leasable efficiency, solves vertical cores, and coordinates all sub-consultants.',
      plotSpecificTrigger: reg?.towerCoveragePct
        ? `Designs the ${reg.podiumCoveragePct ?? 100}% podium and ${reg.towerCoveragePct}% tower massing on the chamfered ${areaText} site while integrating ${reg.retailGfaSharePct ?? 30}% retail frontage.`
        : `Creates compliant site layout, floor plans, elevations, and permit drawing sets.`,
      keySkills: [
        'Concept Massing, Core Efficiency & Vertical Circulation',
        'Building Code, Setback & Accessibility Compliance',
        'BIM Coordination (Revit) Across All Disciplines',
        'Statutory Building Permit Submission & Authority Sign-Off',
      ],
      coreDeliverables: [
        'Concept, Schematic & Detailed Architectural Design',
        'Authority Permit Submission Package (Concept -> Building Permit)',
        'Issued-for-Construction (IFC) Architectural Drawings',
      ],
      typicalOrderIndex: 3,
    },
    {
      id: 'geotech-engineer',
      roleTitle: 'Geotechnical & Shoring Engineer',
      category: 'Engineering',
      phaseId: 'phase-2-design',
      mandatoryLevel: 'Mandatory',
      licensingNote: 'Accredited Soil Laboratory & Specialist Shoring Consultant',
      whyMandatoryForLandowner:
        'Determines what lies underground (sand, rock, groundwater table) so foundations do not settle and basement excavations do not collapse neighboring roads or utilities.',
      plotSpecificTrigger:
        'Essential before structural sizing on a tight 1,701 m² urban lot where basement parking and deep tower piles sit directly next to master-community infrastructure.',
      keySkills: [
        'Deep Borehole Drilling & SPT / Core Sampling',
        'Soil Bearing Capacity & Liquefaction Analysis',
        'Secant / Diaphragm Shoring & Dewatering Design',
        'Pile Load Testing & Excavation Monitoring',
      ],
      coreDeliverables: [
        'Geotechnical Soil Investigation Report (GIR)',
        'Shoring, Piling & Dewatering Design Package',
        'Enabling Works Permit Submission',
      ],
      typicalOrderIndex: 4,
    },
    {
      id: 'structural-engineer',
      roleTitle: 'Structural Engineer (High-Rise & Podium)',
      category: 'Engineering',
      phaseId: 'phase-2-design',
      mandatoryLevel: isHighRiseMixedUse
        ? 'Mandatory (High-Rise / Mixed-Use)'
        : 'Mandatory',
      licensingNote: `${authorityLabel} Approved Structural Consultant`,
      whyMandatoryForLandowner:
        'Ensures the building safely resists gravity, wind, and seismic forces while optimizing concrete/rebar tonnage to prevent unnecessary construction cost overruns.',
      plotSpecificTrigger: isHighRiseMixedUse
        ? `Critical for unlimited-height wind/seismic lateral core design and heavy transfer slabs transitioning a ${reg?.towerCoveragePct ?? 50}% tower onto a ${reg?.podiumCoveragePct ?? 100}% podium.`
        : 'Designs foundations, columns, slabs, and lateral load-resisting frame to local structural code.',
      keySkills: [
        'Reinforced Concrete & Post-Tensioned Slab Design',
        'Wind Tunnel & Seismic Lateral Core Engineering',
        'Transfer Structure & Deep Pile-Cap Engineering',
        'Finite Element Analysis (ETABS / SAFE) & Authority Peer Review',
      ],
      coreDeliverables: [
        'Structural Calculation Report & Stability Model',
        'Foundation, Core, Transfer & Typical Framing Drawings',
        'Third-Party Structural Peer Review Clearance (for tall towers)',
      ],
      typicalOrderIndex: 5,
    },
    {
      id: 'mep-sustainability',
      roleTitle: 'MEP, Vertical Transport & Green Building Engineer',
      category: 'Engineering',
      phaseId: 'phase-2-design',
      mandatoryLevel: 'Mandatory',
      licensingNote:
        'Approved MEP Consultant & Certified Green Building / Estidama / Trakhees Specialist',
      whyMandatoryForLandowner:
        'Designs power, chilled water/HVAC, water supply, drainage, low-current systems, and elevators—typically 25%–35% of total build cost—and proves energy code compliance.',
      plotSpecificTrigger: reg?.servicesRelocationOnOwner
        ? `Handles mandatory in-plot service checks/relocation, DEWA power load & district cooling applications, and Trakhees Green Building compliance.`
        : 'Calculates electrical load, cooling tonnage, water demand, and elevator traffic.',
      keySkills: [
        'HVAC / District Cooling & Thermal Load Modeling',
        'HV/LV Electrical Distribution & DEWA Substation Sizing',
        'Plumbing, Drainage, Stormwater & Pump Room Design',
        'Elevator Traffic Analysis & Green Building Energy Simulation',
      ],
      coreDeliverables: [
        'DEWA / Utility Load Estimation & Connection NOCs',
        'Coordinated MEP BIM Drawings & Riser Schematics',
        'Green Building Compliance & Energy Model Certificate',
      ],
      typicalOrderIndex: 6,
    },
    {
      id: 'fls-consultant',
      roleTitle: 'Fire & Life Safety (FLS) Consultant',
      category: 'Statutory & Delivery',
      phaseId: 'phase-3-approvals',
      mandatoryLevel: isHighRiseMixedUse
        ? 'Mandatory (High-Rise / Mixed-Use)'
        : 'Mandatory',
      licensingNote:
        'Dubai Civil Defense (DCD) / Authority Accredited FLS House of Expertise',
      whyMandatoryForLandowner:
        'Without Civil Defense approval on egress stairs, fire compartmentation, sprinklers, smoke control, and facade combustibility, no building permit or occupancy certificate is issued.',
      plotSpecificTrigger: reg?.landUse
        ? `Mixed-use (${reg.landUse}) requires strict fire separation between retail, hotel, office, and residential lobbies plus high-rise stairwell pressurization.`
        : 'Certifies egress travel distances, fire protection systems, and facade fire-rating.',
      keySkills: [
        'UAE Fire & Life Safety Code / NFPA Compliance',
        'Mixed-Use Fire Compartmentation & Egress Modeling',
        'Smoke Management & Stairwell Pressurization Strategy',
        'Exterior Cladding & Facade Fire-Resistance Testing',
      ],
      coreDeliverables: [
        'Fire & Life Safety Strategy Report',
        'Civil Defense (DCD) Drawing Approval & NOC',
        'Fire-Stopping & Commissioning Inspection Sign-Off',
      ],
      typicalOrderIndex: 7,
    },
    {
      id: 'traffic-aviation-noc',
      roleTitle: 'Traffic, Mobility & Specialist Authority NOC Consultant',
      category: 'Statutory & Delivery',
      phaseId: 'phase-3-approvals',
      mandatoryLevel: isHighRiseMixedUse
        ? 'Mandatory (High-Rise / Mixed-Use)'
        : 'Mandatory',
      licensingNote:
        'RTA Accredited Traffic Consultant + Aviation / Master Developer NOC Coordinator',
      whyMandatoryForLandowner:
        'Secures legally required access-point permits, validates ramp/parking geometry, and obtains aviation height clearance before structural heights are locked.',
      plotSpecificTrigger: `${reg?.hasAccessMarker ? 'Site access is restricted to the marked (*) West road edge; ' : ''}${reg?.requiresAviationApproval ? 'Dubai Civil Aviation (DCAA) height approval is explicitly required on the site plan.' : 'Coordinates road ingress/egress and master community access permits.'}`,
      keySkills: [
        'Traffic Impact Study (TIS) & Trip Generation Modeling',
        'Swept-Path Analysis for Parking Ramps & Service Trucks',
        'Dubai Civil Aviation (DCAA) Height Clearance Filing',
        'Master Developer (Nakheel) & Utility NOC Management',
      ],
      coreDeliverables: [
        'Approved RTA Traffic Impact Study (TIS) & Access NOC',
        'Dubai Civil Aviation (DCAA) Maximum Height NOC',
        'Consolidated Utility & Master Developer NOC Dossier',
      ],
      typicalOrderIndex: 8,
    },
    {
      id: 'quantity-surveyor',
      roleTitle: 'Quantity Surveyor (QS) & Cost / Contract Consultant',
      category: 'Developer & Commercial',
      phaseId: 'phase-3-approvals',
      mandatoryLevel: 'Mandatory',
      licensingNote: 'RICS / Chartered Quantity Surveying Practice',
      whyMandatoryForLandowner:
        'Protects the landowner from budget blowouts, ambiguous contractor quotes, and variation claims by producing an airtight Bill of Quantities (BOQ) and FIDIC contract.',
      plotSpecificTrigger:
        'Essential to benchmark high-rise mixed-use cost per m², value-engineer facade/MEP specs, and run apples-to-apples main contractor tenders.',
      keySkills: [
        'Elemental Cost Planning & Value Engineering',
        'Standardized Bill of Quantities (POMI / NRM2)',
        'FIDIC Contract Drafting & Tender Evaluation',
        'Interim Payment Certification & Variation Auditing',
      ],
      coreDeliverables: [
        'Stage Cost Plans (Concept -> Pre-Tender Estimate)',
        'Tender Package, BOQ & Contractor Bid Comparison Report',
        'Monthly Cost & Cashflow Valuation Certificates',
      ],
      typicalOrderIndex: 9,
    },
    {
      id: 'contractor-supervision',
      roleTitle: 'Licensed Main Contractor & Supervision Consultant (EOR)',
      category: 'Statutory & Delivery',
      phaseId: 'phase-4-construction',
      mandatoryLevel: 'Mandatory',
      licensingNote: `${authorityLabel} Graded Building Contractor (Unlimited Height) + Licensed Supervision Consultant`,
      whyMandatoryForLandowner:
        'Authorities legally require BOTH a licensed Main Contractor to build the works and an independent licensed Supervision Consultant to inspect and sign off every stage through Building Completion.',
      plotSpecificTrigger:
        'Executes shoring/piling, podium & tower construction, HSE site safety, utility energization, and final Building Completion Certificate (BCC).',
      keySkills: [
        'Enabling Works, Piling & Deep Basement Execution',
        'High-Rise Concrete, Facade & MEP Commissioning',
        'QA/QC Material Submittals & HSE Site Compliance',
        'Authority Stage Inspections & Building Completion (BCC)',
      ],
      coreDeliverables: [
        'Mobilization, Enabling & Main Building Permit Execution',
        'As-Built Drawings, O&M Manuals & Testing Certificates',
        'Building Completion Certificate (BCC) & Utility Handover',
      ],
      typicalOrderIndex: 10,
    },
  ];
}

/**
 * Estimates inward-setback net area for a convex parcel polygon using perimeter offset math:
 * Area_net(d) = max(0, Area - Perimeter * d + 4 * d^2), clamped to [0, Area].
 */
function computeSetbackInsetAreaSqm(
  areaSqm: number,
  perimeterM: number,
  setbackM: number
): number {
  const d = Math.max(0, setbackM);
  if (d === 0) return areaSqm;
  const maxSafeOffset = (2 * areaSqm) / Math.max(1, perimeterM);
  if (d >= maxSafeOffset) return 0;
  return Math.max(0, Math.min(areaSqm, areaSqm - perimeterM * d + 4 * d * d));
}

/**
 * Computes a closed-loop Trakhees/Dubai compliant conceptual massing, GFA split,
 * parking capacity balance, BUA/NSA yield, floor formula, and PASS/WARN/FAIL compliance checks.
 */
export function computePreliminaryEnvelope(
  plot: PlotSourceData,
  metrics: PlotMetrics,
  assumptions: MassingAssumptions,
  unitMixConfig?: UnitMixConfig
): PreliminaryEnvelopeEstimate {
  const reg = plot.regulatoryData;
  const plotAreaSqm = Math.max(1, plot.officialAreaSqMeters ?? metrics.areaSqMeters);
  const perimeterM =
    metrics.perimeterMeters > 1 ? metrics.perimeterMeters : 4 * Math.sqrt(plotAreaSqm);

  // 1. Regulatory coverage ceilings & clamped overrides
  const allowedPodiumCoveragePct = reg?.podiumCoveragePct ?? 100;
  const allowedTowerCoveragePct = reg?.towerCoveragePct ?? 50;

  const requestedPodiumPct = Math.max(10, assumptions.podiumCoverageOverridePct);
  const requestedTowerPct = Math.max(10, assumptions.towerCoverageOverridePct);

  const effectivePodiumCoveragePct = Math.min(requestedPodiumPct, allowedPodiumCoveragePct);
  const effectiveTowerCoveragePct = Math.min(requestedTowerPct, allowedTowerCoveragePct);

  const podiumSetbackM = Math.max(0, Math.min(10, assumptions.podiumSetbackM));
  const towerSetbackM = Math.max(0, Math.min(15, assumptions.towerSetbackM));

  const maxPodiumFootprintSqm = plotAreaSqm * (effectivePodiumCoveragePct / 100);
  const maxTowerFootprintSqm = plotAreaSqm * (effectiveTowerCoveragePct / 100);

  const insetPodiumArea = computeSetbackInsetAreaSqm(
    plotAreaSqm,
    perimeterM,
    podiumSetbackM
  );
  const netPodiumFootprintSqm = Math.min(maxPodiumFootprintSqm, insetPodiumArea);

  const insetTowerArea = computeSetbackInsetAreaSqm(
    plotAreaSqm,
    perimeterM,
    towerSetbackM
  );
  const netTowerFootprintSqm = Math.min(maxTowerFootprintSqm, insetTowerArea);
  const governingTowerFootprintSqm = Math.max(1, netTowerFootprintSqm);

  // 2. Exact GFA allocation (Retail strictly locked to regulatoryData.retailGfaSharePct ?? 30%)
  const assumedFar = Math.max(0.5, assumptions.assumedFar);
  const estimatedTotalGfaSqm = plotAreaSqm * assumedFar;

  const retailGfaSharePct = reg?.retailGfaSharePct ?? 30;
  const retailGfaSqm = estimatedTotalGfaSqm * (retailGfaSharePct / 100);
  const primaryUsesGfaSqm = Math.max(0, estimatedTotalGfaSqm - retailGfaSqm);

  // Split 30% Retail across Ground Retail + Podium Retail (85% gross-to-GFA floor efficiency)
  const retailCapacityPerPodiumFloor = netPodiumFootprintSqm * 0.85;
  const groundRetailGfaSqm = Math.min(retailGfaSqm, retailCapacityPerPodiumFloor);
  const podiumRetailGfaSqm = Math.max(0, retailGfaSqm - groundRetailGfaSqm);

  // Split remaining 70% Primary GFA across Residential / Hotel / Office
  const normalizedSplit = normalizePrimaryUseSplit(assumptions.primaryUseSplit);
  const residentialGfaSqm = primaryUsesGfaSqm * (normalizedSplit.residentialPct / 100);
  const hotelGfaSqm = primaryUsesGfaSqm * (normalizedSplit.hotelPct / 100);
  const officeGfaSqm = primaryUsesGfaSqm * (normalizedSplit.officePct / 100);

  const podiumGfaSqm = retailGfaSqm;
  const towerGfaSqm = primaryUsesGfaSqm;
  const towerFloors =
    governingTowerFootprintSqm > 1
      ? Math.ceil(towerGfaSqm / governingTowerFootprintSqm)
      : 0;

  // 3. Closed-loop Trakhees / Dubai Parking Calculation
  // When unitMixConfig is active, residential bays use Dubai unit-based ratios (Studio/1BR: 1.0, 2BR: 1.5, 3BR: 2.0)
  // and auto-resolve Podium levels first, spilling into Basements if height-capped or above 6P.
  const unitMixResult = unitMixConfig
    ? computeUnitMixOptimization(
        {
          plotAreaSqm,
          netPodiumFootprintSqm,
          governingTowerFootprintSqm,
          retailGfaSqm,
          podiumRetailGfaSqm,
          residentialGfaSqm,
          hotelGfaSqm,
          officeGfaSqm,
          towerFloors,
          baselineBasementLevels: assumptions.basementLevels,
          baselinePodiumLevels: assumptions.podiumLevels,
          floorToFloorGroundRetailM: assumptions.floorToFloorGroundRetailM,
          floorToFloorPodiumM: assumptions.floorToFloorPodiumM,
          floorToFloorAmenityM: assumptions.floorToFloorAmenityM,
          floorToFloorTowerM: assumptions.floorToFloorTowerM,
          dcaaHeightCapM: assumptions.dcaaHeightCapM,
        },
        unitMixConfig
      )
    : null;

  const retailBays = unitMixResult ? unitMixResult.retailParkingBays : retailGfaSqm / 50;
  const residentialBays = unitMixResult
    ? unitMixResult.residentialParkingBays
    : residentialGfaSqm / 75;
  const hotelBays = unitMixResult ? unitMixResult.hotelParkingBays : hotelGfaSqm / 90;
  const officeBays = unitMixResult ? unitMixResult.officeParkingBays : officeGfaSqm / 50;
  const baseRequiredBays = retailBays + residentialBays + hotelBays + officeBays;
  const visitorBufferBays = unitMixResult
    ? unitMixResult.visitorBufferBays
    : baseRequiredBays * 0.1;
  const requiredParkingBays = unitMixResult
    ? unitMixResult.totalRequiredParkingBays
    : Math.ceil(baseRequiredBays + visitorBufferBays);
  const requiredParkingBuaSqm = requiredParkingBays * 35;

  const basementLevels = unitMixResult
    ? unitMixResult.stackSolution.resolvedBasementLevels
    : Math.max(0, Math.min(4, Math.round(assumptions.basementLevels)));
  const podiumLevels = unitMixResult
    ? unitMixResult.stackSolution.resolvedPodiumLevels
    : Math.max(0, Math.min(6, Math.round(assumptions.podiumLevels)));

  // Basements utilize ~90% of plot area (shoring walls + cores); Podiums use netPodiumFootprintSqm minus retail gross area
  const basementFootprintSqm = plotAreaSqm * 0.9 * basementLevels;
  const podiumRetailGrossSqm = podiumRetailGfaSqm / 0.85;
  const totalPodiumDeckAreaSqm = netPodiumFootprintSqm * podiumLevels;
  const podiumParkingAreaSqm = Math.max(0, totalPodiumDeckAreaSqm - podiumRetailGrossSqm);

  const totalParkingAreaProvidedSqm = basementFootprintSqm + podiumParkingAreaSqm;
  const parkingCapacityBays = Math.floor(totalParkingAreaProvidedSqm / 35);
  const parkingShortfallBays = Math.max(0, requiredParkingBays - parkingCapacityBays);

  const remainingParkingBuaAfterBasements = Math.max(
    0,
    requiredParkingBuaSqm - basementFootprintSqm
  );
  const requiredParkingPodiumLevels =
    netPodiumFootprintSqm > 1
      ? Math.ceil(
          (remainingParkingBuaAfterBasements + podiumRetailGrossSqm) /
            netPodiumFootprintSqm
        )
      : 0;

  // 4. Vertical Stack, Floor Formula, Total Height, NSA & BUA
  const formulaParts: string[] = [];
  if (basementLevels > 0) formulaParts.push(`${basementLevels}B`);
  formulaParts.push('G');
  if (podiumLevels > 0) formulaParts.push(`${podiumLevels}P`);
  formulaParts.push('Amenity');
  if (towerFloors > 0) formulaParts.push(`${towerFloors}F`);
  const floorFormula = formulaParts.join(' + ');

  const roofMechanicalAllowanceM = 4.5;
  const totalHeightM =
    assumptions.floorToFloorGroundRetailM +
    podiumLevels * assumptions.floorToFloorPodiumM +
    assumptions.floorToFloorAmenityM +
    towerFloors * assumptions.floorToFloorTowerM +
    roofMechanicalAllowanceM;

  // Net Sellable Area: driven by core efficiency (default 83% when Unit Mix active, 82% fallback) / 85% retail efficiency
  const towerEfficiency = unitMixResult ? unitMixResult.sellableEfficiencyPct / 100 : 0.82;
  const netSellableAreaSqm = towerGfaSqm * towerEfficiency + retailGfaSqm * 0.85;

  // Total Gross Built-Up Area (BUA): Basements + Ground + Podiums + Amenity Deck + Tower Floors + Mechanical Roof
  const totalBuaSqm =
    basementFootprintSqm +
    netPodiumFootprintSqm +
    totalPodiumDeckAreaSqm +
    governingTowerFootprintSqm * (towerFloors + 1.25);

  // 5. Compliance Checks (PASS / WARN / FAIL)
  const complianceChecks: ComplianceCheckItem[] = [];

  // Check 1: Podium Coverage %
  complianceChecks.push({
    id: 'podium-coverage',
    label: 'Podium Coverage %',
    status: requestedPodiumPct > allowedPodiumCoveragePct ? 'FAIL' : 'PASS',
    actualValue: `${effectivePodiumCoveragePct.toFixed(0)}% (${netPodiumFootprintSqm.toFixed(0)} m²)`,
    limitValue: `≤ ${allowedPodiumCoveragePct}% (${(plotAreaSqm * (allowedPodiumCoveragePct / 100)).toFixed(0)} m²)`,
    detail:
      requestedPodiumPct > allowedPodiumCoveragePct
        ? `Requested ${requestedPodiumPct}% exceeds regulatory ceiling; clamped to ${allowedPodiumCoveragePct}%.`
        : podiumSetbackM > 0
          ? `Compliant within ${allowedPodiumCoveragePct}% cap; ${podiumSetbackM.toFixed(1)}m setback yields ${netPodiumFootprintSqm.toFixed(0)} m² net plate.`
          : `Compliant with ${allowedPodiumCoveragePct}% Trakhees/DCR podium allowance.`,
  });

  // Check 2: Tower Coverage %
  complianceChecks.push({
    id: 'tower-coverage',
    label: 'Tower Coverage %',
    status: requestedTowerPct > allowedTowerCoveragePct ? 'FAIL' : 'PASS',
    actualValue: `${effectiveTowerCoveragePct.toFixed(0)}% (${governingTowerFootprintSqm.toFixed(0)} m²)`,
    limitValue: `≤ ${allowedTowerCoveragePct}% (${(plotAreaSqm * (allowedTowerCoveragePct / 100)).toFixed(0)} m²)`,
    detail:
      requestedTowerPct > allowedTowerCoveragePct
        ? `Requested ${requestedTowerPct}% exceeds regulatory tower cap; clamped to ${allowedTowerCoveragePct}%.`
        : netTowerFootprintSqm + 1 < maxTowerFootprintSqm
          ? `Setback (${towerSetbackM.toFixed(1)}m) governs tower plate below ${allowedTowerCoveragePct}% cap.`
          : `Compliant within ${allowedTowerCoveragePct}% maximum tower coverage.`,
  });

  // Check 3: Retail GFA 30% Rule
  const retailFitsInGroundAndPodium =
    retailGfaSqm <= (1 + podiumLevels) * retailCapacityPerPodiumFloor + 1;
  complianceChecks.push({
    id: 'retail-gfa-rule',
    label: `Retail GFA ${retailGfaSharePct}% Rule`,
    status: retailFitsInGroundAndPodium ? 'PASS' : 'WARN',
    actualValue: `${retailGfaSharePct}% (${retailGfaSqm.toFixed(0)} m²)`,
    limitValue: `Locked ${retailGfaSharePct}% of Total GFA`,
    detail: retailFitsInGroundAndPodium
      ? `Locked strictly at ${retailGfaSharePct}% (${groundRetailGfaSqm.toFixed(0)} m² Ground + ${podiumRetailGfaSqm.toFixed(0)} m² Podium).`
      : `Retail GFA (${retailGfaSqm.toFixed(0)} m²) exceeds Ground + ${podiumLevels}P capacity; add podium level or lower FAR.`,
  });

  // Check 4: Parking Balance
  const parkingStatus: ComplianceCheckStatus =
    parkingShortfallBays === 0
      ? 'PASS'
      : parkingShortfallBays <= 25
        ? 'WARN'
        : 'FAIL';
  complianceChecks.push({
    id: 'parking-balance',
    label: 'Trakhees Parking Balance',
    status: parkingStatus,
    actualValue: `${parkingCapacityBays} bays provided`,
    limitValue: `${requiredParkingBays} bays required (+10% buffer)`,
    detail:
      parkingShortfallBays === 0
        ? `Surplus of ${parkingCapacityBays - requiredParkingBays} bays across ${basementLevels}B + ${podiumLevels}P (${requiredParkingBuaSqm.toFixed(0)} m² needed).`
        : `Shortfall of ${parkingShortfallBays} bays; need ${requiredParkingPodiumLevels} podium levels (or add basement).`,
  });

  // Check 5: DCAA Height Cap
  let heightStatus: ComplianceCheckStatus = 'PASS';
  let heightLimitStr = 'Unlimited (DCAA NOC)';
  let heightDetail = `Estimated ${totalHeightM.toFixed(1)} m (${floorFormula}); subject to Dubai Civil Aviation NOC.`;

  if (assumptions.dcaaHeightCapM !== null) {
    heightLimitStr = `≤ ${assumptions.dcaaHeightCapM.toFixed(0)} m (DCAA Cap)`;
    if (totalHeightM > assumptions.dcaaHeightCapM) {
      heightStatus = 'FAIL';
      heightDetail = `Exceeds ${assumptions.dcaaHeightCapM.toFixed(0)} m DCAA cap by ${(totalHeightM - assumptions.dcaaHeightCapM).toFixed(1)} m; reduce FAR or expand tower plate.`;
    } else if (totalHeightM > assumptions.dcaaHeightCapM * 0.92) {
      heightStatus = 'WARN';
      heightDetail = `Within ${(assumptions.dcaaHeightCapM - totalHeightM).toFixed(1)} m of ${assumptions.dcaaHeightCapM.toFixed(0)} m DCAA cap (tight parapet margin).`;
    } else {
      heightStatus = 'PASS';
      heightDetail = `Compliant with ${(assumptions.dcaaHeightCapM - totalHeightM).toFixed(1)} m headroom below ${assumptions.dcaaHeightCapM.toFixed(0)} m DCAA cap.`;
    }
  }

  complianceChecks.push({
    id: 'dcaa-height-cap',
    label: 'DCAA Height Cap',
    status: heightStatus,
    actualValue: `${totalHeightM.toFixed(1)} m (${towerFloors}F)`,
    limitValue: heightLimitStr,
    detail: heightDetail,
  });

  return {
    plotAreaSqm,
    allowedPodiumCoveragePct,
    allowedTowerCoveragePct,
    effectivePodiumCoveragePct,
    effectiveTowerCoveragePct,
    maxPodiumFootprintSqm,
    netPodiumFootprintSqm,
    maxTowerFootprintSqm,
    netTowerFootprintSqm,
    governingTowerFootprintSqm,
    estimatedTotalGfaSqm,
    retailGfaSharePct,
    retailGfaSqm,
    groundRetailGfaSqm,
    podiumRetailGfaSqm,
    primaryUsesGfaSqm,
    residentialGfaSqm,
    hotelGfaSqm,
    officeGfaSqm,
    podiumGfaSqm,
    towerGfaSqm,
    towerFloors,
    estimatedTowerFloors: towerFloors,
    floorFormula,
    totalHeightM,
    estimatedTotalHeightM: totalHeightM,
    netSellableAreaSqm,
    totalBuaSqm,
    basementFootprintSqm,
    requiredParkingBays,
    indicativeParkingBays: requiredParkingBays,
    requiredParkingBuaSqm,
    parkingCapacityBays,
    parkingShortfallBays,
    requiredParkingPodiumLevels,
    parkingBreakdown: {
      retailBays: Math.ceil(retailBays),
      residentialBays: Math.ceil(residentialBays),
      hotelBays: Math.ceil(hotelBays),
      officeBays: Math.ceil(officeBays),
      visitorBufferBays: Math.ceil(visitorBufferBays),
    },
    resolvedBasementLevels: basementLevels,
    resolvedPodiumLevels: podiumLevels,
    unitMixResult,
    complianceChecks,
  };
}

export type HudComplianceStatus =
  | 'COMPLIANT'
  | 'CHECK PARKING'
  | 'EXCEEDS DCAA CAP';

/**
 * Derives the headline compliance status displayed on the 3D Survey floating telemetry HUD.
 * Priority: DCAA Aviation Height breach > Parking shortfall > Compliant.
 */
export function getHudComplianceStatus(
  envelope: PreliminaryEnvelopeEstimate,
  assumptions: MassingAssumptions
): HudComplianceStatus {
  if (
    assumptions.dcaaHeightCapM !== null &&
    envelope.totalHeightM > assumptions.dcaaHeightCapM + 0.01
  ) {
    return 'EXCEEDS DCAA CAP';
  }
  if (envelope.parkingShortfallBays > 0) {
    return 'CHECK PARKING';
  }
  return 'COMPLIANT';
}

/**
 * Generates a downloadable Markdown Developer & Architecture Build Readiness Brief.
 */
export function buildSkillSetChecklistMarkdown(
  plot: PlotSourceData,
  report: SitePlanReadinessReport,
  professionals: MandatoryProfessionalDiscipline[],
  envelope: PreliminaryEnvelopeEstimate,
  engagedIds: Set<string>,
  resolvedBlockerIds: Set<string>
): string {
  const lines: string[] = [];
  lines.push(`# Developer & Architecture Build Readiness Brief`);
  lines.push(`**Parcel:** ${plot.name}`);
  lines.push(`**Official / Calibrated Area:** ${report.plotAreaSqm.toFixed(2)} m²`);
  lines.push(`**Verdict:** ${report.verdictHeadline}`);
  lines.push('');
  lines.push(`> ${report.verdictDetail}`);
  lines.push('');
  lines.push(`## 1. Site Plan Document Audit`);
  lines.push(`### Provided in Attached Document`);
  for (const item of report.providedItems) {
    lines.push(`- **${item.parameter}:** ${item.valueInDocument}`);
  }
  lines.push('');
  lines.push(`### Missing or Blocking Items Required Before Construction`);
  for (const item of report.missingBlockers) {
    const done = resolvedBlockerIds.has(item.id) ? 'x' : ' ';
    lines.push(
      `- [${done}] **${item.parameter}** (${item.status.toUpperCase()}) — ${item.valueInDocument}. *Next step:* ${item.requiredAction}`
    );
  }
  lines.push('');
  lines.push(`## 2. Regulatory Massing & Closed-Loop Parking Summary`);
  lines.push(`- Floor Configuration: ${envelope.floorFormula} (~${envelope.totalHeightM.toFixed(1)} m)`);
  lines.push(`- Max Podium Footprint: ${envelope.maxPodiumFootprintSqm.toFixed(1)} m² (Net after setback: ${envelope.netPodiumFootprintSqm.toFixed(1)} m²)`);
  lines.push(`- Max Tower Floorplate: ${envelope.maxTowerFootprintSqm.toFixed(1)} m² (Governing: ${envelope.governingTowerFootprintSqm.toFixed(1)} m²)`);
  lines.push(`- Total Estimated GFA: ${envelope.estimatedTotalGfaSqm.toFixed(0)} m² · Net Sellable Area (NSA): ${envelope.netSellableAreaSqm.toFixed(0)} m² · Total BUA: ${envelope.totalBuaSqm.toFixed(0)} m²`);
  lines.push(`- Retail GFA (${envelope.retailGfaSharePct}%): ${envelope.retailGfaSqm.toFixed(0)} m² (Ground ${envelope.groundRetailGfaSqm.toFixed(0)} m² + Podium ${envelope.podiumRetailGfaSqm.toFixed(0)} m²)`);
  lines.push(`- Primary Mixed-Use GFA: Residential ${envelope.residentialGfaSqm.toFixed(0)} m² · Hotel ${envelope.hotelGfaSqm.toFixed(0)} m² · Office ${envelope.officeGfaSqm.toFixed(0)} m²`);
  lines.push(`- Parking Balance: ${envelope.parkingCapacityBays} provided vs ${envelope.requiredParkingBays} required (${envelope.parkingShortfallBays === 0 ? 'Balanced' : `Shortfall ${envelope.parkingShortfallBays} bays`})`);
  lines.push('');
  lines.push(`### Compliance Checks`);
  for (const chk of envelope.complianceChecks) {
    lines.push(`- **${chk.label} [${chk.status}]:** ${chk.actualValue} vs ${chk.limitValue} — ${chk.detail}`);
  }
  lines.push('');
  lines.push(`## 3. Mandatory Land-to-Build Professional Skill Set (${engagedIds.size}/${professionals.length} Engaged)`);
  for (const phase of PROJECT_PHASES) {
    lines.push(`### ${phase.title}`);
    const phasePros = professionals.filter((p) => p.phaseId === phase.id);
    for (const pro of phasePros) {
      const checked = engagedIds.has(pro.id) ? 'x' : ' ';
      lines.push(`- [${checked}] **${pro.roleTitle}** (${pro.mandatoryLevel})`);
      lines.push(`  - *Licensing:* ${pro.licensingNote}`);
      lines.push(`  - *Plot Trigger:* ${pro.plotSpecificTrigger}`);
      lines.push(`  - *Core Deliverables:* ${pro.coreDeliverables.join('; ')}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
