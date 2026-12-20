#!/usr/bin/env node
/**
 * Generate route-specific static HTML entry files from root `index.html`
 * for GitHub Pages SEO, social share cards, and single-H1 semantic markup.
 *
 * Updates `404.html` and every sub-route listed in `sitemap.xml`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const BASE_HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const ROUTES = [
  {
    out: '404.html',
    url: 'https://slabmatch.online/',
    viewId: 'home',
    title: 'SlabMatch – Match a Photo to Available Marble Slabs',
    description:
      'Upload a room or stone photo to match real, available marble slabs from our factory library. Direct sourcing, dry-lay QC, and worldwide export.',
  },
  {
    out: 'stone-slabs/index.html',
    url: 'https://slabmatch.online/stone-slabs/',
    viewId: 'inventory',
    title: 'Stone Slabs Catalogue · SlabMatch',
    description:
      'Browse and filter 1,257 natural marble, quartzite, travertine, and jadeite slabs across 159 albums with live availability and direct inquiry selection.',
  },
  {
    out: 'stone-tabletops/index.html',
    url: 'https://slabmatch.online/stone-tabletops/',
    viewId: 'tabletops',
    title: 'Stone Tabletops · SlabMatch',
    description:
      'Request custom-cut natural marble and travertine tabletops fabricated to your dimensions with steel or oak bases from our live slab library.',
  },
  {
    out: 'slab-offers/index.html',
    url: 'https://slabmatch.online/slab-offers/',
    viewId: 'offers',
    title: 'Limited Offer Slabs · SlabMatch',
    description:
      'Request current discounted end-of-block and clearance marble lots directly from our partner factory floors before public listing.',
  },
  {
    out: 'projects/index.html',
    url: 'https://slabmatch.online/projects/',
    viewId: 'cases',
    title: 'Client Projects · SlabMatch',
    description:
      'Explore completed residential, hospitality, and commercial projects supplied with SlabMatch marble slabs, feature walls, and custom stonework.',
  },
  {
    out: 'production/index.html',
    url: 'https://slabmatch.online/production/',
    viewId: 'production',
    title: 'Stone Production & QC · SlabMatch',
    description:
      'See our end-to-end stone fabrication process: digital block scanning, cut-to-size milling, physical dry-lay video QC, and export crating.',
  },
  {
    out: 'about/index.html',
    url: 'https://slabmatch.online/about/',
    viewId: 'about',
    title: 'About SlabMatch – Direct Quarry Stone Sourcing',
    description:
      'Learn how SlabMatch sources, inspects, and exports natural marble directly from quarries and stone markets in Italy, Spain, Turkey, and China.',
  },
  {
    out: 'inquiry/index.html',
    url: 'https://slabmatch.online/inquiry/',
    viewId: 'inquiry',
    title: 'Project Inquiry · SlabMatch',
    description:
      'Submit your selected marble slabs, project dimensions, and delivery details to receive availability confirmation and a direct quote.',
  },
  {
    out: 'samples/index.html',
    url: 'https://slabmatch.online/samples/',
    viewId: 'samples',
    title: 'Request Free Stone Samples · SlabMatch',
    description:
      'Request free natural stone samples from SlabMatch for genuine architectural, interior design, and builder projects. Courier paid by buyer.',
  },
];

function escapeAttr(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function buildRouteHtml(base, route) {
  let html = base;
  const safeTitle = route.title;
  const safeDesc = escapeAttr(route.description);

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`);
  html = html.replace(
    /<meta name="description" content="[^"]*">/,
    `<meta name="description" content="${safeDesc}">`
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

  // Demote any existing H1[data-view-heading] to H2, then promote ONLY this route's heading to H1
  if (route.viewId !== 'home') {
    html = html.replace(
      /<h1([^>]*\bdata-view-heading\b[^>]*)>([\s\S]*?)<\/h1>/g,
      '<h2$1>$2</h2>'
    );
    const viewMarker = `<section class="view" id="${route.viewId}">`;
    const idx = html.indexOf(viewMarker);
    if (idx !== -1) {
      const before = html.slice(0, idx);
      const after = html.slice(idx);
      const replacedAfter = after.replace(
        /<h2([^>]*\bdata-view-heading\b[^>]*)>([\s\S]*?)<\/h2>/,
        '<h1$1>$2</h1>'
      );
      html = before + replacedAfter;
    }
  }

  return html;
}

for (const route of ROUTES) {
  const outPath = path.join(ROOT, route.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buildRouteHtml(BASE_HTML, route), 'utf8');
  console.log(`Generated ${route.out} (${route.viewId})`);
}
