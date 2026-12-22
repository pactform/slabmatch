#!/usr/bin/env node
/**
 * Generate route-specific static HTML entry files from root `index.html`
 * for GitHub Pages SEO, social share cards, dynamic slab-count syncing,
 * robots directives, and single-H1 semantic markup.
 *
 * Reads exact slab & album counts directly from `catalogue-data.js`.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export function readCatalogueStats(rootDir = ROOT) {
  const catPath = path.join(rootDir, 'catalogue-data.js');
  const code = fs.readFileSync(catPath, 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx);
  const raw = Array.isArray(ctx.window.CATALOGUE_SLABS) ? ctx.window.CATALOGUE_SLABS : [];
  const nonSlabDisplays = new Set(['SM-14', 'SM-97', 'SM-124']);
  const seen = new Set();
  const inv = raw.filter((s) => {
    if (!s) return false;
    const baseCode = s.album || String(s.c || '').replace(/-\d{2}$/, '');
    if (nonSlabDisplays.has(baseCode)) return false;
    const key = s.c || `${s.t}:${String(s.n || '').toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const avail = inv.filter((s) => s.available !== false);
  const albums = new Set(inv.map((s) => s.album || String(s.c || '').replace(/-\d{2}$/, '')).filter(Boolean));
  return {
    slabs: avail.length,
    total: inv.length,
    albums: albums.size,
    slabsFormatted: avail.length.toLocaleString('en-US'),
    albumsFormatted: albums.size.toLocaleString('en-US'),
  };
}

export function getRoutes(stats) {
  return [
    {
      out: '404.html',
      url: 'https://slabmatch.online/',
      viewId: 'home',
      robots: 'index, follow',
      title: 'SlabMatch – Match a Photo to Available Marble Slabs',
      description:
        'Upload a room or stone photo to match real, available marble slabs from our factory library. Direct sourcing, dry-lay QC, and worldwide export.',
    },
    {
      out: 'stone-slabs/index.html',
      url: 'https://slabmatch.online/stone-slabs/',
      viewId: 'inventory',
      robots: 'index, follow',
      title: 'Stone Slabs Catalogue · SlabMatch',
      description:
        `Browse and filter ${stats.slabsFormatted} natural marble, quartzite, travertine, and jadeite slabs across ${stats.albumsFormatted} albums with live availability and direct inquiry selection.`,
    },
    {
      out: 'stone-tabletops/index.html',
      url: 'https://slabmatch.online/stone-tabletops/',
      viewId: 'tabletops',
      robots: 'noindex, follow',
      title: 'Stone Tabletops · SlabMatch',
      description:
        'Request custom-cut natural marble and travertine tabletops fabricated to your dimensions with steel or oak bases from our live slab library.',
    },
    {
      out: 'slab-offers/index.html',
      url: 'https://slabmatch.online/slab-offers/',
      viewId: 'offers',
      robots: 'noindex, follow',
      title: 'Limited Offer Slabs · SlabMatch',
      description:
        'Request current discounted end-of-block and clearance marble lots directly from our partner factory floors before public listing.',
    },
    {
      out: 'projects/index.html',
      url: 'https://slabmatch.online/projects/',
      viewId: 'cases',
      robots: 'index, follow',
      title: 'Client Projects · SlabMatch',
      description:
        'Explore completed residential, hospitality, and commercial projects supplied with SlabMatch marble slabs, feature walls, and custom stonework.',
    },
    {
      out: 'production/index.html',
      url: 'https://slabmatch.online/production/',
      viewId: 'production',
      robots: 'index, follow',
      title: 'Stone Production & QC · SlabMatch',
      description:
        'See our end-to-end stone fabrication process: digital block scanning, cut-to-size milling, physical dry-lay video QC, and export crating.',
    },
    {
      out: 'about/index.html',
      url: 'https://slabmatch.online/about/',
      viewId: 'about',
      robots: 'index, follow',
      title: 'About SlabMatch – Direct Quarry Stone Sourcing',
      description:
        'Learn how SlabMatch sources, inspects, and exports natural marble directly from quarries and stone markets in Italy, Spain, Turkey, and China.',
    },
    {
      out: 'inquiry/index.html',
      url: 'https://slabmatch.online/inquiry/',
      viewId: 'inquiry',
      robots: 'index, follow',
      title: 'Project Inquiry · SlabMatch',
      description:
        'Submit your selected marble slabs, project dimensions, and delivery details to receive availability confirmation and a direct quote.',
    },
    {
      out: 'samples/index.html',
      url: 'https://slabmatch.online/samples/',
      viewId: 'samples',
      robots: 'index, follow',
      title: 'Request Free Stone Samples · SlabMatch',
      description:
        'Request free natural stone samples from SlabMatch for genuine architectural, interior design, and builder projects. Courier paid by buyer.',
    },
  ];
}

function escapeAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

export function syncSlabCountsInHtml(html, stats) {
  return html
    .replace(/(<[^>]*\bdata-inv-count="slabs"[^>]*>)[\d,]+(<\/[^>]+>)/g, `$1${stats.slabsFormatted}$2`)
    .replace(/Browse ([\d,]+) slabs online/g, `Browse ${stats.slabsFormatted} slabs online`)
    .replace(/Browse today&rsquo;s ([\d,]+) slabs/g, `Browse today&rsquo;s ${stats.slabsFormatted} slabs`)
    .replace(/([\d,]+) slabs across ([\d,]+) albums/g, `${stats.slabsFormatted} slabs across ${stats.albumsFormatted} albums`)
    .replace(/([\d,]+) slabs · ([\d,]+) albums/g, `${stats.slabsFormatted} slabs · ${stats.albumsFormatted} albums`);
}

export function buildRouteHtml(base, route, stats) {
  let html = syncSlabCountsInHtml(base, stats);
  const safeTitle = route.title;
  const safeDesc = escapeAttr(route.description);

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${safeDesc}">`
  );
  html = html.replace(
    /<meta name="robots" content="[^"]*">/,
    `<meta name="robots" content="${route.robots || 'index, follow'}">`
  );
  html = html.replace(
    /<link rel="canonical" href="[^"]*">/,
    `<link rel="canonical" href="${route.url}">`
  );
  html = html.replace(
    /<meta property="og:title" content="[^"]*">/,
    `<meta property="og:title" content="${escapeAttr(safeTitle)}">`
  );
  html = html.replace(
    /<meta property="og:description" content="[^"]*">/,
    `<meta property="og:description" content="${safeDesc}">`
  );
  html = html.replace(
    /<meta property="og:url" content="[^"]*">/,
    `<meta property="og:url" content="${route.url}">`
  );
  html = html.replace(
    /<meta name="twitter:title" content="[^"]*">/,
    `<meta name="twitter:title" content="${escapeAttr(safeTitle)}">`
  );
  html = html.replace(
    /<meta name="twitter:description" content="[^"]*">/,
    `<meta name="twitter:description" content="${safeDesc}">`
  );

  // Demote any existing H1[data-view-heading] to H2, then promote ONLY this route's heading to H1,
  // and activate ONLY this route's <section class="view on"> for instant zero-CLS first paint
  if (route.viewId !== 'home') {
    html = html.replace(/<link rel="preload" as="image" href="\/hero-intro(?:-mobile)?\.webp"[^>]*>\r?\n?/g, '');
    html = html.replace('<section class="view on" id="home">', '<section class="view" id="home">');
    html = html.replace(
      /<h1([^>]*\bdata-view-heading\b[^>]*)>([\s\S]*?)<\/h1>/g,
      '<h2$1>$2</h2>'
    );
    const viewMarker = `<section class="view" id="${route.viewId}">`;
    const idx = html.indexOf(viewMarker);
    if (idx !== -1) {
      const before = html.slice(0, idx);
      const after = `<section class="view on" id="${route.viewId}">` + html.slice(idx + viewMarker.length);
      const replacedAfter = after.replace(
        /<h2([^>]*\bdata-view-heading\b[^>]*)>([\s\S]*?)<\/h2>/,
        '<h1$1>$2</h1>'
      );
      html = before + replacedAfter;
    }
  }

  return html;
}

export function syncAllRouteHtml(rootDir = ROOT, baseHtmlOverride = null) {
  const stats = readCatalogueStats(rootDir);
  const baseHtml = baseHtmlOverride ?? fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const routes = getRoutes(stats);
  for (const route of routes) {
    const outPath = path.join(rootDir, route.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, buildRouteHtml(baseHtml, route, stats), 'utf8');
  }
  return { stats, routes };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const { stats, routes } = syncAllRouteHtml(ROOT);
  console.log(`Synced live catalogue counts from catalogue-data.js: ${stats.slabsFormatted} slabs across ${stats.albumsFormatted} albums`);
  for (const r of routes) {
    console.log(`Generated ${r.out} (${r.viewId}, robots: ${r.robots})`);
  }
}
