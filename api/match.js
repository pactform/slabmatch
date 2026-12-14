import fs from 'node:fs';
import path from 'node:path';

let cachedEmb = null;
function loadEmbeddings() {
  if (cachedEmb) return cachedEmb;
  const embPath = path.join(process.cwd(), 'cpanel-api', 'slab-embeddings.json');
  if (!fs.existsSync(embPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(embPath, 'utf8'));
  if (!parsed || !Array.isArray(parsed.slabs) || !parsed.slabs.length) return null;
  cachedEmb = parsed;
  return cachedEmb;
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
}

export default async function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const apiKey = (process.env.JINA_API_KEY || '').trim();
  const embData = loadEmbeddings();

  if (req.method === 'GET') {
    const count = embData ? embData.slabs.length : 0;
    return res.status(200).json({
      ok: Boolean(apiKey && count > 0),
      engine: 'jina-clip-v2',
      hasApiKey: Boolean(apiKey),
      embeddingsLoaded: count,
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ engine: 'client-fallback', error: 'Method not allowed' });
  }

  if (!apiKey || !embData) {
    return res.status(200).json({
      engine: 'client-fallback',
      reason: !apiKey ? 'missing_api_key' : 'missing_embeddings',
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = null;
    }
  }

  const imageDataUrl = body && typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(imageDataUrl)) {
    return res.status(200).json({ engine: 'client-fallback', reason: 'invalid_image' });
  }

  const dims = Number(embData.dimensions) || 512;
  const model = embData.model || 'jina-clip-v2';

  try {
    const jinaResp = await fetch('https://api.jina.ai/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        dimensions: dims,
        normalized: true,
        embedding_type: 'float',
        input: [{ image: imageDataUrl }],
      }),
    });

    if (!jinaResp.ok) {
      const detail = await jinaResp.text().catch(() => '');
      return res.status(200).json({
        engine: 'client-fallback',
        reason: 'upstream_error',
        status: jinaResp.status,
        detail: detail.slice(0, 160),
      });
    }

    const jina = await jinaResp.json();
    const rawVec = jina?.data?.[0]?.embedding;
    if (!Array.isArray(rawVec) || rawVec.length !== dims) {
      return res.status(200).json({ engine: 'client-fallback', reason: 'bad_embedding' });
    }

    // L2-normalize query vector
    let normSq = 0;
    const qVec = new Float64Array(dims);
    for (let i = 0; i < dims; i++) {
      const v = Number(rawVec[i]) || 0;
      qVec[i] = v;
      normSq += v * v;
    }
    const norm = normSq > 0 ? Math.sqrt(normSq) : 1;
    for (let i = 0; i < dims; i++) qVec[i] /= norm;

    // Best-matching photo per slab code across all 1,325 album photos
    const bestByCode = new Map();
    for (const slab of embData.slabs) {
      if (!slab || !slab.c || !Array.isArray(slab.v) || slab.v.length !== dims) continue;
      let dot = 0;
      const sv = slab.v;
      for (let i = 0; i < dims; i++) dot += qVec[i] * sv[i];
      const prev = bestByCode.get(slab.c);
      if (!prev || dot > prev.sim) {
        bestByCode.set(slab.c, {
          code: String(slab.c),
          name: String(slab.n || ''),
          img: String(slab.img || ''),
          sim: dot,
        });
      }
    }

    const scored = [...bestByCode.values()].sort((a, b) => b.sim - a.sim);
    const seenFam = new Set();
    const top = [];
    for (const item of scored) {
      const fam = item.name.split('|')[0].replace(/\s+\d+\s*$/, '').trim().toLowerCase();
      if (fam && seenFam.has(fam)) continue;
      if (fam) seenFam.add(fam);
      const sim = item.sim;
      const score = Math.round(Math.max(60, Math.min(98, 60 + ((sim - 0.45) / 0.45) * 38)));
      let reason = 'Matching color palette';
      if (sim >= 0.80) reason = 'Very close veining & tone';
      else if (sim >= 0.70) reason = 'Strong visual pattern match';
      else if (sim >= 0.60) reason = 'Similar stone character';
      top.push({
        code: item.code,
        matchedImg: item.img,
        score,
        similarity: Number(sim.toFixed(4)),
        reason,
      });
      if (top.length >= 4) break;
    }

    if (!top.length) {
      return res.status(200).json({ engine: 'client-fallback', reason: 'no_matches' });
    }

    return res.status(200).json({
      engine: 'jina-clip-v2',
      matches: top,
    });
  } catch (err) {
    return res.status(200).json({
      engine: 'client-fallback',
      reason: 'exception',
      detail: String(err?.message || err).slice(0, 160),
    });
  }
}
