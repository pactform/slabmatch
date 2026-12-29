#!/usr/bin/env node
/**
 * Build Structured Stone Visual Tags (cpanel-api/slab-tags.json) for all unique
 * SlabMatch albums using Google Gemini Vision (gemini-3.5-flash-lite).
 *
 * Usage (cmd):
 *   set GEMINI_API_KEY=AIza...
 *   node scripts/build-slab-tags.mjs
 *
 * Resumable: saves progress every 10 albums to cpanel-api/slab-tags.partial.json.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const API_KEY = (process.env.GEMINI_API_KEY || '').trim();
if (!API_KEY) {
  console.error('ERROR: Set GEMINI_API_KEY environment variable first.');
  process.exit(1);
}

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const OUT_FILE = path.join(ROOT, 'cpanel-api', 'slab-tags.json');
const PARTIAL_FILE = path.join(ROOT, 'cpanel-api', 'slab-tags.partial.json');

const TAG_PROMPT = `You are a senior natural stone geologist tagging a stone slab photo for an architectural visual search engine.
Inspect ONLY the stone slab itself (ignore steel racks, floor, walls, or background). Mentally ignore warm/cool showroom lighting cast and judge the TRUE physical stone colors.

Return ONLY valid JSON with these exact 8 fields using ONLY the allowed enum values:
{
  "base_color": "pure_white | warm_white_cream | light_grey | charcoal_black | beige_sand | emerald_green | jade_aqua | blue_grey | rose_pink | violet_purple | brown_bronze",
  "vein_color": "none | black_charcoal | cool_grey | gold_amber | brown_rust | white | green_jade | violet_burgundy | pink_rose | multi_color",
  "pattern_type": "linear_veined | webbed_net | brecciated_chunky | cloudy_watercolor | banded_layered | speckled_granular",
  "vein_density": "minimal | moderate | heavy_dramatic",
  "vein_direction": "diagonal | horizontal | vertical | flowing_organic | chaotic_random",
  "color_distribution": "uniform_base | soft_gradient | zoned_patches | high_contrast_islands",
  "translucency": "opaque | semi_translucent_quartz | translucent_backlit",
  "contrast_level": "low_subtle | medium | high_bold"
}`;

function loadUniqueAlbums() {
  const code = fs.readFileSync(path.join(ROOT, 'catalogue-data.js'), 'utf8');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const rows = Array.isArray(ctx.window.CATALOGUE_SLABS) ? ctx.window.CATALOGUE_SLABS : [];
  const byAlbum = new Map();
  for (const s of rows) {
    if (!s || !s.c) continue;
    const albumCode = s.album ? String(s.album) : String(s.c).replace(/-\d{2}$/, '');
    if (byAlbum.has(albumCode)) continue;
    const relImg = String(s.img || (Array.isArray(s.imgs) ? s.imgs[0] : '') || '').replace(/^\/+/, '');
    if (!relImg) continue;
    const thumb = path.join(ROOT, relImg.replace(/^catalogue\//, 'catalogue-thumbs/'));
    const full = path.join(ROOT, relImg);
    const filePath = fs.existsSync(thumb) ? thumb : (fs.existsSync(full) ? full : null);
    if (!filePath) continue;
    byAlbum.set(albumCode, { albumCode, name: s.n || '', img: relImg, filePath });
  }
  return Array.from(byAlbum.values());
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function tagOne(item) {
  const buf = fs.readFileSync(item.filePath);
  const ext = path.extname(item.filePath).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
  const b64 = buf.toString('base64');

  for (let attempt = 0; attempt < 8; attempt++) {
    const model = MODELS[attempt % MODELS.length];
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': API_KEY,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: TAG_PROMPT }, { inline_data: { mime_type: mimeType, data: b64 } }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
          }),
        }
      );
      if (resp.status === 429 || resp.status >= 500) {
        const wait = resp.status === 429 ? Math.min(60000, 12000 * (attempt + 1)) : 3000;
        console.warn(`[${item.albumCode}] ${model} HTTP ${resp.status}, waiting ${Math.round(wait / 1000)}s...`);
        await sleep(wait);
        continue;
      }
      if (!resp.ok) {
        const t = await resp.text().catch(() => '');
        throw new Error(`HTTP ${resp.status}: ${t.slice(0, 140)}`);
      }
      const json = await resp.json();
      const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      const parsed = JSON.parse(cleaned);
      if (parsed && parsed.base_color && parsed.vein_color && parsed.pattern_type) {
        return parsed;
      }
    } catch (err) {
      if (attempt === 7) throw err;
      await sleep(3000);
    }
  }
  throw new Error(`Failed tagging ${item.albumCode}`);
}

async function main() {
  const albums = loadUniqueAlbums();
  console.log(`Found ${albums.length} unique slab albums to tag.`);

  const tags = {};
  for (const cacheFile of [OUT_FILE, PARTIAL_FILE]) {
    if (fs.existsSync(cacheFile)) {
      try {
        const prev = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (prev && prev.tags) {
          for (const [k, v] of Object.entries(prev.tags)) {
            if (k !== 'SM') tags[k] = v;
          }
        }
      } catch {}
    }
  }
  if (Object.keys(tags).length) {
    console.log(`Resuming from ${Object.keys(tags).length} cached album tags.`);
  }

  const todo = albums.filter((a) => !tags[a.albumCode]);
  console.log(`Remaining to tag: ${todo.length}`);

  let doneSinceSave = 0;
  for (let i = 0; i < todo.length; i++) {
    const alb = todo[i];
    const t = await tagOne(alb);
    tags[alb.albumCode] = t;
    doneSinceSave++;
    if (doneSinceSave >= 10 || i === todo.length - 1) {
      doneSinceSave = 0;
      fs.writeFileSync(PARTIAL_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), tags }, null, 2));
      console.log(`Progress: ${Object.keys(tags).length}/${albums.length} (${Math.round((Object.keys(tags).length / albums.length) * 100)}%) — last: ${alb.albumCode} (${t.base_color} / ${t.vein_color})`);
    }
    await sleep(600);
  }

  fs.writeFileSync(OUT_FILE, JSON.stringify({ version: 1, model: MODELS[0], generatedAt: new Date().toISOString(), count: Object.keys(tags).length, tags }));
  if (fs.existsSync(PARTIAL_FILE)) fs.unlinkSync(PARTIAL_FILE);
  console.log(`DONE! Saved ${Object.keys(tags).length} album tags to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
