import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlotSourceData } from '../types/plot';
import { computePlotMetrics } from './plotGeometry';
import { extractAffectionPlanAllowances } from './massingEngine';
import {
  classifyDataRoomFile,
  parseDataRoomDocuments,
  type DataRoomDocumentInput,
} from './dataRoomParser';
import { parseDriveFolderId } from './googleDriveClient';

function createBaseJvcPlot(): PlotSourceData {
  return {
    id: 'attached-jvc10ahrg001a-pdf',
    name: 'JVC10AHRG001A (Site Plan PDF)',
    subtitle: '2,324.48 m² · 5-sided parcel · Al Barsha South Fourth',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    width: 1000,
    height: 1000,
    corners: [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.72 },
      { x: 0.68, y: 0.82 },
      { x: 0.2, y: 0.82 },
    ],
    metersPerPixel: 0.08,
    sourceType: 'pdf',
    officialAreaSqMeters: 2324.48,
    plotNumber: 'JVC10AHRG001A',
    regulatoryData: {
      plotNumber: 'JVC10AHRG001A',
      officialAreaSqMeters: 2324.48,
      community: 'AL BARSHA SOUTH FOURTH 681',
      authority: 'Trakhees (Ports, Customs & Free Zone Corporation — Dubai)',
      masterDeveloper: 'Nakheel / Jumeirah Village LLC',
      landUse: 'Mixed Use (Hotel / Residential / Offices) with 30% of GFA as Retail',
      retailGfaSharePct: 30,
      buildingHeight: 'Unlimited (Subject to Dubai Civil Aviation approval)',
      requiresAviationApproval: true,
      podiumCoveragePct: 100,
      towerCoveragePct: 50,
      setbackNote: 'As per Trakhees Regulations & Master Developer DCR',
      scale: 'NTS',
      issueDateRaw: '6.9.2022',
      validityYears: 2,
      coordinatesDeferred: true,
      servicesRelocationOnOwner: true,
      gfaExplicitlyStated: false,
    },
  };
}

test('parseDriveFolderId extracts folder IDs from Drive URLs and raw IDs', () => {
  assert.equal(
    parseDriveFolderId(
      'https://drive.google.com/drive/folders/1u_U7406C_ZZ79ZUfrNqtn3sk7AsJEqLk?usp=drive_link'
    ),
    '1u_U7406C_ZZ79ZUfrNqtn3sk7AsJEqLk'
  );
  assert.equal(
    parseDriveFolderId('1yDMiTJlE6HVdwHRfaMs4vX7n_gO6Z3I4'),
    '1yDMiTJlE6HVdwHRfaMs4vX7n_gO6Z3I4'
  );
  assert.equal(parseDriveFolderId('not a folder'), null);
});

test('classifyDataRoomFile categorizes files into the 5 Dubai development buckets', () => {
  const sitePlan = classifyDataRoomFile({
    id: 'f1',
    name: 'JVC10AHRG001A_Site_Plan_2026.pdf',
    relativePath: '01. Land/JVC10AHRG001A_Site_Plan_2026.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 120000,
  });
  assert.equal(sitePlan.bucketId, '01-land-title');
  assert.equal(sitePlan.isSitePlanCandidate, true);
  assert.ok(sitePlan.matchedSlotIds.includes('affection-site-plan'));

  const dcr = classifyDataRoomFile({
    id: 'f2',
    name: 'Nakheel_JVC_DCR_v4.pdf',
    relativePath: '02. Zoning/Nakheel_JVC_DCR_v4.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 240000,
  });
  assert.equal(dcr.bucketId, '02-zoning-authority');
  assert.ok(dcr.matchedSlotIds.includes('master-developer-dcr'));

  const geotech = classifyDataRoomFile({
    id: 'f3',
    name: 'Soil_Investigation_Geotech_Report.pdf',
    relativePath: '03. Technical/Soil_Investigation_Geotech_Report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 540000,
  });
  assert.equal(geotech.bucketId, '03-technical-survey');
  assert.ok(geotech.matchedSlotIds.includes('geotechnical-report'));

  const boq = classifyDataRoomFile({
    id: 'f4',
    name: 'QS_Cost_Estimate_BOQ.csv',
    relativePath: '04. Commercial/QS_Cost_Estimate_BOQ.csv',
    mimeType: 'text/csv',
    sizeBytes: 18000,
  });
  assert.equal(boq.bucketId, '04-commercial-cost');
  assert.ok(boq.matchedSlotIds.includes('qs-cost-estimate'));

  const rera = classifyDataRoomFile({
    id: 'f5',
    name: 'RERA_Escrow_Account_Certificate.pdf',
    relativePath: '05. Legal/RERA_Escrow_Account_Certificate.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 90000,
  });
  assert.equal(rera.bucketId, '05-legal-rera');
  assert.ok(rera.matchedSlotIds.includes('rera-escrow'));
});

test('parseDataRoomDocuments merges multi-document regulatory parameters, upgrades provenance to FROM_DRIVE, and resolves all 6 blockers', () => {
  const basePlot = createBaseJvcPlot();
  const docs: DataRoomDocumentInput[] = [
    {
      id: 'doc-site-plan',
      name: 'JVC10AHRG001A_Renewed_Site_Plan_2026.pdf',
      relativePath: '01. Land & Title/JVC10AHRG001A_Renewed_Site_Plan_2026.pdf',
      mimeType: 'application/pdf',
      pages: [
        {
          pageNumber: 1,
          text: 'TRAKHEES RENEWED SITE PLAN PLOT NUMBER JVC10AHRG001A PLOT AREA 2324.48 SQ.M ISSUE DATE 15.05.2026 VALID FOR 2 YEARS',
        },
      ],
    },
    {
      id: 'doc-dcr',
      name: 'Nakheel_JVC_Master_DCR.pdf',
      relativePath: '02. Zoning & Authority/Nakheel_JVC_Master_DCR.pdf',
      mimeType: 'application/pdf',
      pages: [
        {
          pageNumber: 1,
          text: 'Nakheel Jumeirah Village Circle Development Control Regulations (DCR) for Plot JVC10AHRG001A.',
        },
        {
          pageNumber: 4,
          text: 'Maximum Permitted GFA: 15,109.12 sq.m (Max FAR: 6.5). Podium Setbacks: Front 0m, Rear 0m, Left 0m, Right 0m. Tower Setbacks: Front 6.0m, Rear 5.0m, Left 4.5m, Right 4.5m.',
        },
        {
          pageNumber: 7,
          text: 'Parking Ratio: 1 bay per Studio/1BR, 1.5 bays per 2BR, 1 bay per 50 sqm Retail GFA.',
        },
      ],
    },
    {
      id: 'doc-dcaa',
      name: 'DCAA_Aviation_Height_NOC_2026.pdf',
      relativePath: '02. Zoning & Authority/DCAA_Aviation_Height_NOC_2026.pdf',
      mimeType: 'application/pdf',
      pages: [
        {
          pageNumber: 2,
          text: 'Dubai Civil Aviation Authority (DCAA) NOC: Plot JVC10AHRG001A. DCAA Approved Max Building Height: 96.5 m AGL.',
        },
      ],
    },
    {
      id: 'doc-demarcation',
      name: 'DLTM_Demarcation_Survey_JVC10AHRG001A.pdf',
      relativePath: '03. Technical & Survey/DLTM_Demarcation_Survey_JVC10AHRG001A.pdf',
      mimeType: 'application/pdf',
      pages: [{ pageNumber: 1, text: 'Certified Plot Demarcation Certificate and DLTM Coordinates.' }],
    },
    {
      id: 'doc-geotech',
      name: 'Geotechnical_Soil_Report_Boreholes.pdf',
      relativePath: '03. Technical & Survey/Geotechnical_Soil_Report_Boreholes.pdf',
      mimeType: 'application/pdf',
      pages: [{ pageNumber: 1, text: 'Soil Investigation Report — 4 deep boreholes to 35m depth.' }],
    },
  ];

  const referenceDate = new Date(Date.UTC(2026, 11, 8));
  const audit = parseDataRoomDocuments(docs, basePlot, referenceDate);

  assert.equal(audit.primarySitePlanFileId, 'doc-site-plan');
  assert.equal(audit.conflicts.length, 0);

  // Verify merged regulatory parameters & citations
  assert.equal(audit.mergedRegulatoryData.maxAllowedGfaSqMeters, 15109.12);
  assert.equal(audit.mergedRegulatoryData.maxFar, 6.5);
  assert.equal(audit.mergedRegulatoryData.maxHeightMeters, 96.5);
  assert.equal(audit.mergedRegulatoryData.podiumSetbacks?.front, 0);
  assert.equal(audit.mergedRegulatoryData.towerSetbacks?.front, 6.0);
  assert.equal(audit.mergedRegulatoryData.towerSetbacks?.rear, 5.0);
  assert.equal(audit.mergedRegulatoryData.issueDateRaw, '15.05.2026');
  assert.ok(audit.mergedRegulatoryData.parkingRatioSummary?.includes('1 bay per Studio/1BR'));

  assert.equal(
    audit.mergedRegulatoryData.driveCitations?.maxAllowedGfaSqMeters?.filename,
    'Nakheel_JVC_Master_DCR.pdf'
  );
  assert.equal(audit.mergedRegulatoryData.driveCitations?.maxAllowedGfaSqMeters?.page, 4);
  assert.equal(
    audit.mergedRegulatoryData.driveCitations?.maxHeightMeters?.filename,
    'DCAA_Aviation_Height_NOC_2026.pdf'
  );
  assert.equal(audit.mergedRegulatoryData.driveCitations?.maxHeightMeters?.page, 2);

  // Verify massingEngine upgrades ASSUMPTION_EDITABLE -> FROM_DRIVE
  const upgradedPlot: PlotSourceData = {
    ...basePlot,
    regulatoryData: audit.mergedRegulatoryData,
  };
  const metrics = computePlotMetrics(
    upgradedPlot.corners,
    upgradedPlot.width,
    upgradedPlot.height,
    0,
    upgradedPlot.metersPerPixel,
    0
  );
  const allowances = extractAffectionPlanAllowances(upgradedPlot, metrics);
  assert.equal(allowances.maxFar.provenance, 'FROM_DRIVE');
  assert.equal(allowances.maxFar.sourceFilename, 'Nakheel_JVC_Master_DCR.pdf');
  assert.equal(allowances.maxFar.sourcePage, 4);
  assert.equal(allowances.maxHeightMeters.provenance, 'FROM_DRIVE');
  assert.equal(allowances.maxHeightMeters.value, 96.5);
  assert.equal(allowances.towerSetbacks.front.provenance, 'FROM_DRIVE');

  // Verify all 6 BuildReadinessOverlay blockers auto-resolved
  assert.ok(audit.resolvedBlockers['blocker-expired']);
  assert.ok(audit.resolvedBlockers['blocker-gfa-far']);
  assert.ok(audit.resolvedBlockers['blocker-setbacks-parking']);
  assert.ok(audit.resolvedBlockers['blocker-demarcation-coords']);
  assert.ok(audit.resolvedBlockers['blocker-geotech-soil']);
  assert.ok(audit.resolvedBlockers['blocker-utility-nocs']);

  // Verify suggestedMassingPatch respects legal envelope
  assert.equal(audit.suggestedMassingPatch.assumedFar, 6.5);
  assert.equal(audit.suggestedMassingPatch.dcaaHeightCapM, 96.5);
  assert.equal(audit.suggestedMassingPatch.podiumCoverageOverridePct, 100);
  assert.equal(audit.suggestedMassingPatch.towerCoverageOverridePct, 50);
});

test('parseDataRoomDocuments flags cross-document conflicts when Feasibility exceeds DCR GFA, DCAA height, or deviates from 30% Retail', () => {
  const basePlot = createBaseJvcPlot();
  const docs: DataRoomDocumentInput[] = [
    {
      id: 'doc-dcr',
      name: 'Nakheel_JVC_DCR.pdf',
      relativePath: '02. Zoning/Nakheel_JVC_DCR.pdf',
      mimeType: 'application/pdf',
      pages: [
        {
          pageNumber: 3,
          text: 'Permitted GFA: 13,946.88 sq.m (Max FAR: 6.0).',
        },
      ],
    },
    {
      id: 'doc-dcaa',
      name: 'DCAA_Height_NOC.pdf',
      relativePath: '02. Zoning/DCAA_Height_NOC.pdf',
      mimeType: 'application/pdf',
      pages: [
        {
          pageNumber: 1,
          text: 'DCAA Approved Max Building Height: 85.0 m AGL.',
        },
      ],
    },
    {
      id: 'doc-feasibility',
      name: 'JVC10AHRG001A_Feasibility_Model_v2.csv',
      relativePath: '04. Commercial/JVC10AHRG001A_Feasibility_Model_v2.csv',
      mimeType: 'text/csv',
      pages: [
        {
          pageNumber: 1,
          text: 'Plot Area: 2,450.00 sq.m, Proposed GFA: 18,500 sq.m, Proposed Building Height: 112.0 m, Retail GFA Share: 15%',
        },
      ],
    },
  ];

  const audit = parseDataRoomDocuments(docs, basePlot, new Date(Date.UTC(2026, 11, 8)));

  assert.equal(audit.conflicts.length, 4);
  const params = audit.conflicts.map((c) => c.parameter);
  assert.ok(params.includes('Total Permitted GFA'));
  assert.ok(params.includes('DCAA Max Building Height'));
  assert.ok(params.includes('Mandated Retail GFA Share'));
  assert.ok(params.includes('Official Plot Area'));

  const gfaConflict = audit.conflicts.find((c) => c.parameter === 'Total Permitted GFA')!;
  assert.equal(gfaConflict.severity, 'ERROR');
  assert.equal(gfaConflict.authoritativeSource, 'Nakheel_JVC_DCR.pdf');

  const heightConflict = audit.conflicts.find((c) => c.parameter === 'DCAA Max Building Height')!;
  assert.equal(heightConflict.severity, 'ERROR');
  assert.equal(heightConflict.authoritativeSource, 'DCAA_Height_NOC.pdf');
});
