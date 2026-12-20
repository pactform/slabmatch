#!/usr/bin/env node
/**
 * Minimal zero-bloat build pipeline for SlabMatch (GitHub Pages compatible).
 * - Bundles & minifies ES modules from `src/js/main.js` into content-hashed `/app.<hash>.js`
 * - Minifies `styles.css` into content-hashed `/styles.<hash>.css`
 * - Outputs at repo root (avoiding `build/` folders that GitHub sync/ignores may drop)
 * - Updates asset references across `index.html`, `privacy-policy/index.html`, `404.html`, and all route HTML files
 * - Syncs exact slab & album counts from `catalogue-data.js` and enforces single-H1 + robots directives
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { readCatalogueStats, syncAllRouteHtml, syncSlabCountsInHtml } from './sync-route-html.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function hash8(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
}

function fmtBytes(n) {
  return `${n.toLocaleString('en-US')} B (${(n / 1024).toFixed(1)} KB)`;
}

function rewriteAssetRefs(html, cssHref, jsSrc) {
  return html
    .replace(
      /<link rel="stylesheet" href="(?:\/assets\/build\/styles\.[a-f0-9]+\.css|\/styles\.[a-f0-9]+\.css|\/styles\.css(?:\?[^"]*)?)">/,
      `<link rel="stylesheet" href="${cssHref}">`
    )
    .replace(
      /<script defer src="(?:\/assets\/build\/app\.[a-f0-9]+\.js|\/app\.[a-f0-9]+\.js|\/app\.js(?:\?[^"]*)?)"><\/script>/,
      `<script defer src="${jsSrc}"></script>`
    );
}

function cleanOldBundles() {
  // Remove legacy assets/build/ folder if present
  fs.rmSync(path.join(ROOT, 'assets', 'build'), { recursive: true, force: true });
  // Remove previous root content-hashed bundles without touching source styles.css
  for (const name of fs.readdirSync(ROOT)) {
    if (/^(?:app|styles)\.[a-f0-9]{8}\.(?:js|css)$/.test(name)) {
      fs.rmSync(path.join(ROOT, name), { force: true });
    }
  }
}

async function run() {
  // 1. Clean previous hashed build artifacts
  cleanOldBundles();

  // 2. Ensure GitHub Pages serves static files directly without Jekyll filtering
  const noJekyllPath = path.join(ROOT, '.nojekyll');
  if (!fs.existsSync(noJekyllPath)) fs.writeFileSync(noJekyllPath, '', 'utf8');

  // 3. Bundle & minify modular JS (keeps catalogue-data.js, slab-sigs.js, globe-data.js external & lazy-loaded)
  const jsResult = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'js', 'main.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2020'],
    write: false,
    legalComments: 'none',
  });
  const jsBuf = Buffer.from(jsResult.outputFiles[0].contents);
  const jsHash = hash8(jsBuf);
  const jsFile = `app.${jsHash}.js`;
  const jsHref = `/${jsFile}`;
  fs.writeFileSync(path.join(ROOT, jsFile), jsBuf);

  // 4. Minify CSS with cascade layers intact (no bundling so root-relative image URLs stay untouched)
  const cssSource = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  const cssResult = await esbuild.transform(cssSource, {
    loader: 'css',
    minify: true,
    target: ['chrome100', 'firefox100', 'safari15.4'],
  });
  const cssBuf = Buffer.from(cssResult.code, 'utf8');
  const cssHash = hash8(cssBuf);
  const cssFile = `styles.${cssHash}.css`;
  const cssHref = `/${cssFile}`;
  fs.writeFileSync(path.join(ROOT, cssFile), cssBuf);

  // 5. Sync root index.html counts + hashed asset references
  const stats = readCatalogueStats(ROOT);
  const indexPath = path.join(ROOT, 'index.html');
  const indexRaw = fs.readFileSync(indexPath, 'utf8');
  const indexUpdated = syncSlabCountsInHtml(rewriteAssetRefs(indexRaw, cssHref, jsHref), stats);
  fs.writeFileSync(indexPath, indexUpdated, 'utf8');

  // 6. Sync standalone privacy-policy/index.html stylesheet reference
  const privacyPath = path.join(ROOT, 'privacy-policy', 'index.html');
  if (fs.existsSync(privacyPath)) {
    const privacyRaw = fs.readFileSync(privacyPath, 'utf8');
    const privacyUpdated = rewriteAssetRefs(privacyRaw, cssHref, jsHref);
    fs.writeFileSync(privacyPath, privacyUpdated, 'utf8');
  }

  // 7. Regenerate 404.html & all pre-rendered sub-route index.html files
  const { routes } = syncAllRouteHtml(ROOT, indexUpdated);

  // 8. Report summary metrics
  const cssRawBuf = Buffer.from(cssSource, 'utf8');
  console.log(`Built ${jsHref}: raw ${fmtBytes(jsBuf.length)} | gzip ${fmtBytes(zlib.gzipSync(jsBuf).length)}`);
  console.log(`Built ${cssHref}: raw ${fmtBytes(cssBuf.length)} | gzip ${fmtBytes(zlib.gzipSync(cssBuf).length)} (source raw ${fmtBytes(cssRawBuf.length)})`);
  console.log(`Synced live counts from catalogue-data.js: ${stats.slabsFormatted} slabs across ${stats.albumsFormatted} albums`);
  console.log(`Updated index.html, privacy-policy/index.html, and ${routes.length} generated route HTML files`);
}

run().catch((err) => {
  console.error('[build] failed:', err);
  process.exit(1);
});
