import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeUnitMixOptimization,
  createDefaultUnitMixConfig,
  displayAreaToSqm,
  normalizeUnitMixPercentages,
  sqmToDisplayArea,
  updateUnitMixPercentage,
  type UnitMixOptimizerInputs,
} from './unitMixOptimizer';

const JVC_BASELINE_INPUTS: UnitMixOptimizerInputs = {
  plotAreaSqm: 1701.29,
  netPodiumFootprintSqm: 1701.29,
  governingTowerFootprintSqm: 850.65,
  retailGfaSqm: 3062.32,
  podiumRetailGfaSqm: 1616.22,
  residentialGfaSqm: 5001.79,
  hotelGfaSqm: 1429.08,
  officeGfaSqm: 714.54,
  towerFloors: 9,
  baselineBasementLevels: 2,
  baselinePodiumLevels: 3,
  floorToFloorGroundRetailM: 5.5,
  floorToFloorPodiumM: 3.4,
  floorToFloorAmenityM: 4.5,
  floorToFloorTowerM: 3.2,
  dcaaHeightCapM: null,
};

test('updateUnitMixPercentage and normalizeUnitMixPercentages always sum strictly to 100%', () => {
  const start = createDefaultUnitMixConfig().mixPct;
  assert.equal(start.studio + start.oneBr + start.twoBr + start.threeBr, 100);

  const heavyStudio = updateUnitMixPercentage(start, 'studio', 70);
  assert.equal(heavyStudio.studio, 70);
  assert.equal(
    heavyStudio.studio + heavyStudio.oneBr + heavyStudio.twoBr + heavyStudio.threeBr,
    100
  );

  const allStudio = updateUnitMixPercentage(heavyStudio, 'studio', 100);
  assert.deepEqual(allStudio, { studio: 100, oneBr: 0, twoBr: 0, threeBr: 0 });

  // Stepping back down from 100% redistributes cleanly across remaining types
  const restored = updateUnitMixPercentage(allStudio, 'studio', 40);
  assert.equal(restored.studio, 40);
  assert.equal(restored.studio + restored.oneBr + restored.twoBr + restored.threeBr, 100);

  const normalized = normalizeUnitMixPercentages({
    studio: 13,
    oneBr: 29,
    twoBr: 17,
    threeBr: 9,
  });
  assert.equal(
    normalized.studio + normalized.oneBr + normalized.twoBr + normalized.threeBr,
    100
  );
});

test('m² <-> sq. ft. conversion is lossless within floating-point precision', () => {
  const sqft = sqmToDisplayArea(72, 'sqft');
  assert.ok(Math.abs(sqft - 775.0) < 0.05);
  const back = displayAreaToSqm(sqft, 'sqm' === 'sqm' ? 'sqft' : 'sqm');
  assert.ok(Math.abs(back - 72) < 1e-6);
});

test('computeUnitMixOptimization computes Dubai unit-based parking, typical floor counts, and retail shops for JVC10AHRG001A', () => {
  const cfg = createDefaultUnitMixConfig();
  const res = computeUnitMixOptimization(JVC_BASELINE_INPUTS, cfg);

  assert.equal(res.coreAreaPct, 17);
  assert.equal(res.sellableEfficiencyPct, 83);
  assert.ok(Math.abs(res.coreAreaSqm - 850.65 * 0.17) < 0.2);
  assert.ok(res.totalUnitsPerFloor >= 6 && res.totalUnitsPerFloor <= 10);
  assert.equal(res.typicalFloorBlocks.length, res.totalUnitsPerFloor);
  assert.ok(res.totalResidentialUnits >= 40 && res.totalResidentialUnits <= 65);
  // Retail NSA = 3062.32 * 0.85 = 2602.97 m² / 85 m² ≈ 31 shops
  assert.equal(res.retailUnitsCount, 31);

  // Verify exact Dubai unit-based bays: Studio 1.0, 1BR 1.0, 2BR 1.5, 3BR 2.0
  const expectedResBays = res.unitRows.reduce(
    (acc, row) => acc + row.totalTowerUnits * row.parkingBaysPerUnit,
    0
  );
  assert.equal(res.residentialParkingBays, expectedResBays);
  assert.equal(
    res.totalRequiredParkingBays,
    Math.ceil(
      (res.residentialParkingBays +
        res.retailParkingBays +
        res.hotelParkingBays +
        res.officeParkingBays) *
        1.1
    )
  );
});

test('heavy Studio mix increases required bays and auto-adds Podium levels first, then spills to Basements when DCAA-capped', () => {
  const studioHeavy = {
    ...createDefaultUnitMixConfig(),
    mixPct: { studio: 85, oneBr: 15, twoBr: 0, threeBr: 0 },
    avgSizeSqm: { studio: 36, oneBr: 65, twoBr: 112, threeBr: 155 },
  };

  // Unlimited height: auto-adds Podium levels first without adding basements
  const unlimitedRes = computeUnitMixOptimization(
    { ...JVC_BASELINE_INPUTS, dcaaHeightCapM: null },
    studioHeavy
  );
  assert.ok(
    unlimitedRes.stackSolution.resolvedPodiumLevels >= 4,
    `Expected >= 4 podiums for studio-heavy parking, got ${unlimitedRes.stackSolution.resolvedPodiumLevels}`
  );
  assert.equal(
    unlimitedRes.stackSolution.resolvedBasementLevels,
    2,
    'Should keep baseline 2 basements when podiums are uncapped'
  );

  // Tight DCAA cap (48m): caps podiums at 1P and spills remaining parking demand into Basements!
  const dcaaCappedRes = computeUnitMixOptimization(
    { ...JVC_BASELINE_INPUTS, dcaaHeightCapM: 48 },
    studioHeavy
  );
  assert.ok(
    dcaaCappedRes.stackSolution.resolvedPodiumLevels <= 2,
    `Expected podiums constrained by 48m DCAA cap, got ${dcaaCappedRes.stackSolution.resolvedPodiumLevels}`
  );
  assert.ok(
    dcaaCappedRes.stackSolution.resolvedBasementLevels > 2,
    `Expected basement spill > 2B under 48m DCAA cap, got ${dcaaCappedRes.stackSolution.resolvedBasementLevels}`
  );
  assert.equal(dcaaCappedRes.stackSolution.spilledToBasementForDcaa, true);
});
