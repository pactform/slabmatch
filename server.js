import express from 'express';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import matchHandler from './api/match.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const UPSTREAM_ORIGIN = 'https://slabmatch.online';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

// API route: visual slab matcher
app.all('/api/match', async (req, res) => {
  try {
    await matchHandler(req, res);
  } catch (err) {
    console.error('[api/match] unhandled error:', err);
    if (!res.headersSent) {
      res.status(500).json({ engine: 'client-fallback', error: 'Internal server error' });
    }
  }
});

// Prevent static serving of server/config files
const BLOCKED_STATIC = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/.env',
  '/.env.example',
  '/.gitignore',
]);

app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (BLOCKED_STATIC.has(p) || p.startsWith('/api/') || p.startsWith('/node_modules/')) {
    return res.status(404).end();
  }
  next();
});

// Serve local static site assets
app.use(express.static(__dirname, {
  index: 'index.html',
  fallthrough: true,
}));

// Fallback proxy for static media assets omitted by repository file-count limits
const MEDIA_EXT_RE = /\.(?:jpe?g|png|webp|gif|svg|ico|mp4|webm|woff2?|ttf)$/i;
const SAFE_PATH_RE = /^\/[a-zA-Z0-9._\-/]+$/;

app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const reqPath = req.path;
  if (!MEDIA_EXT_RE.test(reqPath) || !SAFE_PATH_RE.test(reqPath) || reqPath.includes('..')) {
    return next();
  }

  try {
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    const upstream = await fetch(`${UPSTREAM_ORIGIN}${reqPath}`, {
      method: req.method,
      headers,
    });
    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).end();
    }
    res.status(upstream.status);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
      const v = upstream.headers.get(h);
      if (v) res.setHeader(h, v);
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (req.method === 'HEAD' || !upstream.body) {
      return res.end();
    }
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    console.warn('[static-fallback] failed for', reqPath, err?.message || err);
    next();
  }
});

// SPA fallback for client-side routes (/stone-slabs/, /projects/, /production/, etc.)
app.get('*', (req, res) => {
  if (path.extname(req.path)) {
    return res.status(404).end();
  }
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`SlabMatch server running at http://${HOST}:${PORT}`);
});
