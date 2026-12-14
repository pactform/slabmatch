#!/usr/bin/env node
/**
 * Generates GitHub Pages static route entry points and sitemap.xml from root index.html.
 * Keeps root index.html as the single source of truth so page content is never duplicated manually.
 * Usage: node scripts/sync-routes.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const baseUrl = 'https://slabmatch.online';

const ROUTES = [
  { dir: '',                path: '/',                title: 'SlabMatch',                  priority: '1.0' },
  { dir: 'stone-slabs',     path: '/stone-slabs/',    title: 'Stone Slabs · SlabMatch',    priority: '0.9' },
  { dir: 'stone-tabletops', path: '/stone-tabletops/',title: 'Stone Tabletops · SlabMatch',priority: '0.8' },
  { dir: 'slab-offers',     path: '/slab-offers/',    title: 'Slab Offers · SlabMatch',    priority: '0.8' },
  { dir: 'projects',        path: '/projects/',       title: 'Projects · SlabMatch',       priority: '0.8' },
  { dir: 'production',      path: '/production/',     title: 'Production · SlabMatch',     priority: '0.8' },
  { dir: 'about',           path: '/about/',          title: 'About · SlabMatch',          priority: '0.8' },
  { dir: 'inquiry',         path: '/inquiry/',        title: 'Inquiry · SlabMatch',        priority: '0.7' },
  { dir: 'samples',         path: '/samples/',        title: 'Request Samples · SlabMatch',priority: '0.7' },
];

const rootHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

function renderForRoute(html, route) {
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${route.title}</title>`);
  out = out.replace(
    /<link\s+rel="canonical"\s+href="[^"]*">/,
    `<link rel="canonical" href="${baseUrl}${route.path}">`
  );
  return out;
}

for (const r of ROUTES) {
  if (!r.dir) continue;
  const dirPath = path.join(rootDir, r.dir);
  fs.mkdirSync(dirPath, { recursive: true });
  fs.writeFileSync(path.join(dirPath, 'index.html'), renderForRoute(rootHtml, r), 'utf8');
  console.log(`Generated /${r.dir}/index.html`);
}

/* Generate 404.html fallback so transient SPA paths or typos never hit a raw GitHub 404 */
fs.writeFileSync(path.join(rootDir, '404.html'), rootHtml, 'utf8');
console.log('Generated /404.html');

/* Generate sitemap.xml */
const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${ROUTES.map((r) => `  <url>
    <loc>${baseUrl}${r.path}</loc>
    <lastmod>${today}</lastmod>
    <priority>${r.priority}</priority>
  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(rootDir, 'sitemap.xml'), sitemap, 'utf8');
console.log('Generated /sitemap.xml');
