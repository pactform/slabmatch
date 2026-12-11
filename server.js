import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
]);

app.use((req, res, next) => {
  const normalizedPath = path.posix.normalize(req.path);
  if (
    BLOCKED_PATHS.has(normalizedPath) ||
    normalizedPath.startsWith('/node_modules') ||
    normalizedPath.split('/').some((seg) => seg.startsWith('.') && seg.length > 1)
  ) {
    return res.status(404).end();
  }
  next();
});

app.use(express.json({ limit: '15mb' }));

app.post('/api/match', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  const { imageDataUrl, catalog } = req.body || {};
  if (!apiKey || !imageDataUrl || !Array.isArray(catalog) || !catalog.length) {
    return res.json({ engine: 'client-fallback' });
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(imageDataUrl);
  if (!match) {
    return res.json({ engine: 'client-fallback' });
  }
  const [, mimeType, base64Data] = match;
  const catalogList = catalog
    .map((s) => `- ${s.c}: ${s.n} (type: ${s.k}, tone: ${s.tone || 'natural'}, origin: ${s.origin || 'Direct stock'})`)
    .join('\n');

  const prompt = `You are a natural stone slab matching specialist for SlabMatch.
Analyze the uploaded reference photo of stone/marble/travertine/granite and rank the top 4 closest matching slabs from our library below.

Library of slabs:
${catalogList}

Return ONLY valid JSON with this exact schema:
{
  "surface": "short 2-4 word description of what is shown, e.g. White marble countertop",
  "tones": ["tone1", "tone2", "tone3"],
  "matches": [
    { "code": "EXACT_CODE_FROM_LIBRARY", "score": 95, "reason": "short 3-6 word visual match reason" }
  ]
}
Rules:
- Pick up to 4 unique codes strictly from the library list above, ordered from closest match to least.
- Scores must be integers between 60 and 98 reflecting genuine visual similarity in base color, veining pattern, and contrast.
- Tones must be 3 lowercase color words describing the stone in the photo.`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64Data } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      }
    );
    if (!response.ok) {
      return res.json({ engine: 'client-fallback' });
    }
    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.json({ engine: 'client-fallback' });
    }
    const parsed = JSON.parse(rawText);
    const validCodes = new Set(catalog.map((s) => s.c));
    const seen = new Set();
    const matches = (Array.isArray(parsed.matches) ? parsed.matches : [])
      .filter((m) => m && validCodes.has(m.code) && !seen.has(m.code) && seen.add(m.code))
      .slice(0, 4)
      .map((m) => ({
        code: m.code,
        score: Math.max(55, Math.min(99, Math.round(Number(m.score) || 80))),
        reason: typeof m.reason === 'string' ? m.reason.slice(0, 60) : '',
      }));

    if (!matches.length) {
      return res.json({ engine: 'client-fallback' });
    }
    return res.json({
      engine: 'gemini-vision',
      surface: typeof parsed.surface === 'string' && parsed.surface.trim() ? parsed.surface.trim() : 'Reference stone',
      tones: Array.isArray(parsed.tones) ? parsed.tones.slice(0, 3).map(String) : [],
      matches,
    });
  } catch {
    return res.json({ engine: 'client-fallback' });
  }
});

const ALLOWED_MAP_HOSTS = /(^|\.)(goo\.gl|google\.com|amap\.com|qq\.com|baidu\.com)$/i;

app.post('/api/resolve-map-link', async (req, res) => {
  const rawUrl = String((req.body && req.body.url) || '').trim();
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  if (!/^https?:$/i.test(parsed.protocol) || !ALLOWED_MAP_HOSTS.test(parsed.hostname)) {
    return res.status(400).json({ error: 'Unsupported map host' });
  }
  try {
    const resp = await fetch(parsed.toString(), {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
    });
    let finalUrl = resp.url || parsed.toString();
    try {
      const u = new URL(finalUrl);
      if (u.hostname.includes('consent.google.') && u.searchParams.get('continue')) {
        finalUrl = u.searchParams.get('continue');
      }
    } catch { /* ignore */ }
    return res.json({ resolvedUrl: finalUrl });
  } catch {
    return res.json({ resolvedUrl: parsed.toString() });
  }
});

app.use(express.static(__dirname, { dotfiles: 'ignore' }));

app.use((req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  next();
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
