import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  FileCheck2,
  FolderOpen,
  FolderSync,
  HardDrive,
  Loader2,
  RefreshCw,
  Settings2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  DUBAI_DATA_ROOM_BUCKETS,
  type DataRoomAuditResult,
  type DataRoomBucketId,
} from '../utils/dataRoomParser';
import {
  getStoredDriveFolderInput,
  getStoredGoogleClientId,
  getStoredLocalDrivePath,
  parseDriveFolderId,
  setStoredDriveFolderInput,
  setStoredGoogleClientId,
  setStoredLocalDrivePath,
  type DataRoomConnectionMode,
  type DataRoomFileDescriptor,
} from '../utils/googleDriveClient';

interface DriveDataRoomDrawerProps {
  open: boolean;
  onClose: () => void;
  connectionMode: DataRoomConnectionMode | null;
  connectedLabel: string | null;
  files: DataRoomFileDescriptor[];
  auditResult: DataRoomAuditResult | null;
  isScanning: boolean;
  isApplying: boolean;
  errorMessage: string | null;
  lastAppliedAtIso: string | null;
  onConnectGoogleDrive: (clientId: string, folderInput: string) => Promise<void>;
  onSelectLocalBrowserFiles: (fileList: FileList) => Promise<void>;
  onConnectLocalServerFolder: (folderPath: string) => Promise<void>;
  onParseAndApplyAll: () => Promise<void>;
  onDisconnect: () => void;
}

type DrawerModeTab = 'google-oauth' | 'local-sync';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DriveDataRoomDrawer({
  open,
  onClose,
  connectionMode,
  connectedLabel,
  files,
  auditResult,
  isScanning,
  isApplying,
  errorMessage,
  lastAppliedAtIso,
  onConnectGoogleDrive,
  onSelectLocalBrowserFiles,
  onConnectLocalServerFolder,
  onParseAndApplyAll,
  onDisconnect,
}: DriveDataRoomDrawerProps) {
  const [modeTab, setModeTab] = useState<DrawerModeTab>(
    connectionMode === 'google-drive-oauth' ? 'google-oauth' : 'local-sync'
  );
  const [clientIdInput, setClientIdInput] = useState<string>(() => getStoredGoogleClientId());
  const [folderInput, setFolderInput] = useState<string>(() => getStoredDriveFolderInput());
  const [localPathInput, setLocalPathInput] = useState<string>(() => getStoredLocalDrivePath());
  const [showOAuthHelper, setShowOAuthHelper] = useState<boolean>(!getStoredGoogleClientId());
  const [copiedOrigin, setCopiedOrigin] = useState<boolean>(false);
  const [expandedBuckets, setExpandedBuckets] = useState<Record<DataRoomBucketId, boolean>>({
    '01-land-title': true,
    '02-zoning-authority': true,
    '03-technical-survey': true,
    '04-commercial-cost': true,
    '05-legal-rera': false,
  });

  const dirInputRef = useRef<HTMLInputElement | null>(null);

  const liveOrigin = useMemo(() => {
    if (typeof window === 'undefined') return 'http://localhost:3000';
    return window.location.origin;
  }, []);

  if (!open) return null;

  const parsedFolderId = parseDriveFolderId(folderInput);

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(liveOrigin);
      setCopiedOrigin(true);
      window.setTimeout(() => setCopiedOrigin(false), 2000);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts
    }
  };

  const handleSaveAndConnectOAuth = async () => {
    setStoredGoogleClientId(clientIdInput);
    setStoredDriveFolderInput(folderInput);
    await onConnectGoogleDrive(clientIdInput, folderInput);
  };

  const handleConnectLocalServer = async () => {
    setStoredLocalDrivePath(localPathInput);
    await onConnectLocalServerFolder(localPathInput);
  };

  const handleDirectoryChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      await onSelectLocalBrowserFiles(fileList);
    }
    e.target.value = '';
  };

  const toggleBucket = (id: DataRoomBucketId) => {
    setExpandedBuckets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isConnected = Boolean(connectionMode);
  const conflictCount = auditResult?.conflicts.length ?? 0;
  const upgradeCount = auditResult?.upgrades.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Google Drive Data Room"
    >
      {/* Hidden local synced folder picker (webkitdirectory) */}
      <input
        ref={dirInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory is supported in Chromium/Firefox/Safari for folder selection
        webkitdirectory=""
        directory=""
        onChange={handleDirectoryChange}
        className="hidden"
        aria-label="Select local synced Google Drive folder"
      />

      {/* Click-outside backdrop */}
      <div className="flex-1" onClick={onClose} aria-hidden="true" />

      {/* Slide-over Studio Drawer */}
      <aside className="w-full max-w-[560px] h-full bg-[#f4f7fa] border-l border-slate-900/10 shadow-2xl flex flex-col text-[#17202a]">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-slate-900/10 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FolderSync className="w-4 h-4 text-[#1d5b8a] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#17202a]">
                Google Drive Data Room
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold ${
                  isConnected
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isConnected ? 'bg-emerald-600' : 'bg-slate-400'
                  }`}
                />
                {connectionMode === 'google-drive-oauth'
                  ? 'Drive API Connected'
                  : connectionMode === 'local-folder-browser' ||
                      connectionMode === 'local-folder-server'
                    ? 'Local Sync Active'
                    : 'Not Connected'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              Ingest Dubai plot, DCR, DCAA NOC, technical, and feasibility files to auto-upgrade
              assumptions to <span className="font-mono font-semibold">[FROM DRIVE]</span> and update
              the 3D massing model.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive Data Room"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Connection Mode Switcher Card */}
          <section className="bg-white border border-slate-900/10 rounded-xl p-4 space-y-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Drive connection mode"
                className="inline-flex p-0.5 bg-slate-100 rounded-lg border border-slate-900/8"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'local-sync'}
                  onClick={() => setModeTab('local-sync')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    modeTab === 'local-sync'
                      ? 'bg-white text-[#17202a] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Local Synced Folder</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modeTab === 'google-oauth'}
                  onClick={() => setModeTab('google-oauth')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    modeTab === 'google-oauth'
                      ? 'bg-white text-[#17202a] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Google Drive API (OAuth2)</span>
                </button>
              </div>

              {isConnected && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="text-xs font-medium text-slate-500 hover:text-rose-700 underline cursor-pointer"
                >
                  Disconnect
                </button>
              )}
            </div>

            {modeTab === 'local-sync' ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Works immediately without OAuth credentials — select your local Google Drive for
                  Desktop synced folder directly in the browser, or connect via the local Express
                  sync server.
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => dirInputRef.current?.click()}
                    disabled={isScanning}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {isScanning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Select Local Synced Folder</span>
                  </button>
                </div>

                {/* Optional Express Server Local Path */}
                <div className="pt-2.5 border-t border-slate-900/8 space-y-1.5">
                  <label
                    htmlFor="local-drive-server-path"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Or connect via Local Express Server (<span className="font-mono">npm run dev:server</span>)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="local-drive-server-path"
                      type="text"
                      value={localPathInput}
                      onChange={(e) => setLocalPathInput(e.target.value)}
                      placeholder="/path/to/Google Drive/01. Real Estate Ecosystem"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#f4f7fa] border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d5b8a]"
                    />
                    <button
                      type="button"
                      onClick={handleConnectLocalServer}
                      disabled={isScanning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:border-slate-400 rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Scan Path</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="gdrive-folder-url"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Google Drive Folder URL or Folder ID
                  </label>
                  <input
                    id="gdrive-folder-url"
                    type="text"
                    value={folderInput}
                    onChange={(e) => setFolderInput(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/1yDMiTJl..."
                    className="w-full px-3 py-2 text-xs font-mono bg-[#f4f7fa] border border-slate-300 rounded-lg focus:outline-none focus:border-[#1d5b8a]"
                  />
                  {folderInput.trim() && (
                    <p className="mt-1 text-[11px] font-mono text-slate-500">
                      {parsedFolderId
                        ? `Resolved Folder ID: ${parsedFolderId}`
                        : 'Enter a valid Google Drive folder link or ID.'}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSaveAndConnectOAuth}
                    disabled={isScanning || !parsedFolderId || !clientIdInput.trim()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {isScanning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Connect &amp; Scan Google Drive</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowOAuthHelper((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1d5b8a] hover:underline cursor-pointer"
                  >
                    <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{showOAuthHelper ? 'Hide OAuth Setup' : 'OAuth Settings & Origin'}</span>
                  </button>
                </div>

                {/* Inline OAuth Setup Helper showing live window.location.origin */}
                {showOAuthHelper && (
                  <div className="p-3 bg-[#f4f7fa] border border-slate-900/10 rounded-lg space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        Google OAuth2 Setup (GIS)
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        VITE_GOOGLE_CLIENT_ID
                      </span>
                    </div>

                    <div>
                      <label
                        htmlFor="gdrive-client-id"
                        className="block text-[11px] text-slate-600 mb-1"
                      >
                        OAuth 2.0 Web Client ID (stored locally in browser or via .env)
                      </label>
                      <input
                        id="gdrive-client-id"
                        type="text"
                        value={clientIdInput}
                        onChange={(e) => {
                          setClientIdInput(e.target.value);
                          setStoredGoogleClientId(e.target.value);
                        }}
                        placeholder="1234567890-abcdef.apps.googleusercontent.com"
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1d5b8a]"
                      />
                    </div>

                    <div>
                      <span className="block text-[11px] text-slate-600 mb-1">
                        Add this exact Authorized JavaScript Origin in Google Cloud Console:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <code
                          data-testid="oauth-live-origin"
                          className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-white border border-slate-200 rounded-md text-[#17202a] truncate"
                        >
                          {liveOrigin}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyOrigin}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white border border-slate-300 hover:border-slate-400 rounded-md cursor-pointer shrink-0"
                        >
                          {copiedOrigin ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {connectedLabel && (
              <div className="pt-2 border-t border-slate-900/8 flex items-center justify-between gap-2 text-xs text-slate-600">
                <span className="truncate font-mono text-[11px] text-slate-700">
                  Source: {connectedLabel}
                </span>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-[#1d5b8a] shrink-0">
                  {files.length} {files.length === 1 ? 'file' : 'files'} indexed
                </span>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2"
              >
                <XCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}
          </section>

          {/* Cross-Document Conflict Warnings */}
          {auditResult && conflictCount > 0 && (
            <section className="bg-white border border-rose-200 rounded-xl p-4 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-rose-800">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-semibold">
                    Cross-Document Conflicts Detected
                  </h3>
                </div>
                <span className="font-mono text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                  {conflictCount} {conflictCount === 1 ? 'conflict' : 'conflicts'}
                </span>
              </div>

              <ul className="space-y-2">
                {auditResult.conflicts.map((conflict) => (
                  <li
                    key={conflict.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      conflict.severity === 'ERROR'
                        ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                        : 'bg-amber-50/70 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{conflict.parameter}</span>
                      <span className="font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-white/80 border border-current/20">
                        {conflict.severity}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed">{conflict.detail}</p>
                    <div className="pt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px] tabular-nums opacity-85">
                      <span>
                        Authority: {conflict.authoritativeValue} ({conflict.authoritativeSource})
                      </span>
                      <span>
                        Conflict: {conflict.conflictingValue} ({conflict.conflictingSource})
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Extracted [FROM DRIVE] Regulatory Upgrades */}
          {auditResult && upgradeCount > 0 && (
            <section className="bg-white border border-slate-900/10 rounded-xl p-4 space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#17202a]">
                  <FileCheck2 className="w-4 h-4 text-[#1d5b8a] shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-semibold">
                    Verified Parameters [FROM DRIVE]
                  </h3>
                </div>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-700">
                  {upgradeCount} upgraded
                </span>
              </div>

              <ul className="divide-y divide-slate-900/8">
                {auditResult.upgrades.map((u) => (
                  <li key={`${u.fieldKey}-${u.filename}`} className="py-2 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{u.label}</p>
                      <p className="font-mono text-[11px] text-slate-500 truncate">
                        {u.filename}
                        {u.page ? ` · p. ${u.page}` : ''}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#1d5b8a] text-right shrink-0">
                      {u.valueLabel}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 5-Bucket Dubai Development Document Checklist */}
          <section className="bg-white border border-slate-900/10 rounded-xl p-4 space-y-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#17202a]">
                Dubai Development Checklist (5 Buckets)
              </h3>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">
                {auditResult
                  ? `${auditResult.foundSlotsCount} / ${auditResult.totalSlotsCount} FOUND`
                  : '0 / 15 FOUND'}
              </span>
            </div>

            <div className="space-y-2">
              {DUBAI_DATA_ROOM_BUCKETS.map((bucket) => {
                const slots = auditResult?.checklistByBucket[bucket.id] ?? bucket.slots.map((s) => ({
                  slotId: s.slotId,
                  bucketId: s.bucketId,
                  label: s.label,
                  required: s.required,
                  status: 'MISSING' as const,
                  matchedFiles: [],
                }));
                const foundInBucket = slots.filter((s) => s.status === 'FOUND').length;
                const expanded = expandedBuckets[bucket.id];

                return (
                  <div
                    key={bucket.id}
                    className="border border-slate-900/10 rounded-lg overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleBucket(bucket.id)}
                      className="w-full px-3 py-2.5 bg-[#f4f7fa] hover:bg-slate-100/90 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {expanded ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                        )}
                        <span className="text-xs font-semibold text-[#17202a] truncate">
                          {bucket.label}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                          foundInBucket > 0 ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {foundInBucket}/{slots.length}
                      </span>
                    </button>

                    {expanded && (
                      <ul className="divide-y divide-slate-900/6 bg-white">
                        {slots.map((slot) => (
                          <li
                            key={slot.slotId}
                            className="px-3 py-2 flex items-start justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-800">{slot.label}</p>
                              {slot.matchedFiles.length > 0 && (
                                <p className="mt-0.5 font-mono text-[10px] text-slate-500 truncate">
                                  {slot.matchedFiles.map((f) => f.name).join(', ')}
                                </p>
                              )}
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
                                slot.status === 'FOUND'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {slot.status === 'FOUND' && (
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              )}
                              <span>{slot.status}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            {files.length > 0 && (
              <details className="pt-2 border-t border-slate-900/8">
                <summary className="text-[11px] font-medium text-slate-600 cursor-pointer hover:text-slate-900">
                  View all {files.length} indexed files
                </summary>
                <ul className="mt-2 max-h-40 overflow-y-auto divide-y divide-slate-900/6 text-[11px]">
                  {files.map((f) => (
                    <li key={f.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-slate-700 truncate">{f.relativePath}</span>
                      <span className="font-mono tabular-nums text-slate-400 shrink-0">
                        {formatBytes(f.sizeBytes)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        </div>

        {/* Sticky Footer CTA */}
        <div className="px-5 py-3.5 bg-white border-t border-slate-900/10 flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-500 min-w-0">
            {lastAppliedAtIso ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Applied to 3D Model &amp; Audits</span>
              </span>
            ) : (
              <span>Merges verified rules &amp; auto-loads Site Plan PDF</span>
            )}
          </div>

          <button
            type="button"
            onClick={onParseAndApplyAll}
            disabled={files.length === 0 || isScanning || isApplying}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1d5b8a] hover:bg-[#16476d] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer shrink-0"
          >
            {isApplying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Parsing &amp; Applying…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Parse &amp; Apply All to 3D Model</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}
