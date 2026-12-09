import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOutlineCropDescriptors,
  computePlotMetrics,
  computeRotatedCanvasDimensions,
  computeVerticalRotationDeg,
  normalizeAngleDeg,
  rotatePoint,
  transformCornersToRotatedCanvas,
} from './plotGeometry';
import type { Point2D } from '../types/plot';

test('normalizeAngleDeg wraps values cleanly to (-180, 180]', () => {
  assert.equal(normalizeAngleDeg(0), 0);
  assert.equal(normalizeAngleDeg(360), 0);
  assert.equal(normalizeAngleDeg(270), -90);
  assert.equal(normalizeAngleDeg(-270), 90);
  assert.equal(normalizeAngleDeg(-180), 180);
});

test('computeVerticalRotationDeg aligns a 34.5 degree tilted rectangle to exact vertical', () => {
  const srcW = 1000;
  const srcH = 1000;
  const tiltDeg = 34.5;
  const center = { x: 500, y: 500 };

  // Start with a vertical rectangle centered at (500, 500)
  // A = top-left, B = top-right, C = bottom-right, D = bottom-left
  const upright: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 400, y: 300 },
    { x: 600, y: 300 },
    { x: 600, y: 700 },
    { x: 400, y: 700 },
  ];

  // Tilt it clockwise by +34.5 degrees
  const tilted = upright.map((p) => rotatePoint(p, center, tiltDeg));
  const normCorners = tilted.map((p) => ({ x: p.x / srcW, y: p.y / srcH })) as [
    Point2D,
    Point2D,
    Point2D,
    Point2D,
  ];

  const requiredRot = computeVerticalRotationDeg(normCorners, srcW, srcH, 0);
  assert.equal(requiredRot, -34.5);

  // Verify Side 1 (A -> D) becomes strictly vertical (xA === xD, yD > yA)
  const transformed = transformCornersToRotatedCanvas(normCorners, srcW, srcH, requiredRot);
  const [a, b, c, d] = transformed.cornersPx;
  assert.ok(Math.abs(a.x - d.x) < 0.05, `Expected Side 1 vertical, got dx=${Math.abs(a.x - d.x)}`);
  assert.ok(d.y > a.y, 'Expected Corner D below Corner A');
  assert.ok(Math.abs(a.y - b.y) < 0.05, 'Expected Side 2 horizontal');
  assert.ok(Math.abs(b.x - c.x) < 0.05, 'Expected Side 3 vertical');
});

test('computeRotatedCanvasDimensions expands bounding box properly for 45 degree rotation', () => {
  const dims = computeRotatedCanvasDimensions(1000, 1000, 45);
  const expected = Math.ceil(1000 * Math.SQRT2);
  assert.equal(dims.width, expected);
  assert.equal(dims.height, expected);
});

test('computeOutlineCropDescriptors generates all 11 valid in-bounds crop rectangles', () => {
  const corners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 400, y: 250 },
    { x: 800, y: 250 },
    { x: 800, y: 950 },
    { x: 400, y: 950 },
  ];
  const crops = computeOutlineCropDescriptors(corners, 1400, 1200, 20);
  assert.equal(crops.length, 11);

  const ids = new Set(crops.map((c) => c.id));
  assert.ok(ids.has('vertical-full'));
  assert.ok(ids.has('outline-tight'));
  assert.ok(ids.has('outline-masked'));
  assert.ok(ids.has('side-1'));
  assert.ok(ids.has('side-4'));
  assert.ok(ids.has('corner-1'));
  assert.ok(ids.has('corner-4'));

  for (const crop of crops) {
    assert.ok(crop.rect.x >= 0 && crop.rect.y >= 0, `Crop ${crop.id} origin out of bounds`);
    assert.ok(crop.rect.width > 0 && crop.rect.height > 0, `Crop ${crop.id} non-positive size`);
    assert.ok(
      crop.rect.x + crop.rect.width <= 1400 && crop.rect.y + crop.rect.height <= 1200,
      `Crop ${crop.id} exceeds canvas bounds`
    );
  }

  const tight = crops.find((c) => c.id === 'outline-tight')!;
  assert.equal(tight.rect.x, 380);
  assert.equal(tight.rect.y, 230);
  assert.equal(tight.rect.width, 440);
  assert.equal(tight.rect.height, 740);
});

test('computePlotMetrics calculates area, perimeter, and alignment flag accurately', () => {
  const corners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0.3, y: 0.2 },
    { x: 0.7, y: 0.2 },
    { x: 0.7, y: 0.8 },
    { x: 0.3, y: 0.8 },
  ];
  // 400px wide x 600px tall at 0.1 m/px => 40m x 60m => area 2400 m^2, perimeter 200m
  const metrics = computePlotMetrics(corners, 1000, 1000, 0, 0.1, 0);
  assert.ok(Math.abs(metrics.areaSqMeters - 2400) < 0.01);
  assert.ok(Math.abs(metrics.perimeterMeters - 200) < 0.01);
  assert.equal(metrics.isVerticallyAligned, true);

  const tiltedMetrics = computePlotMetrics(corners, 1000, 1000, 12, 0.1, 0);
  assert.equal(tiltedMetrics.isVerticallyAligned, false);
  assert.equal(tiltedMetrics.residualTiltDeg, 12);
});

test('5-sided chamfered JVC10AHRG001A parcel aligns vertically and produces 13 crop descriptors', () => {
  // Exact 10 px/m geometry of JVC10AHRG001A: 45m top, 38.5m right, 37.2m bottom, 11.18m SW chamfer, 30.5m left
  const srcW = 1200;
  const srcH = 1000;
  const center = { x: 600, y: 500 };
  const upright5: Point2D[] = [
    { x: 375, y: 307.5 }, // A: Top-Left
    { x: 825, y: 307.5 }, // B: Top-Right (L=45.00m)
    { x: 825, y: 692.5 }, // C: Bottom-Right (L=38.50m)
    { x: 453, y: 692.5 }, // D: Bottom-Chamfer (L=37.20m)
    { x: 375, y: 612.5 }, // E: Left-Chamfer (L=11.18m chamfer, L=30.50m left)
  ];

  // Rotate +12.5 deg clockwise (just like the Trakhees PDF)
  const tiltedNorm = upright5
    .map((p) => rotatePoint(p, center, 12.5))
    .map((p) => ({ x: p.x / srcW, y: p.y / srcH }));

  const rot = computeVerticalRotationDeg(tiltedNorm, srcW, srcH, 0);
  assert.equal(rot, -12.5);

  const metrics = computePlotMetrics(tiltedNorm, srcW, srcH, rot, 0.1, 0);
  assert.ok(Math.abs(metrics.areaSqMeters - 1701.3) < 0.2);
  assert.equal(metrics.isVerticallyAligned, true);

  const transformed = transformCornersToRotatedCanvas(tiltedNorm, srcW, srcH, rot);
  const crops = computeOutlineCropDescriptors(
    transformed.cornersPx,
    transformed.canvasWidth,
    transformed.canvasHeight,
    18
  );
  // 3 main + 5 sides + 5 corners = 13 crops
  assert.equal(crops.length, 13);
  assert.ok(crops.some((c) => c.id === 'side-5'));
  assert.ok(crops.some((c) => c.id === 'corner-5'));
});
