import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlotMetrics, PlotSourceData } from '../types/plot';
import {
  buildSkillSetChecklistMarkdown,
  computePreliminaryEnvelope,
  computeValidityStatus,
  createDefaultMassingAssumptions,
  evaluateSitePlanReadiness,
  getMandatoryProfessionalsSkillSet,
  normalizePrimaryUseSplit,
  parseIssueDateDmy,
  PROJECT_PHASES,
} from './buildReadiness';

function createJvcSamplePlot(): { plot: PlotSourceData; metrics: PlotMetrics } {
  const plot: PlotSourceData = {
    id: 'attached-jvc10ahrg001a-pdf',
    name: 'JVC10AHRG001A (Site Plan PDF)',
    subtitle: '1701.29 m² · 5-sided parcel · AL BARSHA SOUTH FOURTH',
    dataUrl: 'data:image/png;base64,AAAA',
    width: 839,
    height: 731,
    corners: [
      { x: 0.25, y: 0.18 },
      { x: 0.78, y: 0.29 },
      { x: 0.71, y: 0.77 },
      { x: 0.27, y: 0.68 },
      { x: 0.2, y: 0.56 },
    ],
    metersPerPixel: 0.09,
    sourceType: 'pdf',
    officialAreaSqMeters: 1701.29,
    plotNumber: 'JVC10AHRG001A',
    regulatoryData: {
      plotNumber: 'JVC10AHRG001A',
      officialAreaSqMeters: 1701.29,
      community: 'AL BARSHA SOUTH FOURTH 681',
      authority: 'Trakhees (Ports, Customs & Free Zone Corporation — Dubai)',
      masterDeveloper: 'Nakheel / Jumeirah Village LLC',
      ownerOfTitle: 'Terra Firma Investment Limited',
      titleType: 'PRIVATE',
      landUse: 'Mixed Use(Hotel+Residential+Offices) with 30% of GFA as Retail',
      retailGfaSharePct: 30,
      buildingHeight: 'Unlimited (to obtain approval from Dubai civil aviation)',
      requiresAviationApproval: true,
      towerCoveragePct: 50,
      podiumCoveragePct: 100,
      parkingNote:
        "(Refer to Trakhees Building & Design Regulations in parallel with the master developer's DCR)",
      setbackNote:
        "(Refer to Trakhees Building & Design Regulations in parallel with the master developer's DCR)",
      scale: 'NTS',
      issueDateRaw: '6.9.2022',
      validityYears: 2,
      drawingNo: 'JVC2022P110',
      affectionPlanRef: '600-4933',
      hasAccessMarker: true,
      coordinatesDeferred: true,
      servicesRelocationOnOwner: true,
      gfaExplicitlyStated: false,
    },
  };

  const metrics: PlotMetrics = {
    sideLengthsPx: [340, 500, 428, 413, 124],
    sideLengthsMeters: [30.5, 45.0, 38.5, 37.2, 11.18],
    perimeterMeters: 162.38,
    areaSqMeters: 1701.29,
    recommendedRotationDeg: -11.1,
    residualTiltDeg: 0,
    isVerticallyAligned: true,
  };

  return { plot, metrics };
}

test('parseIssueDateDmy and computeValidityStatus detect expired 2-year Trakhees site plan', () => {
  const parsed = parseIssueDateDmy('6.9.2022');
  assert.ok(parsed);
  assert.equal(parsed.getUTCFullYear(), 2022);
  assert.equal(parsed.getUTCMonth(), 8);
  assert.equal(parsed.getUTCDate(), 6);

  const expiredCheck = computeValidityStatus(
    '6.9.2022',
    2,
    new Date(Date.UTC(2026, 0, 15))
  );
  assert.equal(expiredCheck.isExpired, true);
  assert.equal(expiredCheck.expiryDateIso, '2024-09-06');

  const validCheck = computeValidityStatus(
    '6.9.2022',
    2,
    new Date(Date.UTC(2023, 5, 1))
  );
  assert.equal(validCheck.isExpired, false);
});

test('evaluateSitePlanReadiness flags JVC10AHRG001A as concept-ready but permit-blocked', () => {
  const { plot, metrics } = createJvcSamplePlot();
  const report = evaluateSitePlanReadiness(
    plot,
    metrics,
    new Date(Date.UTC(2026, 11, 4))
  );

  assert.equal(report.canRunConceptFeasibility, true);
  assert.equal(report.canStartConstruction, false);
  assert.equal(report.validity.isExpired, true);
  assert.ok(Math.abs((report.maxPodiumFootprintSqm ?? 0) - 1701.29) < 0.01);
  assert.ok(Math.abs((report.maxTowerFootprintSqm ?? 0) - 850.645) < 0.01);
  assert.equal(report.retailGfaSharePct, 30);

  const blockerIds = report.missingBlockers.map((b) => b.id);
  assert.ok(blockerIds.includes('blocker-expired'));
  assert.ok(blockerIds.includes('blocker-gfa-far'));
  assert.ok(blockerIds.includes('blocker-setbacks-parking'));
  assert.ok(blockerIds.includes('blocker-demarcation-coords'));
  assert.ok(blockerIds.includes('blocker-geotech-soil'));
  assert.ok(blockerIds.includes('blocker-utility-nocs'));
});

test('getMandatoryProfessionalsSkillSet covers all 4 phases and surfaces plot-specific triggers', () => {
  const { plot, metrics } = createJvcSamplePlot();
  const disciplines = getMandatoryProfessionalsSkillSet(plot, metrics);

  assert.equal(disciplines.length, 10);
  for (const phase of PROJECT_PHASES) {
    assert.ok(
      disciplines.some((d) => d.phaseId === phase.id),
      `Expected at least one mandatory discipline in ${phase.id}`
    );
  }

  const surveyor = disciplines.find((d) => d.id === 'land-surveyor');
  assert.ok(surveyor?.plotSpecificTrigger.includes('NTS'));

  const traffic = disciplines.find((d) => d.id === 'traffic-aviation-noc');
  assert.ok(traffic?.plotSpecificTrigger.includes('DCAA'));
});

test('computePreliminaryEnvelope calculates exact GFA splits, closed-loop Trakhees parking, NSA/BUA, and floorFormula', () => {
  const { plot, metrics } = createJvcSamplePlot();
  const defaults = createDefaultMassingAssumptions(plot);
  const envelope = computePreliminaryEnvelope(plot, metrics, defaults);

  // Exact footprints (JVC 100% podium, 0m podium setback, 50% tower)
  assert.ok(Math.abs(envelope.maxPodiumFootprintSqm - 1701.29) < 0.01);
  assert.ok(Math.abs(envelope.netPodiumFootprintSqm - 1701.29) < 0.01);
  assert.ok(Math.abs(envelope.maxTowerFootprintSqm - 850.645) < 0.01);

  // Exact GFA allocation (FAR 6.0 -> 10,207.74 m², 30% retail = 3,062.322, 70% primary = 7,145.418)
  const totalGfa = 1701.29 * 6.0;
  const retailGfa = totalGfa * 0.3;
  const primaryGfa = totalGfa * 0.7;
  assert.ok(Math.abs(envelope.estimatedTotalGfaSqm - totalGfa) < 0.05);
  assert.ok(Math.abs(envelope.retailGfaSqm - retailGfa) < 0.05);
  assert.ok(Math.abs(envelope.groundRetailGfaSqm + envelope.podiumRetailGfaSqm - retailGfa) < 0.01);
  assert.ok(Math.abs(envelope.primaryUsesGfaSqm - primaryGfa) < 0.05);

  // Primary use split: 70% Residential, 20% Hotel, 10% Office of the 70% non-retail GFA
  assert.ok(Math.abs(envelope.residentialGfaSqm - primaryGfa * 0.7) < 0.05);
  assert.ok(Math.abs(envelope.hotelGfaSqm - primaryGfa * 0.2) < 0.05);
  assert.ok(Math.abs(envelope.officeGfaSqm - primaryGfa * 0.1) < 0.05);

  // Closed-loop Trakhees parking check: 1/50 retail, 1/75 res, 1/90 hotel, 1/50 office, +10% buffer
  const expectedBaseBays =
    retailGfa / 50 +
    (primaryGfa * 0.7) / 75 +
    (primaryGfa * 0.2) / 90 +
    (primaryGfa * 0.1) / 50;
  const expectedRequiredBays = Math.ceil(expectedBaseBays * 1.1);
  assert.equal(envelope.requiredParkingBays, expectedRequiredBays);
  assert.equal(envelope.requiredParkingBuaSqm, expectedRequiredBays * 35);
  assert.equal(envelope.parkingShortfallBays, 0);
  assert.ok(envelope.parkingCapacityBays >= envelope.requiredParkingBays);

  // Floor formula, NSA (82% tower / 85% retail), BUA & compliance checks
  assert.equal(envelope.towerFloors, Math.ceil(primaryGfa / envelope.governingTowerFootprintSqm));
  assert.equal(envelope.floorFormula, `2B + G + 3P + Amenity + ${envelope.towerFloors}F`);
  assert.ok(
    Math.abs(envelope.netSellableAreaSqm - (primaryGfa * 0.82 + retailGfa * 0.85)) < 0.1
  );
  assert.ok(envelope.totalBuaSqm > envelope.estimatedTotalGfaSqm);
  assert.equal(envelope.complianceChecks.length, 5);
  assert.ok(envelope.complianceChecks.every((c) => c.status === 'PASS'));
});

test('computePreliminaryEnvelope enforces coverage clamping, podium setback reduction, parking shortfall, and DCAA height FAIL', () => {
  const { plot, metrics } = createJvcSamplePlot();
  const base = createDefaultMassingAssumptions(plot);

  const stressed = computePreliminaryEnvelope(plot, metrics, {
    ...base,
    assumedFar: 10.0,
    podiumCoverageOverridePct: 120, // exceeds 100% -> must clamp & FAIL check
    towerCoverageOverridePct: 65, // exceeds 50% -> must clamp & FAIL check
    podiumSetbackM: 3.0,
    basementLevels: 0,
    podiumLevels: 1,
    dcaaHeightCapM: 45, // too low for FAR 10 tower -> FAIL check
  });

  // Effective footprints must stay clamped <= regulatory ceilings
  assert.equal(stressed.effectivePodiumCoveragePct, 100);
  assert.equal(stressed.effectiveTowerCoveragePct, 50);
  assert.ok(stressed.netPodiumFootprintSqm < stressed.maxPodiumFootprintSqm);

  // Parking must report shortfall and recommend more podium levels
  assert.ok(stressed.parkingShortfallBays > 25);
  assert.ok(stressed.requiredParkingPodiumLevels > 1);

  const byId = new Map(stressed.complianceChecks.map((c) => [c.id, c]));
  assert.equal(byId.get('podium-coverage')?.status, 'FAIL');
  assert.equal(byId.get('tower-coverage')?.status, 'FAIL');
  assert.equal(byId.get('parking-balance')?.status, 'FAIL');
  assert.equal(byId.get('dcaa-height-cap')?.status, 'FAIL');

  // Verify primary use split normalization
  const normalized = normalizePrimaryUseSplit({
    residentialPct: 50,
    hotelPct: 50,
    officePct: 0,
  });
  assert.equal(normalized.residentialPct, 50);
  assert.equal(normalized.hotelPct, 50);
  assert.equal(normalized.officePct, 0);
});

test('buildSkillSetChecklistMarkdown generates structured brief with checklist states and compliance summary', () => {
  const { plot, metrics } = createJvcSamplePlot();
  const report = evaluateSitePlanReadiness(
    plot,
    metrics,
    new Date(Date.UTC(2026, 11, 4))
  );
  const pros = getMandatoryProfessionalsSkillSet(plot, metrics);
  const env = computePreliminaryEnvelope(
    plot,
    metrics,
    createDefaultMassingAssumptions(plot)
  );

  const md = buildSkillSetChecklistMarkdown(
    plot,
    report,
    pros,
    env,
    new Set(['lead-architect']),
    new Set(['blocker-expired'])
  );

  assert.ok(md.includes('JVC10AHRG001A'));
  assert.ok(md.includes('[x] **Lead Architect / Architect of Record (AOR)**'));
  assert.ok(md.includes('[x] **Renewed / Valid Site Plan**'));
  assert.ok(md.includes('1/10 Engaged'));
  assert.ok(md.includes(env.floorFormula));
});
