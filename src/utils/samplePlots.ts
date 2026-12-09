import type { PlotSourceData, Point2D } from '../types/plot';
import { rotatePoint } from './plotGeometry';

interface SampleBlueprintConfig {
  id: string;
  name: string;
  subtitle: string;
  lotNumber: string;
  tiltDeg: number;
  widthPx: number;
  heightPx: number;
  parcelW: number;
  parcelH: number;
  taperTopPx?: number;
  metersPerPixel: number;
  streetName: string;
  palette: {
    paper: string;
    contour: string;
    neighborFill: string;
    parcelFill: string;
    parcelStroke: string;
    roadFill: string;
    ink: string;
    accent: string;
  };
}

const SAMPLE_CONFIGS: SampleBlueprintConfig[] = [
  {
    id: 'parcel-34',
    name: 'Parcel 14-B (34.5° Diagonal Lot)',
    subtitle: '42.5m × 26.0m Residential Survey · Sector IV',
    lotNumber: 'LOT 14-B',
    tiltDeg: 34.5,
    widthPx: 1400,
    heightPx: 1050,
    parcelW: 364,
    parcelH: 595,
    metersPerPixel: 0.0714,
    streetName: 'OAKRIDGE AVENUE (12.0m ROW)',
    palette: {
      paper: '#f6f3ec',
      contour: 'rgba(138, 126, 108, 0.24)',
      neighborFill: '#ece7dc',
      parcelFill: '#e1ebd9',
      parcelStroke: '#1d5b8a',
      roadFill: '#d8dce0',
      ink: '#1f2933',
      accent: '#b4622a',
    },
  },
  {
    id: 'parcel-52',
    name: 'Hillside Parcel 08 (52° Skewed)',
    subtitle: '38.0m × 24.5m Terraced Site · North Ridge',
    lotNumber: 'LOT 08-N',
    tiltDeg: 52.0,
    widthPx: 1400,
    heightPx: 1050,
    parcelW: 344,
    parcelH: 534,
    metersPerPixel: 0.0712,
    streetName: 'CRESTVIEW DRIVE (10.5m ROW)',
    palette: {
      paper: '#f3f5f6',
      contour: 'rgba(92, 112, 128, 0.22)',
      neighborFill: '#e7ecee',
      parcelFill: '#dceae5',
      parcelStroke: '#1b4f72',
      roadFill: '#cfd7dc',
      ink: '#17232d',
      accent: '#9c5a27',
    },
  },
  {
    id: 'parcel-neg24',
    name: 'Corner Estate 22 (-24° Tapered)',
    subtitle: '46.2m × 29.0m Corner Parcel · East Meadow',
    lotNumber: 'LOT 22-E',
    tiltDeg: -24.0,
    widthPx: 1400,
    heightPx: 1050,
    parcelW: 406,
    parcelH: 646,
    taperTopPx: 28,
    metersPerPixel: 0.0715,
    streetName: 'MEADOWBROOK LANE (14.0m ROW)',
    palette: {
      paper: '#f7f5f0',
      contour: 'rgba(128, 120, 104, 0.22)',
      neighborFill: '#edeae1',
      parcelFill: '#e8ecd8',
      parcelStroke: '#1f536e',
      roadFill: '#d5d8dc',
      ink: '#21272e',
      accent: '#a85723',
    },
  },
];

/**
 * Generates a crisp, high-resolution architectural cadastral land survey plot on HTML5 canvas.
 */
function renderSampleCadastralPlot(cfg: SampleBlueprintConfig): PlotSourceData {
  const { widthPx: w, heightPx: h, parcelW, parcelH, tiltDeg, palette } = cfg;
  const taper = cfg.taperTopPx ?? 0;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. Survey parchment / architectural drafting paper base
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, w, h);

  // Subtle fine paper grain speckles (deterministic LCG)
  let seed = cfg.id.length * 9187 + Math.round(Math.abs(tiltDeg) * 100);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  ctx.fillStyle = 'rgba(25, 35, 45, 0.025)';
  for (let i = 0; i < 1800; i++) {
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }

  // 2. Orthogonal cadastral map grid (reference North-Up sheet)
  ctx.strokeStyle = 'rgba(30, 52, 72, 0.07)';
  ctx.lineWidth = 1;
  const gridStep = 70;
  for (let x = gridStep; x < w; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = gridStep; y < h; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // 3. Topographic contour curves across the sheet
  ctx.strokeStyle = palette.contour;
  ctx.lineWidth = 1.4;
  for (let k = -4; k <= 10; k++) {
    ctx.beginPath();
    const baseY = k * 92 + 60;
    for (let x = 0; x <= w; x += 24) {
      const wave =
        Math.sin(x * 0.0042 + k * 0.65) * 44 + Math.cos(x * 0.009 - k * 0.4) * 18;
      const y = baseY + wave;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 4. Compute exact corners of the diagonal plot in world sheet coords
  const cx = w * 0.5;
  const cy = h * 0.5;
  const halfW = parcelW / 2;
  const halfH = parcelH / 2;

  // Upright corners clockwise: A (top-left), B (top-right), C (bottom-right), D (bottom-left)
  const localCorners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: cx - halfW + taper, y: cy - halfH },
    { x: cx + halfW, y: cy - halfH },
    { x: cx + halfW, y: cy + halfH },
    { x: cx - halfW, y: cy + halfH },
  ];

  // Rotate all parcel features around center by tiltDeg
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((tiltDeg * Math.PI) / 180);
  ctx.translate(-cx, -cy);

  // Adjacent road strip running parallel along Side 4 (bottom) & Side 1 (left)
  ctx.fillStyle = palette.roadFill;
  ctx.fillRect(cx - halfW - 460, cy + halfH + 26, parcelW + 920, 128);

  // Road curb edges and dashed centerline
  ctx.strokeStyle = 'rgba(35, 45, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - halfW - 460, cy + halfH + 26);
  ctx.lineTo(cx + halfW + 460, cy + halfH + 26);
  ctx.moveTo(cx - halfW - 460, cy + halfH + 154);
  ctx.lineTo(cx + halfW + 460, cy + halfH + 154);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([20, 14]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - halfW - 440, cy + halfH + 90);
  ctx.lineTo(cx + halfW + 440, cy + halfH + 90);
  ctx.stroke();
  ctx.restore();

  // Street name label
  ctx.fillStyle = 'rgba(30, 41, 51, 0.65)';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(cfg.streetName, cx, cy + halfH + 74);

  // Neighboring parcels on left, right, and rear
  const drawNeighborLot = (x: number, y: number, rw: number, rh: number, label: string) => {
    ctx.fillStyle = palette.neighborFill;
    ctx.fillRect(x, y, rw, rh);
    ctx.strokeStyle = 'rgba(40, 56, 70, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, rw, rh);

    ctx.fillStyle = 'rgba(40, 56, 70, 0.48)';
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + rw / 2, y + rh / 2);
  };

  drawNeighborLot(cx - halfW - 350, cy - halfH, 350, parcelH, 'ADJACENT LOT 14-A');
  drawNeighborLot(cx + halfW, cy - halfH, 350, parcelH, 'ADJACENT LOT 14-C');
  drawNeighborLot(cx - halfW - 140, cy - halfH - 280, parcelW + 280, 280, 'GREENBELT RESERVE');

  // Target land plot fill
  const [a, b, c, d] = localCorners;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.fillStyle = palette.parcelFill;
  ctx.fill();

  // Subtle architectural diagonal hatch inside the plot
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(29, 91, 138, 0.08)';
  ctx.lineWidth = 1.5;
  for (let hx = cx - halfW - parcelH; hx < cx + halfW + parcelH; hx += 22) {
    ctx.beginPath();
    ctx.moveTo(hx, cy - halfH - 40);
    ctx.lineTo(hx + parcelH, cy + halfH + 40);
    ctx.stroke();
  }

  // Interior setback dashed rectangle (3m building envelope)
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(29, 91, 138, 0.48)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(cx - halfW + 42, cy - halfH + 50, parcelW - 84, parcelH - 104);
  ctx.setLineDash([]);

  // Proposed footprint schematic inside setback
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.strokeStyle = 'rgba(31, 41, 51, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.fillRect(cx - halfW + 76, cy - halfH + 115, parcelW - 152, parcelH * 0.44);
  ctx.strokeRect(cx - halfW + 76, cy - halfH + 115, parcelW - 152, parcelH * 0.44);

  // Subtle roof ridge cross lines
  ctx.beginPath();
  ctx.moveTo(cx - halfW + 76, cy - halfH + 115 + parcelH * 0.22);
  ctx.lineTo(cx + halfW - 76, cy - halfH + 115 + parcelH * 0.22);
  ctx.strokeStyle = 'rgba(31, 41, 51, 0.2)';
  ctx.stroke();

  // Landscape tree symbols inside plot
  const drawPlanTree = (tx: number, ty: number, tr: number) => {
    ctx.beginPath();
    ctx.arc(tx, ty, tr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(92, 138, 96, 0.26)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(54, 92, 58, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(54, 92, 58, 0.7)';
    ctx.fill();
  };
  drawPlanTree(cx - halfW + 64, cy + halfH - 72, 26);
  drawPlanTree(cx + halfW - 68, cy + halfH - 86, 22);
  drawPlanTree(cx + halfW - 56, cy - halfH + 64, 20);

  ctx.restore();

  // Crisp primary plot outline border
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
  ctx.strokeStyle = palette.parcelStroke;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  // Center lot title & dimensions
  const widthM = (parcelW * cfg.metersPerPixel).toFixed(1);
  const heightM = (parcelH * cfg.metersPerPixel).toFixed(1);
  const areaM2 = Math.round(parcelW * parcelH * cfg.metersPerPixel * cfg.metersPerPixel);

  ctx.fillStyle = palette.ink;
  ctx.font = '700 32px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(cfg.lotNumber, cx, cy - 16);

  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#334e68';
  ctx.fillText(`${areaM2} m²  (${heightM}m × ${widthM}m)`, cx, cy + 16);

  // Side labels (Sides 1, 2, 3, 4) with survey dimension ticks
  const drawSideCallout = (x: number, y: number, text: string, rot: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(29, 91, 138, 0.45)';
    ctx.lineWidth = 1.4;
    const textW = ctx.measureText(text).width + 24;
    ctx.fillRect(-textW / 2, -15, textW, 30);
    ctx.strokeRect(-textW / 2, -15, textW, 30);
    ctx.fillStyle = palette.ink;
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  };

  ctx.font = '600 15px "JetBrains Mono", monospace';
  drawSideCallout((a.x + d.x) / 2 - 26, (a.y + d.y) / 2, `SIDE 1 · ${heightM}m`, -Math.PI / 2);
  drawSideCallout((a.x + b.x) / 2, (a.y + b.y) / 2 - 26, `SIDE 2 · ${widthM}m`, 0);
  drawSideCallout((b.x + c.x) / 2 + 26, (b.y + c.y) / 2, `SIDE 3 · ${heightM}m`, Math.PI / 2);
  drawSideCallout((d.x + c.x) / 2, (d.y + c.y) / 2 + 26, `SIDE 4 · ${widthM}m`, 0);

  // Corner monument markers A, B, C, D
  const cornerLabels = ['A', 'B', 'C', 'D'];
  localCorners.forEach((pt, idx) => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cornerLabels[idx], pt.x, pt.y + 0.5);
  });

  ctx.restore();

  // 5. Sheet Border, Scale Bar & North Arrow (fixed to sheet paper)
  ctx.strokeStyle = 'rgba(23, 32, 42, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, w - 52, h - 52);

  // North arrow top-right
  const nx = w - 88;
  const ny = 96;
  ctx.save();
  ctx.translate(nx, ny);
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(23, 32, 42, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(9, 10);
  ctx.lineTo(0, 3);
  ctx.lineTo(-9, 10);
  ctx.closePath();
  ctx.fillStyle = palette.ink;
  ctx.fill();

  ctx.fillStyle = palette.ink;
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -37);
  ctx.restore();

  // Title block bottom-left
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillRect(44, h - 102, 340, 58);
  ctx.strokeStyle = 'rgba(23, 32, 42, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(44, h - 102, 340, 58);

  ctx.fillStyle = palette.ink;
  ctx.font = '600 15px "Outfit", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`CADASTRAL SURVEY · ${cfg.lotNumber}`, 58, h - 77);
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillStyle = '#486581';
  ctx.fillText(`BEARING ${tiltDeg > 0 ? '+' : ''}${tiltDeg.toFixed(1)}°  ·  SCALE 1:250`, 58, h - 57);

  // Compute exact world-space normalized corners after tiltDeg rotation
  const rotatedCorners = localCorners.map((pt) => {
    const rp = rotatePoint(pt, { x: cx, y: cy }, tiltDeg);
    return { x: rp.x / w, y: rp.y / h };
  }) as [Point2D, Point2D, Point2D, Point2D];

  return {
    id: cfg.id,
    name: cfg.name,
    subtitle: cfg.subtitle,
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
    corners: rotatedCorners,
    metersPerPixel: cfg.metersPerPixel,
  };
}

let cachedSamples: PlotSourceData[] | null = null;

export function getSamplePlots(): PlotSourceData[] {
  if (!cachedSamples) {
    cachedSamples = SAMPLE_CONFIGS.map((cfg) => renderSampleCadastralPlot(cfg));
  }
  return cachedSamples;
}
