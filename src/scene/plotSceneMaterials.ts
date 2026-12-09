import * as THREE from 'three';

export interface SceneMaterialLibrary {
  groundFloor: THREE.MeshStandardMaterial;
  plinthStone: THREE.MeshStandardMaterial;
  slabSide: THREE.MeshStandardMaterial;
  concreteBase: THREE.MeshStandardMaterial;
  brushedBrass: THREE.MeshPhysicalMaterial;
  anodizedAluminum: THREE.MeshStandardMaterial;
  darkSlateMetal: THREE.MeshStandardMaterial;
  surveyCobalt: THREE.MeshStandardMaterial;
  surveyAmber: THREE.MeshStandardMaterial;
  highlightFrame: THREE.MeshStandardMaterial;
  opticalGlass: THREE.MeshPhysicalMaterial;
  rubberFoot: THREE.MeshStandardMaterial;
  treeTrunk: THREE.MeshStandardMaterial;
  treeFoliage: THREE.MeshStandardMaterial;
  compassDial: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  northNeedle: THREE.MeshStandardMaterial;
  southNeedle: THREE.MeshStandardMaterial;
  basementWireframe: THREE.MeshStandardMaterial;
  retailPodiumGlass: THREE.MeshPhysicalMaterial;
  parkingPodiumConcrete: THREE.MeshStandardMaterial;
  amenityDeckGreenery: THREE.MeshStandardMaterial;
  towerFacadeGlass: THREE.MeshPhysicalMaterial;
  floorSlabBand: THREE.MeshStandardMaterial;
  dcaaCeilingPlane: THREE.MeshBasicMaterial;
  nonCompliantHighlight: THREE.MeshPhysicalMaterial;
  easementZoneFill: THREE.MeshBasicMaterial;
  accessCorridorFill: THREE.MeshBasicMaterial;
  podiumSetbackLine: THREE.LineDashedMaterial;
  towerSetbackLine: THREE.LineDashedMaterial;
  setbackTickLine: THREE.LineBasicMaterial;
  disposables: Array<THREE.Material | THREE.Texture>;
}

/**
 * Generates a tileable architectural limestone/concrete surface with subtle
 * topographic survey grid markings and matching grayscale bump/roughness map.
 */
function createStoneGridFloorTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base cool-slate architectural limestone floor tone for crisp contrast against light paper plan
  actx.fillStyle = '#bcc6d0';
  actx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Deterministic micro-grain noise
  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2.5;
    const delta = (rand() - 0.5) * 18;
    const tone = Math.round(186 + delta);
    actx.fillStyle = `rgba(${tone - 6}, ${tone}, ${tone + 6}, 0.3)`;
    actx.fillRect(x, y, r, r);

    const bTone = Math.round(128 + delta * 2.2);
    bctx.fillStyle = `rgb(${bTone}, ${bTone}, ${bTone})`;
    bctx.fillRect(x, y, r, r);
  }

  // Subtle architectural survey grid lines & ticks
  actx.strokeStyle = 'rgba(30, 48, 66, 0.22)';
  actx.lineWidth = 1.6;
  const divisions = 4;
  const step = size / divisions;
  for (let i = 0; i <= divisions; i++) {
    const pos = i * step;
    actx.beginPath();
    actx.moveTo(pos, 0);
    actx.lineTo(pos, size);
    actx.stroke();

    actx.beginPath();
    actx.moveTo(0, pos);
    actx.lineTo(size, pos);
    actx.stroke();
  }

  // Major tile intersection crosshairs
  actx.strokeStyle = 'rgba(29, 91, 138, 0.42)';
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(size / 2 - 14, size / 2);
  actx.lineTo(size / 2 + 14, size / 2);
  actx.moveTo(size / 2, size / 2 - 14);
  actx.lineTo(size / 2, size / 2 + 14);
  actx.stroke();

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(16, 16);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(16, 16);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

/**
 * Generates a fine brushed-metal bump/roughness map for brass and aluminum parts.
 */
function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let y = 0; y < size; y++) {
    const shade = Math.round(105 + rand() * 48);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a crisp high-contrast architectural azimuth compass dial texture.
 */
function createCompassDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Ivory-slate dial face
  ctx.fillStyle = '#f5f6f7';
  ctx.fillRect(0, 0, size, size);

  // Outer brass chapter ring
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.strokeStyle = '#9a763a';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Inner reference ring
  ctx.beginPath();
  ctx.arc(cx, cy, 186, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(29, 91, 138, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Degree tick marks every 5 degrees
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = ((deg - 90) * Math.PI) / 180;
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    const rOuter = 230;
    const rInner = isCardinal ? 188 : isMajor ? 202 : 216;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.strokeStyle = isCardinal ? '#1d5b8a' : isMajor ? '#1f2933' : 'rgba(31, 41, 51, 0.45)';
    ctx.lineWidth = isCardinal ? 4 : isMajor ? 2.5 : 1.4;
    ctx.stroke();
  }

  // Cardinal letters
  const cardinals = [
    { label: 'N', x: cx, y: 122, color: '#b4482a' },
    { label: 'E', x: size - 122, y: cy, color: '#1f2933' },
    { label: 'S', x: cx, y: size - 122, color: '#1f2933' },
    { label: 'W', x: 122, y: cy, color: '#1f2933' },
  ];
  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of cardinals) {
    ctx.fillStyle = c.color;
    ctx.fillText(c.label, c.x, c.y);
  }

  // Center crosshair
  ctx.strokeStyle = 'rgba(29, 91, 138, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 50, cy);
  ctx.lineTo(cx + 50, cy);
  ctx.moveTo(cx, cy - 50);
  ctx.lineTo(cx, cy + 50);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a soft radial alpha shadow disc texture for prop grounding.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 34, 0.55)');
  grad.addColorStop(0.5, 'rgba(15, 23, 34, 0.24)');
  grad.addColorStop(1, 'rgba(15, 23, 34, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Generates a warm amber-champagne retail storefront glazed facade texture with bronze mullions.
 */
function createRetailFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#f3d199');
  grad.addColorStop(0.55, '#dfa456');
  grad.addColorStop(1, '#b87d35');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Warm architectural storefront bays & dark bronze mullions
  const bays = 4;
  const bayW = size / bays;
  ctx.fillStyle = 'rgba(255, 244, 214, 0.24)';
  for (let i = 0; i < bays; i++) {
    ctx.fillRect(i * bayW + 10, 14, bayW - 20, size - 28);
  }

  ctx.fillStyle = '#5c4328';
  for (let i = 0; i <= bays; i++) {
    ctx.fillRect(i * bayW - 3, 0, 6, size);
  }
  // Horizontal transom bar
  ctx.fillRect(0, Math.round(size * 0.28), size, 5);
  ctx.fillRect(0, size - 6, size, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.4, 1.4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates light warm architectural concrete with louvered horizontal ventilation bands and bump map.
 */
function createLouveredConcreteTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Light warm architectural limestone-concrete base
  actx.fillStyle = '#e3ded6';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  // Subtle cast-concrete aggregate grain
  let seed = 13579;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = Math.round((rand() - 0.5) * 14);
    actx.fillStyle = `rgb(${224 + d}, ${219 + d}, ${211 + d})`;
    actx.fillRect(x, y, 2, 2);
  }

  // Louvered horizontal parking ventilation bands
  const slatPitch = 16;
  for (let y = 24; y < size - 24; y += slatPitch) {
    // Deep recessed louver shadow
    actx.fillStyle = '#8b9094';
    actx.fillRect(0, y, size, 5);
    // Warm sunlit concrete slat lip
    actx.fillStyle = '#f0ece5';
    actx.fillRect(0, y + 5, size, 3);

    bctx.fillStyle = '#383838';
    bctx.fillRect(0, y, size, 5);
    bctx.fillStyle = '#d4d4d4';
    bctx.fillRect(0, y + 5, size, 4);
  }

  // Subtle vertical architectural concrete pilaster joints
  actx.fillStyle = 'rgba(130, 126, 118, 0.32)';
  for (let x = 0; x < size; x += 64) {
    actx.fillRect(x, 0, 3, size);
    bctx.fillStyle = '#555555';
    bctx.fillRect(x, 0, 3, size);
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(1.5, 1.5);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1.5, 1.5);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

/**
 * Generates a muted emerald landscaped amenity terrace texture with subtle paving & turf grid.
 */
function createLandscapeDeckTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  actx.fillStyle = '#487f64';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  let seed = 24681;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 4000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const d = Math.round((rand() - 0.5) * 26);
    actx.fillStyle = `rgb(${68 + d}, ${124 + d}, ${96 + d})`;
    actx.fillRect(x, y, 2.5, 2.5);
    const b = Math.round(128 + d * 2.2);
    bctx.fillStyle = `rgb(${b}, ${b}, ${b})`;
    bctx.fillRect(x, y, 2.5, 2.5);
  }

  // Subtle sandstone landscape walkway joints
  actx.strokeStyle = 'rgba(225, 224, 212, 0.28)';
  actx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    actx.beginPath();
    actx.moveTo(p, 0);
    actx.lineTo(p, size);
    actx.stroke();
    actx.beginPath();
    actx.moveTo(0, p);
    actx.lineTo(size, p);
    actx.stroke();
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(1.8, 1.8);
  albedo.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1.8, 1.8);
  bump.anisotropy = maxAnisotropy;

  return { albedo, bump };
}

/**
 * Generates sleek cobalt-tinted architectural glass curtain wall (#1d5b8a) with fine aluminum mullions.
 */
function createCurtainWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Sleek cobalt glass reflection gradient centered on #1d5b8a
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#2a6f9e');
  grad.addColorStop(0.45, '#1d5b8a');
  grad.addColorStop(1, '#144468');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle diagonal sky specular reflection sheen across glass bays
  ctx.fillStyle = 'rgba(186, 224, 250, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.65);
  ctx.lineTo(size * 0.72, 0);
  ctx.lineTo(size * 0.96, 0);
  ctx.lineTo(0, size * 0.9);
  ctx.closePath();
  ctx.fill();

  // Crisp vertical curtain wall mullions
  const panels = 6;
  const step = size / panels;
  ctx.fillStyle = 'rgba(218, 232, 245, 0.52)';
  for (let i = 0; i <= panels; i++) {
    ctx.fillRect(Math.round(i * step) - 1, 0, 2.5, size);
  }
  // Subtle dark spandrel shadow line at top/bottom
  ctx.fillStyle = 'rgba(12, 32, 48, 0.42)';
  ctx.fillRect(0, 0, size, 8);
  ctx.fillRect(0, size - 8, size, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a crisp crimson aviation ceiling grid texture for the DCAA height cap plane.
 */
function createDcaaCapGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
  ctx.fillRect(0, 0, size, size);

  // Technical aviation hazard grid lines
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.62)';
  ctx.lineWidth = 2;
  const step = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Bold perimeter warning frame
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.95)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSceneMaterialLibrary(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): SceneMaterialLibrary {
  const floorTex = createStoneGridFloorTextures(maxAnisotropy);
  const brushedBump = createBrushedMetalTexture(maxAnisotropy);
  const compassDialTex = createCompassDialTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  const retailFacadeTex = createRetailFacadeTexture(maxAnisotropy);
  const louveredConcreteTex = createLouveredConcreteTextures(maxAnisotropy);
  const landscapeDeckTex = createLandscapeDeckTextures(maxAnisotropy);
  const curtainWallTex = createCurtainWallTexture(maxAnisotropy);
  const dcaaCapTex = createDcaaCapGridTexture(maxAnisotropy);

  const groundFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex.albedo,
    bumpMap: floorTex.bump,
    bumpScale: 0.015,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.4,
  });

  const plinthStone = new THREE.MeshStandardMaterial({
    color: 0xa6b2be,
    bumpMap: floorTex.bump,
    bumpScale: 0.014,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.45,
  });

  const slabSide = new THREE.MeshStandardMaterial({
    color: 0x3b4856,
    roughness: 0.62,
    metalness: 0.18,
  });

  const concreteBase = new THREE.MeshStandardMaterial({
    color: 0x8f99a3,
    bumpMap: floorTex.bump,
    bumpScale: 0.018,
    roughness: 0.88,
    metalness: 0.04,
  });

  const brushedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xc89a4b,
    metalness: 0.9,
    roughness: 0.24,
    bumpMap: brushedBump,
    bumpScale: 0.008,
    anisotropy: isSoftwareGl ? 0 : 0.75,
    anisotropyRotation: 0.3,
  });

  const anodizedAluminum = new THREE.MeshStandardMaterial({
    color: 0xb8c4cf,
    metalness: 0.82,
    roughness: 0.34,
    bumpMap: brushedBump,
    bumpScale: 0.006,
  });

  const darkSlateMetal = new THREE.MeshStandardMaterial({
    color: 0x24303c,
    metalness: 0.65,
    roughness: 0.42,
  });

  const surveyCobalt = new THREE.MeshStandardMaterial({
    color: 0x1d5b8a,
    metalness: 0.25,
    roughness: 0.38,
  });

  const surveyAmber = new THREE.MeshStandardMaterial({
    color: 0xc66b28,
    metalness: 0.22,
    roughness: 0.36,
  });

  const highlightFrame = new THREE.MeshStandardMaterial({
    color: 0x1d5b8a,
    emissive: 0x113d61,
    emissiveIntensity: 0.35,
    metalness: 0.45,
    roughness: 0.28,
  });

  const opticalGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd9eefc,
    metalness: 0.05,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.88,
    transparent: true,
    opacity: isSoftwareGl ? 0.4 : 1.0,
    ior: 1.52,
    thickness: 0.4,
    depthWrite: false,
  });

  const rubberFoot = new THREE.MeshStandardMaterial({
    color: 0x1d232a,
    metalness: 0.0,
    roughness: 0.92,
  });

  const treeTrunk = new THREE.MeshStandardMaterial({
    color: 0x6b5b4d,
    roughness: 0.88,
    metalness: 0.02,
  });

  const treeFoliage = new THREE.MeshStandardMaterial({
    color: 0x7c9684,
    roughness: 0.78,
    metalness: 0.02,
  });

  const compassDial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: compassDialTex,
    roughness: 0.45,
    metalness: 0.08,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  const northNeedle = new THREE.MeshStandardMaterial({
    color: 0xb94426,
    metalness: 0.45,
    roughness: 0.32,
  });

  const southNeedle = new THREE.MeshStandardMaterial({
    color: 0x263442,
    metalness: 0.5,
    roughness: 0.35,
  });

  // --- Architectural Compliant Massing Materials ---
  const basementWireframe = new THREE.MeshStandardMaterial({
    color: 0x456585,
    roughness: 0.55,
    metalness: 0.18,
    wireframe: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const retailPodiumGlass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: retailFacadeTex,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.05,
    transparent: true,
    opacity: 0.94,
  });

  const parkingPodiumConcrete = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: louveredConcreteTex.albedo,
    bumpMap: louveredConcreteTex.bump,
    bumpScale: 0.028,
    roughness: 0.84,
    metalness: 0.04,
    envMapIntensity: 0.42,
  });

  const amenityDeckGreenery = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: landscapeDeckTex.albedo,
    bumpMap: landscapeDeckTex.bump,
    bumpScale: 0.022,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.36,
  });

  const towerFacadeGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe6f2fc,
    map: curtainWallTex,
    roughness: 0.12,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
    transparent: true,
    opacity: 0.92,
  });

  const floorSlabBand = new THREE.MeshStandardMaterial({
    color: 0xf4f6f8,
    roughness: 0.68,
    metalness: 0.06,
    envMapIntensity: 0.44,
  });

  const dcaaCeilingPlane = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: dcaaCapTex,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const nonCompliantHighlight = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.34,
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
    transparent: true,
    opacity: 0.84,
  });

  // --- Setbacks & Easement 3D Overlay Materials ---
  const easementZoneFill = new THREE.MeshBasicMaterial({
    color: 0xd97706,
    transparent: true,
    opacity: 0.17,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const accessCorridorFill = new THREE.MeshBasicMaterial({
    color: 0x0d9488,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const podiumSetbackLine = new THREE.LineDashedMaterial({
    color: 0xb45309,
    dashSize: 0.24,
    gapSize: 0.14,
  });

  const towerSetbackLine = new THREE.LineDashedMaterial({
    color: 0x1d5b8a,
    dashSize: 0.22,
    gapSize: 0.12,
  });

  const setbackTickLine = new THREE.LineBasicMaterial({
    color: 0x475569,
    transparent: true,
    opacity: 0.7,
  });

  const disposables: Array<THREE.Material | THREE.Texture> = [
    floorTex.albedo,
    floorTex.bump,
    brushedBump,
    compassDialTex,
    shadowTex,
    retailFacadeTex,
    louveredConcreteTex.albedo,
    louveredConcreteTex.bump,
    landscapeDeckTex.albedo,
    landscapeDeckTex.bump,
    curtainWallTex,
    dcaaCapTex,
    groundFloor,
    plinthStone,
    slabSide,
    concreteBase,
    brushedBrass,
    anodizedAluminum,
    darkSlateMetal,
    surveyCobalt,
    surveyAmber,
    highlightFrame,
    opticalGlass,
    rubberFoot,
    treeTrunk,
    treeFoliage,
    compassDial,
    contactShadow,
    northNeedle,
    southNeedle,
    basementWireframe,
    retailPodiumGlass,
    parkingPodiumConcrete,
    amenityDeckGreenery,
    towerFacadeGlass,
    floorSlabBand,
    dcaaCeilingPlane,
    nonCompliantHighlight,
    easementZoneFill,
    accessCorridorFill,
    podiumSetbackLine,
    towerSetbackLine,
    setbackTickLine,
  ];

  return {
    groundFloor,
    plinthStone,
    slabSide,
    concreteBase,
    brushedBrass,
    anodizedAluminum,
    darkSlateMetal,
    surveyCobalt,
    surveyAmber,
    highlightFrame,
    opticalGlass,
    rubberFoot,
    treeTrunk,
    treeFoliage,
    compassDial,
    contactShadow,
    northNeedle,
    southNeedle,
    basementWireframe,
    retailPodiumGlass,
    parkingPodiumConcrete,
    amenityDeckGreenery,
    towerFacadeGlass,
    floorSlabBand,
    dcaaCeilingPlane,
    nonCompliantHighlight,
    easementZoneFill,
    accessCorridorFill,
    podiumSetbackLine,
    towerSetbackLine,
    setbackTickLine,
    disposables,
  };
}
