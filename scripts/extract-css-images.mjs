#!/usr/bin/env node
/**
 * Extract embedded `data:image/*;base64,...` URIs from styles.css into /assets/css-images/.
 *
 * Usage (run once from repo root):
 *   node scripts/extract-css-images.mjs
 *
 * Conversion strategy:
 *   1. If `sharp` is installed (`npm i -D sharp`), encodes each image to optimized `.webp`.
 *   2. Else if `ffmpeg` with `libwebp` is available on PATH, encodes to `.webp`.
 *   3. Otherwise saves the decoded `.jpg`/`.png` bytes directly with zero external dependencies.
 *
 * Rewrites `styles.css` in place replacing each data URI with `url('/assets/css-images/bg-XX.ext')`
 * and prints the before/after file sizes.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const CSS_PATH = path.join(ROOT, 'styles.css');
const OUT_DIR = path.join(ROOT, 'assets', 'css-images');

const formatKB = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

async function loadSharp() {
  try {
    const mod = await import('sharp');
    return mod.default || mod;
  } catch {
    return null;
  }
}

function hasFfmpegWebp() {
  try {
    const out = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return /\blibwebp\b/.test(out);
  } catch {
    return false;
  }
}

function mimeToExt(mime) {
  const m = String(mime || '').toLowerCase();
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpg';
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/gif') return 'gif';
  return 'jpg';
}

async function main() {
  if (!fs.existsSync(CSS_PATH)) {
    console.error(`Error: styles.css not found at ${CSS_PATH}`);
    process.exit(1);
  }

  const originalCss = fs.readFileSync(CSS_PATH, 'utf8');
  const beforeBytes = Buffer.byteLength(originalCss, 'utf8');

  const dataUriRe = /url\(\s*(['"]?)(data:image\/([a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=\s]+))\1\s*\)/g;
  const matches = [...originalCss.matchAll(dataUriRe)];

  if (matches.length === 0) {
    console.log(`No embedded data:image/*;base64 URIs found in styles.css (${formatKB(beforeBytes)}).`);
    return;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const sharp = await loadSharp();
  const useFfmpegWebp = !sharp && hasFfmpegWebp();
  const encoder = sharp ? 'sharp (webp)' : useFfmpegWebp ? 'ffmpeg libwebp' : 'raw decoded bytes';
  console.log(`Found ${matches.length} embedded base64 images in styles.css. Encoder: ${encoder}`);

  let updatedCss = originalCss;
  const seenBuffers = new Map();
  let index = 0;
  let totalAssetBytes = 0;

  for (const match of matches) {
    const fullMatch = match[0];
    const mimeSubtype = match[3].toLowerCase();
    const rawBase64 = match[4].replace(/\s+/g, '');
    const buffer = Buffer.from(rawBase64, 'base64');
    const dedupeKey = `${mimeSubtype}:${rawBase64}`;

    let publicPath = seenBuffers.get(dedupeKey);
    if (!publicPath) {
      index += 1;
      const num = String(index).padStart(2, '0');
      const fallbackExt = mimeToExt(`image/${mimeSubtype}`);

      if (sharp) {
        const fileName = `bg-${num}.webp`;
        const outPath = path.join(OUT_DIR, fileName);
        await sharp(buffer).webp({ quality: 82, effort: 4 }).toFile(outPath);
        totalAssetBytes += fs.statSync(outPath).size;
        publicPath = `/assets/css-images/${fileName}`;
      } else if (useFfmpegWebp && fallbackExt !== 'gif') {
        const tmpIn = path.join(OUT_DIR, `.tmp-${num}.${fallbackExt}`);
        const fileName = `bg-${num}.webp`;
        const outPath = path.join(OUT_DIR, fileName);
        fs.writeFileSync(tmpIn, buffer);
        try {
          execFileSync(
            'ffmpeg',
            ['-y', '-loglevel', 'error', '-i', tmpIn, '-c:v', 'libwebp', '-q:v', '82', '-compression_level', '4', outPath],
            { stdio: ['ignore', 'ignore', 'pipe'] }
          );
          totalAssetBytes += fs.statSync(outPath).size;
          publicPath = `/assets/css-images/${fileName}`;
        } catch {
          const rawFileName = `bg-${num}.${fallbackExt}`;
          const rawOutPath = path.join(OUT_DIR, rawFileName);
          fs.writeFileSync(rawOutPath, buffer);
          totalAssetBytes += buffer.length;
          publicPath = `/assets/css-images/${rawFileName}`;
        } finally {
          if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn);
        }
      } else {
        const fileName = `bg-${num}.${fallbackExt}`;
        const outPath = path.join(OUT_DIR, fileName);
        fs.writeFileSync(outPath, buffer);
        totalAssetBytes += buffer.length;
        publicPath = `/assets/css-images/${fileName}`;
      }

      seenBuffers.set(dedupeKey, publicPath);
      console.log(`  saved ${publicPath} (${formatKB(fs.statSync(path.join(ROOT, publicPath)).size)})`);
    }

    updatedCss = updatedCss.replace(fullMatch, `url('${publicPath}')`);
  }

  fs.writeFileSync(CSS_PATH, updatedCss, 'utf8');
  const afterBytes = Buffer.byteLength(updatedCss, 'utf8');
  const savedBytes = beforeBytes - afterBytes;
  const pct = ((savedBytes / beforeBytes) * 100).toFixed(1);

  console.log('\n--- Summary ---');
  console.log(`Extracted files : ${index} (${formatKB(totalAssetBytes)} total in /assets/css-images/)`);
  console.log(`styles.css before: ${formatKB(beforeBytes)}`);
  console.log(`styles.css after : ${formatKB(afterBytes)}`);
  console.log(`Reduction        : ${formatKB(savedBytes)} (-${pct}%)`);
}

main().catch((err) => {
  console.error('Extraction failed:', err);
  process.exit(1);
});
