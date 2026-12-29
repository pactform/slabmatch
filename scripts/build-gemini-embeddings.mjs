#!/usr/bin/env node
/**
 * Build Google Gemini Multimodal Embeddings (gemini-embedding-2) for all SlabMatch slabs.
 *
 * Usage (PowerShell):
 *   $env:GEMINI_API_KEY="AIza..."
 *   node scripts/build-gemini-embeddings.mjs
 *
 * Resumable: saves progress to cpanel-api/slab-embeddings-gemini.partial.json every 25 slabs,
 * then writes cpanel-api/slab-embeddings.json atomically on completion.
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

const MODEL = 'gemini-embedding-2';
const DIMS = 768;
const BATCH_SIZE = 10;
const CONCURRENCY = 1;
const INTER_BATCH_DELAY_MS = 6500;
const OUT_FILE = path.join(ROOT, 'cpanel-api', 'slab-embeddings.json');
const PARTIAL_FILE = path.join(ROOT, 'cpanel-api', 'slab-embeddings-gemini.partial.json');

function loadCatalogueSlabs() {
  const code = fs.readFileSync(path.join(ROOT, 'catalogue-data.js'), 'utf8');
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return Array.isArray(ctx.window.CATALOGUE_SLABS) ? ctx.window.CATALOGUE_SLABS : [];
}

function l2Normalize(vec) {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = sumSq > 0 ? Math.sqrt(sumSq) : 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

function resolveThumbPath(relImg) {
  const clean = String(relImg || '').replace(/^\/+/, '');
  const thumb = path.join(ROOT, clean.replace(/^catalogue\//, 'catalogue-thumbs/'));
  if (fs.existsSync(thumb)) return thumb;
  const full = path.join(ROOT, clean);
  if (fs.existsSync(full)) return full;
  return null;
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function embedBatch(items) {
  const requests = items.map((it) => {
    const buf = fs.readFileSync(it.filePath);
    const ext = path.extname(it.filePath).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : 'image/jpeg');
    return {
      model: `models/${MODEL}`,
      content: { parts: [{ inline_data: { mime_type: mimeType, data: buf.toString('base64') } }] },
      outputDimensionality: DIMS,
    };
  });

  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:batchEmbedContents`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': API_KEY,
          },
          body: JSON.stringify({ requests }),
        }
      );
      if (resp.status === 429 || resp.status >= 500) {
        const wait = resp.status === 429 ? Math.min(65000, 15000 * (attempt + 1)) : 3000 * (attempt + 1);
        console.warn(`Rate/server HTTP ${resp.status}, waiting ${Math.round(wait / 1000)}s before retry...`);
        await sleep(wait);
        continue;
      }
      if (!resp.ok) {
        const errTxt = await resp.text();
        throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 200)}`);
      }
      const json = await resp.json();
      const rows = Array.isArray(json?.embeddings) ? json.embeddings : [];
      if (rows.length !== items.length) throw new Error(`Count mismatch: ${rows.length} vs ${items.length}`);
      return rows.map((r) => l2Normalize(r.values || []));
    } catch (err) {
      if (attempt === 11) throw err;
      await sleep(5000 * (attempt + 1));
    }
  }
  throw new Error('Exhausted retries on Gemini batchEmbedContents');
}

async function main() {
  const albums = loadCatalogueSlabs();
  const tasks = [];
  for (const alb of albums) {
    const imgs = Array.isArray(alb.imgs) && alb.imgs.length ? alb.imgs : (alb.img ? [alb.img] : []);
    for (const img of imgs) {
      const fp = resolveThumbPath(img);
      if (!fp) continue;
      tasks.push({ c: alb.c, n: alb.n, img: String(img).replace(/^\/+/, ''), filePath: fp });
    }
  }
  console.log(`Found ${tasks.length} slab photos across ${albums.length} albums.`);

  const doneMap = new Map();
  if (fs.existsSync(PARTIAL_FILE)) {
    try {
      const prev = JSON.parse(fs.readFileSync(PARTIAL_FILE, 'utf8'));
      if (prev.model === MODEL && prev.dims === DIMS && Array.isArray(prev.slabs)) {
        for (const s of prev.slabs) doneMap.set(s.img, s);
        console.log(`Resuming from ${doneMap.size} cached ${MODEL} embeddings.`);
      }
    } catch {}
  }

  const todo = tasks.filter((t) => !doneMap.has(t.img));
  console.log(`Remaining to embed: ${todo.length}`);

  let processed = 0;
  for (let i = 0; i < todo.length; i += BATCH_SIZE * CONCURRENCY) {
    const batches = [];
    for (let j = 0; j < CONCURRENCY; j++) {
      const slice = todo.slice(i + j * BATCH_SIZE, i + (j + 1) * BATCH_SIZE);
      if (slice.length) batches.push(slice);
    }
    const results = await Promise.all(batches.map((b) => embedBatch(b)));
    for (let bi = 0; bi < batches.length; bi++) {
      for (let k = 0; k < batches[bi].length; k++) {
        const item = batches[bi][k];
        doneMap.set(item.img, { c: item.c, n: item.n, img: item.img, v: results[bi][k] });
      }
    }
    processed += batches.reduce((s, b) => s + b.length, 0);
    if (processed % 20 < BATCH_SIZE * CONCURRENCY || i + BATCH_SIZE * CONCURRENCY >= todo.length) {
      fs.writeFileSync(PARTIAL_FILE, JSON.stringify({ model: MODEL, dims: DIMS, slabs: Array.from(doneMap.values()) }));
      console.log(`Progress: ${doneMap.size}/${tasks.length} (${Math.round((doneMap.size / tasks.length) * 100)}%)`);
    }
    await sleep(INTER_BATCH_DELAY_MS);
  }

  const orderedSlabs = tasks.map((t) => doneMap.get(t.img)).filter(Boolean);
  fs.writeFileSync(OUT_FILE, JSON.stringify({ model: MODEL, dimensions: DIMS, generatedAt: new Date().toISOString(), slabs: orderedSlabs }));
  if (fs.existsSync(PARTIAL_FILE)) fs.unlinkSync(PARTIAL_FILE);
  console.log(`DONE! Saved ${orderedSlabs.length} ${MODEL} (${DIMS}-dim) embeddings to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
