import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlotMetrics, PlotSourceData } from '../types/plot';
import {
  buildAllowanceExportJson,
  computeHardMathematicalLimits,
  extractAffectionPlanAllowances,
  SQM_TO_SQFT,
} from './massingEngine';

function createJvcAffectionPlanPlot(): { plot: PlotSourceData; metrics: PlotMetrics } {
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
    metersPerPixel: 0.095,
    sourceType: 'pdf',
    officialAreaSqMeters: 1701.29,
    plotNumber: 'JVC10AHRG001A',
    regulatoryData: {
      plotNumber: 'JVC10AHRG001A',
      officialAreaSqMeters: 1701.29,
      community: 'AL BARSHA SOUTH FOURTH 681',
      authority: 'Trakhees (Ports, Customs & Free Zone Corporation — Dubai)',
      masterDeveloper: 'Nakheel / Jumeirah Village LLC',
      landUse: 'Mixed Use(Hotel+Residential+Offices) with 30% of GFA as Retail',
      retailGfaSharePct: 30,
      buildingHeight: 'Unlimited (to obtain approval from Dubai civil aviation)',
      requiresAviationApproval: true,
      towerCoveragePct: 50,
      podiumCoveragePct: 100,
      setbackNote: '(Refer to Trakhees Building & Design Regulations in parallel with the master developer\'s DCR)',
      scale: 'NTS',
      issueDateRaw: '6.9.2022',
      validityYears: 2,
      drawingNo: 'JVC2022P110',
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

test('extractAffectionPlanAllowances tags PDF-printed fields FROM_PDF and omitted fields ASSUMPTION_EDITABLE for JVC10AHRG001A', () => {
  const { plot, metrics } = createJvcAffectionPlanPlot();
  const allowances = extractAffectionPlanAllowances(plot, metrics);

  // Locked FROM_PDF fields
  assert.equal(allowances.plotNumber.value, 'JVC10AHRG001A');
  assert.equal(allowances.plotNumber.provenance, 'FROM_PDF');
  assert.equal(allowances.plotNumber.locked, true);

  assert.equal(allowances.plotAreaSqm.value, 1701.29);
  assert.equal(allowances.plotAreaSqm.provenance, 'FROM_PDF');
  assert.equal(allowances.plotAreaSqm.locked, true);

  assert.equal(allowances.permittedLandUse.provenance, 'FROM_PDF');
  assert.equal(allowances.retailGfaSharePct.value, 30);
  assert.equal(allowances.retailGfaSharePct.provenance, 'FROM_PDF');
  assert.equal(allowances.residentialGfaSharePct.value, 70);
  assert.equal(allowances.residentialGfaSharePct.provenance, 'FROM_PDF');

  assert.equal(allowances.maxPodiumCoveragePct.value, 100);
  assert.equal(allowances.maxPodiumCoveragePct.provenance, 'FROM_PDF');
  assert.equal(allowances.maxTowerCoveragePct.value, 50);
  assert.equal(allowances.maxTowerCoveragePct.provenance, 'FROM_PDF');

  assert.equal(allowances.heightRestrictionRule.provenance, 'FROM_PDF');

  // Omitted / deferred fields must be ASSUMPTION_EDITABLE & unlocked
  assert.equal(allowances.maxFar.provenance, 'ASSUMPTION_EDITABLE');
  assert.equal(allowances.maxFar.locked, false);
  assert.equal(allowances.directMaxGfaSqm.provenance, 'ASSUMPTION_EDITABLE');
  assert.equal(allowances.maxHeightMeters.provenance, 'ASSUMPTION_EDITABLE');
  assert.equal(allowances.podiumSetbacks.front.provenance, 'ASSUMPTION_EDITABLE');
  assert.equal(allowances.towerSetbacks.front.provenance, 'ASSUMPTION_EDITABLE');
});

test('computeHardMathematicalLimits calculates exact locked footprints and GFA splits for JVC10AHRG001A', () => {
  const { plot, metrics } = createJvcAffectionPlanPlot();
  const allowances = extractAffectionPlanAllowances(plot, metrics);
  const limits = computeHardMathematicalLimits(allowances, plot, -11.1);

  assert.ok(Math.abs(limits.plotAreaSqm - 1701.29) < 0.001);
  assert.ok(Math.abs(limits.plotAreaSqft - 1701.29 * SQM_TO_SQFT) < 0.05);

  // Max Podium Footprint = Plot Area x 100%
  assert.ok(Math.abs(limits.maxPodiumFootprintSqm - 1701.29) < 0.001);
  // Max Tower Footprint = Plot Area x 50%
  assert.ok(Math.abs(limits.maxTowerFootprintSqm - 850.645) < 0.001);

  // Default FAR 6.0 -> Total Allowed GFA = 1701.29 x 6.0 = 10207.74
  assert.ok(Math.abs(limits.totalAllowedGfaSqm - 10207.74) < 0.01);
  // Retail 30% -> 3062.322, Residential 70% -> 7145.418
  assert.ok(Math.abs(limits.allowedRetailGfaSqm - 3062.322) < 0.01);
  assert.ok(Math.abs(limits.allowedResidentialGfaSqm - 7145.418) < 0.01);
  assert.ok(Math.abs(limits.allowedRetailGfaSqm + limits.allowedResidentialGfaSqm - limits.totalAllowedGfaSqm) < 0.001);
  assert.equal(limits.exceedsHeightCap, false);
});

test('direct Max GFA mode and tight DCAA height cap update hard limits and compliance flag accurately', () => {
  const { plot, metrics } = createJvcAffectionPlanPlot();
  const base = extractAffectionPlanAllowances(plot, metrics);
  const edited = {
    ...base,
    gfaInputMode: 'direct-gfa' as const,
    directMaxGfaSqm: { ...base.directMaxGfaSqm, value: 12000 },
    maxHeightMeters: { ...base.maxHeightMeters, value: 30 },
  };

  const limits = computeHardMathematicalLimits(edited, plot, -11.1);
  assert.ok(Math.abs(limits.totalAllowedGfaSqm - 12000) < 0.001);
  assert.ok(Math.abs(limits.allowedRetailGfaSqm - 3600) < 0.001);
  assert.ok(Math.abs(limits.allowedResidentialGfaSqm - 8400) < 0.001);
  assert.ok(Math.abs(limits.effectiveFar - 12000 / 1701.29) < 0.001);
  assert.equal(limits.exceedsHeightCap, true);

  const exported = JSON.parse(buildAllowanceExportJson(edited, limits));
  assert.equal(exported.hardMathematicalLimits.totalAllowedGfaSqm, 12000);
  assert.equal(exported.hardMathematicalLimits.allowedRetailGfaSqm, 3600);
  assert.equal(exported.hardMathematicalLimits.allowedResidentialGfaSqm, 8400);
});
