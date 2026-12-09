import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { PlotSourceData } from '../types/plot';
import { computePlotMetrics } from '../utils/plotGeometry';
import {
  computePreliminaryEnvelope,
  createDefaultMassingAssumptions,
  getHudComplianceStatus,
} from '../utils/buildReadiness';
import type { SceneMaterialLibrary } from './plotSceneMaterials';
import {
  buildCompliantMassingGroup,
  buildSetbacksEasementGroup,
  computeSceneUnitsPerMeter,
  computeSignedAreaXZ,
  insetAndScalePolygonXZ,
} from './plotSceneModels';

const SAMPLE_JVC_PLOT: PlotSourceData = {
  id: 'jvc-massing-test',
  name: 'JVC10AHRG001A',
  subtitle: '1701.29 m² · 5-sided parcel · AL BARSHA SOUTH FOURTH',
  dataUrl: '',
  width: 1200,
  height: 1200,
  metersPerPixel: 0.1,
  sourceType: 'pdf',
  officialAreaSqMeters: 1701.29,
  plotNumber: 'JVC10AHRG001A',
  corners: [
    { x: 0.25, y: 0.22 },
    { x: 0.72, y: 0.22 },
    { x: 0.76, y: 0.34 },
    { x: 0.76, y: 0.76 },
    { x: 0.25, y: 0.76 },
  ],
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
    parkingNote: 'Refer to Trakhees Building & Design Regulations',
    setbackNote: 'Refer to Trakhees Building & Design Regulations',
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

function createStubMaterials(): SceneMaterialLibrary {
  const std = () => new THREE.MeshStandardMaterial();
  const phys = () => new THREE.MeshPhysicalMaterial();
  const basic = () => new THREE.MeshBasicMaterial();
  return {
    groundFloor: std(),
    plinthStone: std(),
    slabSide: std(),
    concreteBase: std(),
    brushedBrass: phys(),
    anodizedAluminum: std(),
    darkSlateMetal: std(),
    surveyCobalt: std(),
    surveyAmber: std(),
    highlightFrame: std(),
    opticalGlass: phys(),
    rubberFoot: std(),
    treeTrunk: std(),
    treeFoliage: std(),
    compassDial: std(),
    contactShadow: basic(),
    northNeedle: std(),
    southNeedle: std(),
    basementWireframe: std(),
    retailPodiumGlass: phys(),
    parkingPodiumConcrete: std(),
    amenityDeckGreenery: std(),
    towerFacadeGlass: phys(),
    floorSlabBand: std(),
    dcaaCeilingPlane: basic(),
    nonCompliantHighlight: phys(),
    easementZoneFill: basic(),
    accessCorridorFill: basic(),
    podiumSetbackLine: new THREE.LineDashedMaterial(),
    towerSetbackLine: new THREE.LineDashedMaterial(),
    setbackTickLine: new THREE.LineBasicMaterial(),
    disposables: [],
  };
}

test('computeSceneUnitsPerMeter and insetAndScalePolygonXZ preserve exact coverage ratio and winding', () => {
  const slabW = 9.4;
  const slabD = 9.4;
  const cornersXZ = SAMPLE_JVC_PLOT.corners.map((c) => ({
    x: (c.x - 0.5) * slabW,
    z: (c.y - 0.5) * slabD,
  }));

  const unitsPerM = computeSceneUnitsPerMeter(cornersXZ, SAMPLE_JVC_PLOT, 1701.29);
  assert.ok(unitsPerM > 0.05 && unitsPerM < 0.25, `Expected realistic scale, got ${unitsPerM}`);

  const origArea = Math.abs(computeSignedAreaXZ(cornersXZ));
  const towerPts = insetAndScalePolygonXZ(cornersXZ, 4.5 * unitsPerM, 0.5, 0.5);
  const towerArea = Math.abs(computeSignedAreaXZ(towerPts));
  assert.ok(
    Math.abs(towerArea / origArea - 0.5) < 0.02,
    `Tower area ratio should match 0.50 within 2%, got ${(towerArea / origArea).toFixed(4)}`
  );

  // Winding order reversal must still inset inward rather than expand outward
  const reversed = [...cornersXZ].reverse();
  const revInset = insetAndScalePolygonXZ(reversed, 4.5 * unitsPerM, 0.5, 0.5);
  const revArea = Math.abs(computeSignedAreaXZ(revInset));
  assert.ok(revArea <= origArea * 0.51, 'Reversed winding must still inset inward');
});

test('buildCompliantMassingGroup constructs basements, podiums, amenity deck, tower floors, and DCAA breach highlights', () => {
  const metrics = computePlotMetrics(
    SAMPLE_JVC_PLOT.corners,
    SAMPLE_JVC_PLOT.width,
    SAMPLE_JVC_PLOT.height,
    SAMPLE_JVC_PLOT.metersPerPixel,
    0,
    SAMPLE_JVC_PLOT.officialAreaSqMeters
  );
  const assumptions = {
    ...createDefaultMassingAssumptions(SAMPLE_JVC_PLOT),
    dcaaHeightCapM: 38, // Cuts mid-tower (~53.5m total height -> lower floors compliant, upper floors breaching)
  };
  const envelope = computePreliminaryEnvelope(SAMPLE_JVC_PLOT, metrics, assumptions);
  const materials = createStubMaterials();

  const group = buildCompliantMassingGroup(
    SAMPLE_JVC_PLOT,
    envelope,
    assumptions,
    { slabW: 9.4, slabD: 9.4, slabTopY: 0.5 },
    materials
  );

  const meshes: THREE.Mesh[] = [];
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
  });

  const basementMeshes = meshes.filter((m) => m.material === materials.basementWireframe);
  const retailMeshes = meshes.filter((m) => m.material === materials.retailPodiumGlass);
  const concreteMeshes = meshes.filter((m) => m.material === materials.parkingPodiumConcrete);
  const greeneryMeshes = meshes.filter((m) => m.material === materials.amenityDeckGreenery);
  const compliantTowerMeshes = meshes.filter((m) => m.material === materials.towerFacadeGlass);
  const breachingMeshes = meshes.filter((m) => m.material === materials.nonCompliantHighlight);
  const dcaaPlanes = meshes.filter((m) => m.material === materials.dcaaCeilingPlane);

  assert.equal(basementMeshes.length, assumptions.basementLevels);
  assert.ok(basementMeshes.every((m) => m.position.y < 0.5), 'Basements must sit below slabTopY');
  assert.ok(retailMeshes.length >= 1, 'Ground retail glass mesh must exist');
  assert.ok(concreteMeshes.length >= assumptions.podiumLevels, 'Floor-by-floor concrete podiums must exist');
  assert.ok(greeneryMeshes.length >= 1, 'Amenity deck greenery must exist');
  assert.ok(compliantTowerMeshes.length >= 1, 'Lower compliant tower floors must remain cobalt glass');
  assert.ok(breachingMeshes.length >= 1, 'Overflowing tower floors above 38m cap must use nonCompliantHighlight');
  assert.equal(dcaaPlanes.length, 1, 'DCAA warning ceiling plane must be present when dcaaHeightCapM is set');
});

test('buildSetbacksEasementGroup generates easement buffer zone, dashed setback loops, and primary access strip', () => {
  const metrics = computePlotMetrics(
    SAMPLE_JVC_PLOT.corners,
    SAMPLE_JVC_PLOT.width,
    SAMPLE_JVC_PLOT.height,
    0,
    SAMPLE_JVC_PLOT.metersPerPixel,
    0
  );
  const assumptions = createDefaultMassingAssumptions(SAMPLE_JVC_PLOT);
  const envelope = computePreliminaryEnvelope(SAMPLE_JVC_PLOT, metrics, assumptions);
  const materials = createStubMaterials();

  const group = buildSetbacksEasementGroup(
    SAMPLE_JVC_PLOT,
    envelope,
    assumptions,
    { slabW: 9.4, slabD: 9.4, slabTopY: 0.5 },
    materials
  );

  const meshes: THREE.Mesh[] = [];
  const lines: THREE.Line[] = [];
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    if ((obj as THREE.Line).isLine) lines.push(obj as THREE.Line);
  });

  assert.ok(
    meshes.some((m) => m.material === materials.easementZoneFill),
    'Setback/easement buffer mesh must exist'
  );
  assert.ok(
    meshes.some((m) => m.material === materials.accessCorridorFill),
    'Primary access (*) strip must exist when hasAccessMarker is true'
  );
  assert.ok(
    lines.some((l) => l.material === materials.podiumSetbackLine),
    'Dashed podium setback perimeter loop must exist'
  );
  assert.ok(
    lines.filter((l) => l.material === materials.towerSetbackLine).length >= 2,
    'Lower and upper dashed tower setback envelope loops must exist'
  );
  assert.ok(
    lines.some((l) => l.material === materials.setbackTickLine),
    'Corner setback guide ticks must exist'
  );
});

test('getHudComplianceStatus prioritizes EXCEEDS DCAA CAP > CHECK PARKING > COMPLIANT', () => {
  const metrics = computePlotMetrics(
    SAMPLE_JVC_PLOT.corners,
    SAMPLE_JVC_PLOT.width,
    SAMPLE_JVC_PLOT.height,
    0,
    SAMPLE_JVC_PLOT.metersPerPixel,
    0
  );
  const baseAssumptions = {
    ...createDefaultMassingAssumptions(SAMPLE_JVC_PLOT),
    basementLevels: 3,
    podiumLevels: 4,
    dcaaHeightCapM: null,
  };
  const compliantEnv = computePreliminaryEnvelope(SAMPLE_JVC_PLOT, metrics, baseAssumptions);
  assert.equal(getHudComplianceStatus(compliantEnv, baseAssumptions), 'COMPLIANT');

  const shortParkingAssumptions = {
    ...baseAssumptions,
    basementLevels: 0,
    podiumLevels: 0,
  };
  const shortEnv = computePreliminaryEnvelope(SAMPLE_JVC_PLOT, metrics, shortParkingAssumptions);
  assert.equal(getHudComplianceStatus(shortEnv, shortParkingAssumptions), 'CHECK PARKING');

  const dcaaBreachAssumptions = {
    ...shortParkingAssumptions,
    dcaaHeightCapM: 45,
  };
  const breachEnv = computePreliminaryEnvelope(SAMPLE_JVC_PLOT, metrics, dcaaBreachAssumptions);
  assert.equal(getHudComplianceStatus(breachEnv, dcaaBreachAssumptions), 'EXCEEDS DCAA CAP');
});

