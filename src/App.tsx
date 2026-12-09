/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveWorkspaceView,
  CameraPreset,
  CropRegionId,
  GeneratedCropAsset,
  PdfFocusMode,
  PlotSourceData,
  Point2D,
} from './types/plot';
import { computePlotMetrics, computeVerticalRotationDeg } from './utils/plotGeometry';
import {
  computePreliminaryEnvelope,
  createDefaultMassingAssumptions,
  type MassingAssumptions,
} from './utils/buildReadiness';
import {
  createDefaultUnitMixConfig,
  type UnitMixConfig,
} from './utils/unitMixOptimizer';
import { getSamplePlots } from './utils/samplePlots';
import {
  buildCropsZipBytes,
  downloadAllCropsAsZip,
  generateAllPlotCrops,
  loadImageElement,
  triggerDataUrlDownload,
} from './utils/plotExporter';
import { detectPolygonFromImageElement } from './utils/plotDetector';
import {
  extractPdfPagesText,
  loadPlotFromPdfUrl,
  renderPdfBytesToPlot,
  type LoadedPdfPlotBundle,
} from './utils/pdfLoader';
import {
  listGoogleDriveFolderFiles,
  listLocalServerDriveFiles,
  normalizeBrowserDirectoryFiles,
  parseDriveFolderId,
  readDataRoomFileBytes,
  requestGoogleDriveAccessToken,
  saveExportToLocalServerDrive,
  uploadExportToGoogleDrive,
  type DataRoomConnectionMode,
  type DataRoomExportArtifact,
  type DataRoomFileDescriptor,
  type GoogleDriveTokenState,
} from './utils/googleDriveClient';
import {
  parseDataRoomDocuments,
  type DataRoomAuditResult,
  type DataRoomDocumentInput,
} from './utils/dataRoomParser';
import { PlotSurveyViewport } from './scene/PlotSurveyViewport';
import { TopBar } from './components/TopBar';
import { BottomControlDock } from './components/BottomControlDock';
import { OutlineEditorOverlay } from './components/OutlineEditorOverlay';
import { DownloadsOverlay } from './components/DownloadsOverlay';
import { BuildReadinessOverlay } from './components/BuildReadinessOverlay';
import { CompliantMassingOverlay } from './components/CompliantMassingOverlay';
import { UnitMixOverlay } from './components/UnitMixOverlay';
import { DriveDataRoomDrawer } from './components/DriveDataRoomDrawer';

const ATTACHED_SAMPLE_PDF_URL =
  '/assets/aistudio/JVC10AHRG001A_06.09.2022_4faed999.pdf';
const ATTACHED_SAMPLE_PDF_ID = 'attached-jvc10ahrg001a-pdf';

export default function App() {
  const samplePlots = useMemo(() => getSamplePlots(), []);
  const fallbackPlot = samplePlots[0];
  const fallbackAlignedAngle = useMemo(
    () =>
      computeVerticalRotationDeg(
        fallbackPlot.corners,
        fallbackPlot.width,
        fallbackPlot.height,
        0
      ),
    [fallbackPlot]
  );

  const [plot, setPlot] = useState<PlotSourceData>(fallbackPlot);
  const [rotationDeg, setRotationDeg] = useState<number>(fallbackAlignedAngle);
  const [primarySideIndex, setPrimarySideIndex] = useState<number>(0);
  const [paddingPx, setPaddingPx] = useState<number>(36);
  const [includeOutlineGuide, setIncludeOutlineGuide] = useState<boolean>(true);
  const [activeCropId, setActiveCropId] = useState<CropRegionId>('outline-tight');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('isometric');
  const [cameraTrigger, setCameraTrigger] = useState<number>(0);
  const [activeView, setActiveView] = useState<ActiveWorkspaceView>('3d-survey');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [massingAssumptions, setMassingAssumptions] = useState<MassingAssumptions>(() =>
    createDefaultMassingAssumptions(fallbackPlot)
  );
  const [unitMixConfig, setUnitMixConfig] = useState<UnitMixConfig>(() =>
    createDefaultUnitMixConfig()
  );
  const [show3DBuilding, setShow3DBuilding] = useState<boolean>(() =>
    Boolean(fallbackPlot.regulatoryData)
  );
  const [showSetbacksEasement, setShowSetbacksEasement] = useState<boolean>(false);
  const [massingDrawerOpen, setMassingDrawerOpen] = useState<boolean>(() =>
    Boolean(fallbackPlot.regulatoryData)
  );

  // Store loaded PDF bundles (including the attached JVC10AHRG001A PDF + any user-uploaded PDF)
  const [attachedPdfBundle, setAttachedPdfBundle] = useState<LoadedPdfPlotBundle | null>(
    null
  );
  const [activePdfBundle, setActivePdfBundle] = useState<LoadedPdfPlotBundle | null>(null);
  const [isBusyPdf, setIsBusyPdf] = useState<boolean>(true);

  const [cropAssets, setCropAssets] = useState<GeneratedCropAsset[]>([]);
  const [isGenerating, setIsGenerating] = useState<boolean>(true);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Google Drive Data Room state (Mode A: GIS OAuth2, Mode B: Local Synced Folder)
  const [dataRoomOpen, setDataRoomOpen] = useState<boolean>(false);
  const [driveMode, setDriveMode] = useState<DataRoomConnectionMode | null>(null);
  const [driveToken, setDriveToken] = useState<GoogleDriveTokenState | null>(null);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);
  const [localServerPath, setLocalServerPath] = useState<string>('');
  const [driveConnectedLabel, setDriveConnectedLabel] = useState<string | null>(null);
  const [dataRoomFiles, setDataRoomFiles] = useState<DataRoomFileDescriptor[]>([]);
  const [dataRoomAudit, setDataRoomAudit] = useState<DataRoomAuditResult | null>(null);
  const [isScanningDrive, setIsScanningDrive] = useState<boolean>(false);
  const [isApplyingDrive, setIsApplyingDrive] = useState<boolean>(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveLastAppliedAt, setDriveLastAppliedAt] = useState<string | null>(null);
  const [driveToast, setDriveToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const snapshotCaptureRef = useRef<(() => string | null) | null>(null);

  const handleRegisterSnapshotCapture = useCallback(
    (captureFn: (() => string | null) | null) => {
      snapshotCaptureRef.current = captureFn;
    },
    []
  );

  const handleCapture3DSnapshot = useCallback(() => {
    return snapshotCaptureRef.current ? snapshotCaptureRef.current() : null;
  }, []);

  // Auto-load the user's attached Trakhees Site Plan PDF right on mount
  useEffect(() => {
    let cancelled = false;
    setIsBusyPdf(true);

    loadPlotFromPdfUrl(ATTACHED_SAMPLE_PDF_URL, {
      id: ATTACHED_SAMPLE_PDF_ID,
      fallbackName: 'JVC10AHRG001A (Site Plan PDF)',
      pageNumber: 1,
      focusMode: 'site-plan',
    })
      .then((bundle) => {
        if (cancelled) return;
        setAttachedPdfBundle(bundle);
        setActivePdfBundle(bundle);
        setPlot(bundle.plot);
        setPrimarySideIndex(0);
        const aligned = computeVerticalRotationDeg(
          bundle.plot.corners,
          bundle.plot.width,
          bundle.plot.height,
          0
        );
        setRotationDeg(aligned);
        setActiveCropId('outline-tight');
        setIsBusyPdf(false);
      })
      .catch(() => {
        if (!cancelled) {
          setIsBusyPdf(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = useMemo(
    () =>
      computePlotMetrics(
        plot.corners,
        plot.width,
        plot.height,
        rotationDeg,
        plot.metersPerPixel,
        primarySideIndex
      ),
    [plot, rotationDeg, primarySideIndex]
  );

  // Reset massing assumptions and default 3D building visibility whenever a distinct plot loads
  const prevPlotIdRef = useRef<string>(plot.id);
  useEffect(() => {
    if (prevPlotIdRef.current !== plot.id) {
      prevPlotIdRef.current = plot.id;
      const hasReg = Boolean(plot.regulatoryData);
      setMassingAssumptions(createDefaultMassingAssumptions(plot));
      setShow3DBuilding(hasReg);
      setMassingDrawerOpen(hasReg);
    }
  }, [plot]);

  const envelope = useMemo(
    () =>
      computePreliminaryEnvelope(plot, metrics, massingAssumptions, unitMixConfig),
    [plot, metrics, massingAssumptions, unitMixConfig]
  );

  // Re-render real downloadable PNG crop assets whenever plot, rotation, or crop settings change
  useEffect(() => {
    let cancelled = false;
    setIsGenerating(true);

    const timer = window.setTimeout(async () => {
      try {
        const generated = await generateAllPlotCrops(plot, {
          rotationDeg,
          paddingPx,
          includeOutlineGuide,
        });
        if (!cancelled) {
          setCropAssets(generated);
          setIsGenerating(false);
        }
      } catch {
        if (!cancelled) {
          setIsGenerating(false);
        }
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [plot, rotationDeg, paddingPx, includeOutlineGuide]);

  // Keyboard shortcut H to toggle bottom control dock in 3D view
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== '3d-survey') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView]);

  const availableSheets = useMemo(() => {
    const sheets: Array<{ id: string; label: string }> = [];
    if (attachedPdfBundle) {
      sheets.push({
        id: attachedPdfBundle.plot.id,
        label: attachedPdfBundle.plot.name,
      });
    }
    if (
      activePdfBundle &&
      activePdfBundle.plot.id !== attachedPdfBundle?.plot.id
    ) {
      sheets.push({
        id: activePdfBundle.plot.id,
        label: activePdfBundle.plot.name,
      });
    }
    for (const s of samplePlots) {
      sheets.push({ id: s.id, label: s.name });
    }
    return sheets;
  }, [attachedPdfBundle, activePdfBundle, samplePlots]);

  const handleSelectSheet = useCallback(
    (sheetId: string) => {
      setUploadError(null);
      if (attachedPdfBundle && sheetId === attachedPdfBundle.plot.id) {
        setActivePdfBundle(attachedPdfBundle);
        setPlot(attachedPdfBundle.plot);
        setPrimarySideIndex(0);
        setRotationDeg(
          computeVerticalRotationDeg(
            attachedPdfBundle.plot.corners,
            attachedPdfBundle.plot.width,
            attachedPdfBundle.plot.height,
            0
          )
        );
        setActiveCropId('outline-tight');
        return;
      }
      if (activePdfBundle && sheetId === activePdfBundle.plot.id) {
        setPlot(activePdfBundle.plot);
        setPrimarySideIndex(0);
        setRotationDeg(
          computeVerticalRotationDeg(
            activePdfBundle.plot.corners,
            activePdfBundle.plot.width,
            activePdfBundle.plot.height,
            0
          )
        );
        setActiveCropId('outline-tight');
        return;
      }
      const found = samplePlots.find((s) => s.id === sheetId);
      if (!found) return;
      setPlot(found);
      setPrimarySideIndex(0);
      setRotationDeg(
        computeVerticalRotationDeg(found.corners, found.width, found.height, 0)
      );
      setActiveCropId('outline-tight');
    },
    [attachedPdfBundle, activePdfBundle, samplePlots]
  );

  const handleAlignVertical = useCallback(() => {
    const aligned = computeVerticalRotationDeg(
      plot.corners,
      plot.width,
      plot.height,
      primarySideIndex
    );
    setRotationDeg(aligned);
  }, [plot, primarySideIndex]);

  const handleResetOriginal = useCallback(() => {
    setRotationDeg(0);
  }, []);

  const handlePrimarySideChange = useCallback(
    (sideIndex: number) => {
      setPrimarySideIndex(sideIndex);
      const aligned = computeVerticalRotationDeg(
        plot.corners,
        plot.width,
        plot.height,
        sideIndex
      );
      setRotationDeg(aligned);
    },
    [plot]
  );

  const handleCornersChange = useCallback((nextCorners: Point2D[]) => {
    setPlot((prev) => ({ ...prev, corners: nextCorners }));
    setPrimarySideIndex((prev) => Math.min(prev, Math.max(0, nextCorners.length - 1)));
  }, []);

  const handleAutoDetectOutline = useCallback(async () => {
    try {
      const img = await loadImageElement(plot.dataUrl);
      const detected = detectPolygonFromImageElement(img);
      if (!detected || detected.cornersNorm.length < 3) {
        setUploadError(
          'Could not auto-detect a highlighted parcel fill. Drag corners A–D manually.'
        );
        return;
      }
      setUploadError(null);
      setPlot((prev) => ({ ...prev, corners: detected.cornersNorm }));
      setPrimarySideIndex(0);
      setRotationDeg(
        computeVerticalRotationDeg(detected.cornersNorm, plot.width, plot.height, 0)
      );
    } catch {
      setUploadError('Auto-detection failed on this image.');
    }
  }, [plot]);

  const handleChangePdfFocusMode = useCallback(
    async (mode: PdfFocusMode) => {
      if (!activePdfBundle || plot.id !== activePdfBundle.plot.id) return;
      setIsBusyPdf(true);
      try {
        const nextBundle = await renderPdfBytesToPlot(activePdfBundle.rawBytes, {
          id: activePdfBundle.plot.id,
          fallbackName: activePdfBundle.plot.name,
          pageNumber: activePdfBundle.pageNumber,
          focusMode: mode,
        });
        setActivePdfBundle(nextBundle);
        if (nextBundle.plot.id === ATTACHED_SAMPLE_PDF_ID) {
          setAttachedPdfBundle(nextBundle);
        }
        setPlot(nextBundle.plot);
        setPrimarySideIndex(0);
        setRotationDeg(
          computeVerticalRotationDeg(
            nextBundle.plot.corners,
            nextBundle.plot.width,
            nextBundle.plot.height,
            0
          )
        );
      } catch {
        setUploadError('Could not re-render PDF framing mode.');
      } finally {
        setIsBusyPdf(false);
      }
    },
    [activePdfBundle, plot.id]
  );

  const handleChangePdfPage = useCallback(
    async (pageNumber: number) => {
      if (!activePdfBundle || plot.id !== activePdfBundle.plot.id) return;
      setIsBusyPdf(true);
      try {
        const nextBundle = await renderPdfBytesToPlot(activePdfBundle.rawBytes, {
          id: activePdfBundle.plot.id,
          fallbackName: activePdfBundle.plot.name,
          pageNumber,
          focusMode: activePdfBundle.focusMode,
        });
        setActivePdfBundle(nextBundle);
        setPlot(nextBundle.plot);
        setPrimarySideIndex(0);
        setRotationDeg(
          computeVerticalRotationDeg(
            nextBundle.plot.corners,
            nextBundle.plot.width,
            nextBundle.plot.height,
            0
          )
        );
      } catch {
        setUploadError('Could not load that PDF page.');
      } finally {
        setIsBusyPdf(false);
      }
    },
    [activePdfBundle, plot.id]
  );

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraTrigger((t) => t + 1);
  }, []);

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const isImage = file.type.startsWith('image/');

      if (!isPdf && !isImage) {
        setUploadError('Please choose a PDF site plan or a PNG, JPG, or WebP plot image.');
        return;
      }

      if (isPdf) {
        setIsBusyPdf(true);
        setUploadError(null);
        try {
          const buffer = await file.arrayBuffer();
          const bundle = await renderPdfBytesToPlot(new Uint8Array(buffer), {
            id: `custom-pdf-${Date.now()}`,
            fallbackName: file.name.replace(/\.pdf$/i, '') || 'Uploaded Site Plan PDF',
            pageNumber: 1,
            focusMode: 'site-plan',
          });
          setActivePdfBundle(bundle);
          setPlot(bundle.plot);
          setPrimarySideIndex(0);
          setRotationDeg(
            computeVerticalRotationDeg(
              bundle.plot.corners,
              bundle.plot.width,
              bundle.plot.height,
              0
            )
          );
          setActiveCropId('outline-tight');
          setActiveView('2d-editor');
        } catch {
          setUploadError('Could not read that PDF file. Make sure it is a valid, unlocked PDF.');
        } finally {
          setIsBusyPdf(false);
        }
        return;
      }

      try {
        setUploadError(null);
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not read file.'));
          reader.readAsDataURL(file);
        });

        const img = await loadImageElement(dataUrl);
        const detected = detectPolygonFromImageElement(img);
        const corners: Point2D[] = detected?.cornersNorm ?? [
          { x: 0.25, y: 0.2 },
          { x: 0.75, y: 0.2 },
          { x: 0.75, y: 0.8 },
          { x: 0.25, y: 0.8 },
        ];
        const uploadedPlot: PlotSourceData = {
          id: `custom-${Date.now()}`,
          name: file.name.replace(/\.[^.]+$/, '') || 'Uploaded Plot',
          subtitle: `Custom Upload · ${img.naturalWidth} × ${img.naturalHeight} px`,
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
          corners,
          metersPerPixel: 0.05,
          sourceType: 'image',
        };
        setPlot(uploadedPlot);
        setPrimarySideIndex(0);
        setRotationDeg(
          detected
            ? computeVerticalRotationDeg(corners, img.naturalWidth, img.naturalHeight, 0)
            : 0
        );
        setActiveView('2d-editor');
      } catch {
        setUploadError('Could not load that image file. Try a standard PNG, JPG, or PDF.');
      }
    },
    []
  );

  const handleDownloadSingle = useCallback((asset: GeneratedCropAsset) => {
    triggerDataUrlDownload(asset.dataUrl, asset.filename);
  }, []);

  const handleDownloadAllZip = useCallback(() => {
    if (cropAssets.length === 0) return;
    const slug = plot.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    downloadAllCropsAsZip(cropAssets, `${slug}-vertical-crops.zip`);
  }, [cropAssets, plot.name]);

  const handleToggleShow3DBuilding = useCallback(() => {
    setShow3DBuilding((prev) => {
      const next = !prev;
      if (next) {
        setMassingDrawerOpen(true);
      }
      return next;
    });
  }, []);

  const handleToggleMassingDrawer = useCallback(() => {
    if (!show3DBuilding) {
      setShow3DBuilding(true);
      setMassingDrawerOpen(true);
      return;
    }
    setMassingDrawerOpen((prev) => !prev);
  }, [show3DBuilding]);

  const handleStepPodiumLevels = useCallback(
    (delta: number) => {
      const currentP = envelope.resolvedPodiumLevels;
      const currentB = envelope.resolvedBasementLevels;
      const nextP = Math.max(0, Math.min(6, currentP + delta));
      setUnitMixConfig((prev) =>
        prev.autoBalanceParkingStack
          ? { ...prev, autoBalanceParkingStack: false }
          : prev
      );
      setMassingAssumptions((prev) => ({
        ...prev,
        podiumLevels: nextP,
        basementLevels: currentB,
      }));
    },
    [envelope.resolvedPodiumLevels, envelope.resolvedBasementLevels]
  );

  const handleStepBasementLevels = useCallback(
    (delta: number) => {
      const currentP = envelope.resolvedPodiumLevels;
      const currentB = envelope.resolvedBasementLevels;
      const nextB = Math.max(0, Math.min(4, currentB + delta));
      setUnitMixConfig((prev) =>
        prev.autoBalanceParkingStack
          ? { ...prev, autoBalanceParkingStack: false }
          : prev
      );
      setMassingAssumptions((prev) => ({
        ...prev,
        podiumLevels: currentP,
        basementLevels: nextB,
      }));
    },
    [envelope.resolvedPodiumLevels, envelope.resolvedBasementLevels]
  );

  const handleAutoBalanceParking = useCallback(() => {
    const nextConfig: UnitMixConfig = {
      ...unitMixConfig,
      autoBalanceParkingStack: true,
    };
    const solvedEnvelope = computePreliminaryEnvelope(
      plot,
      metrics,
      massingAssumptions,
      nextConfig
    );
    setUnitMixConfig(nextConfig);
    setMassingAssumptions((prev) => ({
      ...prev,
      podiumLevels: solvedEnvelope.resolvedPodiumLevels,
      basementLevels: solvedEnvelope.resolvedBasementLevels,
    }));
  }, [plot, metrics, massingAssumptions, unitMixConfig]);

  const showDriveToast = useCallback((message: string) => {
    setDriveToast(message);
    window.setTimeout(() => {
      setDriveToast((curr) => (curr === message ? null : curr));
    }, 4500);
  }, []);

  const ingestAndAuditDataRoom = useCallback(
    async (
      files: DataRoomFileDescriptor[],
      context: { accessToken?: string | null; localServerPath?: string }
    ): Promise<DataRoomAuditResult> => {
      const docs: DataRoomDocumentInput[] = [];
      const decoder = new TextDecoder('utf-8', { fatal: false });

      for (const file of files) {
        const lower = file.name.toLowerCase();
        const isPdf =
          file.mimeType === 'application/pdf' ||
          file.mimeType === 'application/vnd.google-apps.document' ||
          lower.endsWith('.pdf');
        const isTextLike =
          file.mimeType.startsWith('text/') ||
          file.mimeType === 'application/json' ||
          file.mimeType === 'application/vnd.google-apps.spreadsheet' ||
          lower.endsWith('.csv') ||
          lower.endsWith('.txt') ||
          lower.endsWith('.md') ||
          lower.endsWith('.json');

        let pages: Array<{ pageNumber: number; text: string }> = [];
        if (isPdf || isTextLike) {
          try {
            const { bytes, effectiveMimeType } = await readDataRoomFileBytes(file, context);
            if (effectiveMimeType === 'application/pdf' || isPdf) {
              pages = await extractPdfPagesText(bytes, 30);
            } else {
              pages = [{ pageNumber: 1, text: decoder.decode(bytes) }];
            }
          } catch {
            // Keep file in checklist even if text extraction fails on a scanned/locked file
            pages = [];
          }
        }

        docs.push({
          id: file.id,
          name: file.name,
          relativePath: file.relativePath,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          pages,
        });
      }

      const audit = parseDataRoomDocuments(docs, plot);
      setDataRoomAudit(audit);
      return audit;
    },
    [plot]
  );

  const handleConnectGoogleDrive = useCallback(
    async (clientId: string, folderInput: string) => {
      const folderId = parseDriveFolderId(folderInput);
      if (!folderId) {
        setDriveError('Please enter a valid Google Drive folder URL or ID.');
        return;
      }
      setIsScanningDrive(true);
      setDriveError(null);
      try {
        const token = await requestGoogleDriveAccessToken(clientId);
        const files = await listGoogleDriveFolderFiles(token.accessToken, folderId);
        setDriveMode('google-drive-oauth');
        setDriveToken(token);
        setDriveFolderId(folderId);
        setDriveConnectedLabel(`Drive Folder (${folderId.slice(0, 12)}…)`);
        setDataRoomFiles(files);
        setDriveLastAppliedAt(null);
        await ingestAndAuditDataRoom(files, { accessToken: token.accessToken });
      } catch (err) {
        setDriveError(
          err instanceof Error ? err.message : 'Could not connect to Google Drive.'
        );
      } finally {
        setIsScanningDrive(false);
      }
    },
    [ingestAndAuditDataRoom]
  );

  const handleSelectLocalBrowserFiles = useCallback(
    async (fileList: FileList) => {
      setIsScanningDrive(true);
      setDriveError(null);
      try {
        const files = normalizeBrowserDirectoryFiles(fileList);
        if (files.length === 0) {
          setDriveError(
            'No supported PDF, image, CSV, XLSX, or text documents were found in that folder.'
          );
          return;
        }
        const rootName = files[0].relativePath.split('/')[0] || 'Local Synced Folder';
        setDriveMode('local-folder-browser');
        setDriveConnectedLabel(`Local Folder · ${rootName}`);
        setDataRoomFiles(files);
        setDriveLastAppliedAt(null);
        await ingestAndAuditDataRoom(files, {});
      } catch (err) {
        setDriveError(
          err instanceof Error ? err.message : 'Could not read local synced folder.'
        );
      } finally {
        setIsScanningDrive(false);
      }
    },
    [ingestAndAuditDataRoom]
  );

  const handleConnectLocalServerFolder = useCallback(
    async (folderPath: string) => {
      setIsScanningDrive(true);
      setDriveError(null);
      try {
        const { rootPath, files } = await listLocalServerDriveFiles(folderPath);
        setDriveMode('local-folder-server');
        setLocalServerPath(rootPath);
        setDriveConnectedLabel(`Local Server · ${rootPath}`);
        setDataRoomFiles(files);
        setDriveLastAppliedAt(null);
        await ingestAndAuditDataRoom(files, { localServerPath: rootPath });
      } catch (err) {
        setDriveError(
          err instanceof Error ? err.message : 'Could not connect to local sync server.'
        );
      } finally {
        setIsScanningDrive(false);
      }
    },
    [ingestAndAuditDataRoom]
  );

  const handleDisconnectDrive = useCallback(() => {
    setDriveMode(null);
    setDriveToken(null);
    setDriveFolderId(null);
    setLocalServerPath('');
    setDriveConnectedLabel(null);
    setDataRoomFiles([]);
    setDataRoomAudit(null);
    setDriveError(null);
    setDriveLastAppliedAt(null);
  }, []);

  const handleParseAndApplyAll = useCallback(async () => {
    if (dataRoomFiles.length === 0) return;
    setIsApplyingDrive(true);
    setDriveError(null);
    try {
      const ctx = {
        accessToken: driveToken?.accessToken ?? null,
        localServerPath,
      };
      const audit =
        dataRoomAudit ?? (await ingestAndAuditDataRoom(dataRoomFiles, ctx));

      // Auto-load primary Site Plan / Affection Plan PDF if present in the Data Room
      let nextPlot: PlotSourceData = plot;
      if (audit.primarySitePlanFileId) {
        const sitePlanFile = dataRoomFiles.find(
          (f) => f.id === audit.primarySitePlanFileId
        );
        if (sitePlanFile) {
          try {
            const { bytes } = await readDataRoomFileBytes(sitePlanFile, ctx);
            const bundle = await renderPdfBytesToPlot(bytes, {
              id: `drive-pdf-${sitePlanFile.id}`,
              fallbackName: sitePlanFile.name.replace(/\.pdf$/i, ''),
              pageNumber: 1,
              focusMode: 'site-plan',
            });
            setActivePdfBundle(bundle);
            nextPlot = bundle.plot;
            setPrimarySideIndex(0);
            setRotationDeg(
              computeVerticalRotationDeg(
                bundle.plot.corners,
                bundle.plot.width,
                bundle.plot.height,
                0
              )
            );
          } catch {
            // If Site Plan PDF could not be rasterized, still apply all merged regulatory fields
          }
        }
      }

      // Merge [FROM DRIVE] regulatory parameters into active plot without recreating WebGLRenderer
      const mergedPlot: PlotSourceData = {
        ...nextPlot,
        regulatoryData: {
          ...(nextPlot.regulatoryData ?? {}),
          ...audit.mergedRegulatoryData,
          driveCitations: {
            ...(nextPlot.regulatoryData?.driveCitations ?? {}),
            ...(audit.mergedRegulatoryData.driveCitations ?? {}),
          },
        },
      };
      // Prevent prevPlotIdRef effect from wiping our newly applied massing assumptions
      prevPlotIdRef.current = mergedPlot.id;
      setPlot(mergedPlot);
      setMassingAssumptions((prev) => ({
        ...prev,
        ...audit.suggestedMassingPatch,
      }));
      setShow3DBuilding(true);
      setDriveLastAppliedAt(new Date().toISOString());
      showDriveToast(
        `Applied ${audit.upgrades.length} [FROM DRIVE] parameters & resolved ${Object.keys(audit.resolvedBlockers).length} blockers.`
      );
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Failed to parse and apply Drive Data Room files.'
      );
    } finally {
      setIsApplyingDrive(false);
    }
  }, [
    dataRoomFiles,
    dataRoomAudit,
    driveToken,
    localServerPath,
    ingestAndAuditDataRoom,
    plot,
    showDriveToast,
  ]);

  const handleSaveExportsToDrive = useCallback(
    async (artifacts: DataRoomExportArtifact[]) => {
      if (!driveMode) {
        setDataRoomOpen(true);
        showDriveToast('Connect Google Drive or a Local Synced Folder to save exports.');
        return;
      }

      if (driveMode === 'google-drive-oauth') {
        if (!driveToken?.accessToken || !driveFolderId) {
          setDataRoomOpen(true);
          setDriveError('Google Drive session expired. Please reconnect.');
          return;
        }
        for (const art of artifacts) {
          await uploadExportToGoogleDrive(driveToken.accessToken, driveFolderId, art);
        }
        showDriveToast(
          `Saved ${artifacts.length} ${artifacts.length === 1 ? 'file' : 'files'} to Google Drive / ParcelAlign Exports.`
        );
        return;
      }

      if (driveMode === 'local-folder-server' && localServerPath) {
        for (const art of artifacts) {
          await saveExportToLocalServerDrive(localServerPath, art);
        }
        showDriveToast(
          `Saved ${artifacts.length} ${artifacts.length === 1 ? 'file' : 'files'} to ${localServerPath}/ParcelAlign Exports.`
        );
        return;
      }

      // Browser webkitdirectory mode cannot write directly back to disk — trigger clean downloads
      for (const art of artifacts) {
        const blobPart: BlobPart =
          typeof art.content === 'string'
            ? art.content
            : (art.content.buffer.slice(
                art.content.byteOffset,
                art.content.byteOffset + art.content.byteLength
              ) as ArrayBuffer);
        const blob = new Blob([blobPart], { type: art.mimeType });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = art.filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      showDriveToast(
        `Downloaded ${artifacts.length} export ${artifacts.length === 1 ? 'file' : 'files'} — place in your synced ParcelAlign Exports folder (or connect Drive OAuth / local server for direct write).`
      );
    },
    [driveMode, driveToken, driveFolderId, localServerPath, showDriveToast]
  );

  const handleSaveCropsZipToDrive = useCallback(async () => {
    if (cropAssets.length === 0) return;
    const slug = plot.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const zipBytes = buildCropsZipBytes(cropAssets);
    await handleSaveExportsToDrive([
      {
        filename: `${slug}-vertical-crops.zip`,
        mimeType: 'application/zip',
        content: zipBytes,
      },
    ]);
  }, [cropAssets, plot.name, handleSaveExportsToDrive]);

  const tightOutlineAsset = useMemo(
    () => cropAssets.find((a) => a.id === 'outline-tight'),
    [cropAssets]
  );
  const verticalFullAsset = useMemo(
    () => cropAssets.find((a) => a.id === 'vertical-full'),
    [cropAssets]
  );

  const isViewingActivePdf = Boolean(
    activePdfBundle && plot.id === activePdfBundle.plot.id
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#cfd8e0]">
      {/* Hidden native file picker supporting PDF site plans and raster images */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
        onChange={handleFileSelected}
        className="hidden"
        aria-label="Upload custom land plot PDF or image"
      />

      {/* Persistent 3-Zone Top Bar */}
      <TopBar
        activeView={activeView}
        cropCount={cropAssets.length || plot.corners.length * 2 + 3}
        driveConnected={Boolean(driveMode)}
        driveFoundCount={dataRoomAudit?.foundSlotsCount ?? 0}
        driveConflictCount={dataRoomAudit?.conflicts.length ?? 0}
        onSelectView={setActiveView}
        onOpenDownloads={() => setActiveView('downloads')}
        onOpenDataRoom={() => setDataRoomOpen(true)}
      />

      {/* Google Drive Data Room Slide-Over Drawer */}
      <DriveDataRoomDrawer
        open={dataRoomOpen}
        onClose={() => setDataRoomOpen(false)}
        connectionMode={driveMode}
        connectedLabel={driveConnectedLabel}
        files={dataRoomFiles}
        auditResult={dataRoomAudit}
        isScanning={isScanningDrive}
        isApplying={isApplyingDrive}
        errorMessage={driveError}
        lastAppliedAtIso={driveLastAppliedAt}
        onConnectGoogleDrive={handleConnectGoogleDrive}
        onSelectLocalBrowserFiles={handleSelectLocalBrowserFiles}
        onConnectLocalServerFolder={handleConnectLocalServerFolder}
        onParseAndApplyAll={handleParseAndApplyAll}
        onDisconnect={handleDisconnectDrive}
      />

      {/* Drive Data Room status toast */}
      {driveToast && (
        <div
          role="status"
          className="fixed top-16 right-4 z-40 max-w-md px-4 py-2.5 bg-[#17202a] text-white text-xs font-medium rounded-lg shadow-lg border border-white/10 flex items-center gap-3"
        >
          <span>{driveToast}</span>
          <button
            type="button"
            onClick={() => setDriveToast(null)}
            className="underline text-sky-300 cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upload error toast if invalid file picked */}
      {uploadError && (
        <div
          role="alert"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 bg-red-900 text-white text-xs font-medium rounded-lg shadow-md flex items-center gap-3"
        >
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Subtle top-center loading indicator while PDF.js renders page */}
      {isBusyPdf && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 bg-[rgba(248,250,252,0.96)] border border-slate-900/12 text-xs font-medium text-slate-700 rounded-lg shadow-xs"
        >
          Rendering PDF site plan &amp; detecting parcel outline…
        </div>
      )}

      {/* Full-bleed persistent 3D WebGL Survey Viewport */}
      <div className="fixed inset-0 pt-14">
        <PlotSurveyViewport
          plot={plot}
          rotationDeg={rotationDeg}
          activeCropId={activeCropId}
          cameraPreset={cameraPreset}
          cameraTrigger={cameraTrigger}
          isVerticallyAligned={metrics.isVerticallyAligned}
          massingAssumptions={massingAssumptions}
          envelope={envelope}
          show3DBuilding={show3DBuilding}
          showSetbacksEasement={showSetbacksEasement}
          autoBalanceParkingStack={unitMixConfig.autoBalanceParkingStack}
          onAutoBalanceParking={handleAutoBalanceParking}
          onRegisterSnapshotCapture={handleRegisterSnapshotCapture}
        />
      </div>

      {/* Collapsible Bottom Control Dock (visible only on 3D Survey screen) */}
      {activeView === '3d-survey' && (
        <BottomControlDock
          collapsed={dockCollapsed}
          onToggleCollapsed={() => setDockCollapsed((prev) => !prev)}
          plotName={plot.name}
          sideCount={plot.corners.length}
          rotationDeg={rotationDeg}
          metrics={metrics}
          activeCropId={activeCropId}
          cameraPreset={cameraPreset}
          show3DBuilding={show3DBuilding}
          showSetbacksEasement={showSetbacksEasement}
          massingDrawerOpen={massingDrawerOpen}
          floorFormula={envelope.floorFormula}
          massingAssumptions={massingAssumptions}
          maxPodiumCoveragePct={plot.regulatoryData?.podiumCoveragePct ?? 100}
          maxTowerCoveragePct={plot.regulatoryData?.towerCoveragePct ?? 50}
          hasRegulatoryPdfData={Boolean(plot.regulatoryData)}
          resolvedPodiumLevels={envelope.resolvedPodiumLevels}
          resolvedBasementLevels={envelope.resolvedBasementLevels}
          autoBalanceParkingStack={unitMixConfig.autoBalanceParkingStack}
          onToggleShow3DBuilding={handleToggleShow3DBuilding}
          onToggleSetbacksEasement={() => setShowSetbacksEasement((prev) => !prev)}
          onToggleMassingDrawer={handleToggleMassingDrawer}
          onChangeMassingAssumptions={setMassingAssumptions}
          onStepPodiumLevels={handleStepPodiumLevels}
          onStepBasementLevels={handleStepBasementLevels}
          onRotationChange={setRotationDeg}
          onAlignVertical={handleAlignVertical}
          onResetOriginal={handleResetOriginal}
          onSelectCrop={setActiveCropId}
          onSelectCamera={handleSelectCamera}
          onTriggerUpload={handleTriggerUpload}
          onOpenEditor={() => setActiveView('2d-editor')}
        />
      )}

      {/* 2D Interactive Plot Outline & Corner Alignment Editor */}
      {activeView === '2d-editor' && (
        <OutlineEditorOverlay
          plot={plot}
          availableSheets={availableSheets}
          rotationDeg={rotationDeg}
          primarySideIndex={primarySideIndex}
          paddingPx={paddingPx}
          includeOutlineGuide={includeOutlineGuide}
          metrics={metrics}
          tightOutlineAsset={tightOutlineAsset}
          verticalFullAsset={verticalFullAsset}
          canTogglePdfMode={isViewingActivePdf}
          pdfFocusMode={activePdfBundle?.focusMode ?? 'site-plan'}
          pdfPageCount={activePdfBundle?.pageCount ?? 1}
          pdfPageNumber={activePdfBundle?.pageNumber ?? 1}
          isBusyPdf={isBusyPdf}
          onSelectSheet={handleSelectSheet}
          onTriggerUpload={handleTriggerUpload}
          onCornersChange={handleCornersChange}
          onAutoDetectOutline={handleAutoDetectOutline}
          onPrimarySideChange={handlePrimarySideChange}
          onPaddingChange={setPaddingPx}
          onToggleOutlineGuide={() => setIncludeOutlineGuide((prev) => !prev)}
          onChangePdfFocusMode={handleChangePdfFocusMode}
          onChangePdfPage={handleChangePdfPage}
          onAlignVertical={handleAlignVertical}
          onReturnTo3D={() => setActiveView('3d-survey')}
          onOpenDownloads={() => setActiveView('downloads')}
        />
      )}

      {/* Downloadable Vertically Rotated Plot & All Outline Crops Gallery */}
      {activeView === 'downloads' && (
        <DownloadsOverlay
          plotName={plot.name}
          rotationDeg={rotationDeg}
          metrics={metrics}
          assets={cropAssets}
          isGenerating={isGenerating}
          canSaveToDrive={Boolean(driveMode)}
          onDownloadSingle={handleDownloadSingle}
          onDownloadAllZip={handleDownloadAllZip}
          onSaveZipToDrive={handleSaveCropsZipToDrive}
          onAlignVertical={handleAlignVertical}
          onReturnTo3D={() => setActiveView('3d-survey')}
        />
      )}

      {/* Developer & Architecture Skill Set + Site Plan Sufficiency Audit */}
      {activeView === 'build-plan' && (
        <BuildReadinessOverlay
          plot={plot}
          metrics={metrics}
          massingAssumptions={massingAssumptions}
          envelope={envelope}
          show3DBuilding={show3DBuilding}
          driveResolvedBlockers={dataRoomAudit?.resolvedBlockers}
          onChangeMassingAssumptions={setMassingAssumptions}
          onToggleShow3DBuilding={handleToggleShow3DBuilding}
          onReturnTo3D={() => setActiveView('3d-survey')}
          onOpenDownloads={() => setActiveView('downloads')}
          onTriggerUpload={handleTriggerUpload}
        />
      )}

      {/* Compliant Massing Engine — Strict Affection Plan Allowance Parser, Hard Limits & Compliance Scorecard */}
      {activeView === 'massing-engine' && (
        <CompliantMassingOverlay
          plot={plot}
          rotationDeg={rotationDeg}
          metrics={metrics}
          massingAssumptions={massingAssumptions}
          envelope={envelope}
          unitMixConfig={unitMixConfig}
          canSaveToDrive={Boolean(driveMode)}
          onSaveExportsToDrive={handleSaveExportsToDrive}
          onCapture3DSnapshot={handleCapture3DSnapshot}
          onTriggerUpload={handleTriggerUpload}
          onReturnTo3D={() => setActiveView('3d-survey')}
        />
      )}

      {/* Unit Mix & Typical Floor Optimizer (Closed-Loop Parking & 3D Stack) */}
      {activeView === 'unit-mix' && (
        <UnitMixOverlay
          plot={plot}
          rotationDeg={rotationDeg}
          massingAssumptions={massingAssumptions}
          envelope={envelope}
          unitMixConfig={unitMixConfig}
          onChangeUnitMixConfig={setUnitMixConfig}
          onChangeMassingAssumptions={setMassingAssumptions}
          onReturnTo3D={() => setActiveView('3d-survey')}
        />
      )}
    </div>
  );
}
