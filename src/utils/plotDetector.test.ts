import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSitePlanFocusRegion,
  detectHighlightedPolygonFromRgba,
} from './plotDetector';
import { rotatePoint } from './plotGeometry';
import type { Point2D } from '../types/plot';

function pointInPolygon(px: number, py: number, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

test('detectHighlightedPolygonFromRgba finds 5-sided tilted yellow parcel and ignores small key-plan thumbnail', () => {
  const w = 600;
  const h = 420;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // White architectural sheet background
  rgba.fill(255);

  // Small decoy yellow key-plan parcel on the left half (like Trakhees Key Plan)
  const decoy: Point2D[] = [
    { x: 180, y: 70 },
    { x: 225, y: 78 },
    { x: 215, y: 118 },
    { x: 172, y: 110 },
  ];

  // Primary 5-sided chamfered parcel on the right half tilted +12.5 deg (like JVC10AHRG001A)
  const center = { x: 440, y: 195 };
  const uprightMain: Point2D[] = [
    { x: 370, y: 135 }, // A
    { x: 510, y: 135 }, // B
    { x: 510, y: 255 }, // C
    { x: 394, y: 255 }, // D
    { x: 370, y: 230 }, // E (chamfer)
  ];
  const mainParcel = uprightMain.map((p) => rotatePoint(p, center, 12.5));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (pointInPolygon(x, y, decoy) || pointInPolygon(x, y, mainParcel)) {
        const off = (y * w + x) * 4;
        rgba[off] = 255; // R
        rgba[off + 1] = 248; // G
        rgba[off + 2] = 20; // B (bright Trakhees yellow)
        rgba[off + 3] = 255;
      }
    }
  }

  const result = detectHighlightedPolygonFromRgba(rgba, w, h);
  assert.ok(result, 'Expected polygon detector to find the yellow parcel');
  // Must select the large right-half parcel, not the small left-half key plan decoy
  assert.ok(result.boundingBoxPx.x > w * 0.5, 'Expected detected parcel on right half of sheet');
  assert.equal(result.cornersNorm.length, 5, 'Expected all 5 chamfered corners to be detected');

  // Verify corner A is top-leftmost (x < 0.72, y < 0.42)
  assert.ok(result.cornersNorm[0].x < 0.72 && result.cornersNorm[0].y < 0.42);

  // Verify focus region stays cleanly inside the right-half site plan panel
  const focus = computeSitePlanFocusRegion(result.boundingBoxPx, w, h);
  assert.ok(focus.x >= Math.floor(w * 0.51));
  assert.ok(focus.width > result.boundingBoxPx.width);
});
