import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import matchApiHandler from './api/match.js';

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

app.use(express.text({ type: 'text/plain', limit: '15mb' }));
app.use(express.json({ limit: '15mb' }));

app.all('/api/match', async (req, res) => {
  if (process.env.JINA_API_KEY) {
    return matchApiHandler(req, res);
  }
  if (req.method === 'GET') {
    return res.json({
      ok: Boolean(process.env.GEMINI_API_KEY),
      engine: 'slabmatch-4stage-gemini',
      pipeline: ['locate-stone', 'recognize-type', 'match-inventory', 'check-availability'],
    });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ engine: 'client-fallback', error: 'Method not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const { imageDataUrl, catalog } = body || {};
  if (!apiKey || !imageDataUrl || !Array.isArray(catalog) || !catalog.length) {
    return res.json({ engine: 'client-fallback' });
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(imageDataUrl);
  if (!match) {
    return res.json({ engine: 'client-fallback' });
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Data = match[2];
  const catalogList = catalog
    .map((s) => `- ${s.c}: ${s.n} (type: ${s.k}, tone: ${s.tone || 'natural'}, available: ${s.available === false ? 'no' : 'yes'})`)
    .join('\n');

  const prompt = `You are a senior natural stone geologist & SlabMatch architectural specialist.
Follow this strict 4-stage workflow — NEVER blindly match room furniture, cabinets, wood floors, or people:
STAGE 1: Study the photo and locate WHERE the natural stone surface is. If there is no genuine natural stone surface visible, set hasStone to false.
STAGE 2: Analyze ONLY the isolated natural stone surface to identify its geological/trade type, stone variety/style, color tone family, veining style, and finish.
STAGE 3: Match ONLY against the SlabMatch inventory list below based on recognized stone type, variety, tone family, and veining similarity.
STAGE 4: Respect availability status from the list (prefer available slabs, and note if a close visual match is unavailable).

SlabMatch Inventory:
${catalogList}

Return ONLY valid JSON with this exact schema:
{
  "stage1": {
    "hasStone": true,
    "confidence": 0.92,
    "box": [0.15, 0.20, 0.85, 0.80],
    "surfaceContext": "Kitchen island countertop",
    "reason": "Isolated the marble island countertop surface"
  },
  "stage2": {
    "stoneType": "Natural Marble",
    "recognizedVariety": "Calacatta Gold",
    "toneFamily": "White",
    "veiningStyle": "Bold dramatic veining",
    "finish": "Polished",
    "dominantTones": ["warm white", "gold", "silver grey"],
    "summary": "Natural Marble (Calacatta Gold style) · White tone · bold dramatic veining"
  },
  "matches": [
    { "code": "EXACT_CODE_FROM_LIBRARY", "score": 95, "reason": "short 4-7 word match reason" }
  ]
}
Rules:
- If stage1.hasStone is false, return an empty matches array [] and explain why in stage1.reason.
- Pick up to 8 unique codes strictly from the inventory list above, ordered from closest match to least.
- stage2.toneFamily must be one of: White, Warm, Green, Dark.`;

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
            temperature: 0.15,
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
    const stage1Raw = parsed.stage1 || {};
    const hasStone = stage1Raw.hasStone !== false;
    const stage1 = {
      hasStone,
      confidence: Number(stage1Raw.confidence) || (hasStone ? 0.85 : 0.2),
      box: Array.isArray(stage1Raw.box) && stage1Raw.box.length === 4 ? stage1Raw.box : [0.08, 0.08, 0.92, 0.92],
      regionLabel: 'AI-located stone surface',
      surfaceContext: String(stage1Raw.surfaceContext || 'Natural stone surface'),
      candidatesEvaluated: 1,
      reason: String(stage1Raw.reason || (hasStone ? 'Natural stone surface isolated' : 'No natural stone surface detected in this photo.')),
    };

    if (!hasStone) {
      return res.json({
        engine: 'slabmatch-4stage-gemini',
        stage1,
        stage2: null,
        stage3: { scannedPhotos: catalog.length, scannedAlbums: catalog.length, candidateCount: 0 },
        stage4: { checkedLive: false, totalMatched: 0, availableCount: 0, unavailableCount: 0, summary: 'No natural stone detected' },
        matches: [],
      });
    }

    const catMap = new Map(catalog.map((s) => [s.c, s]));
    const seen = new Set();
    const rawMatches = (Array.isArray(parsed.matches) ? parsed.matches : [])
      .filter((m) => m && catMap.has(m.code) && !seen.has(m.code) && seen.add(m.code))
      .slice(0, 8)
      .map((m) => {
        const item = catMap.get(m.code);
        const available = item.available !== false;
        return {
          code: m.code,
          score: Math.max(55, Math.min(99, Math.round(Number(m.score) || 80))),
          reason: typeof m.reason === 'string' ? m.reason.slice(0, 80) : '',
          available,
          availabilityStatus: available ? 'available' : 'unavailable',
          availabilityLabel: available ? 'Available in stock' : 'Currently unavailable',
        };
      });

    // Stage 4: prioritize available lots first
    const ordered = [
      ...rawMatches.filter((m) => m.available),
      ...rawMatches.filter((m) => !m.available),
    ];

    if (!ordered.length) {
      return res.json({ engine: 'client-fallback' });
    }
    const availCount = ordered.filter((m) => m.available).length;
    const unavailCount = ordered.length - availCount;

    return res.json({
      engine: 'slabmatch-4stage-gemini',
      stage1,
      stage2: parsed.stage2 || {
        stoneType: 'Natural Stone',
        recognizedVariety: 'Natural Marble',
        toneFamily: 'Warm',
        veiningStyle: 'Natural veining',
        finish: 'Polished',
        dominantTones: ['ivory', 'sand', 'taupe'],
      },
      stage3: {
        scannedPhotos: catalog.length,
        scannedAlbums: catalog.length,
        candidateCount: ordered.length,
        summary: `Matched ${ordered.length} closest lots across ${catalog.length} inventory items`,
      },
      stage4: {
        checkedLive: false,
        totalMatched: ordered.length,
        availableCount: availCount,
        unavailableCount: unavailCount,
        summary: availCount > 0
          ? `${availCount} of ${ordered.length} matched lots available in stock`
          : 'Closest matches currently unavailable — sourcing on request',
      },
      matches: ordered,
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
