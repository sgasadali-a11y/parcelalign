import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlotSourceData } from '../types/plot';
import { computePlotMetrics } from './plotGeometry';
import {
  computePreliminaryEnvelope,
  createDefaultMassingAssumptions,
} from './buildReadiness';
import {
  computeHardMathematicalLimits,
  extractAffectionPlanAllowances,
} from './massingEngine';
import { createDefaultUnitMixConfig } from './unitMixOptimizer';
import {
  buildAreaReconciliation,
  buildFloorStackSchedule,
  buildScheduleCsv,
  buildStandaloneBriefHtml,
  evaluateComplianceScorecard,
} from './complianceExport';

function createJvcFixture(): PlotSourceData {
  return {
    id: 'jvc10ahrg001a',
    name: 'JVC10AHRG001A (Site Plan PDF)',
    subtitle: 'Trakhees Site Plan',
    dataUrl: '',
    width: 1200,
    height: 900,
    corners: [
      { x: 0.25, y: 0.18 },
      { x: 0.72, y: 0.12 },
      { x: 0.78, y: 0.76 },
      { x: 0.36, y: 0.84 },
      { x: 0.23, y: 0.72 },
    ],
    metersPerPixel: 0.08,
    sourceType: 'pdf',
    plotNumber: 'JVC10AHRG001A',
    officialAreaSqMeters: 1701.29,
    regulatoryData: {
      authority: 'Trakhees — PCFC (Dubai)',
      plotNumber: 'JVC10AHRG001A',
      community: 'Jumeirah Village Circle',
      officialAreaSqMeters: 1701.29,
      landUse: 'Mixed Use (Residential / Commercial / Hotel / Office)',
      podiumCoveragePct: 100,
      towerCoveragePct: 50,
      retailGfaSharePct: 30,
      buildingHeight: 'Unlimited subject to DCAA Aviation NOC',
      issueDateRaw: '06/09/2022',
    },
  };
}

test('evaluateComplianceScorecard returns all 7 checks with accurate PASS/WARN/FAIL and dual engineering gates', () => {
  const plot = createJvcFixture();
  const metrics = computePlotMetrics(plot.corners, plot.width, plot.height, 0, plot.metersPerPixel, 0);
  const allowances = extractAffectionPlanAllowances(plot, metrics);
  const limits = computeHardMathematicalLimits(allowances, plot, 0);
  const assumptions = createDefaultMassingAssumptions(plot);
  const unitMix = createDefaultUnitMixConfig();
  const envelope = computePreliminaryEnvelope(plot, metrics, assumptions, unitMix);

  const scorecard = evaluateComplianceScorecard(allowances, limits, assumptions, envelope);

  assert.equal(scorecard.rows.length, 7);
  assert.equal(scorecard.failCount, 0);
  assert.equal(scorecard.gates.conceptGate.status, 'READY');
  assert.equal(scorecard.gates.authorityGate.status, 'PENDING_VERIFICATION');
  assert.equal(scorecard.gates.authorityGate.items.length, 4);

  // Verify exact Retail % match PASS and Unlimited Height WARN (pending DCAA NOC)
  const retailRow = scorecard.rows.find((r) => r.id === 'retail-gfa-share');
  const heightRow = scorecard.rows.find((r) => r.id === 'total-height-dcaa');
  assert.equal(retailRow?.status, 'PASS');
  assert.equal(heightRow?.status, 'WARN');

  // Now breach DCAA height cap (35m) and FAR allowance (4.0 vs proposed 6.0)
  const tightAssumptions = { ...assumptions, dcaaHeightCapM: 35 };
  const tightAllowances = {
    ...allowances,
    maxFar: { ...allowances.maxFar, value: 4.0 },
  };
  const tightLimits = computeHardMathematicalLimits(tightAllowances, plot, 0);
  const breachedEnvelope = computePreliminaryEnvelope(plot, metrics, tightAssumptions, unitMix);
  const breachedScorecard = evaluateComplianceScorecard(
    tightAllowances,
    tightLimits,
    tightAssumptions,
    breachedEnvelope
  );

  assert.equal(
    breachedScorecard.rows.find((r) => r.id === 'total-gfa-far')?.status,
    'FAIL'
  );
  assert.equal(
    breachedScorecard.rows.find((r) => r.id === 'total-height-dcaa')?.status,
    'FAIL'
  );
  assert.equal(breachedScorecard.gates.conceptGate.status, 'ACTION_REQUIRED');
});

test('buildFloorStackSchedule and buildScheduleCsv reconcile exact GFA, parking bays, and unit totals', () => {
  const plot = createJvcFixture();
  const metrics = computePlotMetrics(plot.corners, plot.width, plot.height, 0, plot.metersPerPixel, 0);
  const assumptions = createDefaultMassingAssumptions(plot);
  const unitMix = createDefaultUnitMixConfig();
  const envelope = computePreliminaryEnvelope(plot, metrics, assumptions, unitMix);

  const schedule = buildFloorStackSchedule(plot, assumptions, envelope, unitMix);
  const reconciliation = buildAreaReconciliation(envelope, unitMix);

  // Exact structural count: B + G + P + AMN + Tower
  const expectedFloors =
    envelope.resolvedBasementLevels + 1 + envelope.resolvedPodiumLevels + 1 + envelope.towerFloors;
  assert.equal(schedule.rows.length, expectedFloors);

  // Exact parking capacity & unit count conservation
  assert.equal(schedule.totals.parkingBaysProvided, envelope.parkingCapacityBays);
  const expectedResUnits = envelope.unitMixResult!.totalResidentialUnits;
  const expectedRetailShops = envelope.unitMixResult!.retailUnitsCount;
  assert.equal(
    schedule.totals.studioUnits +
      schedule.totals.oneBrUnits +
      schedule.totals.twoBrUnits +
      schedule.totals.threeBrUnits,
    expectedResUnits
  );
  assert.equal(schedule.totals.retailShops, expectedRetailShops);
  assert.equal(schedule.totals.totalUnits, expectedResUnits + expectedRetailShops);

  // GFA reconciliation within 1 m²
  assert.ok(Math.abs(schedule.totals.gfaSqm - envelope.estimatedTotalGfaSqm) <= 1.0);
  assert.ok(Math.abs(reconciliation.totalGfaSqm - envelope.estimatedTotalGfaSqm) <= 1.0);

  // CSV structure includes UTF-8 BOM, both m2 and sq. ft. columns, unit columns, and TOTAL row
  const csv = buildScheduleCsv(schedule, plot, envelope);
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines.length, schedule.rows.length + 2); // header + rows + TOTAL
  assert.ok(lines[0].includes('GFA (m2),GFA (sq. ft.)'));
  assert.ok(lines[0].includes('Studio Units,1-BR Units,2-BR Units,3-BR Units,Retail Shops'));
  assert.ok(lines[lines.length - 1].includes(',TOTAL,'));
});

test('buildStandaloneBriefHtml embeds 3D snapshot and all 5 concept brief sections', () => {
  const plot = createJvcFixture();
  const metrics = computePlotMetrics(plot.corners, plot.width, plot.height, 0, plot.metersPerPixel, 0);
  const allowances = extractAffectionPlanAllowances(plot, metrics);
  const limits = computeHardMathematicalLimits(allowances, plot, 0);
  const assumptions = createDefaultMassingAssumptions(plot);
  const unitMix = createDefaultUnitMixConfig();
  const envelope = computePreliminaryEnvelope(plot, metrics, assumptions, unitMix);

  const html = buildStandaloneBriefHtml({
    plot,
    allowances,
    limits,
    assumptions,
    envelope,
    unitMixConfig: unitMix,
    scorecard: evaluateComplianceScorecard(allowances, limits, assumptions, envelope),
    schedule: buildFloorStackSchedule(plot, assumptions, envelope, unitMix),
    reconciliation: buildAreaReconciliation(envelope, unitMix),
    snapshotDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    generatedAtIso: '2026-12-08T14:40:00Z',
  });

  assert.ok(html.includes('JVC10AHRG001A'));
  assert.ok(html.includes('data:image/png;base64,iVBORw0KGgo='));
  assert.ok(html.includes('Compliance Audit Matrix'));
  assert.ok(html.includes('Area Reconciliation'));
  assert.ok(html.includes('Unit Mix &amp; Parking Schedule'));
  assert.ok(html.includes('Floor Stack Schedule'));
});
