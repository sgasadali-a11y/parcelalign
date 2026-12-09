import type {
  DirectionalSetbacks,
  DriveFieldCitation,
  PlotSourceData,
  SitePlanRegulatoryData,
} from '../types/plot';
import type { MassingAssumptions } from './buildReadiness';
import { computeValidityStatus, parseIssueDateDmy } from './buildReadiness';
import type { DataRoomFileDescriptor } from './googleDriveClient';

export type DataRoomBucketId =
  | '01-land-title'
  | '02-zoning-authority'
  | '03-technical-survey'
  | '04-commercial-cost'
  | '05-legal-rera';

export interface DataRoomChecklistSlotDefinition {
  slotId: string;
  bucketId: DataRoomBucketId;
  label: string;
  required: boolean;
  resolvesBlockerId?: string;
}

export interface DataRoomBucketDefinition {
  id: DataRoomBucketId;
  label: string;
  shortLabel: string;
  description: string;
  slots: DataRoomChecklistSlotDefinition[];
}

export const DUBAI_DATA_ROOM_BUCKETS: DataRoomBucketDefinition[] = [
  {
    id: '01-land-title',
    label: '01. Land & Title',
    shortLabel: 'Land & Title',
    description: 'Ownership, affection / site plan, and master developer clearance.',
    slots: [
      {
        slotId: 'affection-site-plan',
        bucketId: '01-land-title',
        label: 'Affection Plan / Site Plan',
        required: true,
        resolvesBlockerId: 'blocker-expired',
      },
      {
        slotId: 'title-deed',
        bucketId: '01-land-title',
        label: 'Title Deed / Oqood',
        required: true,
      },
      {
        slotId: 'master-developer-noc',
        bucketId: '01-land-title',
        label: 'Master Developer NOC',
        required: true,
      },
    ],
  },
  {
    id: '02-zoning-authority',
    label: '02. Zoning & Authority',
    shortLabel: 'Zoning & Authority',
    description: 'Nakheel / Trakhees / DM DCR, Permitted GFA letter, DCAA height & statutory NOCs.',
    slots: [
      {
        slotId: 'master-developer-dcr',
        bucketId: '02-zoning-authority',
        label: 'Master Developer DCR (e.g. Nakheel JVC DCR)',
        required: true,
        resolvesBlockerId: 'blocker-setbacks-parking',
      },
      {
        slotId: 'permitted-gfa-letter',
        bucketId: '02-zoning-authority',
        label: 'Permitted GFA / FAR Letter',
        required: true,
        resolvesBlockerId: 'blocker-gfa-far',
      },
      {
        slotId: 'dcaa-aviation-noc',
        bucketId: '02-zoning-authority',
        label: 'DCAA Aviation Height NOC',
        required: true,
        resolvesBlockerId: 'blocker-utility-nocs',
      },
      {
        slotId: 'rta-dewa-nocs',
        bucketId: '02-zoning-authority',
        label: 'RTA / DEWA / DCD Utility NOCs',
        required: true,
        resolvesBlockerId: 'blocker-utility-nocs',
      },
    ],
  },
  {
    id: '03-technical-survey',
    label: '03. Technical & Survey',
    shortLabel: 'Technical & Survey',
    description: 'Certified demarcation coordinates, soil investigation, and area schedules.',
    slots: [
      {
        slotId: 'demarcation-survey',
        bucketId: '03-technical-survey',
        label: 'Demarcation Survey & DLTM Coordinates',
        required: true,
        resolvesBlockerId: 'blocker-demarcation-coords',
      },
      {
        slotId: 'geotechnical-report',
        bucketId: '03-technical-survey',
        label: 'Soil / Geotechnical Investigation Report',
        required: true,
        resolvesBlockerId: 'blocker-geotech-soil',
      },
      {
        slotId: 'concept-area-schedule',
        bucketId: '03-technical-survey',
        label: 'Concept Area Schedule',
        required: false,
      },
    ],
  },
  {
    id: '04-commercial-cost',
    label: '04. Commercial & Cost',
    shortLabel: 'Commercial & Cost',
    description: 'QS cost estimates, BOQ, and financial feasibility models.',
    slots: [
      {
        slotId: 'qs-cost-estimate',
        bucketId: '04-commercial-cost',
        label: 'QS Cost Estimate / BOQ',
        required: true,
      },
      {
        slotId: 'feasibility-model',
        bucketId: '04-commercial-cost',
        label: 'Development Feasibility Model',
        required: true,
      },
    ],
  },
  {
    id: '05-legal-rera',
    label: '05. Legal & RERA',
    shortLabel: 'Legal & RERA',
    description: 'Corporate licensing, MOA, and RERA / Escrow registration.',
    slots: [
      {
        slotId: 'trade-license',
        bucketId: '05-legal-rera',
        label: 'Trade License',
        required: true,
      },
      {
        slotId: 'moa-articles',
        bucketId: '05-legal-rera',
        label: 'MOA / Articles of Association',
        required: false,
      },
      {
        slotId: 'rera-escrow',
        bucketId: '05-legal-rera',
        label: 'RERA / Escrow Registration',
        required: true,
      },
    ],
  },
];

export interface DataRoomDocumentPage {
  pageNumber: number;
  text: string;
}

export interface DataRoomDocumentInput {
  id: string;
  name: string;
  relativePath: string;
  mimeType: string;
  sizeBytes?: number;
  pages: DataRoomDocumentPage[];
}

export interface ClassifiedDataRoomFile {
  id: string;
  name: string;
  relativePath: string;
  mimeType: string;
  sizeBytes: number;
  bucketId: DataRoomBucketId;
  matchedSlotIds: string[];
  isSitePlanCandidate: boolean;
}

export interface ChecklistSlotStatus {
  slotId: string;
  bucketId: DataRoomBucketId;
  label: string;
  required: boolean;
  status: 'FOUND' | 'MISSING';
  matchedFiles: Array<{ id: string; name: string; relativePath: string }>;
}

export interface DriveBlockerResolution {
  blockerId: string;
  filename: string;
  bucketId: DataRoomBucketId;
  bucketLabel: string;
  reason: string;
  page?: number;
}

export interface DataRoomConflict {
  id: string;
  severity: 'ERROR' | 'WARNING';
  parameter: string;
  authoritativeValue: string;
  authoritativeSource: string;
  conflictingValue: string;
  conflictingSource: string;
  detail: string;
}

export interface DriveUpgradeSummaryItem {
  fieldKey: string;
  label: string;
  valueLabel: string;
  filename: string;
  page?: number;
  bucketId: DataRoomBucketId;
}

export interface DataRoomAuditResult {
  classifiedFiles: ClassifiedDataRoomFile[];
  checklistByBucket: Record<DataRoomBucketId, ChecklistSlotStatus[]>;
  foundSlotsCount: number;
  totalSlotsCount: number;
  primarySitePlanFileId: string | null;
  mergedRegulatoryData: SitePlanRegulatoryData;
  suggestedMassingPatch: Partial<MassingAssumptions>;
  upgrades: DriveUpgradeSummaryItem[];
  resolvedBlockers: Record<string, DriveBlockerResolution>;
  conflicts: DataRoomConflict[];
  parsedAtIso: string;
}

const BUCKET_LABELS: Record<DataRoomBucketId, string> = {
  '01-land-title': '01. Land & Title',
  '02-zoning-authority': '02. Zoning & Authority',
  '03-technical-survey': '03. Technical & Survey',
  '04-commercial-cost': '04. Commercial & Cost',
  '05-legal-rera': '05. Legal & RERA',
};

/**
 * Deterministically classifies a Drive file into one of the 5 Dubai development buckets
 * and matches it against required document checklist slots.
 */
export function classifyDataRoomFile(
  file: Pick<DataRoomFileDescriptor, 'id' | 'name' | 'relativePath' | 'mimeType' | 'sizeBytes'>,
  textPreview = ''
): ClassifiedDataRoomFile {
  const norm = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  const pathLower = norm(`${file.relativePath} ${file.name}`);
  const haystack = norm(`${file.relativePath} ${file.name} ${textPreview.slice(0, 1500)}`);
  const matchedSlotIds: string[] = [];

  const isPdf = file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.mimeType.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);

  // Match specific commercial, technical, zoning, and legal slots first
  if (/(title\s*deed|oqood|dld\s*title|ownership\s*cert)/i.test(haystack)) {
    matchedSlotIds.push('title-deed');
  }
  if (/(master\s*developer\s*noc|nakheel\s*noc|jumeirah\s*village\s*noc|developer\s*noc)/i.test(haystack)) {
    matchedSlotIds.push('master-developer-noc');
  }
  if (/(\bdcr\b|development\s*control\s*reg|zoning\s*reg|design\s*guideline)/i.test(haystack)) {
    matchedSlotIds.push('master-developer-dcr');
  }
  if (/(permitted\s*gfa|gfa\s*letter|max\s*gfa\s*confirm|far\s*approval|gfa\s*entitlement)/i.test(haystack)) {
    matchedSlotIds.push('permitted-gfa-letter');
  }
  if (/(dcaa|civil\s*aviation|aviation\s*height|obstacle\s*limitation|height\s*noc)/i.test(haystack)) {
    matchedSlotIds.push('dcaa-aviation-noc');
  }
  if (/(\brta\b|\bdewa\b|\bdcd\b|civil\s*defen[cs]e|etisalat|du\s*noc|empower|district\s*cooling|utility\s*noc|traffic\s*impact)/i.test(haystack)) {
    matchedSlotIds.push('rta-dewa-nocs');
  }
  if (/(demarcation|setting\s*out|dltm|topographic|topo\s*survey|plot\s*coordinates|boundary\s*survey)/i.test(haystack)) {
    matchedSlotIds.push('demarcation-survey');
  }
  if (/(geotech|soil\s*invest|borehole|subsurface|foundation\s*report)/i.test(haystack)) {
    matchedSlotIds.push('geotechnical-report');
  }
  if (/(area\s*schedule|concept\s*schedule|floor\s*schedule|massing\s*schedule|gfa\s*schedule)/i.test(haystack)) {
    matchedSlotIds.push('concept-area-schedule');
  }
  if (/(\bboq\b|bill\s*of\s*quant|\bqs\b|cost\s*estimate|cost\s*plan|budget\s*estimate)/i.test(haystack)) {
    matchedSlotIds.push('qs-cost-estimate');
  }
  if (/(feasibility|pro\s*forma|financial\s*model|valuation\s*model|\birr\b|dev\s*appraisal)/i.test(haystack)) {
    matchedSlotIds.push('feasibility-model');
  }
  if (/(trade\s*licen[cs]e|commercial\s*licen[cs]e|ded\s*licen)/i.test(haystack)) {
    matchedSlotIds.push('trade-license');
  }
  if (/(\bmoa\b|memorandum\s*of\s*association|articles\s*of\s*association)/i.test(haystack)) {
    matchedSlotIds.push('moa-articles');
  }
  if (/(\brera\b|escrow|trust\s*account|dld\s*registration)/i.test(haystack)) {
    matchedSlotIds.push('rera-escrow');
  }

  // Affection Plan / Site Plan only for PDF/image files explicitly named site/affection plan
  // or carrying a Dubai plot code when not already matched to another specific slot
  const explicitSitePlan =
    /(affection\s*plan|site\s*plan|trakhees.*plan)/i.test(pathLower) ||
    (/affection\s*plan|plot\s*planning\s*information/i.test(haystack) && isPdf);
  const plotCodeOnlyPdf =
    (isPdf || isImage) &&
    matchedSlotIds.length === 0 &&
    /\bjvc\d{2}[a-z0-9]{4,}\b/i.test(pathLower);

  if ((isPdf || isImage) && (explicitSitePlan || plotCodeOnlyPdf)) {
    matchedSlotIds.unshift('affection-site-plan');
  }

  // Determine primary bucket from matched slots or folder naming
  let bucketId: DataRoomBucketId = '03-technical-survey';
  if (matchedSlotIds.length > 0) {
    const firstSlot = matchedSlotIds[0];
    for (const b of DUBAI_DATA_ROOM_BUCKETS) {
      if (b.slots.some((s) => s.slotId === firstSlot)) {
        bucketId = b.id;
        break;
      }
    }
  } else if (/(01|land|title|affection|site\s*plan)/i.test(pathLower)) {
    bucketId = '01-land-title';
  } else if (/(02|zoning|authority|dcr|noc|trakhees|dcaa|rta|dewa)/i.test(pathLower)) {
    bucketId = '02-zoning-authority';
  } else if (/(04|commercial|cost|feasibility|boq|qs|finance)/i.test(pathLower)) {
    bucketId = '04-commercial-cost';
  } else if (/(05|legal|rera|escrow|license|moa)/i.test(pathLower)) {
    bucketId = '05-legal-rera';
  }

  const isSitePlanCandidate =
    isPdf && matchedSlotIds.includes('affection-site-plan');

  return {
    id: file.id,
    name: file.name,
    relativePath: file.relativePath,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes ?? 0,
    bucketId,
    matchedSlotIds,
    isSitePlanCandidate,
  };
}

interface ExtractedDocFacts {
  maxFar?: { value: number; page: number; excerpt: string };
  maxAllowedGfaSqMeters?: { value: number; page: number; excerpt: string };
  maxHeightMeters?: { value: number; page: number; excerpt: string };
  retailGfaSharePct?: { value: number; page: number; excerpt: string };
  podiumCoveragePct?: { value: number; page: number; excerpt: string };
  towerCoveragePct?: { value: number; page: number; excerpt: string };
  officialAreaSqMeters?: { value: number; page: number; excerpt: string };
  plotNumber?: { value: string; page: number; excerpt: string };
  podiumSetbacks?: { value: DirectionalSetbacks; page: number; excerpt: string };
  towerSetbacks?: { value: DirectionalSetbacks; page: number; excerpt: string };
  parkingRatioSummary?: { value: string; page: number; excerpt: string };
  issueDateRaw?: { value: string; validityYears?: number; page: number; excerpt: string };
}

function parseNumberToken(raw: string): number | undefined {
  const num = parseFloat(raw.replace(/,/g, '').trim());
  return Number.isFinite(num) ? num : undefined;
}

function parseSetbacksInText(text: string, prefix: 'PODIUM' | 'TOWER'): DirectionalSetbacks | undefined {
  const out: DirectionalSetbacks = {};
  const sides: Array<['FRONT' | 'REAR' | 'LEFT' | 'RIGHT', keyof DirectionalSetbacks]> = [
    ['FRONT', 'front'],
    ['REAR', 'rear'],
    ['LEFT', 'left'],
    ['RIGHT', 'right'],
  ];

  // Pattern 1: "Podium Setbacks: Front 0m, Rear 0m, Left 0m, Right 0m" or "Tower Front Setback: 6.0 m"
  const blockMatch = text.match(
    new RegExp(`${prefix}\\s*SETBACKS?\\s*:?([^\\n;]{0,140})`, 'i')
  );
  const searchScope = blockMatch ? blockMatch[1] : text;

  for (const [label, key] of sides) {
    const specific =
      text.match(
        new RegExp(`${prefix}[^.;\\n]{0,70}\\b${label}\\s*(?:SETBACK)?\\s*:?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*M\\b`, 'i')
      ) ??
      (blockMatch
        ? searchScope.match(
            new RegExp(`\\b${label}\\s*(?:SETBACK)?\\s*:?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*M\\b`, 'i')
          )
        : null);
    if (specific) {
      const val = parseNumberToken(specific[1]);
      if (val !== undefined && val >= 0 && val <= 40) {
        out[key] = val;
      }
    }
  }

  // Handle "Sides: 4.5m" shorthand inside the prefix block
  if (blockMatch && (out.left === undefined || out.right === undefined)) {
    const sidesMatch = searchScope.match(/\bSIDES?\s*:?\s*([0-9]+(?:\.[0-9]+)?)\s*M\b/i);
    if (sidesMatch) {
      const val = parseNumberToken(sidesMatch[1]);
      if (val !== undefined && val >= 0 && val <= 40) {
        if (out.left === undefined) out.left = val;
        if (out.right === undefined) out.right = val;
      }
    }
  }

  // Handle "All sides: 0m" shorthand
  if (blockMatch && Object.keys(out).length === 0) {
    const allMatch = searchScope.match(/\b(?:ALL\s*SIDES|UNIFORM)\s*:?\s*([0-9]+(?:\.[0-9]+)?)\s*M\b/i);
    if (allMatch) {
      const val = parseNumberToken(allMatch[1]);
      if (val !== undefined && val >= 0 && val <= 40) {
        out.front = val;
        out.rear = val;
        out.left = val;
        out.right = val;
      }
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function extractFactsFromDocument(doc: DataRoomDocumentInput): ExtractedDocFacts {
  const facts: ExtractedDocFacts = {};

  for (const page of doc.pages) {
    const clean = page.text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;

    // 1. Permitted / Max GFA (m² or sq.ft converted to m²)
    if (!facts.maxAllowedGfaSqMeters) {
      const gfaSqmMatch =
        clean.match(
          /\b(?:MAX(?:IMUM)?\s*(?:ALLOWED|PERMITTED|PERMISSIBLE)?|PERMITTED|APPROVED|PROPOSED|ASSUMED|TOTAL)\s*GFA\s*(?:LIMIT|ALLOWANCE)?\s*[:=,-]?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*M\.?|M2|M²)\b/i
        ) ??
        clean.match(
          /\bGFA\s*[:=,-]\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*M\.?|M2|M²)\b/i
        );
      if (gfaSqmMatch) {
        const val = parseNumberToken(gfaSqmMatch[1]);
        if (val && val > 100 && val < 2_000_000) {
          facts.maxAllowedGfaSqMeters = {
            value: Number(val.toFixed(2)),
            page: page.pageNumber,
            excerpt: gfaSqmMatch[0],
          };
        }
      } else {
        const gfaSqftMatch = clean.match(
          /\b(?:MAX(?:IMUM)?\s*(?:ALLOWED|PERMITTED)?|PERMITTED|PROPOSED|ASSUMED|TOTAL)\s*GFA\s*[:=,-]?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*FT\.?|FT2|SF)\b/i
        );
        if (gfaSqftMatch) {
          const sqft = parseNumberToken(gfaSqftMatch[1]);
          if (sqft && sqft > 1000) {
            facts.maxAllowedGfaSqMeters = {
              value: Number((sqft / 10.7639104167).toFixed(2)),
              page: page.pageNumber,
              excerpt: gfaSqftMatch[0],
            };
          }
        }
      }
    }

    // 2. Max FAR
    if (!facts.maxFar) {
      const farMatch = clean.match(
        /\b(?:MAX(?:IMUM)?\s*(?:ALLOWED|PERMITTED)?|PERMITTED|ASSUMED|PROPOSED)?\s*(?:FAR|FLOOR\s*AREA\s*RATIO)\s*[:=,-]?\s*([0-9]+(?:\.[0-9]+)?)\b/i
      );
      if (farMatch) {
        const val = parseNumberToken(farMatch[1]);
        if (val && val >= 0.5 && val <= 30) {
          facts.maxFar = {
            value: Number(val.toFixed(2)),
            page: page.pageNumber,
            excerpt: farMatch[0],
          };
        }
      }
    }

    // 3. DCAA Approved / Max Building Height (m)
    if (!facts.maxHeightMeters) {
      const heightMatch =
        clean.match(
          /\b(?:DCAA\s*(?:APPROVED\s*)?(?:MAX(?:IMUM)?\s*)?(?:BUILDING\s*)?HEIGHT|MAX(?:IMUM)?\s*(?:PERMITTED|APPROVED|ALLOWED|BUILDING)?\s*HEIGHT|OBSTACLE\s*LIMITATION\s*HEIGHT|PROPOSED\s*(?:BUILDING\s*)?HEIGHT|ASSUMED\s*HEIGHT)\s*(?:CAP|LIMIT)?\s*[:=,-]?\s*([0-9]+(?:\.[0-9]+)?)\s*(?:M\b|METERS?|METRES?|M\s*AGL|M\s*DMD)/i
        ) ??
        clean.match(/\bAPPROVED\s*UP\s*TO\s*([0-9]+(?:\.[0-9]+)?)\s*(?:M\b|METERS?)/i);
      if (heightMatch) {
        const val = parseNumberToken(heightMatch[1]);
        if (val && val >= 10 && val <= 900) {
          facts.maxHeightMeters = {
            value: Number(val.toFixed(1)),
            page: page.pageNumber,
            excerpt: heightMatch[0],
          };
        }
      }
    }

    // 4. Retail GFA Share %
    if (!facts.retailGfaSharePct) {
      const retailMatch =
        clean.match(/\b(\d{1,2})\s*%\s*(?:OF\s*GFA\s*(?:AS\s*)?)?RETAIL\b/i) ??
        clean.match(/\bRETAIL\s*(?:GFA\s*)?(?:SHARE|ALLOCATION|RATIO)?\s*[:=,-]?\s*(\d{1,2})\s*%/i);
      if (retailMatch) {
        const val = parseInt(retailMatch[1], 10);
        if (Number.isFinite(val) && val >= 0 && val <= 100) {
          facts.retailGfaSharePct = {
            value: val,
            page: page.pageNumber,
            excerpt: retailMatch[0],
          };
        }
      }
    }

    // 5. Coverage %
    if (!facts.podiumCoveragePct) {
      const podMatch = clean.match(
        /\bPODIUM\s*(?:PLOT\s*)?COVERAGE\s*(?:MAX(?:IMUM)?)?\s*[:=,-]?\s*(\d{1,3})\s*%/i
      );
      if (podMatch) {
        const val = parseInt(podMatch[1], 10);
        if (val > 0 && val <= 100) {
          facts.podiumCoveragePct = { value: val, page: page.pageNumber, excerpt: podMatch[0] };
        }
      }
    }
    if (!facts.towerCoveragePct) {
      const towMatch = clean.match(
        /\bTOWER\s*(?:PLOT\s*)?COVERAGE\s*(?:MAX(?:IMUM)?)?\s*[:=,-]?\s*(\d{1,3})\s*%/i
      );
      if (towMatch) {
        const val = parseInt(towMatch[1], 10);
        if (val > 0 && val <= 100) {
          facts.towerCoveragePct = { value: val, page: page.pageNumber, excerpt: towMatch[0] };
        }
      }
    }

    // 6. Plot Area & Plot Number
    if (!facts.officialAreaSqMeters) {
      const areaMatch = clean.match(
        /\bPLOT\s*AREA\s*[:=,-]?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(?:SQ\.?\s*M\.?|M2|M²)\b/i
      );
      if (areaMatch) {
        const val = parseNumberToken(areaMatch[1]);
        if (val && val > 50 && val < 500_000) {
          facts.officialAreaSqMeters = {
            value: Number(val.toFixed(2)),
            page: page.pageNumber,
            excerpt: areaMatch[0],
          };
        }
      }
    }
    if (!facts.plotNumber) {
      const plotMatch =
        clean.match(/\bPLOT\s*(?:NUMBER|NO\.?)\s*[:=,-]?\s*([A-Z0-9-]{5,24})\b/i) ??
        clean.match(/\b(JVC[A-Z0-9]{4,16})\b/i);
      if (plotMatch) {
        facts.plotNumber = {
          value: plotMatch[1].trim().toUpperCase(),
          page: page.pageNumber,
          excerpt: plotMatch[0],
        };
      }
    }

    // 7. Directional Setbacks (Podium & Tower)
    if (!facts.podiumSetbacks) {
      const podSb = parseSetbacksInText(clean, 'PODIUM');
      if (podSb) {
        facts.podiumSetbacks = {
          value: podSb,
          page: page.pageNumber,
          excerpt: `Podium setbacks (${Object.entries(podSb)
            .map(([k, v]) => `${k} ${v}m`)
            .join(', ')})`,
        };
      }
    }
    if (!facts.towerSetbacks) {
      const towSb = parseSetbacksInText(clean, 'TOWER');
      if (towSb) {
        facts.towerSetbacks = {
          value: towSb,
          page: page.pageNumber,
          excerpt: `Tower setbacks (${Object.entries(towSb)
            .map(([k, v]) => `${k} ${v}m`)
            .join(', ')})`,
        };
      }
    }

    // 8. Parking Ratios
    if (!facts.parkingRatioSummary) {
      const parkMatch = clean.match(
        /\bPARKING\s*(?:RATIO|REQUIREMENTS?|SCHEDULE)\s*[:=,-]?\s*([^.\n]{12,160})/i
      );
      if (parkMatch) {
        facts.parkingRatioSummary = {
          value: parkMatch[1].trim(),
          page: page.pageNumber,
          excerpt: parkMatch[0].trim(),
        };
      }
    }

    // 9. Site Plan Issue / Renewal Date
    if (!facts.issueDateRaw) {
      const dateMatches = Array.from(
        clean.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g)
      )
        .map((m) => ({
          raw: `${m[1]}.${m[2]}.${m[3]}`,
          date: parseIssueDateDmy(`${m[1]}.${m[2]}.${m[3]}`),
        }))
        .filter((d): d is { raw: string; date: Date } => d.date !== null)
        .sort((a, b) => b.date.getTime() - a.date.getTime());

      const validityMatch = clean.match(/VALID\s*(?:FOR|PERIOD)\s*:?\s*(\d+)\s*YEARS?/i);
      if (dateMatches.length > 0 && /(site\s*plan|affection\s*plan|renewed|validity|valid\s*for)/i.test(clean)) {
        facts.issueDateRaw = {
          value: dateMatches[0].raw,
          validityYears: validityMatch ? parseInt(validityMatch[1], 10) : 2,
          page: page.pageNumber,
          excerpt: `Issued ${dateMatches[0].raw}${validityMatch ? ` (valid ${validityMatch[1]} yrs)` : ''}`,
        };
      }
    }
  }

  return facts;
}

/**
 * Merges multi-document regulatory facts across all Data Room files, upgrades
 * [ASSUMPTION] fields to [FROM DRIVE] with filename + page citations, auto-resolves
 * BuildReadinessOverlay blockers, and flags cross-document conflicts.
 */
export function parseDataRoomDocuments(
  documents: DataRoomDocumentInput[],
  basePlot: PlotSourceData,
  referenceDate: Date = new Date()
): DataRoomAuditResult {
  const classifiedFiles: ClassifiedDataRoomFile[] = [];
  const docFactsMap = new Map<string, { file: ClassifiedDataRoomFile; facts: ExtractedDocFacts }>();

  for (const doc of documents) {
    const preview = doc.pages.map((p) => p.text).join(' ').slice(0, 2000);
    const classified = classifyDataRoomFile(
      {
        id: doc.id,
        name: doc.name,
        relativePath: doc.relativePath,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes ?? 0,
      },
      preview
    );
    classifiedFiles.push(classified);
    docFactsMap.set(doc.id, { file: classified, facts: extractFactsFromDocument(doc) });
  }

  // Build 5-bucket FOUND vs MISSING checklist
  const checklistByBucket: Record<DataRoomBucketId, ChecklistSlotStatus[]> = {
    '01-land-title': [],
    '02-zoning-authority': [],
    '03-technical-survey': [],
    '04-commercial-cost': [],
    '05-legal-rera': [],
  };

  let foundSlotsCount = 0;
  let totalSlotsCount = 0;

  for (const bucket of DUBAI_DATA_ROOM_BUCKETS) {
    for (const slot of bucket.slots) {
      totalSlotsCount += 1;
      const matched = classifiedFiles
        .filter((f) => f.matchedSlotIds.includes(slot.slotId))
        .map((f) => ({ id: f.id, name: f.name, relativePath: f.relativePath }));
      const status: 'FOUND' | 'MISSING' = matched.length > 0 ? 'FOUND' : 'MISSING';
      if (status === 'FOUND') foundSlotsCount += 1;
      checklistByBucket[bucket.id].push({
        slotId: slot.slotId,
        bucketId: bucket.id,
        label: slot.label,
        required: slot.required,
        status,
        matchedFiles: matched,
      });
    }
  }

  // Pick primary Site Plan / Affection Plan PDF candidate (prefer newest / renewed)
  const sitePlanCandidates = classifiedFiles.filter((f) => f.isSitePlanCandidate);
  let primarySitePlanFileId: string | null = null;
  if (sitePlanCandidates.length > 0) {
    const sortedCandidates = [...sitePlanCandidates].sort((a, b) => {
      const aDate = parseIssueDateDmy(docFactsMap.get(a.id)?.facts.issueDateRaw?.value)?.getTime() ?? 0;
      const bDate = parseIssueDateDmy(docFactsMap.get(b.id)?.facts.issueDateRaw?.value)?.getTime() ?? 0;
      return bDate - aDate;
    });
    primarySitePlanFileId = sortedCandidates[0].id;
  }

  // Start from existing basePlot regulatory data
  const merged: SitePlanRegulatoryData = {
    ...(basePlot.regulatoryData ?? {}),
    driveCitations: { ...(basePlot.regulatoryData?.driveCitations ?? {}) },
  };
  const upgrades: DriveUpgradeSummaryItem[] = [];
  const resolvedBlockers: Record<string, DriveBlockerResolution> = {};
  const conflicts: DataRoomConflict[] = [];

  const isAuthoritativeBucket = (b: DataRoomBucketId) =>
    b === '01-land-title' || b === '02-zoning-authority';

  const authoritativeEntries = Array.from(docFactsMap.values()).filter(({ file }) =>
    isAuthoritativeBucket(file.bucketId)
  );
  const secondaryEntries = Array.from(docFactsMap.values()).filter(
    ({ file }) => !isAuthoritativeBucket(file.bucketId)
  );

  // Sort authoritative entries so 02-zoning-authority (DCR, GFA letter, DCAA NOC) takes priority for zoning rules
  authoritativeEntries.sort((a, b) => {
    if (a.file.bucketId === b.file.bucketId) return 0;
    return a.file.bucketId === '02-zoning-authority' ? -1 : 1;
  });

  const recordCitation = (
    fieldKey: string,
    label: string,
    valueLabel: string,
    file: ClassifiedDataRoomFile,
    page?: number,
    excerpt?: string
  ) => {
    merged.driveCitations = merged.driveCitations ?? {};
    merged.driveCitations[fieldKey] = {
      filename: file.name,
      page,
      bucketId: file.bucketId,
      excerpt,
    };
    upgrades.push({
      fieldKey,
      label,
      valueLabel,
      filename: file.name,
      page,
      bucketId: file.bucketId,
    });
  };

  const basePlotArea =
    merged.officialAreaSqMeters ?? basePlot.officialAreaSqMeters ?? 0;

  // 1. Merge Permitted GFA & Max FAR from authoritative docs
  for (const { file, facts } of authoritativeEntries) {
    if (facts.maxAllowedGfaSqMeters && !merged.driveCitations?.maxAllowedGfaSqMeters) {
      merged.maxAllowedGfaSqMeters = facts.maxAllowedGfaSqMeters.value;
      merged.gfaExplicitlyStated = true;
      recordCitation(
        'maxAllowedGfaSqMeters',
        'Permitted Max GFA',
        `${facts.maxAllowedGfaSqMeters.value.toLocaleString('en-US')} m²`,
        file,
        facts.maxAllowedGfaSqMeters.page,
        facts.maxAllowedGfaSqMeters.excerpt
      );
      if (!facts.maxFar && basePlotArea > 10 && !merged.driveCitations?.maxFar) {
        const derivedFar = Number((facts.maxAllowedGfaSqMeters.value / basePlotArea).toFixed(2));
        merged.maxFar = derivedFar;
        recordCitation(
          'maxFar',
          'Derived Max FAR',
          `${derivedFar.toFixed(2)}×`,
          file,
          facts.maxAllowedGfaSqMeters.page,
          facts.maxAllowedGfaSqMeters.excerpt
        );
      }
      resolvedBlockers['blocker-gfa-far'] = {
        blockerId: 'blocker-gfa-far',
        filename: file.name,
        bucketId: file.bucketId,
        bucketLabel: BUCKET_LABELS[file.bucketId],
        reason: `Permitted GFA (${facts.maxAllowedGfaSqMeters.value.toLocaleString('en-US')} m²) verified`,
        page: facts.maxAllowedGfaSqMeters.page,
      };
    }

    if (facts.maxFar && !merged.driveCitations?.maxFar) {
      merged.maxFar = facts.maxFar.value;
      merged.gfaExplicitlyStated = true;
      recordCitation(
        'maxFar',
        'Permitted Max FAR',
        `${facts.maxFar.value.toFixed(2)}×`,
        file,
        facts.maxFar.page,
        facts.maxFar.excerpt
      );
      if (!resolvedBlockers['blocker-gfa-far']) {
        resolvedBlockers['blocker-gfa-far'] = {
          blockerId: 'blocker-gfa-far',
          filename: file.name,
          bucketId: file.bucketId,
          bucketLabel: BUCKET_LABELS[file.bucketId],
          reason: `Permitted FAR (${facts.maxFar.value.toFixed(2)}×) verified`,
          page: facts.maxFar.page,
        };
      }
    }

    // 2. DCAA Approved Max Height (m)
    if (facts.maxHeightMeters && !merged.driveCitations?.maxHeightMeters) {
      merged.maxHeightMeters = facts.maxHeightMeters.value;
      recordCitation(
        'maxHeightMeters',
        'DCAA Approved Max Height',
        `${facts.maxHeightMeters.value.toFixed(1)} m`,
        file,
        facts.maxHeightMeters.page,
        facts.maxHeightMeters.excerpt
      );
    }

    // 3. Podium & Tower Setbacks
    if (facts.podiumSetbacks && !merged.driveCitations?.podiumSetbacks) {
      merged.podiumSetbacks = { ...(merged.podiumSetbacks ?? {}), ...facts.podiumSetbacks.value };
      recordCitation(
        'podiumSetbacks',
        'Podium Setbacks',
        facts.podiumSetbacks.excerpt,
        file,
        facts.podiumSetbacks.page,
        facts.podiumSetbacks.excerpt
      );
    }
    if (facts.towerSetbacks && !merged.driveCitations?.towerSetbacks) {
      merged.towerSetbacks = { ...(merged.towerSetbacks ?? {}), ...facts.towerSetbacks.value };
      recordCitation(
        'towerSetbacks',
        'Tower Setbacks',
        facts.towerSetbacks.excerpt,
        file,
        facts.towerSetbacks.page,
        facts.towerSetbacks.excerpt
      );
    }

    // 4. Parking Ratios
    if (facts.parkingRatioSummary && !merged.driveCitations?.parkingRatioSummary) {
      merged.parkingRatioSummary = facts.parkingRatioSummary.value;
      merged.parkingNote = facts.parkingRatioSummary.value;
      recordCitation(
        'parkingRatioSummary',
        'Parking Ratios',
        facts.parkingRatioSummary.value,
        file,
        facts.parkingRatioSummary.page,
        facts.parkingRatioSummary.excerpt
      );
    }

    // 5. Renewed Site Plan Validity
    if (facts.issueDateRaw) {
      const candidateValidity = computeValidityStatus(
        facts.issueDateRaw.value,
        facts.issueDateRaw.validityYears ?? merged.validityYears ?? 2,
        referenceDate
      );
      const currentDate = parseIssueDateDmy(merged.issueDateRaw)?.getTime() ?? 0;
      const nextDate = parseIssueDateDmy(facts.issueDateRaw.value)?.getTime() ?? 0;
      if (nextDate > currentDate) {
        merged.issueDateRaw = facts.issueDateRaw.value;
        if (facts.issueDateRaw.validityYears) {
          merged.validityYears = facts.issueDateRaw.validityYears;
        }
        recordCitation(
          'issueDateRaw',
          'Renewed Site Plan Validity',
          candidateValidity.label,
          file,
          facts.issueDateRaw.page,
          facts.issueDateRaw.excerpt
        );
        if (!candidateValidity.isExpired) {
          resolvedBlockers['blocker-expired'] = {
            blockerId: 'blocker-expired',
            filename: file.name,
            bucketId: file.bucketId,
            bucketLabel: BUCKET_LABELS[file.bucketId],
            reason: candidateValidity.label,
            page: facts.issueDateRaw.page,
          };
        }
      }
    }
  }

  // Resolve blocker-setbacks-parking when DCR or setbacks/parking facts are found
  if (merged.driveCitations?.podiumSetbacks || merged.driveCitations?.towerSetbacks || merged.driveCitations?.parkingRatioSummary) {
    const cite =
      merged.driveCitations.towerSetbacks ??
      merged.driveCitations.podiumSetbacks ??
      merged.driveCitations.parkingRatioSummary!;
    resolvedBlockers['blocker-setbacks-parking'] = {
      blockerId: 'blocker-setbacks-parking',
      filename: cite.filename,
      bucketId: cite.bucketId as DataRoomBucketId,
      bucketLabel: BUCKET_LABELS[cite.bucketId as DataRoomBucketId] ?? '02. Zoning & Authority',
      reason: 'Setbacks & parking ratios verified from DCR',
      page: cite.page,
    };
  }

  // Document-presence blocker resolution (Demarcation Survey, Geotech, Utility/Aviation NOCs)
  const findFirstFileForSlot = (slotId: string) =>
    classifiedFiles.find((f) => f.matchedSlotIds.includes(slotId));

  const demarcationFile = findFirstFileForSlot('demarcation-survey');
  if (demarcationFile) {
    resolvedBlockers['blocker-demarcation-coords'] = {
      blockerId: 'blocker-demarcation-coords',
      filename: demarcationFile.name,
      bucketId: demarcationFile.bucketId,
      bucketLabel: BUCKET_LABELS[demarcationFile.bucketId],
      reason: 'Demarcation survey / plot coordinates attached in Data Room',
    };
  }

  const geotechFile = findFirstFileForSlot('geotechnical-report');
  if (geotechFile) {
    resolvedBlockers['blocker-geotech-soil'] = {
      blockerId: 'blocker-geotech-soil',
      filename: geotechFile.name,
      bucketId: geotechFile.bucketId,
      bucketLabel: BUCKET_LABELS[geotechFile.bucketId],
      reason: 'Geotechnical / soil investigation report attached in Data Room',
    };
  }

  const utilityNocFile =
    findFirstFileForSlot('rta-dewa-nocs') ?? findFirstFileForSlot('dcaa-aviation-noc');
  if (utilityNocFile) {
    resolvedBlockers['blocker-utility-nocs'] = {
      blockerId: 'blocker-utility-nocs',
      filename: utilityNocFile.name,
      bucketId: utilityNocFile.bucketId,
      bucketLabel: BUCKET_LABELS[utilityNocFile.bucketId],
      reason: 'Authority / utility NOC attached in Data Room',
    };
  }

  // Cross-Document Conflict Detection (Authoritative vs Commercial/Technical docs)
  const authGfa =
    merged.maxAllowedGfaSqMeters ??
    (merged.maxFar && basePlotArea > 10 ? merged.maxFar * basePlotArea : undefined);
  const authGfaSource =
    merged.driveCitations?.maxAllowedGfaSqMeters?.filename ??
    merged.driveCitations?.maxFar?.filename ??
    'Affection Plan / DCR';

  const authHeight = merged.maxHeightMeters;
  const authHeightSource =
    merged.driveCitations?.maxHeightMeters?.filename ?? 'DCAA Aviation NOC';

  const authRetailPct = merged.retailGfaSharePct;
  const authRetailSource =
    merged.driveCitations?.retailGfaSharePct?.filename ??
    `${basePlot.plotNumber ?? 'Site Plan'} Affection Plan`;

  for (const { file, facts } of secondaryEntries) {
    // Conflict 1: Feasibility / Schedule GFA exceeds authoritative GFA limit
    if (authGfa !== undefined && facts.maxAllowedGfaSqMeters) {
      if (facts.maxAllowedGfaSqMeters.value > authGfa + 5) {
        conflicts.push({
          id: `conflict-gfa-${file.id}`,
          severity: 'ERROR',
          parameter: 'Total Permitted GFA',
          authoritativeValue: `${authGfa.toLocaleString('en-US', { maximumFractionDigits: 1 })} m²`,
          authoritativeSource: authGfaSource,
          conflictingValue: `${facts.maxAllowedGfaSqMeters.value.toLocaleString('en-US', { maximumFractionDigits: 1 })} m²`,
          conflictingSource: `${file.name} (p. ${facts.maxAllowedGfaSqMeters.page})`,
          detail: `${file.name} assumes ${(facts.maxAllowedGfaSqMeters.value - authGfa).toLocaleString('en-US', { maximumFractionDigits: 1 })} m² more GFA than permitted by ${authGfaSource}.`,
        });
      }
    } else if (merged.maxFar !== undefined && facts.maxFar) {
      if (facts.maxFar.value > merged.maxFar + 0.05) {
        conflicts.push({
          id: `conflict-far-${file.id}`,
          severity: 'ERROR',
          parameter: 'Maximum FAR',
          authoritativeValue: `${merged.maxFar.toFixed(2)}×`,
          authoritativeSource: authGfaSource,
          conflictingValue: `${facts.maxFar.value.toFixed(2)}×`,
          conflictingSource: `${file.name} (p. ${facts.maxFar.page})`,
          detail: `${file.name} assumes FAR ${facts.maxFar.value.toFixed(2)}×, exceeding the ${merged.maxFar.toFixed(2)}× cap in ${authGfaSource}.`,
        });
      }
    }

    // Conflict 2: Feasibility / Schedule height exceeds DCAA Aviation Height NOC
    if (authHeight !== undefined && facts.maxHeightMeters) {
      if (facts.maxHeightMeters.value > authHeight + 0.5) {
        conflicts.push({
          id: `conflict-height-${file.id}`,
          severity: 'ERROR',
          parameter: 'DCAA Max Building Height',
          authoritativeValue: `${authHeight.toFixed(1)} m`,
          authoritativeSource: authHeightSource,
          conflictingValue: `${facts.maxHeightMeters.value.toFixed(1)} m`,
          conflictingSource: `${file.name} (p. ${facts.maxHeightMeters.page})`,
          detail: `${file.name} proposes ${facts.maxHeightMeters.value.toFixed(1)} m height, exceeding the DCAA approved ceiling of ${authHeight.toFixed(1)} m.`,
        });
      }
    }

    // Conflict 3: Retail GFA % mismatch vs Site Plan / DCR mandate
    if (authRetailPct !== undefined && facts.retailGfaSharePct) {
      if (Math.abs(facts.retailGfaSharePct.value - authRetailPct) >= 1) {
        conflicts.push({
          id: `conflict-retail-${file.id}`,
          severity: 'WARNING',
          parameter: 'Mandated Retail GFA Share',
          authoritativeValue: `${authRetailPct}%`,
          authoritativeSource: authRetailSource,
          conflictingValue: `${facts.retailGfaSharePct.value}%`,
          conflictingSource: `${file.name} (p. ${facts.retailGfaSharePct.page})`,
          detail: `${file.name} models ${facts.retailGfaSharePct.value}% Retail GFA instead of the mandated ${authRetailPct}% in ${authRetailSource}.`,
        });
      }
    }

    // Conflict 4: Plot area discrepancy (> 1%)
    if (basePlotArea > 50 && facts.officialAreaSqMeters) {
      const pctDiff = Math.abs(facts.officialAreaSqMeters.value - basePlotArea) / basePlotArea;
      if (pctDiff > 0.01) {
        conflicts.push({
          id: `conflict-area-${file.id}`,
          severity: 'WARNING',
          parameter: 'Official Plot Area',
          authoritativeValue: `${basePlotArea.toFixed(2)} m²`,
          authoritativeSource: `${basePlot.plotNumber ?? 'Site Plan'} Affection Plan`,
          conflictingValue: `${facts.officialAreaSqMeters.value.toFixed(2)} m²`,
          conflictingSource: `${file.name} (p. ${facts.officialAreaSqMeters.page})`,
          detail: `Plot area differs by ${(pctDiff * 100).toFixed(1)}% between the Affection Plan and ${file.name}.`,
        });
      }
    }
  }

  // Build suggestedMassingPatch respecting Dubai legal envelope limits
  const suggestedMassingPatch: Partial<MassingAssumptions> = {};
  if (merged.maxFar !== undefined) {
    suggestedMassingPatch.assumedFar = merged.maxFar;
  } else if (merged.maxAllowedGfaSqMeters !== undefined && basePlotArea > 10) {
    suggestedMassingPatch.assumedFar = Number(
      (merged.maxAllowedGfaSqMeters / basePlotArea).toFixed(2)
    );
  }
  if (merged.maxHeightMeters !== undefined) {
    suggestedMassingPatch.dcaaHeightCapM = merged.maxHeightMeters;
  }
  if (merged.podiumSetbacks) {
    const vals = Object.values(merged.podiumSetbacks).filter((v): v is number => v !== undefined);
    if (vals.length > 0) {
      suggestedMassingPatch.podiumSetbackM = Math.max(...vals);
    }
  }
  if (merged.towerSetbacks) {
    const vals = Object.values(merged.towerSetbacks).filter((v): v is number => v !== undefined);
    if (vals.length > 0) {
      suggestedMassingPatch.towerSetbackM = Math.max(...vals);
    }
  }
  if (merged.podiumCoveragePct !== undefined) {
    suggestedMassingPatch.podiumCoverageOverridePct = merged.podiumCoveragePct;
  }
  if (merged.towerCoveragePct !== undefined) {
    suggestedMassingPatch.towerCoverageOverridePct = merged.towerCoveragePct;
  }

  return {
    classifiedFiles,
    checklistByBucket,
    foundSlotsCount,
    totalSlotsCount,
    primarySitePlanFileId,
    mergedRegulatoryData: merged,
    suggestedMassingPatch,
    upgrades,
    resolvedBlockers,
    conflicts,
    parsedAtIso: referenceDate.toISOString(),
  };
}
