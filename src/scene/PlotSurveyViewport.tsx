import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
} from 'lucide-react';
import type { CameraPreset, CropRegionId, PlotSourceData } from '../types/plot';
import {
  getHudComplianceStatus,
  type MassingAssumptions,
  type PreliminaryEnvelopeEstimate,
} from '../utils/buildReadiness';
import { createSceneMaterialLibrary, type SceneMaterialLibrary } from './plotSceneMaterials';
import {
  buildCompliantMassingGroup,
  buildPlotOutlineGroup,
  buildSetbacksEasementGroup,
  computeSceneUnitsPerMeter,
  createArchitecturalSiteTrees,
  createAzimuthCompassMonument,
  createTotalStationRig,
} from './plotSceneModels';

export interface PlotSurveyViewportProps {
  plot: PlotSourceData;
  rotationDeg: number;
  activeCropId: CropRegionId;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  isVerticallyAligned: boolean;
  massingAssumptions: MassingAssumptions;
  envelope: PreliminaryEnvelopeEstimate;
  show3DBuilding: boolean;
  showSetbacksEasement: boolean;
  autoBalanceParkingStack: boolean;
  onAutoBalanceParking: () => void;
  onRegisterSnapshotCapture?: (captureFn: (() => string | null) | null) => void;
}

const SLAB_HEIGHT = 0.28;
const PLINTH_HEIGHT = 0.22;
const SLAB_TOP_Y = PLINTH_HEIGHT + SLAB_HEIGHT;
const SLAB_BASE_WIDTH = 9.4;

// Pre-allocated scratch vectors for zero-GC transitions
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _focusCorner = new THREE.Vector3();
const _rotQuat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeObject3D(obj: THREE.Object3D, skipMaterials: Set<THREE.Material>): void {
  obj.traverse((child) => {
    const renderable = child as THREE.Mesh | THREE.Line;
    if ((child as THREE.Mesh).isMesh || (child as THREE.Line).isLine) {
      renderable.geometry?.dispose();
      const mats = Array.isArray(renderable.material)
        ? renderable.material
        : [renderable.material];
      for (const m of mats) {
        if (m && !skipMaterials.has(m)) {
          m.dispose();
        }
      }
    }
  });
}

export function PlotSurveyViewport({
  plot,
  rotationDeg,
  activeCropId,
  cameraPreset,
  cameraTrigger,
  isVerticallyAligned,
  massingAssumptions,
  envelope,
  show3DBuilding,
  showSetbacksEasement,
  autoBalanceParkingStack,
  onAutoBalanceParking,
  onRegisterSnapshotCapture,
}: PlotSurveyViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const snapshotRegisterRef = useRef(onRegisterSnapshotCapture);
  snapshotRegisterRef.current = onRegisterSnapshotCapture;
  const [contextLost, setContextLost] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  // Refs synced to imperative Three.js scene without ever recreating WebGLRenderer
  const stateRef = useRef({
    targetRotationRad: (-rotationDeg * Math.PI) / 180,
    currentRotationRad: (-rotationDeg * Math.PI) / 180,
    cameraPreset,
    activeCropId,
    plot,
    massingAssumptions,
    envelope,
    show3DBuilding,
    showSetbacksEasement,
    transitionActive: false,
    camTargetPos: new THREE.Vector3(8.5, 9.8, 10.6),
    camTargetLook: new THREE.Vector3(0, SLAB_TOP_Y, 0),
  });

  const sceneApiRef = useRef<{
    requestRender: () => void;
    rebuildPlotSlab: (nextPlot: PlotSourceData, nextCrop: CropRegionId) => void;
    rebuildBuildingMassing: () => void;
    rebuildSetbacksEasement: () => void;
    updateCameraGoal: (preset: CameraPreset, crop: CropRegionId, immediate?: boolean) => void;
  } | null>(null);

  // Keep target rotation synchronized smoothly
  useEffect(() => {
    // 2D canvas clockwise = +deg; Three.js Y-rotation counter-clockwise = +rad, so negate
    stateRef.current.targetRotationRad = (-rotationDeg * Math.PI) / 180;
    sceneApiRef.current?.requestRender();
  }, [rotationDeg]);

  // Rebuild slab texture + 3D plot outline curbing when plot image, corners, or crop focus change
  useEffect(() => {
    stateRef.current.plot = plot;
    stateRef.current.activeCropId = activeCropId;
    sceneApiRef.current?.rebuildPlotSlab(plot, activeCropId);
    sceneApiRef.current?.updateCameraGoal(stateRef.current.cameraPreset, activeCropId, false);
  }, [plot, activeCropId]);

  // Rebuild 3D compliant building massing prism whenever massing assumptions, envelope, or toggle change
  useEffect(() => {
    stateRef.current.massingAssumptions = massingAssumptions;
    stateRef.current.envelope = envelope;
    stateRef.current.show3DBuilding = show3DBuilding;
    sceneApiRef.current?.rebuildBuildingMassing();
    sceneApiRef.current?.rebuildSetbacksEasement();
    sceneApiRef.current?.updateCameraGoal(
      stateRef.current.cameraPreset,
      stateRef.current.activeCropId,
      false
    );
  }, [massingAssumptions, envelope, show3DBuilding]);

  // Rebuild 3D setbacks & easement guide overlay when toggled
  useEffect(() => {
    stateRef.current.showSetbacksEasement = showSetbacksEasement;
    sceneApiRef.current?.rebuildSetbacksEasement();
  }, [showSetbacksEasement]);

  // Trigger camera glide when user picks a camera preset
  useEffect(() => {
    stateRef.current.cameraPreset = cameraPreset;
    sceneApiRef.current?.updateCameraGoal(cameraPreset, stateRef.current.activeCropId, false);
  }, [cameraPreset, cameraTrigger]);

  // Mount WebGLRenderer and 3D scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xcfd8e0);
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(0xcfd8e0, 0.016);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 160);
    camera.position.set(6.4, 9.6, 12.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    // Mandatory studio environment map via RoomEnvironment on all devices
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.58;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const materials: SceneMaterialLibrary = createSceneMaterialLibrary(
      maxAnisotropy,
      isSoftwareGl
    );
    const sharedMaterialSet = new Set<THREE.Material>(
      materials.disposables.filter((d): d is THREE.Material => (d as THREE.Material).isMaterial)
    );

    // 3-Point Warm/Cool Studio Architectural Lighting Rig (balanced so paper survey plan stays rich and readable)
    const hemiLight = new THREE.HemisphereLight(0xd4e5f7, 0x6f7a85, 0.52);
    hemiLight.position.set(0, 30, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.15);
    keyLight.position.set(11, 18, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    const shadowExtent = 12;
    keyLight.shadow.camera.left = -shadowExtent;
    keyLight.shadow.camera.right = shadowExtent;
    keyLight.shadow.camera.top = shadowExtent;
    keyLight.shadow.camera.bottom = -shadowExtent;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xb2cee8, 0.42);
    rimLight.position.set(-12, 9, -11);
    scene.add(rimLight);

    // Expansive grounded architectural survey terrain floor (fades into horizon fog)
    const groundGeo = new THREE.PlaneGeometry(160, 160);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMesh = new THREE.Mesh(groundGeo, materials.groundFloor);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    // Stepped circular architectural survey turntable plinth (flush on ground y=0)
    const plinthBaseGeo = new THREE.CylinderGeometry(7.2, 7.6, PLINTH_HEIGHT, 64);
    const plinthBase = new THREE.Mesh(plinthBaseGeo, materials.plinthStone);
    plinthBase.position.y = PLINTH_HEIGHT / 2;
    plinthBase.receiveShadow = true;
    plinthBase.castShadow = true;
    scene.add(plinthBase);

    // Brass azimuth index ring inlaid around the turntable edge (offset >= 0.02 above plinth)
    const indexRingGeo = new THREE.TorusGeometry(6.95, 0.045, 12, 72);
    indexRingGeo.rotateX(Math.PI / 2);
    const indexRing = new THREE.Mesh(indexRingGeo, materials.brushedBrass);
    indexRing.position.y = PLINTH_HEIGHT + 0.025;
    scene.add(indexRing);

    // True Vertical North-South Reference Axis Rails on the fixed plinth (helps user visually verify vertical alignment!)
    const axisRailGeo = new THREE.BoxGeometry(0.04, 0.03, 13.8);
    const nsAxisRail = new THREE.Mesh(axisRailGeo, materials.surveyCobalt);
    nsAxisRail.position.set(0, PLINTH_HEIGHT + 0.02, 0);
    scene.add(nsAxisRail);

    // Subtle North indicator wedge at -Z edge of plinth
    const northWedgeGeo = new THREE.ConeGeometry(0.26, 0.52, 4);
    northWedgeGeo.rotateX(-Math.PI / 2);
    const northWedge = new THREE.Mesh(northWedgeGeo, materials.northNeedle);
    northWedge.position.set(0, PLINTH_HEIGHT + 0.08, -7.12);
    northWedge.castShadow = true;
    scene.add(northWedge);

    // Composite 3D Context Props framed clearly beside the turntable (grounded flush at y = 0)
    const totalStation = createTotalStationRig(materials);
    totalStation.position.set(-7.1, 0, 3.6);
    totalStation.lookAt(0, 0, 0);
    scene.add(totalStation);

    const { group: compassMonument, needleGroup: compassNeedle } =
      createAzimuthCompassMonument(materials);
    compassMonument.position.set(6.9, 0, 3.3);
    scene.add(compassMonument);

    // Outer architectural site-context trees framing the distant horizon naturally
    const siteTrees = createArchitecturalSiteTrees(
      [
        { x: -13.5, z: -9.2, scale: 1.12, tintHex: 0x769280 },
        { x: -11.4, z: -11.6, scale: 0.92, tintHex: 0x829b89 },
        { x: -15.2, z: -4.4, scale: 1.02, tintHex: 0x6f8a78 },
        { x: 12.6, z: -10.5, scale: 1.08, tintHex: 0x799382 },
        { x: 14.8, z: -7.2, scale: 0.88, tintHex: 0x859e8d },
        { x: 11.4, z: -13.1, scale: 0.96, tintHex: 0x6f897a },
        { x: -12.8, z: 10.2, scale: 0.94, tintHex: 0x7c9684 },
        { x: 13.4, z: 9.8, scale: 1.05, tintHex: 0x728d7c },
      ],
      materials
    );
    scene.add(siteTrees);

    // Rotating turntable group holding the plot slab + 3D plot outline curbing + 4 corner stakes
    const turntableGroup = new THREE.Group();
    turntableGroup.rotation.y = stateRef.current.currentRotationRad;
    scene.add(turntableGroup);

    let plotSlabMesh: THREE.Mesh | null = null;
    let plotTopTexture: THREE.Texture | null = null;
    let plotTopMaterial: THREE.MeshStandardMaterial | null = null;
    let plotOutlineGroup: THREE.Group | null = null;
    let buildingMassingGroup: THREE.Group | null = null;
    let setbacksEasementGroup: THREE.Group | null = null;
    let currentSlabW = SLAB_BASE_WIDTH;
    let currentSlabD = SLAB_BASE_WIDTH;
    let currentCornersLocal: THREE.Vector3[] = [
      new THREE.Vector3(-2, 0, -2),
      new THREE.Vector3(2, 0, -2),
      new THREE.Vector3(2, 0, 2),
      new THREE.Vector3(-2, 0, 2),
    ];

    // OrbitControls with damping (disabled on software WebGL for crisp on-demand frames)
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 38;
    controls.target.set(0, SLAB_TOP_Y, 0);
    controls.update();

    // Cancel scripted camera glides immediately when user grabs the viewport
    const onControlStart = () => {
      stateRef.current.transitionActive = false;
    };
    controls.addEventListener('start', onControlStart);

    // Coalesced on-demand render loop + software-WebGL fence pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTickMs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
        lastTickMs = now;

        const st = stateRef.current;
        let stillAnimating = false;

        // Smoothly damp turntable rotation
        const rotDiff = st.targetRotationRad - st.currentRotationRad;
        if (Math.abs(rotDiff) > 0.0008) {
          if (isSoftwareGl) {
            // Settle quickly in software WebGL so screenshots immediately reflect aligned state
            st.currentRotationRad = st.targetRotationRad;
          } else {
            st.currentRotationRad = THREE.MathUtils.damp(
              st.currentRotationRad,
              st.targetRotationRad,
              7.5,
              dt
            );
            stillAnimating = true;
          }
          turntableGroup.rotation.y = st.currentRotationRad;
          compassNeedle.rotation.y = st.currentRotationRad;
        } else if (st.currentRotationRad !== st.targetRotationRad) {
          st.currentRotationRad = st.targetRotationRad;
          turntableGroup.rotation.y = st.currentRotationRad;
          compassNeedle.rotation.y = st.currentRotationRad;
        }

        // Smoothly damp scripted camera preset transitions
        if (st.transitionActive) {
          if (isSoftwareGl) {
            camera.position.copy(st.camTargetPos);
            controls.target.copy(st.camTargetLook);
            st.transitionActive = false;
          } else {
            const factor = 1 - Math.exp(-6.5 * dt);
            camera.position.lerp(st.camTargetPos, factor);
            controls.target.lerp(st.camTargetLook, factor);
            if (
              camera.position.distanceTo(st.camTargetPos) < 0.03 &&
              controls.target.distanceTo(st.camTargetLook) < 0.03
            ) {
              camera.position.copy(st.camTargetPos);
              controls.target.copy(st.camTargetLook);
              st.transitionActive = false;
            } else {
              stillAnimating = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          if (disposed) return;
          renderBusy = false;
          if (renderDirty || stillAnimating) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('change', onControlChange);

    // Helper: compute world-space position of any corner or crop midpoint for N-vertex plots
    function getCropFocusPoint(cropId: CropRegionId, out: THREE.Vector3): THREE.Vector3 {
      const pts = currentCornersLocal;
      const n = pts.length;
      out.set(0, SLAB_TOP_Y, 0);
      if (n < 3) return out;

      if (cropId.startsWith('corner-')) {
        const idx = Math.max(0, Math.min(n - 1, parseInt(cropId.slice(7), 10) - 1));
        out.copy(pts[idx]);
      } else if (cropId.startsWith('side-')) {
        const sideNum = parseInt(cropId.slice(5), 10);
        if (sideNum === 1) {
          out.copy(pts[0]).add(pts[n - 1]).multiplyScalar(0.5);
        } else {
          const i = Math.max(0, Math.min(n - 2, sideNum - 2));
          out.copy(pts[i]).add(pts[i + 1]).multiplyScalar(0.5);
        }
      } else {
        out.set(0, 0, 0);
        for (const p of pts) out.add(p);
        out.divideScalar(n);
      }
      _rotQuat.setFromAxisAngle(_yAxis, stateRef.current.targetRotationRad);
      out.applyQuaternion(_rotQuat);
      out.y = SLAB_TOP_Y;
      return out;
    }

    function updateCameraGoal(
      preset: CameraPreset,
      cropId: CropRegionId,
      immediate = false
    ) {
      getCropFocusPoint(cropId, _focusCorner);

      const isCloseCrop =
        cropId.startsWith('corner-') || cropId.startsWith('side-');

      const activePlot = stateRef.current.plot;
      const env = stateRef.current.envelope;
      const showBuilding = stateRef.current.show3DBuilding && Boolean(env);
      const cornersXZ = currentCornersLocal.map((p) => ({ x: p.x, z: p.z }));
      const unitsPerMeter =
        showBuilding && env
          ? computeSceneUnitsPerMeter(cornersXZ, activePlot, env.plotAreaSqm)
          : currentSlabW / Math.max(1, activePlot.width * activePlot.metersPerPixel);
      // Include roof parapet + mechanical crown (~3.8m) in framing height
      const effectiveHeightM =
        showBuilding && env ? env.totalHeightM + (env.estimatedTowerFloors > 0 ? 3.8 : 0) : 0;
      const buildingHeightUnits = effectiveHeightM * unitsPerMeter;

      if (preset === 'top-down') {
        const baseHeight = isCloseCrop ? 9.5 : 15.6;
        const height = baseHeight + (showBuilding ? Math.min(9.0, buildingHeightUnits * 0.8) : 0);
        _targetLookAt.copy(_focusCorner);
        _targetCamPos.set(_focusCorner.x, height, _focusCorner.z + 0.08);
      } else if (preset === 'detail' || isCloseCrop) {
        const detailLift = showBuilding ? Math.min(2.6, buildingHeightUnits * 0.28) : 0;
        const detailOut = showBuilding ? Math.min(3.4, buildingHeightUnits * 0.34) : 0;
        _targetLookAt.set(_focusCorner.x, _focusCorner.y + detailLift, _focusCorner.z);
        _targetCamPos.set(
          _focusCorner.x + 3.8 + detailOut * 0.65,
          5.1 + detailLift + detailOut * 0.55,
          _focusCorner.z + 4.4 + detailOut * 0.72
        );
      } else {
        const lookLift = showBuilding ? Math.min(4.6, buildingHeightUnits * 0.38) : 0;
        const pullback = showBuilding ? Math.min(11.5, buildingHeightUnits * 0.76) : 0;

        _targetLookAt.set(0, SLAB_TOP_Y + lookLift, 0.25);
        _targetCamPos.set(
          6.4 + pullback * 0.48,
          9.6 + pullback * 0.58,
          12.6 + pullback * 0.84
        );
      }

      stateRef.current.camTargetPos.copy(_targetCamPos);
      stateRef.current.camTargetLook.copy(_targetLookAt);

      if (immediate) {
        camera.position.copy(_targetCamPos);
        controls.target.copy(_targetLookAt);
        stateRef.current.transitionActive = false;
      } else {
        stateRef.current.transitionActive = true;
      }
      requestRender();
    }

    function rebuildBuildingMassing() {
      if (buildingMassingGroup) {
        turntableGroup.remove(buildingMassingGroup);
        disposeObject3D(buildingMassingGroup, sharedMaterialSet);
        buildingMassingGroup = null;
      }

      const { show3DBuilding: visible, envelope: env, massingAssumptions: mass, plot: activePlot } =
        stateRef.current;

      if (!visible || currentCornersLocal.length < 3 || !env) {
        requestRender();
        return;
      }

      const massingGroup = buildCompliantMassingGroup(
        activePlot,
        env,
        mass,
        { slabW: currentSlabW, slabD: currentSlabD, slabTopY: SLAB_TOP_Y },
        materials
      );

      if (isSoftwareGl) {
        massingGroup.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = false;
          }
        });
      }

      buildingMassingGroup = massingGroup;
      turntableGroup.add(buildingMassingGroup);
      requestRender();
    }

    function rebuildSetbacksEasement() {
      if (setbacksEasementGroup) {
        turntableGroup.remove(setbacksEasementGroup);
        disposeObject3D(setbacksEasementGroup, sharedMaterialSet);
        setbacksEasementGroup = null;
      }

      const {
        showSetbacksEasement: visible,
        envelope: env,
        massingAssumptions: mass,
        plot: activePlot,
      } = stateRef.current;

      if (!visible || currentCornersLocal.length < 3 || !env) {
        requestRender();
        return;
      }

      setbacksEasementGroup = buildSetbacksEasementGroup(
        activePlot,
        env,
        mass,
        { slabW: currentSlabW, slabD: currentSlabD, slabTopY: SLAB_TOP_Y },
        materials
      );
      turntableGroup.add(setbacksEasementGroup);
      requestRender();
    }

    function rebuildPlotSlab(nextPlot: PlotSourceData, nextCrop: CropRegionId) {
      const aspect = nextPlot.width / Math.max(1, nextPlot.height);
      const slabW = aspect >= 1 ? SLAB_BASE_WIDTH : SLAB_BASE_WIDTH * aspect;
      const slabD = aspect >= 1 ? SLAB_BASE_WIDTH / aspect : SLAB_BASE_WIDTH;
      currentSlabW = slabW;
      currentSlabD = slabD;

      // Remove old slab & outline cleanly
      if (plotSlabMesh) {
        turntableGroup.remove(plotSlabMesh);
        plotSlabMesh.geometry.dispose();
        plotSlabMesh = null;
      }
      if (plotOutlineGroup) {
        turntableGroup.remove(plotOutlineGroup);
        disposeObject3D(plotOutlineGroup, sharedMaterialSet);
        plotOutlineGroup = null;
      }

      // Create/update crisp plot texture from the active plot dataUrl
      const img = new Image();
      img.onload = () => {
        if (disposed) return;
        if (plotTopTexture) plotTopTexture.dispose();
        plotTopTexture = new THREE.Texture(img);
        plotTopTexture.colorSpace = THREE.SRGBColorSpace;
        plotTopTexture.anisotropy = maxAnisotropy;
        plotTopTexture.needsUpdate = true;

        if (!plotTopMaterial) {
          plotTopMaterial = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: plotTopTexture,
            roughness: 0.92,
            metalness: 0.0,
            envMapIntensity: 0.22,
          });
        } else {
          plotTopMaterial.map = plotTopTexture;
          plotTopMaterial.needsUpdate = true;
        }

        const slabGeo = new THREE.BoxGeometry(slabW, SLAB_HEIGHT, slabD);
        // BoxGeometry material order: +X, -X, +Y (top), -Y, +Z, -Z
        const slabMaterials = [
          materials.slabSide,
          materials.slabSide,
          plotTopMaterial,
          materials.slabSide,
          materials.slabSide,
          materials.slabSide,
        ];

        plotSlabMesh = new THREE.Mesh(slabGeo, slabMaterials);
        plotSlabMesh.position.y = PLINTH_HEIGHT + SLAB_HEIGHT / 2;
        plotSlabMesh.castShadow = true;
        plotSlabMesh.receiveShadow = true;
        turntableGroup.add(plotSlabMesh);

        // Map normalized corners [0..1] into local slab XZ coordinates
        currentCornersLocal = nextPlot.corners.map(
          (c) => new THREE.Vector3((c.x - 0.5) * slabW, 0, (c.y - 0.5) * slabD)
        );

        plotOutlineGroup = buildPlotOutlineGroup(
          currentCornersLocal,
          SLAB_TOP_Y,
          nextCrop,
          materials
        );
        turntableGroup.add(plotOutlineGroup);
        rebuildBuildingMassing();
        rebuildSetbacksEasement();
        requestRender();
      };
      img.src = nextPlot.dataUrl;
    }

    // Initial build
    rebuildPlotSlab(stateRef.current.plot, stateRef.current.activeCropId);
    updateCameraGoal(stateRef.current.cameraPreset, stateRef.current.activeCropId, true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    sceneApiRef.current = {
      requestRender,
      rebuildPlotSlab,
      rebuildBuildingMassing,
      rebuildSetbacksEasement,
      updateCameraGoal,
    };

    const captureSnapshot = (): string | null => {
      if (disposed) return null;
      try {
        turntableGroup.rotation.y = stateRef.current.targetRotationRad;
        stateRef.current.currentRotationRad = stateRef.current.targetRotationRad;
        controls.update();
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };
    snapshotRegisterRef.current?.(captureSnapshot);

    // Handle container resize cleanly
    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    // WebGL context loss resilience
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      requestRender();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      disposed = true;
      snapshotRegisterRef.current?.(null);
      sceneApiRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();

      if (plotSlabMesh) plotSlabMesh.geometry.dispose();
      if (plotOutlineGroup) disposeObject3D(plotOutlineGroup, sharedMaterialSet);
      if (buildingMassingGroup) disposeObject3D(buildingMassingGroup, sharedMaterialSet);
      if (setbacksEasementGroup) disposeObject3D(setbacksEasementGroup, sharedMaterialSet);
      if (plotTopTexture) plotTopTexture.dispose();
      if (plotTopMaterial) plotTopMaterial.dispose();

      disposeObject3D(scene, sharedMaterialSet);
      materials.disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  const complianceStatus = getHudComplianceStatus(envelope, massingAssumptions);
  const isParkingShort = envelope.parkingShortfallBays > 0;
  const plotIdLabel = plot.plotNumber ?? plot.name;

  const statusPillStyle =
    complianceStatus === 'EXCEEDS DCAA CAP'
      ? 'bg-red-50 text-red-800 border-red-200'
      : complianceStatus === 'CHECK PARKING'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-emerald-50 text-emerald-800 border-emerald-200';

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#e4eaef]"
      data-testid="three-viewport"
      data-aligned={isVerticallyAligned ? 'true' : 'false'}
      data-rotation={rotationDeg.toFixed(1)}
      data-crop-focus={activeCropId}
    >
      {/* Dedicated isolated mount ref for WebGLRenderer */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Floating Architectural Telemetry HUD (solid rgba surface, zero backdrop-filter over WebGL) */}
      {show3DBuilding && (
        <aside
          aria-label="3D Massing Telemetry HUD"
          data-testid="massing-telemetry-hud"
          className="no-print absolute top-3 left-3 z-10 w-[min(276px,calc(100vw-24px))] rounded-xl bg-[rgba(248,250,252,0.96)] border border-slate-900/12 shadow-[0_6px_22px_rgba(15,23,42,0.12)] text-[#17202a]"
        >
          {/* Compact Header Row with Plot ID, Floor Formula & Mobile/Desktop Collapse Toggle */}
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-display text-xs font-bold tracking-tight text-slate-900 truncate">
                  {plotIdLabel}
                </span>
                {hudCollapsed && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border whitespace-nowrap shrink-0 ${statusPillStyle}`}
                  >
                    {complianceStatus === 'EXCEEDS DCAA CAP'
                      ? 'DCAA'
                      : complianceStatus === 'CHECK PARKING'
                        ? 'PARKING'
                        : 'OK'}
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px] font-medium tabular-nums text-[#1d5b8a] truncate">
                {envelope.floorFormula}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setHudCollapsed((prev) => !prev)}
              aria-expanded={!hudCollapsed}
              aria-label={hudCollapsed ? 'Expand massing telemetry HUD' : 'Collapse massing telemetry HUD'}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#1d5b8a]"
            >
              {hudCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Expandable Telemetry Body */}
          {!hudCollapsed && (
            <div className="px-3 pb-3 pt-2 border-t border-slate-900/8 space-y-2.5">
              {/* Compliance Status Pill */}
              <div className="flex items-center justify-between gap-2">
                <span
                  data-testid="hud-compliance-status"
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md border whitespace-nowrap ${statusPillStyle}`}
                >
                  {complianceStatus === 'EXCEEDS DCAA CAP' ? (
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : complianceStatus === 'CHECK PARKING' ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{complianceStatus}</span>
                </span>
                <span className="font-mono text-[10px] tabular-nums text-slate-500">
                  FAR {massingAssumptions.assumedFar.toFixed(1)}×
                </span>
              </div>

              {/* 2x2 Key Metrics Grid */}
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div>
                  <div className="text-[11px] text-slate-500">Total Height</div>
                  <div
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      complianceStatus === 'EXCEEDS DCAA CAP'
                        ? 'text-red-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {envelope.totalHeightM.toFixed(1)} m
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-500">Total GFA</div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {Math.round(envelope.estimatedTotalGfaSqm).toLocaleString('en-US')} m²
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-500">Retail Share</div>
                  <div className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {envelope.retailGfaSharePct}%
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-slate-500">Parking Balance</div>
                  <div
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isParkingShort ? 'text-amber-800' : 'text-emerald-800'
                    }`}
                  >
                    {envelope.parkingCapacityBays} / {envelope.requiredParkingBays} bays
                  </div>
                </div>
              </div>

              {/* One-Click Auto-Balance Parking Button */}
              <button
                type="button"
                onClick={onAutoBalanceParking}
                data-testid="hud-auto-balance-btn"
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1d5b8a] ${
                  isParkingShort || !autoBalanceParkingStack
                    ? 'bg-[#1d5b8a] text-white border-[#1d5b8a] hover:bg-[#16476d]'
                    : 'bg-white text-slate-700 border-slate-300/90 hover:border-slate-400 hover:text-slate-950'
                }`}
              >
                <Car className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {autoBalanceParkingStack && !isParkingShort
                    ? 'Auto-Balance Parking (Active)'
                    : 'Auto-Balance Parking'}
                </span>
              </button>
            </div>
          )}
        </aside>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#e8ecef] p-6">
          <div className="max-w-md rounded-xl border border-slate-300 bg-white p-6 text-center shadow-sm">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              3D Viewport Paused
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              WebGL rendering context was interrupted. You can continue editing outlines and
              downloading crops in the 2D Editor and Downloads views.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
