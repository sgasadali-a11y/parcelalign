export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CropRegionId =
  | 'vertical-full'
  | 'outline-tight'
  | 'outline-masked'
  | `side-${number}`
  | `corner-${number}`;

export type CameraPreset = 'isometric' | 'top-down' | 'detail';

export type ActiveWorkspaceView =
  | '3d-survey'
  | '2d-editor'
  | 'downloads'
  | 'build-plan'
  | 'massing-engine'
  | 'unit-mix';

export type PdfFocusMode = 'site-plan' | 'full-sheet';

export interface DirectionalSetbacks {
  front?: number;
  rear?: number;
  left?: number;
  right?: number;
}

export interface DriveFieldCitation {
  filename: string;
  page?: number;
  bucketId: string;
  excerpt?: string;
}

export interface SitePlanRegulatoryData {
  plotNumber?: string;
  officialAreaSqMeters?: number;
  community?: string;
  authority?: string;
  masterDeveloper?: string;
  ownerOfTitle?: string;
  titleType?: string;
  landUse?: string;
  retailGfaSharePct?: number;
  buildingHeight?: string;
  maxHeightMeters?: number;
  requiresAviationApproval?: boolean;
  towerCoveragePct?: number;
  podiumCoveragePct?: number;
  parkingNote?: string;
  parkingRatioSummary?: string;
  setbackNote?: string;
  podiumSetbacks?: DirectionalSetbacks;
  towerSetbacks?: DirectionalSetbacks;
  scale?: string;
  issueDateRaw?: string;
  validityYears?: number;
  drawingNo?: string;
  affectionPlanRef?: string;
  hasAccessMarker?: boolean;
  coordinatesDeferred?: boolean;
  servicesRelocationOnOwner?: boolean;
  gfaExplicitlyStated?: boolean;
  maxFar?: number;
  maxAllowedGfaSqMeters?: number;
  driveCitations?: Partial<Record<string, DriveFieldCitation>>;
}

export interface CropDescriptor {
  id: CropRegionId;
  label: string;
  shortLabel: string;
  category: 'main' | 'side' | 'corner';
  description: string;
  rect: Rect2D;
  maskPolygon?: boolean;
}

export interface GeneratedCropAsset {
  id: CropRegionId;
  label: string;
  shortLabel: string;
  category: 'main' | 'side' | 'corner';
  description: string;
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
}

export interface PlotSourceData {
  id: string;
  name: string;
  subtitle: string;
  dataUrl: string;
  width: number;
  height: number;
  /**
   * Ordered clockwise normalized polygon vertices [0..1] starting from Top-Left (Corner A -> B -> C -> ...).
   * Side 1 is A -> LastVertex (left vertical edge), Side 2 is A -> B (top edge),
   * Side 3 is B -> C (right edge), Side 4 is C -> D (bottom edge), Side 5+ are chamfer/additional edges.
   */
  corners: Point2D[];
  metersPerPixel: number;
  sourceType?: 'pdf' | 'sample' | 'image';
  pdfFocusMode?: PdfFocusMode;
  pdfPageCount?: number;
  pdfPageNumber?: number;
  officialAreaSqMeters?: number;
  plotNumber?: string;
  regulatoryData?: SitePlanRegulatoryData;
}

export interface PlotMetrics {
  sideLengthsPx: number[];
  sideLengthsMeters: number[];
  perimeterMeters: number;
  areaSqMeters: number;
  recommendedRotationDeg: number;
  residualTiltDeg: number;
  isVerticallyAligned: boolean;
}
