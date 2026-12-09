/**
 * Dual-mode Google Drive Data Room Connector for ParcelAlign.
 *
 * Mode A: Browser Google Drive API v3 via Google Identity Services (GIS) OAuth2.
 * Mode B: Local Google Drive for Desktop / Synced Folder fallback
 *         (via browser webkitdirectory or optional local Express endpoint /api/local-drive).
 */

export type DataRoomConnectionMode =
  | 'google-drive-oauth'
  | 'local-folder-browser'
  | 'local-folder-server';

export interface DataRoomFileDescriptor {
  id: string;
  name: string;
  relativePath: string;
  mimeType: string;
  sizeBytes: number;
  modifiedTime?: string;
  sourceMode: DataRoomConnectionMode;
  /** Present in Mode B (browser webkitdirectory) */
  browserFile?: File;
  /** Present in Mode A (Google Drive API v3) */
  webViewLink?: string;
}

export interface DataRoomExportArtifact {
  filename: string;
  mimeType: string;
  content: string | Uint8Array;
}

export interface DataRoomExportResult {
  success: boolean;
  locationLabel: string;
  fileId?: string;
  webViewLink?: string;
}

export interface GoogleDriveTokenState {
  accessToken: string;
  expiresAtMs: number;
}

const CLIENT_ID_STORAGE_KEY = 'parcelalign_google_client_id';
const FOLDER_INPUT_STORAGE_KEY = 'parcelalign_google_drive_folder';
const LOCAL_PATH_STORAGE_KEY = 'parcelalign_local_drive_path';

export const PARCELALIGN_EXPORTS_FOLDER_NAME = 'ParcelAlign Exports';

const GOOGLE_DOCS_MIME = 'application/vnd.google-apps.document';
const GOOGLE_SHEETS_MIME = 'application/vnd.google-apps.spreadsheet';
const GOOGLE_FOLDER_MIME = 'application/vnd.google-apps.folder';

const SUPPORTED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.csv',
  '.txt',
  '.md',
  '.json',
  '.xlsx',
  '.xls',
]);

export function isSupportedDataRoomFile(name: string, mimeType: string): boolean {
  if (mimeType === GOOGLE_DOCS_MIME || mimeType === GOOGLE_SHEETS_MIME) {
    return true;
  }
  const lower = name.toLowerCase();
  for (const ext of SUPPORTED_EXTENSIONS) {
    if (lower.endsWith(ext)) return true;
  }
  return (
    mimeType === 'application/pdf' ||
    mimeType.startsWith('image/') ||
    mimeType === 'text/csv' ||
    mimeType === 'text/plain' ||
    mimeType === 'application/json' ||
    mimeType.includes('spreadsheetml')
  );
}

/**
 * Extracts a Google Drive Folder ID from a full Drive URL or returns a trimmed raw ID.
 */
export function parseDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const folderUrlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderUrlMatch) return folderUrlMatch[1];

  const idQueryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idQueryMatch) return idQueryMatch[1];

  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function getEnvGoogleClientId(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (metaEnv?.VITE_GOOGLE_CLIENT_ID ?? '').trim();
  } catch {
    return '';
  }
}

export function getStoredGoogleClientId(): string {
  try {
    const override = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY)?.trim();
    if (override) return override;
  } catch {
    // Ignore storage restrictions
  }
  return getEnvGoogleClientId();
}

export function setStoredGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed) {
      window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

export function getStoredDriveFolderInput(): string {
  try {
    return window.localStorage.getItem(FOLDER_INPUT_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setStoredDriveFolderInput(val: string): void {
  try {
    window.localStorage.setItem(FOLDER_INPUT_STORAGE_KEY, val.trim());
  } catch {
    // Ignore storage restrictions
  }
}

export function getStoredLocalDrivePath(): string {
  try {
    return window.localStorage.getItem(LOCAL_PATH_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setStoredLocalDrivePath(val: string): void {
  try {
    window.localStorage.setItem(LOCAL_PATH_STORAGE_KEY, val.trim());
  } catch {
    // Ignore storage restrictions
  }
}

// ============================================================================
// Mode A: Browser Google Drive API v3 via Google Identity Services (GIS) OAuth2
// ============================================================================

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (opts?: { prompt?: string }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (resp: GisTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GisTokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

let gisScriptPromise: Promise<void> | null = null;

export function loadGoogleIdentityServicesScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser environment.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Identity Services script.')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Could not load https://accounts.google.com/gsi/client. Check network access.'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

export async function requestGoogleDriveAccessToken(
  clientId: string
): Promise<GoogleDriveTokenState> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Enter a Google OAuth Web Client ID (VITE_GOOGLE_CLIENT_ID) first.');
  }

  await loadGoogleIdentityServicesScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services OAuth2 client did not initialize.');
  }

  return new Promise<GoogleDriveTokenState>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: trimmed,
      scope: 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description || resp.error || 'Google Drive authorization was cancelled.'
            )
          );
          return;
        }
        const expiresInSec = resp.expires_in ?? 3500;
        resolve({
          accessToken: resp.access_token,
          expiresAtMs: Date.now() + expiresInSec * 1000,
        });
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google OAuth popup failed or was closed.'));
      },
    });
    client.requestAccessToken({ prompt: 'consent' });
  });
}

interface DriveApiFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

/**
 * Recursively lists all supported Data Room files inside a Google Drive folder.
 */
export async function listGoogleDriveFolderFiles(
  accessToken: string,
  rootFolderId: string,
  maxDepth = 3
): Promise<DataRoomFileDescriptor[]> {
  const results: DataRoomFileDescriptor[] = [];

  async function walk(folderId: string, prefixPath: string, depth: number): Promise<void> {
    if (depth > maxDepth) return;
    let pageToken: string | undefined;

    do {
      const q = `'${folderId.replace(/'/g, "\\'")}' in parents and trashed = false`;
      const params = new URLSearchParams({
        q,
        fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink)',
        pageSize: '200',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);

      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Google Drive list failed (${res.status}): ${errText.slice(0, 160)}`);
      }
      const data = (await res.json()) as {
        nextPageToken?: string;
        files?: DriveApiFileItem[];
      };
      pageToken = data.nextPageToken;

      for (const item of data.files ?? []) {
        const relPath = prefixPath ? `${prefixPath}/${item.name}` : item.name;
        if (item.mimeType === GOOGLE_FOLDER_MIME) {
          // Skip our own exports output folder when ingesting input regulatory files
          if (item.name.toLowerCase() === PARCELALIGN_EXPORTS_FOLDER_NAME.toLowerCase()) {
            continue;
          }
          await walk(item.id, relPath, depth + 1);
          continue;
        }
        if (!isSupportedDataRoomFile(item.name, item.mimeType)) {
          continue;
        }
        results.push({
          id: item.id,
          name: item.name,
          relativePath: relPath,
          mimeType: item.mimeType,
          sizeBytes: item.size ? parseInt(item.size, 10) || 0 : 0,
          modifiedTime: item.modifiedTime,
          sourceMode: 'google-drive-oauth',
          webViewLink: item.webViewLink,
        });
      }
    } while (pageToken);
  }

  await walk(rootFolderId, '', 0);
  return results;
}

/**
 * Fetches bytes for a Google Drive file (exporting Google Docs as PDF and Google Sheets as CSV).
 */
export async function fetchGoogleDriveFileBytes(
  accessToken: string,
  file: DataRoomFileDescriptor
): Promise<{ bytes: Uint8Array; effectiveMimeType: string }> {
  let url: string;
  let effectiveMimeType = file.mimeType;

  if (file.mimeType === GOOGLE_DOCS_MIME) {
    effectiveMimeType = 'application/pdf';
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=application/pdf`;
  } else if (file.mimeType === GOOGLE_SHEETS_MIME) {
    effectiveMimeType = 'text/csv';
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/csv`;
  } else {
    url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Could not fetch "${file.name}" from Google Drive (${res.status}).`);
  }
  const buffer = await res.arrayBuffer();
  return { bytes: new Uint8Array(buffer), effectiveMimeType };
}

async function ensureDriveExportsSubfolder(
  accessToken: string,
  parentFolderId: string
): Promise<string> {
  const safeParent = parentFolderId.replace(/'/g, "\\'");
  const q = `name = '${PARCELALIGN_EXPORTS_FOLDER_NAME}' and '${safeParent}' in parents and mimeType = '${GOOGLE_FOLDER_MIME}' and trashed = false`;
  const listParams = new URLSearchParams({
    q,
    fields: 'files(id,name)',
    pageSize: '5',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?${listParams.toString()}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (listRes.ok) {
    const data = (await listRes.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files.length > 0) {
      return data.files[0].id;
    }
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: PARCELALIGN_EXPORTS_FOLDER_NAME,
        mimeType: GOOGLE_FOLDER_MIME,
        parents: [parentFolderId],
      }),
    }
  );
  if (!createRes.ok) {
    throw new Error(`Could not create "/${PARCELALIGN_EXPORTS_FOLDER_NAME}" subfolder in Drive.`);
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

/**
 * Uploads a ParcelAlign export artifact into `<parentFolder>/ParcelAlign Exports/<filename>`.
 */
export async function uploadExportToGoogleDrive(
  accessToken: string,
  parentFolderId: string,
  artifact: DataRoomExportArtifact
): Promise<DataRoomExportResult> {
  const exportsFolderId = await ensureDriveExportsSubfolder(accessToken, parentFolderId);

  const metadata = {
    name: artifact.filename,
    parents: [exportsFolderId],
    mimeType: artifact.mimeType,
  };

  const boundary = `parcelalign_${Date.now().toString(16)}`;
  const enc = new TextEncoder();
  const preamble = enc.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${artifact.mimeType}\r\n\r\n`
  );
  const contentBytes =
    typeof artifact.content === 'string' ? enc.encode(artifact.content) : artifact.content;
  const epilogue = enc.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(preamble.length + contentBytes.length + epilogue.length);
  body.set(preamble, 0);
  body.set(contentBytes, preamble.length);
  body.set(epilogue, preamble.length + contentBytes.length);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`Drive upload failed (${uploadRes.status}): ${errText.slice(0, 160)}`);
  }

  const uploaded = (await uploadRes.json()) as { id: string; webViewLink?: string };
  return {
    success: true,
    locationLabel: `Google Drive / ${PARCELALIGN_EXPORTS_FOLDER_NAME} / ${artifact.filename}`,
    fileId: uploaded.id,
    webViewLink: uploaded.webViewLink,
  };
}

// ============================================================================
// Mode B: Local Google Drive for Desktop / Synced Folder Fallback
// ============================================================================

function inferMimeTypeFromName(name: string, fallback = 'application/octet-stream'): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'text/plain';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  return fallback;
}

/**
 * Converts a browser `<input webkitdirectory />` FileList into normalized DataRoomFileDescriptors.
 */
export function normalizeBrowserDirectoryFiles(
  fileList: FileList | File[]
): DataRoomFileDescriptor[] {
  const files = Array.from(fileList);
  const descriptors: DataRoomFileDescriptor[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (
      relPath
        .toLowerCase()
        .includes(`/${PARCELALIGN_EXPORTS_FOLDER_NAME.toLowerCase()}/`)
    ) {
      continue;
    }
    const mimeType = file.type || inferMimeTypeFromName(file.name);
    if (!isSupportedDataRoomFile(file.name, mimeType)) {
      continue;
    }
    descriptors.push({
      id: `local-browser-${i}-${relPath}`,
      name: file.name,
      relativePath: relPath,
      mimeType,
      sizeBytes: file.size,
      modifiedTime: new Date(file.lastModified).toISOString(),
      sourceMode: 'local-folder-browser',
      browserFile: file,
    });
  }

  return descriptors.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

/**
 * Lists files from the optional local Express sync endpoint (`server.ts`).
 */
export async function listLocalServerDriveFiles(
  folderPath: string
): Promise<{ rootPath: string; files: DataRoomFileDescriptor[] }> {
  const params = new URLSearchParams();
  if (folderPath.trim()) params.set('path', folderPath.trim());

  const res = await fetch(`/api/local-drive/list?${params.toString()}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(
      err.error ||
        'Local Drive sync server is not running. Start it with `npm run dev:server` or use the browser folder picker.'
    );
  }
  const data = (await res.json()) as {
    rootPath: string;
    files: Array<{
      relativePath: string;
      name: string;
      sizeBytes: number;
      modifiedTime?: string;
    }>;
  };
  return {
    rootPath: data.rootPath,
    files: data.files.map((f, idx) => ({
      id: `local-server-${idx}-${f.relativePath}`,
      name: f.name,
      relativePath: f.relativePath,
      mimeType: inferMimeTypeFromName(f.name),
      sizeBytes: f.sizeBytes,
      modifiedTime: f.modifiedTime,
      sourceMode: 'local-folder-server',
    })),
  };
}

export async function fetchLocalServerDriveFileBytes(
  folderPath: string,
  relativePath: string
): Promise<Uint8Array> {
  const params = new URLSearchParams({
    path: folderPath.trim(),
    file: relativePath,
  });
  const res = await fetch(`/api/local-drive/file?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Could not read local file "${relativePath}" (${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

export async function saveExportToLocalServerDrive(
  folderPath: string,
  artifact: DataRoomExportArtifact
): Promise<DataRoomExportResult> {
  const bytes =
    typeof artifact.content === 'string'
      ? new TextEncoder().encode(artifact.content)
      : artifact.content;

  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const contentBase64 = btoa(binary);

  const res = await fetch('/api/local-drive/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      path: folderPath.trim(),
      filename: artifact.filename,
      contentBase64,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `Local export write failed (${res.status}).`);
  }
  const data = (await res.json()) as { savedPath: string };
  return {
    success: true,
    locationLabel: data.savedPath,
  };
}

/**
 * Reads bytes for any DataRoomFileDescriptor across both Mode A and Mode B.
 */
export async function readDataRoomFileBytes(
  file: DataRoomFileDescriptor,
  context: {
    accessToken?: string | null;
    localServerPath?: string;
  }
): Promise<{ bytes: Uint8Array; effectiveMimeType: string }> {
  if (file.sourceMode === 'local-folder-browser') {
    if (!file.browserFile) {
      throw new Error(`Missing browser File handle for "${file.name}".`);
    }
    const buf = await file.browserFile.arrayBuffer();
    return { bytes: new Uint8Array(buf), effectiveMimeType: file.mimeType };
  }
  if (file.sourceMode === 'local-folder-server') {
    const bytes = await fetchLocalServerDriveFileBytes(
      context.localServerPath ?? '',
      file.relativePath
    );
    return { bytes, effectiveMimeType: file.mimeType };
  }
  if (!context.accessToken) {
    throw new Error('Google Drive session expired. Reconnect to fetch files.');
  }
  return fetchGoogleDriveFileBytes(context.accessToken, file);
}
