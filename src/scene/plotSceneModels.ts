import * as THREE from 'three';
import type { CropRegionId, PlotSourceData } from '../types/plot';
import type {
  MassingAssumptions,
  PreliminaryEnvelopeEstimate,
} from '../utils/buildReadiness';
import type { SceneMaterialLibrary } from './plotSceneMaterials';

/**
 * Helper to create a soft radial contact shadow disc at y = 0.015.
 */
function createContactShadowDisc(
  radius: number,
  material: THREE.MeshBasicMaterial
): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 24);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = 0.015;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * Composite 6-part Procedural Model: Survey Corner Monument Stake.
 * Bottom-center pivoted flush at y = 0.
 * Parts:
 * 1. Chamfered concrete plinth base
 * 2. Beveled dark-slate anchor flange collar
 * 3. Turned LatheGeometry brushed-brass prism rod
 * 4. Hooded matte optical target housing
 * 5. Glossy optical prism glass lens
 * 6. Anodized amber-brass cap finial
 */
export function createSurveyMonumentStake(
  materials: SceneMaterialLibrary,
  highlighted = false
): THREE.Group {
  const group = new THREE.Group();

  // Soft radial contact shadow
  group.add(createContactShadowDisc(0.28, materials.contactShadow));

  // 1. Chamfered concrete monument plinth base (octagonal bevel look)
  const plinthGeo = new THREE.CylinderGeometry(0.16, 0.21, 0.14, 8);
  const plinth = new THREE.Mesh(plinthGeo, materials.concreteBase);
  plinth.position.y = 0.07;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Dark steel anchor collar flange
  const collarGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.05, 16);
  const collar = new THREE.Mesh(collarGeo, materials.darkSlateMetal);
  collar.position.y = 0.165;
  collar.castShadow = true;
  group.add(collar);

  // 3. Turned brass prism pole using LatheGeometry
  const lathePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.045, 0.0),
    new THREE.Vector2(0.045, 0.06),
    new THREE.Vector2(0.026, 0.09),
    new THREE.Vector2(0.026, 0.56),
    new THREE.Vector2(0.052, 0.6),
    new THREE.Vector2(0.052, 0.65),
    new THREE.Vector2(0.0, 0.65),
  ];
  const poleGeo = new THREE.LatheGeometry(lathePoints, 18);
  const pole = new THREE.Mesh(poleGeo, materials.brushedBrass);
  pole.position.y = 0.19;
  pole.castShadow = true;
  group.add(pole);

  // 4. Optical prism housing body (beveled cobalt or amber highlight)
  const housingGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.16, 12);
  housingGeo.rotateX(Math.PI / 2);
  const housing = new THREE.Mesh(
    housingGeo,
    highlighted ? materials.highlightFrame : materials.surveyAmber
  );
  housing.position.y = 0.92;
  housing.castShadow = true;
  group.add(housing);

  // 5. Recessed glossy optical glass prism lens
  const lensGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.175, 18);
  lensGeo.rotateX(Math.PI / 2);
  const lens = new THREE.Mesh(lensGeo, materials.opticalGlass);
  lens.position.y = 0.92;
  lens.renderOrder = 3;
  group.add(lens);

  // 6. Top finial cap spire
  const capGeo = new THREE.ConeGeometry(0.055, 0.14, 12);
  const cap = new THREE.Mesh(
    capGeo,
    highlighted ? materials.surveyCobalt : materials.brushedBrass
  );
  cap.position.y = 1.07;
  cap.castShadow = true;
  group.add(cap);

  return group;
}

/**
 * Composite 10-part Procedural Model: Architectural Surveying Total Station / Theodolite on Tripod.
 * Bottom-center pivoted flush at y = 0.
 */
export function createTotalStationRig(materials: SceneMaterialLibrary): THREE.Group {
  const group = new THREE.Group();

  // Contact shadow disc under tripod footprint
  group.add(createContactShadowDisc(1.15, materials.contactShadow));

  const crownY = 1.62;
  const footRadius = 0.82;

  // 1-3. Three angled brushed-aluminum tripod legs with rubber shoes
  const legGeo = new THREE.CylinderGeometry(0.032, 0.022, 1.82, 10);
  const footGeo = new THREE.CylinderGeometry(0.034, 0.044, 0.09, 10);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const fx = Math.cos(angle) * footRadius;
    const fz = Math.sin(angle) * footRadius;
    const topX = Math.cos(angle) * 0.16;
    const topZ = Math.sin(angle) * 0.16;

    const leg = new THREE.Mesh(legGeo, materials.anodizedAluminum);
    const start = new THREE.Vector3(fx, 0.04, fz);
    const end = new THREE.Vector3(topX, crownY, topZ);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    leg.position.copy(mid);
    leg.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      end.clone().sub(start).normalize()
    );
    leg.castShadow = true;
    group.add(leg);

    const foot = new THREE.Mesh(footGeo, materials.rubberFoot);
    foot.position.set(fx, 0.045, fz);
    foot.castShadow = true;
    group.add(foot);
  }

  // 4. Triangular/hexagonal tripod crown plate
  const crownGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.08, 6);
  const crown = new THREE.Mesh(crownGeo, materials.darkSlateMetal);
  crown.position.y = crownY;
  crown.castShadow = true;
  group.add(crown);

  // 5. Brushed-brass tribrach leveling base
  const tribrachGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.12, 16);
  const tribrach = new THREE.Mesh(tribrachGeo, materials.brushedBrass);
  tribrach.position.y = crownY + 0.1;
  tribrach.castShadow = true;
  group.add(tribrach);

  // 6. Three tribrach leveling thumbscrews
  const screwGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.07, 12);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const screw = new THREE.Mesh(screwGeo, materials.darkSlateMetal);
    screw.position.set(Math.cos(a) * 0.17, crownY + 0.09, Math.sin(a) * 0.17);
    group.add(screw);
  }

  // 7. Alidade U-frame yoke (base + two uprights)
  const yokeGroup = new THREE.Group();
  yokeGroup.position.y = crownY + 0.16;

  const yokeBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.1, 0.22),
    materials.surveyAmber
  );
  yokeBase.position.y = 0.05;
  yokeBase.castShadow = true;
  yokeGroup.add(yokeBase);

  const uprightGeo = new THREE.BoxGeometry(0.075, 0.34, 0.18);
  const leftUpright = new THREE.Mesh(uprightGeo, materials.surveyAmber);
  leftUpright.position.set(-0.122, 0.24, 0);
  leftUpright.castShadow = true;
  yokeGroup.add(leftUpright);

  const rightUpright = new THREE.Mesh(uprightGeo, materials.surveyAmber);
  rightUpright.position.set(0.122, 0.24, 0);
  rightUpright.castShadow = true;
  yokeGroup.add(rightUpright);

  // 8. Optical telescope barrel + sun hood aimed toward center plot
  const scopeGeo = new THREE.CylinderGeometry(0.075, 0.062, 0.42, 20);
  scopeGeo.rotateX(Math.PI / 2);
  const scope = new THREE.Mesh(scopeGeo, materials.darkSlateMetal);
  scope.position.set(0, 0.28, 0.02);
  scope.castShadow = true;
  yokeGroup.add(scope);

  // 9. Recessed glass objective lens
  const objLensGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 18);
  objLensGeo.rotateX(Math.PI / 2);
  const objLens = new THREE.Mesh(objLensGeo, materials.opticalGlass);
  objLens.position.set(0, 0.28, 0.22);
  objLens.renderOrder = 3;
  yokeGroup.add(objLens);

  // 10. Top arched carry handle (TubeGeometry)
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, 0.41, 0),
    new THREE.Vector3(-0.08, 0.52, 0),
    new THREE.Vector3(0.08, 0.52, 0),
    new THREE.Vector3(0.12, 0.41, 0),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 16, 0.018, 8, false);
  const handle = new THREE.Mesh(handleGeo, materials.brushedBrass);
  handle.castShadow = true;
  yokeGroup.add(handle);

  group.add(yokeGroup);
  return group;
}

/**
 * Composite 5-part Procedural Model: Architectural Brass & Stone Azimuth Compass Monument.
 * Returns both the group and the rotating needle reference so the needle reflects live plot bearing.
 */
export function createAzimuthCompassMonument(materials: SceneMaterialLibrary): {
  group: THREE.Group;
  needleGroup: THREE.Group;
} {
  const group = new THREE.Group();

  group.add(createContactShadowDisc(1.22, materials.contactShadow));

  // 1. Stepped limestone circular base plinth
  const baseGeo = new THREE.CylinderGeometry(1.06, 1.14, 0.14, 36);
  const base = new THREE.Mesh(baseGeo, materials.plinthStone);
  base.position.y = 0.07;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // 2. Brushed brass beveled bezel ring
  const bezelGeo = new THREE.TorusGeometry(0.95, 0.075, 14, 42);
  bezelGeo.rotateX(Math.PI / 2);
  const bezel = new THREE.Mesh(bezelGeo, materials.brushedBrass);
  bezel.position.y = 0.16;
  bezel.castShadow = true;
  group.add(bezel);

  // 3. Procedural high-res degree dial plate (offset >= 0.02 above base top)
  const dialGeo = new THREE.CircleGeometry(0.9, 36);
  dialGeo.rotateX(-Math.PI / 2);
  const dial = new THREE.Mesh(dialGeo, materials.compassDial);
  dial.position.y = 0.162;
  dial.receiveShadow = true;
  group.add(dial);

  // 4. Two-tone beveled magnetic needle
  const needleGroup = new THREE.Group();
  needleGroup.position.y = 0.21;

  const northGeo = new THREE.ConeGeometry(0.075, 0.64, 4);
  northGeo.rotateX(-Math.PI / 2);
  northGeo.translate(0, 0, -0.32);
  const northMesh = new THREE.Mesh(northGeo, materials.northNeedle);
  northMesh.castShadow = true;
  needleGroup.add(northMesh);

  const southGeo = new THREE.ConeGeometry(0.075, 0.56, 4);
  southGeo.rotateX(Math.PI / 2);
  southGeo.translate(0, 0, 0.28);
  const southMesh = new THREE.Mesh(southGeo, materials.southNeedle);
  southMesh.castShadow = true;
  needleGroup.add(southMesh);

  const pivotCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.08, 0.08, 16),
    materials.brushedBrass
  );
  needleGroup.add(pivotCap);
  group.add(needleGroup);

  // 5. Protective optical glass cover disc
  const glassGeo = new THREE.CylinderGeometry(0.91, 0.91, 0.02, 32);
  const glass = new THREE.Mesh(glassGeo, materials.opticalGlass);
  glass.position.y = 0.25;
  glass.renderOrder = 4;
  group.add(glass);

  return { group, needleGroup };
}

/**
 * Multi-part composite architectural scale-model site trees around the outer survey perimeter.
 * Uses shared geometries with subtle per-tree scale (±15%) and muted foliage tint variation.
 */
export function createArchitecturalSiteTrees(
  treeSpecs: Array<{ x: number; z: number; scale: number; tintHex: number }>,
  materials: SceneMaterialLibrary
): THREE.Group {
  const group = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.07, 0.11, 0.72, 10);
  const lowerCanopyGeo = new THREE.DodecahedronGeometry(0.58, 1);
  const upperCanopyGeo = new THREE.DodecahedronGeometry(0.42, 1);
  const crownTipGeo = new THREE.DodecahedronGeometry(0.28, 1);

  for (const spec of treeSpecs) {
    const tree = new THREE.Group();
    tree.position.set(spec.x, 0, spec.z);
    tree.scale.setScalar(spec.scale);

    // Contact shadow disc
    tree.add(createContactShadowDisc(0.68, materials.contactShadow));

    // Part 1: Tapered architectural wood trunk
    const trunk = new THREE.Mesh(trunkGeo, materials.treeTrunk);
    trunk.position.y = 0.36;
    trunk.castShadow = true;
    tree.add(trunk);

    // Subtle per-tree tint material clone (small count <= 14)
    const canopyMat = materials.treeFoliage.clone();
    canopyMat.color.setHex(spec.tintHex);

    // Part 2-4: Sculpted 3-tier maquette canopy cluster
    const lower = new THREE.Mesh(lowerCanopyGeo, canopyMat);
    lower.position.set(0, 0.94, 0);
    lower.scale.set(1.08, 0.82, 1.04);
    lower.castShadow = true;
    lower.receiveShadow = true;
    tree.add(lower);

    const upper = new THREE.Mesh(upperCanopyGeo, canopyMat);
    upper.position.set(0.12, 1.38, -0.06);
    upper.scale.set(0.96, 0.88, 1.0);
    upper.castShadow = true;
    tree.add(upper);

    const tip = new THREE.Mesh(crownTipGeo, canopyMat);
    tip.position.set(-0.08, 1.66, 0.08);
    tip.castShadow = true;
    tree.add(tip);

    group.add(tree);
  }

  return group;
}

/**
 * Builds the 3D plot outline perimeter curbing, N corner Survey Monument Stakes,
 * and active crop highlight brackets directly on top of the plot slab (slabTopY).
 */
export function buildPlotOutlineGroup(
  cornersWorld: THREE.Vector3[],
  slabTopY: number,
  activeCropId: CropRegionId,
  materials: SceneMaterialLibrary
): THREE.Group {
  const group = new THREE.Group();
  const n = cornersWorld.length;
  if (n < 3) return group;

  // Ordered perimeter segments matching plotGeometry.getPlotSideSegments:
  // Side 1: v0 -> v_{N-1}, Side 2: v0 -> v1, Side 3: v1 -> v2, ...
  const segments: Array<{
    id: CropRegionId;
    p1: THREE.Vector3;
    p2: THREE.Vector3;
  }> = [
    { id: 'side-1', p1: cornersWorld[0], p2: cornersWorld[n - 1] },
  ];
  for (let i = 0; i < n - 1; i++) {
    segments.push({
      id: `side-${i + 2}`,
      p1: cornersWorld[i],
      p2: cornersWorld[i + 1],
    });
  }

  const isWholeOutlineFocused =
    activeCropId === 'outline-tight' || activeCropId === 'outline-masked';

  for (const seg of segments) {
    const isActiveSide = activeCropId === seg.id || isWholeOutlineFocused;
    const len = seg.p1.distanceTo(seg.p2);
    if (len < 0.01) continue;
    const barThickness = isActiveSide ? 0.095 : 0.06;
    const barHeight = isActiveSide ? 0.14 : 0.08;

    const barGeo = new THREE.BoxGeometry(barThickness, barHeight, len);
    const barMat = isActiveSide ? materials.highlightFrame : materials.brushedBrass;
    const bar = new THREE.Mesh(barGeo, barMat);

    const mid = seg.p1.clone().add(seg.p2).multiplyScalar(0.5);
    bar.position.set(mid.x, slabTopY + barHeight / 2 + 0.015, mid.z);

    const dir = seg.p2.clone().sub(seg.p1).normalize();
    const angleY = Math.atan2(dir.x, dir.z);
    bar.rotation.y = angleY;
    bar.castShadow = true;
    bar.receiveShadow = true;
    group.add(bar);
  }

  // Place N composite Survey Monument Stakes at every polygon corner
  cornersWorld.forEach((pt, idx) => {
    const cornerId: CropRegionId = `corner-${idx + 1}`;
    const isCornerFocused = activeCropId === cornerId || isWholeOutlineFocused;
    const stake = createSurveyMonumentStake(materials, isCornerFocused);
    stake.position.set(pt.x, slabTopY + 0.005, pt.z);
    stake.scale.setScalar(isCornerFocused ? 0.96 : 0.82);
    group.add(stake);

    // Highlight ring around focused corner
    if (activeCropId === cornerId) {
      const ringGeo = new THREE.RingGeometry(0.45, 0.56, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, materials.highlightFrame);
      ring.position.set(pt.x, slabTopY + 0.03, pt.z);
      group.add(ring);
    }
  });

  return group;
}

export interface SlabDimensions {
  slabW: number;
  slabD: number;
  slabTopY: number;
}

export interface PointXZ {
  x: number;
  z: number;
}

/**
 * Computes signed 2D shoelace area of an XZ polygon.
 * Positive/negative sign determines winding order so inward normals always point inward.
 */
export function computeSignedAreaXZ(pts: PointXZ[]): number {
  const n = pts.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum * 0.5;
}

/**
 * Computes total perimeter length of an XZ polygon in scene units.
 */
export function computePerimeterXZ(pts: PointXZ[]): number {
  const n = pts.length;
  if (n < 2) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

/**
 * Computes the geometric centroid of an XZ polygon.
 */
export function computeCentroidXZ(pts: PointXZ[]): PointXZ {
  const n = pts.length;
  if (n === 0) return { x: 0, z: 0 };
  let sx = 0;
  let sz = 0;
  for (const p of pts) {
    sx += p.x;
    sz += p.z;
  }
  return { x: sx / n, z: sz / n };
}

/**
 * Scales an XZ polygon uniformly around its centroid by a linear factor.
 */
export function scalePolygonAroundCentroidXZ(
  pts: PointXZ[],
  linearScale: number,
  centroid?: PointXZ
): PointXZ[] {
  const c = centroid ?? computeCentroidXZ(pts);
  return pts.map((p) => ({
    x: c.x + (p.x - c.x) * linearScale,
    z: c.z + (p.z - c.z) * linearScale,
  }));
}

/**
 * Computes the true-scale ratio (scene units per real-world meter) from the calibrated
 * plot polygon's local XZ area and real-world metric area.
 */
export function computeSceneUnitsPerMeter(
  cornersXZ: PointXZ[],
  plot: PlotSourceData,
  envelopePlotAreaSqm: number
): number {
  const sceneArea = Math.abs(computeSignedAreaXZ(cornersXZ));
  if (sceneArea > 1e-6 && envelopePlotAreaSqm > 1) {
    return Math.sqrt(sceneArea / envelopePlotAreaSqm);
  }
  const plotWidthMeters = Math.max(1, plot.width * plot.metersPerPixel);
  const xs = cornersXZ.map((p) => p.x);
  const spanX = Math.max(0.1, Math.max(...xs) - Math.min(...xs));
  return spanX / Math.max(1, plotWidthMeters * 0.5);
}

/**
 * Offsets a convex/chamfered XZ polygon inward by `insetSceneUnits` along edge normals,
 * then optionally scales around its centroid so its exact area does not exceed `targetAreaRatio`
 * of the original plot area (or matches `exactTargetAreaRatio` when specified).
 */
export function insetAndScalePolygonXZ(
  cornersXZ: PointXZ[],
  insetSceneUnits: number,
  maxAreaRatio: number,
  exactTargetAreaRatio?: number
): PointXZ[] {
  const n = cornersXZ.length;
  if (n < 3) return cornersXZ;

  const origSignedArea = computeSignedAreaXZ(cornersXZ);
  const origArea = Math.abs(origSignedArea);
  if (origArea < 1e-6) return cornersXZ;

  const centroid = computeCentroidXZ(cornersXZ);
  let workingPts: PointXZ[] = cornersXZ.map((p) => ({ x: p.x, z: p.z }));

  if (insetSceneUnits > 1e-4) {
    // Winding sign: if origSignedArea > 0 (CCW in XZ), inward normal of edge (dx, dz) is (-dz, dx);
    // if origSignedArea < 0 (CW in XZ), inward normal is (dz, -dx).
    const normalSign = origSignedArea >= 0 ? 1 : -1;

    const offsetLines: Array<{ px: number; pz: number; dx: number; dz: number }> = [];
    for (let i = 0; i < n; i++) {
      const a = cornersXZ[i];
      const b = cornersXZ[(i + 1) % n];
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      const len = Math.hypot(ex, ez);
      if (len < 1e-6) {
        offsetLines.push({ px: a.x, pz: a.z, dx: 1, dz: 0 });
        continue;
      }
      const nx = ((-ez / len) * normalSign);
      const nz = ((ex / len) * normalSign);
      offsetLines.push({
        px: a.x + nx * insetSceneUnits,
        pz: a.z + nz * insetSceneUnits,
        dx: ex / len,
        dz: ez / len,
      });
    }

    const mitered: PointXZ[] = [];
    for (let i = 0; i < n; i++) {
      const prev = offsetLines[(i + n - 1) % n];
      const curr = offsetLines[i];
      const det = prev.dx * curr.dz - prev.dz * curr.dx;
      const orig = cornersXZ[i];

      if (Math.abs(det) < 1e-4) {
        mitered.push({ x: curr.px, z: curr.pz });
      } else {
        const rhsX = curr.px - prev.px;
        const rhsZ = curr.pz - prev.pz;
        const t = (rhsX * curr.dz - rhsZ * curr.dx) / det;
        let ix = prev.px + prev.dx * t;
        let iz = prev.pz + prev.dz * t;

        // Clamp extreme sharp-corner miter spikes
        const shift = Math.hypot(ix - orig.x, iz - orig.z);
        const maxShift = insetSceneUnits * 2.4;
        if (shift > maxShift && shift > 1e-5) {
          const clampRatio = maxShift / shift;
          ix = orig.x + (ix - orig.x) * clampRatio;
          iz = orig.z + (iz - orig.z) * clampRatio;
        }
        mitered.push({ x: ix, z: iz });
      }
    }

    const miterSigned = computeSignedAreaXZ(mitered);
    const sameWinding = Math.sign(miterSigned) === Math.sign(origSignedArea);
    if (sameWinding && Math.abs(miterSigned) >= origArea * 0.08) {
      workingPts = mitered;
    } else {
      // Safe fallback if setback collapses a narrow parcel
      const perim = computePerimeterXZ(cornersXZ);
      const approxRatio = Math.max(
        0.1,
        (origArea - perim * insetSceneUnits + 4 * insetSceneUnits * insetSceneUnits) / origArea
      );
      workingPts = scalePolygonAroundCentroidXZ(cornersXZ, Math.sqrt(approxRatio), centroid);
    }
  }

  const workingArea = Math.abs(computeSignedAreaXZ(workingPts));
  const clampedMaxRatio = Math.max(0.08, Math.min(1, maxAreaRatio));
  const targetRatio =
    exactTargetAreaRatio !== undefined
      ? Math.max(0.08, Math.min(clampedMaxRatio, exactTargetAreaRatio))
      : clampedMaxRatio;
  const targetArea = origArea * targetRatio;

  if (workingArea > targetArea * 1.0001) {
    const linearFactor = Math.sqrt(targetArea / Math.max(1e-6, workingArea));
    workingPts = scalePolygonAroundCentroidXZ(workingPts, linearFactor);
  }

  return workingPts;
}

/**
 * Converts an XZ polygon into a THREE.Shape whose coordinates align 1:1 with XZ
 * once ExtrudeGeometry is rotated by rotateX(-Math.PI / 2).
 */
function createShapeFromPolygonXZ(pts: PointXZ[]): THREE.Shape {
  const shape = new THREE.Shape();
  pts.forEach((pt, idx) => {
    const sx = pt.x;
    const sy = -pt.z;
    if (idx === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
  });
  shape.closePath();
  return shape;
}

/**
 * Custom per-storey UV generator so procedural facade textures (mullions, louvers, spandrels)
 * map cleanly floor-to-floor [0..1] vertically and uniformly around every chamfered wall face.
 */
function createArchitecturalUVGenerator(floorDepthUnits: number, uTilesPerSceneUnit = 0.85) {
  const safeDepth = Math.max(0.01, floorDepthUnits);
  return {
    generateTopUV(
      _geometry: THREE.ExtrudeGeometry,
      vertices: number[],
      indexA: number,
      indexB: number,
      indexC: number
    ): THREE.Vector2[] {
      const ax = vertices[indexA * 3];
      const ay = vertices[indexA * 3 + 1];
      const bx = vertices[indexB * 3];
      const by = vertices[indexB * 3 + 1];
      const cx = vertices[indexC * 3];
      const cy = vertices[indexC * 3 + 1];
      return [
        new THREE.Vector2(ax * 0.45, ay * 0.45),
        new THREE.Vector2(bx * 0.45, by * 0.45),
        new THREE.Vector2(cx * 0.45, cy * 0.45),
      ];
    },
    generateSideWallUV(
      _geometry: THREE.ExtrudeGeometry,
      vertices: number[],
      indexA: number,
      indexB: number,
      indexC: number,
      indexD: number
    ): THREE.Vector2[] {
      const ax = vertices[indexA * 3];
      const ay = vertices[indexA * 3 + 1];
      const az = vertices[indexA * 3 + 2];
      const bx = vertices[indexB * 3];
      const by = vertices[indexB * 3 + 1];
      const bz = vertices[indexB * 3 + 2];
      const cx = vertices[indexC * 3];
      const cy = vertices[indexC * 3 + 1];
      const cz = vertices[indexC * 3 + 2];
      const dx = vertices[indexD * 3];
      const dy = vertices[indexD * 3 + 1];
      const dz = vertices[indexD * 3 + 2];

      const edgeLen = Math.hypot(bx - ax, by - ay);
      const uSpan = Math.max(0.25, edgeLen * uTilesPerSceneUnit);
      const va = az / safeDepth;
      const vb = bz / safeDepth;
      const vc = cz / safeDepth;
      const vd = dz / safeDepth;

      return [
        new THREE.Vector2(0, va),
        new THREE.Vector2(uSpan, vb),
        new THREE.Vector2(uSpan, vc),
        new THREE.Vector2(0, vd),
      ];
    },
  };
}

function extrudePolygonLayer(
  pts: PointXZ[],
  heightUnits: number,
  baseY: number,
  material: THREE.Material,
  uTilesPerSceneUnit = 0.85,
  castShadow = true
): THREE.Mesh {
  const safeHeight = Math.max(0.015, heightUnits);
  const shape = createShapeFromPolygonXZ(pts);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: safeHeight,
    bevelEnabled: false,
    UVGenerator: createArchitecturalUVGenerator(safeHeight, uTilesPerSceneUnit),
  });
  geo.rotateX(-Math.PI / 2);

  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = baseY;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds the composite true-scale compliant 3D building directly on top of the calibrated
 * plot polygon in the exact same local XZ coordinate space as `buildPlotOutlineGroup`.
 *
 * Includes:
 * - Translucent wireframe basement levels below `slabTopY` (0.94× inset)
 * - Ground Retail glazed podium with bronze mullions + architectural base shoe
 * - Floor-by-floor louvered concrete Podium Parking levels with crisp white slab reveal bands
 * - Lush muted emerald Amenity / Transfer Deck with parapet coping and landscape shrubs
 * - Floor-by-floor cobalt curtain-wall Tower with white structural slab rings & roof mechanical parapet
 * - Optional DCAA Aviation Ceiling Plane with per-floor `nonCompliantHighlight` breach tinting
 */
export function buildCompliantMassingGroup(
  plot: PlotSourceData,
  envelope: PreliminaryEnvelopeEstimate,
  assumptions: MassingAssumptions,
  slabDimensions: SlabDimensions,
  materials: SceneMaterialLibrary
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'CompliantBuildingMassing';

  if (plot.corners.length < 3) return group;

  const { slabW, slabD, slabTopY } = slabDimensions;

  // Map normalized corners [0..1] into local slab XZ coordinates (identical to buildPlotOutlineGroup)
  const plotCornersXZ: PointXZ[] = plot.corners.map((c) => ({
    x: (c.x - 0.5) * slabW,
    z: (c.y - 0.5) * slabD,
  }));

  const sceneUnitsPerMeter = computeSceneUnitsPerMeter(
    plotCornersXZ,
    plot,
    envelope.plotAreaSqm
  );

  const plotCentroid = computeCentroidXZ(plotCornersXZ);

  // --- 1. Basements (0.94× inset below SLAB_TOP_Y as translucent wireframe levels) ---
  const basementLevels = Math.max(
    0,
    Math.round(envelope.resolvedBasementLevels ?? assumptions.basementLevels)
  );
  if (basementLevels > 0) {
    const basementPts = scalePolygonAroundCentroidXZ(plotCornersXZ, 0.94, plotCentroid);
    const basementFloorH = 3.4 * sceneUnitsPerMeter;
    for (let b = 0; b < basementLevels; b++) {
      const topY = slabTopY - 0.02 - b * basementFloorH;
      const baseY = topY - basementFloorH;
      const bMesh = extrudePolygonLayer(
        basementPts,
        basementFloorH * 0.96,
        baseY,
        materials.basementWireframe,
        0.5,
        false
      );
      bMesh.renderOrder = 2;
      group.add(bMesh);
    }

    // Subtle flush subsurface excavation outline trace at SLAB_TOP_Y + 0.012
    const tracePts = basementPts.map((p) => new THREE.Vector3(p.x, slabTopY + 0.014, p.z));
    tracePts.push(tracePts[0].clone());
    const traceGeo = new THREE.BufferGeometry().setFromPoints(tracePts);
    const traceMat = new THREE.LineBasicMaterial({
      color: 0x3b5c7a,
      transparent: true,
      opacity: 0.5,
    });
    const traceLine = new THREE.Line(traceGeo, traceMat);
    group.add(traceLine);
  }

  // --- 2. Podium Footprint (respects podiumSetbackM + podiumCoverageOverridePct <= 100%) ---
  const maxPodiumCov = (plot.regulatoryData?.podiumCoveragePct ?? 100) / 100;
  const targetPodiumCov = Math.min(maxPodiumCov, assumptions.podiumCoverageOverridePct / 100);
  const podiumInsetUnits = Math.max(0, assumptions.podiumSetbackM) * sceneUnitsPerMeter;

  // Leave tiny 0.988 clearance when setback is 0 so facade sits crisply inside brass/cobalt perimeter curbing
  const podiumCoverageLimit =
    assumptions.podiumSetbackM <= 0.05 ? Math.min(targetPodiumCov, 0.976) : targetPodiumCov;
  const podiumPts = insetAndScalePolygonXZ(plotCornersXZ, podiumInsetUnits, podiumCoverageLimit);
  const podiumSlabBandPts = scalePolygonAroundCentroidXZ(podiumPts, 1.012);

  let cursorMeters = 0;
  let cursorY = slabTopY + 0.015;
  const slabBandH = Math.max(0.026, 0.22 * sceneUnitsPerMeter);
  const capM = assumptions.dcaaHeightCapM;

  // --- 2A. Ground Retail Level (warm amber-champagne glazing + dark architectural base shoe) ---
  const groundH = assumptions.floorToFloorGroundRetailM * sceneUnitsPerMeter;
  const shoeH = Math.min(groundH * 0.14, 0.35 * sceneUnitsPerMeter);
  const groundShoe = extrudePolygonLayer(
    scalePolygonAroundCentroidXZ(podiumPts, 0.996),
    shoeH,
    cursorY,
    materials.darkSlateMetal,
    0.5,
    true
  );
  group.add(groundShoe);

  const groundGlassH = Math.max(0.04, groundH - shoeH - slabBandH);
  const groundGlass = extrudePolygonLayer(
    podiumPts,
    groundGlassH,
    cursorY + shoeH,
    materials.retailPodiumGlass,
    0.8,
    true
  );
  group.add(groundGlass);

  const groundSlab = extrudePolygonLayer(
    podiumSlabBandPts,
    slabBandH,
    cursorY + shoeH + groundGlassH,
    materials.floorSlabBand,
    0.4,
    true
  );
  group.add(groundSlab);

  cursorY += groundH;
  cursorMeters += assumptions.floorToFloorGroundRetailM;

  // --- 2B. Podium Parking Levels (floor-by-floor louvered concrete + crisp horizontal slab reveals) ---
  const podiumLevels = Math.max(
    0,
    Math.round(envelope.resolvedPodiumLevels ?? assumptions.podiumLevels)
  );
  const podiumFloorH = assumptions.floorToFloorPodiumM * sceneUnitsPerMeter;

  for (let p = 0; p < podiumLevels; p++) {
    const wallH = Math.max(0.03, podiumFloorH - slabBandH);
    const podiumWall = extrudePolygonLayer(
      podiumPts,
      wallH,
      cursorY,
      materials.parkingPodiumConcrete,
      0.9,
      true
    );
    group.add(podiumWall);

    const podiumBand = extrudePolygonLayer(
      podiumSlabBandPts,
      slabBandH,
      cursorY + wallH,
      materials.floorSlabBand,
      0.4,
      true
    );
    group.add(podiumBand);

    cursorY += podiumFloorH;
    cursorMeters += assumptions.floorToFloorPodiumM;
  }

  // --- 3. Amenity / Transfer Deck (emerald landscape terrace cap + transfer slab + parapet) ---
  const amenityH = assumptions.floorToFloorAmenityM * sceneUnitsPerMeter;
  const transferSlabH = Math.max(0.04, amenityH * 0.24);
  const transferSlab = extrudePolygonLayer(
    podiumSlabBandPts,
    transferSlabH,
    cursorY,
    materials.floorSlabBand,
    0.4,
    true
  );
  group.add(transferSlab);

  // Recessed glazed amenity pavilion core beneath the landscape deck edge
  const pavilionH = Math.max(0.04, amenityH * 0.56);
  const pavilionPts = scalePolygonAroundCentroidXZ(podiumPts, 0.84);
  const pavilionCore = extrudePolygonLayer(
    pavilionPts,
    pavilionH,
    cursorY + transferSlabH,
    materials.retailPodiumGlass,
    0.75,
    true
  );
  group.add(pavilionCore);

  // Lush muted emerald landscaped terrace deck cap
  const deckH = Math.max(0.035, amenityH * 0.2);
  const terracePts = scalePolygonAroundCentroidXZ(podiumPts, 0.975);
  const greenDeck = extrudePolygonLayer(
    terracePts,
    deckH,
    cursorY + transferSlabH + pavilionH,
    materials.amenityDeckGreenery,
    0.7,
    true
  );
  group.add(greenDeck);

  // Low crisp terrace parapet coping rim along the outer podium edge
  const parapetCopingH = Math.max(0.03, 0.45 * sceneUnitsPerMeter);
  const parapetRim = extrudePolygonLayer(
    podiumSlabBandPts,
    parapetCopingH,
    cursorY + transferSlabH + pavilionH - parapetCopingH * 0.2,
    materials.floorSlabBand,
    0.4,
    true
  );
  // Keep green deck cleanly visible above parapet rim center by nudging green deck slightly proud
  greenDeck.position.y = cursorY + transferSlabH + pavilionH + 0.008;
  group.add(parapetRim);

  cursorY += amenityH;
  cursorMeters += assumptions.floorToFloorAmenityM;

  // --- 4. Tower Volume (floor-by-floor curtain wall, white slab bands, roof mechanical parapet) ---
  const maxTowerCov = (plot.regulatoryData?.towerCoveragePct ?? 50) / 100;
  const targetTowerCov = Math.min(maxTowerCov, assumptions.towerCoverageOverridePct / 100);
  const exactTowerAreaRatio = Math.min(
    targetTowerCov,
    envelope.governingTowerFootprintSqm / Math.max(1, envelope.plotAreaSqm)
  );
  const towerInsetUnits = Math.max(0, assumptions.towerSetbackM) * sceneUnitsPerMeter;
  const towerPts = insetAndScalePolygonXZ(
    plotCornersXZ,
    towerInsetUnits,
    targetTowerCov,
    exactTowerAreaRatio
  );
  const towerSlabBandPts = scalePolygonAroundCentroidXZ(towerPts, 1.018);

  // Subtle architectural terrace landscape shrubs positioned near podium corners outside tower footprint
  const shrubGeo = new THREE.DodecahedronGeometry(Math.max(0.06, 0.9 * sceneUnitsPerMeter), 1);
  const towerCentroid = computeCentroidXZ(towerPts);
  terracePts.forEach((corner) => {
    const px = corner.x * 0.78 + towerCentroid.x * 0.22;
    const pz = corner.z * 0.78 + towerCentroid.z * 0.22;
    const shrub = new THREE.Mesh(shrubGeo, materials.amenityDeckGreenery);
    shrub.position.set(px, cursorY + 0.04, pz);
    shrub.scale.set(1.15, 0.65, 1.15);
    shrub.castShadow = true;
    group.add(shrub);
  });

  const towerFloors = Math.max(0, Math.round(envelope.estimatedTowerFloors));
  const towerFloorH = assumptions.floorToFloorTowerM * sceneUnitsPerMeter;
  const towerBandH = Math.max(0.022, 0.24 * sceneUnitsPerMeter);

  for (let f = 0; f < towerFloors; f++) {
    const floorTopM = cursorMeters + assumptions.floorToFloorTowerM;
    const isBreaching = capM !== null && floorTopM > capM + 0.02;

    const glassH = Math.max(0.03, towerFloorH - towerBandH);
    const facadeMat = isBreaching
      ? materials.nonCompliantHighlight
      : materials.towerFacadeGlass;

    const floorMesh = extrudePolygonLayer(
      towerPts,
      glassH,
      cursorY,
      facadeMat,
      1.05,
      true
    );
    group.add(floorMesh);

    const bandMat = isBreaching ? materials.nonCompliantHighlight : materials.floorSlabBand;
    const slabRing = extrudePolygonLayer(
      towerSlabBandPts,
      towerBandH,
      cursorY + glassH,
      bandMat,
      0.4,
      true
    );
    group.add(slabRing);

    cursorY += towerFloorH;
    cursorMeters = floorTopM;
  }

  // Roof mechanical parapet & penthouse core
  if (towerFloors > 0) {
    const parapetH = 1.35 * sceneUnitsPerMeter;
    const mechCoreH = 2.4 * sceneUnitsPerMeter;
    const roofBreaching = capM !== null && cursorMeters + 1.35 > capM + 0.02;

    const roofCrown = extrudePolygonLayer(
      towerSlabBandPts,
      parapetH,
      cursorY,
      roofBreaching ? materials.nonCompliantHighlight : materials.floorSlabBand,
      0.4,
      true
    );
    group.add(roofCrown);

    const mechPts = scalePolygonAroundCentroidXZ(towerPts, 0.56);
    const mechCore = extrudePolygonLayer(
      mechPts,
      mechCoreH,
      cursorY + parapetH * 0.4,
      roofBreaching ? materials.nonCompliantHighlight : materials.parkingPodiumConcrete,
      0.7,
      true
    );
    group.add(mechCore);

    const mechCap = extrudePolygonLayer(
      scalePolygonAroundCentroidXZ(mechPts, 0.92),
      Math.max(0.03, 0.35 * sceneUnitsPerMeter),
      cursorY + parapetH * 0.4 + mechCoreH,
      roofBreaching ? materials.nonCompliantHighlight : materials.darkSlateMetal,
      0.5,
      true
    );
    group.add(mechCap);
  }

  // --- 5. DCAA Aviation Ceiling Plane (translucent crimson warning plane at exact elevation) ---
  if (capM !== null && capM > 0) {
    const capY = slabTopY + capM * sceneUnitsPerMeter;
    const xs = plotCornersXZ.map((p) => p.x);
    const zs = plotCornersXZ.map((p) => p.z);
    const spanW = Math.max(3.6, (Math.max(...xs) - Math.min(...xs)) * 1.48);
    const spanD = Math.max(3.6, (Math.max(...zs) - Math.min(...zs)) * 1.48);

    const capGeo = new THREE.PlaneGeometry(spanW, spanD);
    capGeo.rotateX(-Math.PI / 2);
    const capPlane = new THREE.Mesh(capGeo, materials.dcaaCeilingPlane);
    capPlane.position.set(plotCentroid.x, capY, plotCentroid.z);
    capPlane.renderOrder = 6;
    group.add(capPlane);
  }

  return group;
}

/**
 * Builds a calibrated 3D Setbacks & Easement guide overlay locked to the parcel's
 * local XZ coordinate space inside `turntableGroup`.
 *
 * Includes:
 * - Translucent perimeter setback / utility easement buffer band between plot boundary and tower setback envelope
 * - Dashed amber Podium setback / coverage boundary line
 * - Dashed cobalt Tower setback / coverage boundary line + subtle corner offset guide ticks
 * - Translucent teal Primary Vehicular Access (*) corridor strip on the West frontage when indicated in regulatory data
 */
export function buildSetbacksEasementGroup(
  plot: PlotSourceData,
  envelope: PreliminaryEnvelopeEstimate,
  assumptions: MassingAssumptions,
  slabDimensions: SlabDimensions,
  materials: SceneMaterialLibrary
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'SetbacksEasementOverlay';

  if (plot.corners.length < 3) return group;

  const { slabW, slabD, slabTopY } = slabDimensions;
  const plotCornersXZ: PointXZ[] = plot.corners.map((c) => ({
    x: (c.x - 0.5) * slabW,
    z: (c.y - 0.5) * slabD,
  }));

  const sceneUnitsPerMeter = computeSceneUnitsPerMeter(
    plotCornersXZ,
    plot,
    envelope.plotAreaSqm
  );

  // Compute Podium & Tower setback polygons using identical math to buildCompliantMassingGroup
  const maxPodiumCov = (plot.regulatoryData?.podiumCoveragePct ?? 100) / 100;
  const targetPodiumCov = Math.min(maxPodiumCov, assumptions.podiumCoverageOverridePct / 100);
  const podiumInsetUnits = Math.max(0, assumptions.podiumSetbackM) * sceneUnitsPerMeter;
  const podiumPts = insetAndScalePolygonXZ(
    plotCornersXZ,
    podiumInsetUnits,
    assumptions.podiumSetbackM <= 0.05 ? Math.min(targetPodiumCov, 0.985) : targetPodiumCov
  );

  const maxTowerCov = (plot.regulatoryData?.towerCoveragePct ?? 50) / 100;
  const targetTowerCov = Math.min(maxTowerCov, assumptions.towerCoverageOverridePct / 100);
  const exactTowerAreaRatio = Math.min(
    targetTowerCov,
    envelope.governingTowerFootprintSqm / Math.max(1, envelope.plotAreaSqm)
  );
  const towerInsetUnits = Math.max(1.2, assumptions.towerSetbackM) * sceneUnitsPerMeter;
  const towerPts = insetAndScalePolygonXZ(
    plotCornersXZ,
    towerInsetUnits,
    targetTowerCov,
    exactTowerAreaRatio
  );

  // 1. Translucent perimeter setback / easement buffer ring (plot outer boundary minus tower setback hole)
  const outerShape = createShapeFromPolygonXZ(plotCornersXZ);
  const innerHole = new THREE.Path();
  // Reverse winding for hole path relative to outer shape
  const reversedTower = [...towerPts].reverse();
  reversedTower.forEach((pt, idx) => {
    const sx = pt.x;
    const sy = -pt.z;
    if (idx === 0) innerHole.moveTo(sx, sy);
    else innerHole.lineTo(sx, sy);
  });
  innerHole.closePath();
  outerShape.holes.push(innerHole);

  const zoneGeo = new THREE.ShapeGeometry(outerShape);
  zoneGeo.rotateX(-Math.PI / 2);
  const zoneMesh = new THREE.Mesh(zoneGeo, materials.easementZoneFill);
  zoneMesh.position.y = slabTopY + 0.022;
  zoneMesh.renderOrder = 2;
  group.add(zoneMesh);

  // 2. Dashed amber Podium setback / coverage boundary line
  const podiumLinePts = podiumPts.map(
    (p) => new THREE.Vector3(p.x, slabTopY + 0.036, p.z)
  );
  const podiumLineGeo = new THREE.BufferGeometry().setFromPoints(podiumLinePts);
  const podiumLoop = new THREE.LineLoop(podiumLineGeo, materials.podiumSetbackLine);
  podiumLoop.computeLineDistances();
  podiumLoop.renderOrder = 3;
  group.add(podiumLoop);

  // 3. Dashed cobalt Tower setback / coverage boundary line (on slab + raised at amenity deck elevation)
  const towerLinePts = towerPts.map(
    (p) => new THREE.Vector3(p.x, slabTopY + 0.044, p.z)
  );
  const towerLineGeo = new THREE.BufferGeometry().setFromPoints(towerLinePts);
  const towerLoop = new THREE.LineLoop(towerLineGeo, materials.towerSetbackLine);
  towerLoop.computeLineDistances();
  towerLoop.renderOrder = 4;
  group.add(towerLoop);

  // 4. Corner setback offset guide segments connecting plot corners to tower setback corners + vertical risers
  const podiumLevels = Math.max(
    0,
    Math.round(envelope.resolvedPodiumLevels ?? assumptions.podiumLevels)
  );
  const amenityTopM =
    assumptions.floorToFloorGroundRetailM +
    podiumLevels * assumptions.floorToFloorPodiumM +
    assumptions.floorToFloorAmenityM;
  const riserTopY = slabTopY + Math.max(0.45, amenityTopM * sceneUnitsPerMeter);

  const tickVertices: number[] = [];
  const count = Math.min(plotCornersXZ.length, towerPts.length);
  for (let i = 0; i < count; i++) {
    const outer = plotCornersXZ[i];
    const inner = towerPts[i];
    // Horizontal corner setback connector
    tickVertices.push(outer.x, slabTopY + 0.04, outer.z, inner.x, slabTopY + 0.04, inner.z);
    // Subtle vertical corner envelope riser at tower setback vertices
    tickVertices.push(inner.x, slabTopY + 0.044, inner.z, inner.x, riserTopY, inner.z);
  }
  const ticksGeo = new THREE.BufferGeometry();
  ticksGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickVertices, 3));
  const ticksSegments = new THREE.LineSegments(ticksGeo, materials.setbackTickLine);
  ticksSegments.renderOrder = 3;
  group.add(ticksSegments);

  // Upper dashed tower setback frame at amenity/transfer deck elevation
  const upperTowerPts = towerPts.map((p) => new THREE.Vector3(p.x, riserTopY, p.z));
  const upperTowerGeo = new THREE.BufferGeometry().setFromPoints(upperTowerPts);
  const upperTowerLoop = new THREE.LineLoop(upperTowerGeo, materials.towerSetbackLine);
  upperTowerLoop.computeLineDistances();
  upperTowerLoop.renderOrder = 4;
  group.add(upperTowerLoop);

  // 5. Primary Access (*) easement corridor strip along Side 1 (West road frontage) when marked on Site Plan
  if (plot.regulatoryData?.hasAccessMarker && plotCornersXZ.length >= 3) {
    const a = plotCornersXZ[0];
    const b = plotCornersXZ[plotCornersXZ.length - 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len > 0.1) {
      const centroid = computeCentroidXZ(plotCornersXZ);
      // Outward normal pointing toward road frontage (away from centroid)
      let nx = -dz / len;
      let nz = dx / len;
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      if (nx * (midX - centroid.x) + nz * (midZ - centroid.z) < 0) {
        nx = -nx;
        nz = -nz;
      }
      const stripDepth = Math.max(0.24, 3.0 * sceneUnitsPerMeter);
      const accessPoly: PointXZ[] = [
        { x: a.x, z: a.z },
        { x: b.x, z: b.z },
        { x: b.x + nx * stripDepth, z: b.z + nz * stripDepth },
        { x: a.x + nx * stripDepth, z: a.z + nz * stripDepth },
      ];
      const accessShape = createShapeFromPolygonXZ(accessPoly);
      const accessGeo = new THREE.ShapeGeometry(accessShape);
      accessGeo.rotateX(-Math.PI / 2);
      const accessMesh = new THREE.Mesh(accessGeo, materials.accessCorridorFill);
      accessMesh.position.y = slabTopY + 0.028;
      accessMesh.renderOrder = 3;
      group.add(accessMesh);
    }
  }

  return group;
}

