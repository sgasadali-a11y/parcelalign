/**
 * Optional local Express server for ParcelAlign Mode B (Local Google Drive for Desktop / Synced Folder).
 * Run alongside Vite with `npm run dev:server`.
 */
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = Number(process.env.LOCAL_DRIVE_PORT || 3001);
const DEFAULT_SYNC_PATH = (process.env.LOCAL_DRIVE_SYNC_PATH || '').trim();
const EXPORTS_SUBFOLDER = 'ParcelAlign Exports';

const SUPPORTED_EXTS = new Set([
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

app.use(express.json({ limit: '50mb' }));

function resolveSafeRoot(requestedPath?: string): string {
  const candidate = (requestedPath || DEFAULT_SYNC_PATH).trim();
  if (!candidate) {
    throw new Error(
      'No local synced folder path provided. Set LOCAL_DRIVE_SYNC_PATH in .env or enter a path in the Data Room drawer.'
    );
  }
  const resolved = path.resolve(candidate);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Local folder does not exist or is not a directory: ${resolved}`);
  }
  return resolved;
}

function resolveSafeChild(rootDir: string, relativeFile: string): string {
  const target = path.resolve(rootDir, relativeFile);
  const rel = path.relative(rootDir, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Access outside the selected synced folder is not allowed.');
  }
  return target;
}

function walkFiles(
  rootDir: string,
  currentDir: string,
  depth: number,
  maxDepth: number,
  out: Array<{ relativePath: string; name: string; sizeBytes: number; modifiedTime: string }>
): void {
  if (depth > maxDepth) return;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.toLowerCase() === EXPORTS_SUBFOLDER.toLowerCase()) continue;
      walkFiles(rootDir, full, depth + 1, maxDepth, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!SUPPORTED_EXTS.has(ext)) continue;
      const stat = fs.statSync(full);
      out.push({
        relativePath: path.relative(rootDir, full).split(path.sep).join('/'),
        name: entry.name,
        sizeBytes: stat.size,
        modifiedTime: stat.mtime.toISOString(),
      });
    }
  }
}

app.get('/api/local-drive/health', (_req, res) => {
  res.json({ ok: true, defaultPathConfigured: Boolean(DEFAULT_SYNC_PATH) });
});

app.get('/api/local-drive/list', (req, res) => {
  try {
    const requested = typeof req.query.path === 'string' ? req.query.path : undefined;
    const rootDir = resolveSafeRoot(requested);
    const files: Array<{
      relativePath: string;
      name: string;
      sizeBytes: number;
      modifiedTime: string;
    }> = [];
    walkFiles(rootDir, rootDir, 0, 3, files);
    files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    res.json({ rootPath: rootDir, files });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not list folder.' });
  }
});

app.get('/api/local-drive/file', (req, res) => {
  try {
    const requested = typeof req.query.path === 'string' ? req.query.path : undefined;
    const relFile = typeof req.query.file === 'string' ? req.query.file : '';
    if (!relFile) {
      res.status(400).json({ error: 'Missing file query parameter.' });
      return;
    }
    const rootDir = resolveSafeRoot(requested);
    const fullPath = resolveSafeChild(rootDir, relFile);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.sendFile(fullPath);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not read file.' });
  }
});

app.post('/api/local-drive/export', (req, res) => {
  try {
    const body = req.body as { path?: string; filename?: string; contentBase64?: string };
    const rootDir = resolveSafeRoot(body.path);
    const safeFilename = path.basename((body.filename || '').trim());
    if (!safeFilename) {
      res.status(400).json({ error: 'Missing export filename.' });
      return;
    }
    if (!body.contentBase64) {
      res.status(400).json({ error: 'Missing export content.' });
      return;
    }
    const exportsDir = path.join(rootDir, EXPORTS_SUBFOLDER);
    fs.mkdirSync(exportsDir, { recursive: true });
    const outPath = resolveSafeChild(exportsDir, safeFilename);
    fs.writeFileSync(outPath, Buffer.from(body.contentBase64, 'base64'));
    res.json({ savedPath: `${EXPORTS_SUBFOLDER}/${safeFilename}` });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Could not save export.' });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`ParcelAlign Local Drive sync server listening on http://127.0.0.1:${PORT}`);
});
