import fs from 'node:fs';
import path from 'node:path';

const LIVE_CATALOG_URL = 'https://designvault.org/slabmatch-api/api.php';
const LIVE_CACHE_TTL_MS = 60_000;

let cachedEmb = null;
let cachedCatalogMap = null;
let cachedTextBank = null; // { model, dims, bank }
let cachedLiveStatus = { ts: 0, map: null, ok: false };

/* -------------------------------------------------------------------------- */
/*  Data loaders (embeddings, static catalog metadata, live availability)     */
/* -------------------------------------------------------------------------- */

function loadEmbeddings() {
  if (cachedEmb) return cachedEmb;
  const embPath = path.join(process.cwd(), 'cpanel-api', 'slab-embeddings.json');
  if (!fs.existsSync(embPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(embPath, 'utf8'));
  if (!parsed || !Array.isArray(parsed.slabs) || !parsed.slabs.length) return null;
  cachedEmb = parsed;
  return cachedEmb;
}

function loadStaticCatalogMap() {
  if (cachedCatalogMap) return cachedCatalogMap;
  const map = new Map();
  try {
    const catPath = path.join(process.cwd(), 'catalogue-data.js');
    if (fs.existsSync(catPath)) {
      const raw = fs.readFileSync(catPath, 'utf8');
      const idx = raw.indexOf('[');
      const end = raw.lastIndexOf(']');
      if (idx !== -1 && end > idx) {
        const list = JSON.parse(raw.slice(idx, end + 1));
        for (const item of list) {
          if (item && item.c) map.set(String(item.c), item);
        }
      }
    }
  } catch {
    // Non-fatal: fall back to inferred metadata from slab-embeddings.json
  }
  cachedCatalogMap = map;
  return map;
}

async function fetchLiveAvailabilityMap() {
  const now = Date.now();
  if (cachedLiveStatus.map && now - cachedLiveStatus.ts < LIVE_CACHE_TTL_MS) {
    return { map: cachedLiveStatus.map, live: cachedLiveStatus.ok };
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 2500) : null;
  try {
    const resp = await fetch(LIVE_CATALOG_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: ctrl ? ctrl.signal : undefined,
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const map = new Map();
    if (data && data.ok && Array.isArray(data.suppliers)) {
      for (const r of data.suppliers) {
        if (!r || r.category !== '__catalogue__') continue;
        const code = String(r.code || '').trim();
        if (!code) continue;
        let meta = {};
        if (typeof r.products === 'string' && r.products.trim().startsWith('{')) {
          try {
            meta = JSON.parse(r.products);
          } catch {
            meta = {};
          }
        }
        map.set(code, {
          hidden: Boolean(r.hidden),
          available: meta.available !== false,
          w: Number(meta.w) || null,
          h: Number(meta.h) || null,
          k: typeof meta.k === 'string' && meta.k.trim() ? meta.k.trim() : null,
          tone: typeof meta.tone === 'string' && meta.tone.trim() ? meta.tone.trim() : null,
          photoCount: Array.isArray(r.photos) ? r.photos.filter(Boolean).length : null,
        });
      }
    }
    cachedLiveStatus = { ts: now, map, ok: true };
    return { map, live: true };
  } catch {
    const fallbackMap = cachedLiveStatus.map || new Map();
    return { map: fallbackMap, live: false };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/*  Stone taxonomy & catalog enrichment                                       */
/* -------------------------------------------------------------------------- */

function inferSlabTaxonomy(code, name, staticItem) {
  const enName = String(name || '').split('|')[0].trim();
  const lower = enName.toLowerCase();
  const familyKey = enName
    .replace(/\s*[-–]\s*(unfinished|rough|narrow|small|joined).*$/i, '')
    .replace(/\s*\((rough|unfinished|leathered|joined)[^)]*\)/gi, '')
    .replace(/\s+\d+\s*$/, '')
    .trim()
    .toLowerCase();

  const isRough = /\b(unfinished|rough)\b/i.test(lower);
  const isLeathered = /\bleathered\b/i.test(lower);
  const isNarrow = /\b(narrow|strip)\b/i.test(lower);
  const isSmall = /\bsmall\b/i.test(lower);

  let tone = staticItem?.tone || '';
  if (!tone) {
    if (/\b(black|versace|nero|dark)\b/.test(lower)) tone = 'Dark';
    else if (/\b(green|jade|jadeite|emerald|aquamarine|peacock|amazon|avocado|prada|blue|mica)\b/.test(lower)) tone = 'Green';
    else if (/\b(white|calacatta|arabescato|panda|ice age|snow on|flying fox)\b/.test(lower)) tone = 'White';
    else tone = 'Warm';
  }

  let subType = 'marble';
  let tradeGroup = 'Natural Marble';
  if (/\bpandora\b/.test(lower)) {
    subType = 'pandora-crystalline';
    tradeGroup = 'Luxury Crystalline Stone';
  } else if (/\b(jade|jadeite|aquamarine|emerald|peacock|amazon|prada|avocado|mica|blue crystal|blue goldstone|snow mountain blue)\b/.test(lower)) {
    subType = 'jadeite-emerald';
    tradeGroup = 'Jadeite & Emerald Stone';
  } else if (/\b(travertine)\b/.test(lower)) {
    subType = 'travertine';
    tradeGroup = 'Travertine';
  } else if (/\b(bulgari|fendi pink|rouge pink|monet|picasso|brescia|patek|venice brown)\b/.test(lower)) {
    subType = 'accent-marble';
    tradeGroup = 'Luxury Accent Marble';
  } else if (/\b(versace black|black)\b/.test(lower)) {
    subType = 'dark-marble';
    tradeGroup = 'Dark Marble';
  } else if (/\b(calacatta|arabescato|fendi white|panda white|ice age|snow|carrara)\b/.test(lower)) {
    subType = 'white-marble';
    tradeGroup = 'White Marble';
  }

  return {
    code,
    enName,
    familyKey,
    tone,
    subType,
    tradeGroup,
    isRough,
    isLeathered,
    isNarrow,
    isSmall,
    w: Number(staticItem?.w) || 300,
    h: Number(staticItem?.h) || 180,
    k: staticItem?.k || 'Marble',
    photoCount: Array.isArray(staticItem?.imgs) ? staticItem.imgs.length : 1,
  };
}

/* -------------------------------------------------------------------------- */
/*  Stage 1 & Stage 2 Multimodal Taxonomy Prompts (Jina CLIP v2)              */
/* -------------------------------------------------------------------------- */

const STAGE1_STONE_PROMPTS = [
  'close-up texture of natural marble stone slab with mineral veining',
  'natural quartzite, pandora luxury stone, or onyx slab surface with crystals and veins',
  'polished or honed natural stone kitchen countertop, feature wall, or vanity surface',
  'natural travertine, granite, or limestone rock slab surface',
];

const STAGE1_NON_STONE_PROMPTS = [
  'wooden furniture, oak wood flooring, wooden table, or wood grain cabinets',
  'fabric sofa, bed, curtains, clothing, carpet, or upholstered furniture',
  'human face, person, portrait, selfie, hands, or people',
  'cars, animals, pets, food, plants, sky, trees, or outdoor street scene',
  'computer screen, mobile app screenshot, text document, logo, or cartoon illustration',
  'plain solid painted drywall, white plaster ceiling, or metal kitchen appliances',
];

const STAGE1_CONTEXT_PROMPTS = [
  { id: 'raw-slab', label: 'Stone slab in showroom or warehouse', prompt: 'full natural stone slab standing on a warehouse or showroom rack' },
  { id: 'countertop', label: 'Kitchen countertop or island', prompt: 'natural marble or quartzite kitchen island countertop surface' },
  { id: 'feature-wall', label: 'Feature wall or cladding', prompt: 'bookmatched natural marble feature wall or interior stone wall cladding' },
  { id: 'vanity', label: 'Bathroom vanity or wall', prompt: 'natural stone bathroom vanity countertop or marble shower wall' },
  { id: 'tabletop', label: 'Stone dining or coffee tabletop', prompt: 'natural marble dining table top or stone coffee table surface' },
  { id: 'closeup', label: 'Close-up stone surface sample', prompt: 'macro close-up photo filling the frame with natural stone veining and texture' },
];

const STAGE2_STONE_TYPE_PROMPTS = [
  {
    id: 'white-marble',
    stoneType: 'Natural Marble',
    category: 'White & Veined Marble',
    prompt: 'white or light grey natural marble stone slab with grey, gold, or black veining like Calacatta, Arabescato, Carrara, or Panda White',
  },
  {
    id: 'pandora-crystalline',
    stoneType: 'Luxury Crystalline Stone',
    category: 'Quartzite / Pandora Brecciated Stone',
    prompt: 'luxury crystalline brecciated stone slab with large translucent quartz crystals, amber gold, cream, pink, or dark mineral fragments like Patagonia or Pandora stone',
  },
  {
    id: 'jadeite-emerald',
    stoneType: 'Jadeite & Emerald Stone',
    category: 'Green / Aqua Luxury Marble & Quartzite',
    prompt: 'emerald green, jade green, turquoise blue-green, or deep forest green luxury marble or jadeite stone slab with white and mineral veining',
  },
  {
    id: 'accent-marble',
    stoneType: 'Exotic Accent Marble',
    category: 'Warm / Pink / Violet Luxury Marble',
    prompt: 'warm beige, rose pink, blush, caramel, or violet purple veined natural luxury marble slab like Bulgari Purple, Fendi Pink, or Monet marble',
  },
  {
    id: 'dark-marble',
    stoneType: 'Dark Natural Marble',
    category: 'Black & Charcoal Marble',
    prompt: 'black, dark charcoal, obsidian, or dark brown natural marble slab with white or gold lightning veins like Nero Marquina, Versace Black, or Emperador',
  },
  {
    id: 'travertine',
    stoneType: 'Natural Travertine',
    category: 'Limestone & Travertine',
    prompt: 'warm beige, ivory, or sand colored natural travertine limestone with horizontal linear banding and porous honed texture',
  },
  {
    id: 'granite',
    stoneType: 'Natural Granite',
    category: 'Speckled Granular Stone',
    prompt: 'speckled coarse-grained natural granite slab with uniform mineral crystals and minimal long veining',
  },
];

const STAGE2_TONE_PROMPTS = [
  { tone: 'White', prompt: 'bright white, alabaster, pearl white, or cool light silver white natural stone background' },
  { tone: 'Warm', prompt: 'warm cream, ivory, beige, sand, gold, amber, rose pink, brown, or violet warm-toned natural stone' },
  { tone: 'Green', prompt: 'emerald green, sage green, dark forest green, jade, teal, turquoise, or ocean blue-green natural stone' },
  { tone: 'Dark', prompt: 'black, obsidian, dark charcoal, deep espresso, or very dark grey natural stone background' },
];

const STAGE2_VEINING_PROMPTS = [
  { id: 'crystalline', label: 'Crystalline brecciated fragments', prompt: 'large interlocking translucent quartz crystals and brecciated rock fragments' },
  { id: 'bold-vein', label: 'Bold dramatic veining', prompt: 'bold dramatic thick high-contrast diagonal veins sweeping across stone slab' },
  { id: 'fine-vein', label: 'Fine delicate veining', prompt: 'soft feathery fine delicate light veins on smooth stone background' },
  { id: 'jade-cloud', label: 'Organic mineral waves & clouds', prompt: 'swirling translucent jade mineral clouds and flowing organic color bands' },
  { id: 'linear-band', label: 'Linear layered banding', prompt: 'horizontal parallel linear sedimentary stripes and porous travertine layers' },
  { id: 'high-contrast-ink', label: 'High-contrast ink veining', prompt: 'stark bright white stone with bold dramatic black ink-brush veins' },
];

const STAGE2_FINISH_PROMPTS = [
  { id: 'polished', label: 'Polished', prompt: 'glossy mirror-polished finished natural stone surface' },
  { id: 'honed', label: 'Honed / Matte', prompt: 'matte smooth non-glossy honed natural stone surface' },
  { id: 'leathered', label: 'Leathered / Textured', prompt: 'textured matte leathered antique brushed stone surface' },
  { id: 'rough', label: 'Rough / Unfinished', prompt: 'raw rough unfinished unpolished natural stone slab in quarry factory' },
];

const STAGE2_VARIETY_PROMPTS = [
  { id: 'calacatta-gold', label: 'Calacatta Gold', subType: 'white-marble', tone: 'White', matchTerms: ['calacatta gold'], prompt: 'Calacatta Gold white Italian marble slab with warm golden beige and soft grey bold veining' },
  { id: 'arabescato', label: 'Arabescato Marble', subType: 'white-marble', tone: 'White', matchTerms: ['arabescato'], prompt: 'Arabescato white marble slab with intricate dark grey reticulated brecciated veining' },
  { id: 'fendi-white', label: 'Fendi White', subType: 'white-marble', tone: 'White', matchTerms: ['fendi white'], prompt: 'Fendi White luminous luxury white marble slab with soft crystal sheen and gentle golden grey clouds' },
  { id: 'panda-white', label: 'Panda White', subType: 'white-marble', tone: 'White', matchTerms: ['panda white'], prompt: 'Panda White pure white marble slab with dramatic thick black ink brush veins' },
  { id: 'snow-mountain-fox', label: 'Snow Mountain Flying Fox', subType: 'white-marble', tone: 'White', matchTerms: ['snow mountain flying fox', 'snow on the cold river', 'ice age'], prompt: 'icy white luxury quartzite marble slab with crisp silver grey and delicate crystal frost veining' },
  { id: 'pandora-classic', label: 'Pandora / Patagonia', subType: 'pandora-crystalline', tone: 'Warm', matchTerms: ['pandora', 'crystal pandora', 'premium pandora'], prompt: 'Pandora Patagonia luxury crystalline stone slab with translucent white quartz crystals, warm gold, cream, and black brecciated patches' },
  { id: 'pink-diamond-pandora', label: 'Pink Diamond Pandora', subType: 'pandora-crystalline', tone: 'Warm', matchTerms: ['pink diamond pandora'], prompt: 'Pink Diamond Pandora luxury crystalline stone slab with rose pink crystal clusters, blush, gold, and white quartz fragments' },
  { id: 'black-diamond-pandora', label: 'Black Diamond Pandora', subType: 'pandora-crystalline', tone: 'Dark', matchTerms: ['black diamond pandora'], prompt: 'Black Diamond Pandora dark black luxury stone slab with large sparkling translucent white and gold mineral crystals' },
  { id: 'green-diamond-pandora', label: 'Green Diamond Pandora', subType: 'pandora-crystalline', tone: 'Green', matchTerms: ['green diamond pandora'], prompt: 'Green Diamond Pandora luxury crystalline stone slab with emerald green mineral patches, gold, and translucent quartz crystals' },
  { id: 'prada-green', label: 'Prada Green', subType: 'jadeite-emerald', tone: 'Green', matchTerms: ['prada green', 'emerald green', 'green emerald island'], prompt: 'Prada Green deep dark emerald forest green marble slab with striking white and pale green veining' },
  { id: 'blue-jade', label: 'Blue Jade / Baida Jadeite', subType: 'jadeite-emerald', tone: 'Green', matchTerms: ['blue jade', 'baida jadeite', 'blue jadeite', 'aquamarine'], prompt: 'Blue Jade and Baida Jadeite translucent celadon aqua blue-green jade marble slab with soft misty veining' },
  { id: 'peacock-emerald', label: 'Peacock / Emerald Valley', subType: 'jadeite-emerald', tone: 'Green', matchTerms: ['peacock', 'emerald valley', 'amazon', 'mica green', 'avocado'], prompt: 'Peacock green and sapphire luxury stone slab with vibrant emerald, teal, gold, and sweeping feather-like mineral veins' },
  { id: 'blue-crystal', label: 'Blue Crystal / Snow Mountain Blue', subType: 'jadeite-emerald', tone: 'Green', matchTerms: ['blue crystal', 'snow mountain blue', 'blue goldstone'], prompt: 'cool icy blue-grey crystalline luxury quartzite slab with glacial blue and white mineral bands' },
  { id: 'bulgari-purple', label: 'Bulgari Purple', subType: 'accent-marble', tone: 'Warm', matchTerms: ['bulgari purple'], prompt: 'Calacatta Viola Bulgari Purple white marble slab with dramatic deep burgundy violet purple brecciated veins' },
  { id: 'fendi-pink', label: 'Fendi Pink / Rouge Pink', subType: 'accent-marble', tone: 'Warm', matchTerms: ['fendi pink', 'rouge pink'], prompt: 'soft pastel blush rose pink marble slab with delicate creamy white and pale rose veining' },
  { id: 'bulgari-monet', label: 'Bulgari Monet / Monet Garden', subType: 'accent-marble', tone: 'Warm', matchTerms: ['bulgari monet', 'monet', 'picasso', 'patek philippe', 'brescia'], prompt: 'artistic multicolor luxury marble slab with flowing warm gold, rose, violet, sage, and cream painterly veining' },
  { id: 'versace-black', label: 'Versace Black / Nero Marquina', subType: 'dark-marble', tone: 'Dark', matchTerms: ['versace black', 'nero'], prompt: 'deep jet black marble slab with sharp dramatic white and gold geometric veins' },
  { id: 'ivory-travertine', label: 'Ivory Travertine', subType: 'travertine', tone: 'Warm', matchTerms: ['travertine', 'venice brown', 'brescia'], prompt: 'warm ivory beige Roman travertine natural limestone with linear horizontal veins and matte porous texture' },
];

/* -------------------------------------------------------------------------- */
/*  Math & Jina CLIP v2 helpers                                               */
/* -------------------------------------------------------------------------- */

function l2Normalize(raw, dims) {
  const out = new Float64Array(dims);
  let sumSq = 0;
  for (let i = 0; i < dims; i++) {
    const v = Number(raw[i]) || 0;
    out[i] = v;
    sumSq += v * v;
  }
  const norm = sumSq > 0 ? Math.sqrt(sumSq) : 1;
  for (let i = 0; i < dims; i++) out[i] /= norm;
  return out;
}

function dotVec(a, b, dims) {
  let s = 0;
  for (let i = 0; i < dims; i++) s += a[i] * b[i];
  return s;
}

async function fetchJinaEmbeddings(apiKey, model, dims, inputs) {
  const resp = await fetch('https://api.jina.ai/v1/embeddings', {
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
      input: inputs,
    }),
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => '');
    const err = new Error(`Jina HTTP ${resp.status}: ${detail.slice(0, 160)}`);
    err.status = resp.status;
    throw err;
  }
  const json = await resp.json();
  const rows = Array.isArray(json?.data) ? json.data : [];
  if (rows.length !== inputs.length) {
    throw new Error(`Expected ${inputs.length} embeddings, got ${rows.length}`);
  }
  return rows.map((row) => l2Normalize(row.embedding || [], dims));
}

async function getTextPromptBank(apiKey, model, dims) {
  if (cachedTextBank && cachedTextBank.model === model && cachedTextBank.dims === dims) {
    return cachedTextBank.bank;
  }
  const allTexts = [
    ...STAGE1_STONE_PROMPTS,
    ...STAGE1_NON_STONE_PROMPTS,
    ...STAGE1_CONTEXT_PROMPTS.map((x) => x.prompt),
    ...STAGE2_STONE_TYPE_PROMPTS.map((x) => x.prompt),
    ...STAGE2_TONE_PROMPTS.map((x) => x.prompt),
    ...STAGE2_VEINING_PROMPTS.map((x) => x.prompt),
    ...STAGE2_FINISH_PROMPTS.map((x) => x.prompt),
    ...STAGE2_VARIETY_PROMPTS.map((x) => x.prompt),
  ];
  const vecs = await fetchJinaEmbeddings(
    apiKey,
    model,
    dims,
    allTexts.map((text) => ({ text }))
  );

  let ptr = 0;
  const take = (n) => {
    const slice = vecs.slice(ptr, ptr + n);
    ptr += n;
    return slice;
  };

  const bank = {
    stonePos: take(STAGE1_STONE_PROMPTS.length),
    nonStone: take(STAGE1_NON_STONE_PROMPTS.length),
    context: take(STAGE1_CONTEXT_PROMPTS.length),
    stoneType: take(STAGE2_STONE_TYPE_PROMPTS.length),
    tone: take(STAGE2_TONE_PROMPTS.length),
    veining: take(STAGE2_VEINING_PROMPTS.length),
    finish: take(STAGE2_FINISH_PROMPTS.length),
    variety: take(STAGE2_VARIETY_PROMPTS.length),
  };

  cachedTextBank = { model, dims, bank };
  return bank;
}

/* -------------------------------------------------------------------------- */
/*  Optional Vision LLM Stage 1 + Stage 2 Analyzer (Gemini / OpenAI-compat)   */
/* -------------------------------------------------------------------------- */

async function runVisionLLMStage12(imageDataUrl) {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.DASHSCOPE_API_KEY || '').trim();
  if (!geminiKey && !openaiKey) return null;

  const dataMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(imageDataUrl);
  if (!dataMatch) return null;
  const mimeType = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
  const base64Data = dataMatch[2];

  const prompt = `You are a senior natural stone geologist & SlabMatch architectural specialist.
Follow these two steps carefully before any matching:
STAGE 1 — Study the image to identify WHERE the natural stone surface is (marble, quartzite, luxury crystalline Pandora/Patagonia stone, jadeite, onyx, travertine, granite, limestone). Exclude people, wood floors, cabinets, fabric sofas, plants, steel racks, and unrelated background. If there is NO genuine natural stone surface visible (for example: only a person, car, food, wood, fabric, screenshot, or plain painted wall), set hasStone to false.
STAGE 2 — Analyze ONLY that isolated natural stone surface to recognize its stone type, trade variety/style, color tone family, veining pattern, and finish.

Return ONLY valid JSON with this exact schema:
{
  "hasStone": true,
  "stoneConfidence": 0.92,
  "notStoneReason": "",
  "box": [0.15, 0.20, 0.85, 0.80],
  "surfaceContext": "Kitchen island countertop",
  "stoneType": "Natural Marble | Luxury Crystalline Stone | Jadeite & Emerald Stone | Exotic Accent Marble | Dark Natural Marble | Natural Travertine | Natural Granite",
  "stoneSubType": "white-marble | pandora-crystalline | jadeite-emerald | accent-marble | dark-marble | travertine | granite",
  "recognizedVariety": "e.g. Calacatta Gold, Pandora / Patagonia, Prada Green, Panda White, Fendi White, Arabescato, Blue Jade, Bulgari Purple, Ivory Travertine",
  "toneFamily": "White | Warm | Green | Dark",
  "veiningStyle": "short phrase describing veining or crystal structure",
  "finish": "Polished | Honed / Matte | Leathered / Textured | Rough / Unfinished",
  "dominantTones": ["tone1", "tone2", "tone3"],
  "summary": "concise 1-sentence expert description of the isolated natural stone"
}
Rules:
- box must be normalized [x0, y0, x1, y1] between 0 and 1 tightly framing the natural stone surface.
- toneFamily MUST be one of: White, Warm, Green, Dark.
- Be honest about hasStone: set false if no natural stone is clearly present.`;

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 7500) : null;

  try {
    if (geminiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctrl ? ctrl.signal : undefined,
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
      if (!resp.ok) return null;
      const payload = await resp.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;
      return { provider: 'gemini-vision', data: JSON.parse(rawText) };
    }

    const baseUrl = process.env.OPENAI_BASE_URL
      || (process.env.OPENROUTER_API_KEY ? 'https://openrouter.ai/api/v1' : process.env.DASHSCOPE_API_KEY ? 'https://dashscope.aliyuncs.com/compatible-mode/v1' : 'https://api.openai.com/v1');
    const modelName = process.env.VISION_MODEL
      || (process.env.DASHSCOPE_API_KEY ? 'qwen-vl-max' : 'gpt-4o-mini');

    const resp = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      signal: ctrl ? ctrl.signal : undefined,
      body: JSON.stringify({
        model: modelName,
        temperature: 0.15,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }),
    });
    if (!resp.ok) return null;
    const payload = await resp.json();
    const rawText = payload?.choices?.[0]?.message?.content;
    if (!rawText) return null;
    return { provider: modelName, data: JSON.parse(rawText) };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/*  Stage 2 Client CIELAB Tone Fusion & Verification                          */
/* -------------------------------------------------------------------------- */

function inferToneFromClientLab(lab) {
  if (!lab || typeof lab !== 'object') return null;
  const meanL = Number(lab.meanL);
  const meanA = Number(lab.meanA);
  const meanB = Number(lab.meanB);
  const greenRatio = Number(lab.greenRatio) || 0;
  const darkRatio = Number(lab.darkRatio) || 0;
  const brightWhiteRatio = Number(lab.brightWhiteRatio) || 0;
  const warmRatio = Number(lab.warmRatio) || 0;
  const pinkRatio = Number(lab.pinkRatio) || 0;
  if (!Number.isFinite(meanL)) return null;

  if (greenRatio > 0.24 || (meanA < -5.5 && greenRatio > 0.14)) return 'Green';
  if (darkRatio > 0.62 || meanL < 34) return 'Dark';
  if (brightWhiteRatio > 0.34 && warmRatio < 0.28 && pinkRatio < 0.15 && meanL > 70) return 'White';
  if (warmRatio > 0.25 || pinkRatio > 0.18 || meanB > 7.5) return 'Warm';
  if (meanL > 68 && Math.abs(meanA) < 5 && meanB < 7) return 'White';
  return 'Warm';
}

function clampBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return [0.08, 0.08, 0.92, 0.92];
  let [x0, y0, x1, y1] = box.map((v) => Number(v));
  if (![x0, y0, x1, y1].every(Number.isFinite)) return [0.08, 0.08, 0.92, 0.92];
  x0 = Math.max(0, Math.min(0.9, x0));
  y0 = Math.max(0, Math.min(0.9, y0));
  x1 = Math.max(x0 + 0.1, Math.min(1, x1));
  y1 = Math.max(y0 + 0.1, Math.min(1, y1));
  return [Number(x0.toFixed(3)), Number(y0.toFixed(3)), Number(x1.toFixed(3)), Number(y1.toFixed(3))];
}

function boxIoU(a, b) {
  if (!a || !b) return 0;
  const ix0 = Math.max(a[0], b[0]);
  const iy0 = Math.max(a[1], b[1]);
  const ix1 = Math.min(a[2], b[2]);
  const iy1 = Math.min(a[3], b[3]);
  const iw = Math.max(0, ix1 - ix0);
  const ih = Math.max(0, iy1 - iy0);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = Math.max(1e-6, (a[2] - a[0]) * (a[3] - a[1]));
  const areaB = Math.max(1e-6, (b[2] - b[0]) * (b[3] - b[1]));
  return inter / (areaA + areaB - inter);
}

/* -------------------------------------------------------------------------- */
/*  CORS & HTTP Handler                                                       */
/* -------------------------------------------------------------------------- */

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
}

const DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;

export default async function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const apiKey = (process.env.JINA_API_KEY || '').trim();
  const hasVisionLLM = Boolean(
    (process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.DASHSCOPE_API_KEY || '').trim()
  );
  const embData = loadEmbeddings();

  if (req.method === 'GET') {
    const count = embData ? embData.slabs.length : 0;
    return res.status(200).json({
      ok: Boolean(apiKey && count > 0),
      engine: 'slabmatch-4stage-ai',
      pipeline: ['locate-stone', 'recognize-type', 'match-inventory', 'check-availability'],
      hasApiKey: Boolean(apiKey),
      hasVisionLLM,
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

  const primaryImageUrl = body && typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
  const userCropped = Boolean(body && body.userCropped);
  const rawCandidates = Array.isArray(body?.candidates) ? body.candidates : [];

  // Normalize Stage 1 region candidates (up to 6 regions)
  const candidates = [];
  for (const c of rawCandidates.slice(0, 6)) {
    if (!c || typeof c.imageDataUrl !== 'string') continue;
    const url = c.imageDataUrl.trim();
    if (!DATA_URL_RE.test(url)) continue;
    candidates.push({
      id: String(c.id || `r${candidates.length}`),
      label: String(c.label || 'Detected region'),
      box: clampBox(c.box),
      imageDataUrl: url,
      textureScore: Number.isFinite(Number(c.textureScore)) ? Number(c.textureScore) : 0.5,
      lab: c.lab && typeof c.lab === 'object' ? c.lab : null,
    });
  }

  if (!candidates.length) {
    if (!DATA_URL_RE.test(primaryImageUrl)) {
      return res.status(200).json({ engine: 'client-fallback', reason: 'invalid_image' });
    }
    candidates.push({
      id: userCropped ? 'user-crop' : 'full',
      label: userCropped ? 'Selected stone area' : 'Full photo',
      box: clampBox(body?.cropBox || [0, 0, 1, 1]),
      imageDataUrl: primaryImageUrl,
      textureScore: 0.5,
      lab: body?.clientLab && typeof body.clientLab === 'object' ? body.clientLab : null,
    });
  }

  const dims = Number(embData.dimensions) || 512;
  const model = embData.model || 'jina-clip-v2';
  const staticCatalog = loadStaticCatalogMap();

  try {
    // Run text prompt bank, candidate image embeddings, optional Vision LLM, and live availability in parallel!
    const [textBank, candVecs, visionRes, liveAvail] = await Promise.all([
      getTextPromptBank(apiKey, model, dims),
      fetchJinaEmbeddings(
        apiKey,
        model,
        dims,
        candidates.map((c) => ({ image: c.imageDataUrl }))
      ),
      hasVisionLLM && DATA_URL_RE.test(primaryImageUrl || candidates[0].imageDataUrl)
        ? runVisionLLMStage12(primaryImageUrl || candidates[0].imageDataUrl)
        : Promise.resolve(null),
      fetchLiveAvailabilityMap(),
    ]);

    /* ---------------------------------------------------------------------- */
    /*  STAGE 1: Study Photo & Isolate the Natural Stone Surface              */
    /* ---------------------------------------------------------------------- */
    const evals = candidates.map((cand, idx) => {
      const vec = candVecs[idx];
      const posSims = textBank.stonePos.map((tv) => dotVec(vec, tv, dims));
      const negSims = textBank.nonStone.map((tv) => dotVec(vec, tv, dims));
      const maxPos = Math.max(...posSims);
      const avgPos = posSims.reduce((a, b) => a + b, 0) / posSims.length;
      const maxNeg = Math.max(...negSims);
      const avgNeg = negSims.reduce((a, b) => a + b, 0) / negSims.length;
      const margin = (maxPos - maxNeg) * 0.65 + (avgPos - avgNeg) * 0.35;
      // Slight preference for tighter isolated stone regions over noisy full-room shots when stone margin is comparable
      const boxArea = (cand.box[2] - cand.box[0]) * (cand.box[3] - cand.box[1]);
      const focusBonus = !userCropped && boxArea < 0.85 ? 0.014 : 0;
      const texBonus = (cand.textureScore - 0.5) * 0.03;
      const selectionScore = margin + maxPos * 0.35 + focusBonus + texBonus;

      return {
        idx,
        cand,
        vec,
        maxPos,
        maxNeg,
        margin,
        selectionScore,
      };
    });

    let bestEval = evals[0];
    if (visionRes?.data?.hasStone && Array.isArray(visionRes.data.box) && evals.length > 1 && !userCropped) {
      const vBox = clampBox(visionRes.data.box);
      // Prefer the candidate crop that aligns best with Vision LLM's stone bounding box + high CLIP stone score
      bestEval = evals
        .slice()
        .sort((a, b) => {
          const sa = a.selectionScore + boxIoU(a.cand.box, vBox) * 0.14;
          const sb = b.selectionScore + boxIoU(b.cand.box, vBox) * 0.14;
          return sb - sa;
        })[0];
    } else if (!userCropped && evals.length > 1) {
      bestEval = evals.slice().sort((a, b) => b.selectionScore - a.selectionScore)[0];
    }

    const stoneVec = bestEval.vec;
    const activeLab = bestEval.cand.lab || body?.clientLab || null;

    // Context classification for the isolated stone surface
    const ctxScores = STAGE1_CONTEXT_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.context[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    // Non-stone gate: reject clearly non-stone images instead of blindly matching random slabs
    const clipHasStone = bestEval.maxPos >= 0.215 && bestEval.margin >= -0.025;
    const visionHasStone = visionRes?.data ? Boolean(visionRes.data.hasStone) : null;
    const hasStone = visionHasStone !== null
      ? (visionHasStone || (bestEval.maxPos >= 0.28 && bestEval.margin >= 0.04))
      : clipHasStone;

    const stoneConfidence = Math.max(
      0.1,
      Math.min(
        0.99,
        visionRes?.data?.stoneConfidence != null
          ? Number(visionRes.data.stoneConfidence)
          : 0.5 + bestEval.margin * 3.2 + (bestEval.maxPos - 0.22) * 1.4
      )
    );

    const detectedBox = visionRes?.data?.box && !userCropped
      ? clampBox(visionRes.data.box)
      : bestEval.cand.box;

    const surfaceContext = (visionRes?.data?.surfaceContext && String(visionRes.data.surfaceContext).trim())
      || ctxScores[0]?.label
      || bestEval.cand.label;

    const stage1 = {
      hasStone,
      confidence: Number(stoneConfidence.toFixed(2)),
      box: detectedBox,
      cropId: bestEval.cand.id,
      regionLabel: userCropped ? 'User-focused stone area' : bestEval.cand.label,
      surfaceContext,
      candidatesEvaluated: evals.length,
      stoneSignal: Number(bestEval.maxPos.toFixed(3)),
      nonStoneSignal: Number(bestEval.maxNeg.toFixed(3)),
      reason: hasStone
        ? (userCropped
            ? `Isolated your selected stone area (${surfaceContext.toLowerCase()})`
            : `Detected natural stone in ${bestEval.cand.label.toLowerCase()} (${surfaceContext.toLowerCase()})`)
        : (visionRes?.data?.notStoneReason || 'No clear natural stone surface detected in this photo. Frame the stone closer or upload a clearer photo of the marble/stone surface.'),
    };

    if (!hasStone) {
      return res.status(200).json({
        engine: visionRes ? `slabmatch-4stage-${visionRes.provider}` : 'slabmatch-4stage-clip',
        stage1,
        stage2: null,
        stage3: { scannedPhotos: 0, scannedAlbums: 0, candidateCount: 0 },
        stage4: {
          checkedLive: liveAvail.live,
          totalMatched: 0,
          availableCount: 0,
          unavailableCount: 0,
          summary: 'Availability check skipped because no natural stone surface was detected.',
        },
        matches: [],
      });
    }

    /* ---------------------------------------------------------------------- */
    /*  STAGE 2: Recognize Natural Stone Type, Variety, Tone, Veining, Finish */
    /* ---------------------------------------------------------------------- */
    const typeScores = STAGE2_STONE_TYPE_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.stoneType[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    const toneScores = STAGE2_TONE_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.tone[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    const veiningScores = STAGE2_VEINING_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.veining[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    const finishScores = STAGE2_FINISH_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.finish[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    const varietyScores = STAGE2_VARIETY_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.variety[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    // Fuse CLIP tone + client CIELAB perceptual color + optional Vision LLM tone
    const labTone = inferToneFromClientLab(activeLab);
    const clipToneTop = toneScores[0];
    const clipToneMargin = toneScores.length > 1 ? clipToneTop.sim - toneScores[1].sim : 0.05;

    let recognizedTone = clipToneTop.tone;
    if (visionRes?.data?.toneFamily && ['White', 'Warm', 'Green', 'Dark'].includes(visionRes.data.toneFamily)) {
      recognizedTone = visionRes.data.toneFamily;
    } else if (labTone) {
      // Strong perceptual color cues from isolated stone crop override ambiguous CLIP lighting
      if (labTone === 'Green' && Number(activeLab?.greenRatio) > 0.25) recognizedTone = 'Green';
      else if (labTone === 'Dark' && Number(activeLab?.darkRatio) > 0.65) recognizedTone = 'Dark';
      else if (labTone === 'White' && Number(activeLab?.brightWhiteRatio) > 0.42 && Number(activeLab?.warmRatio) < 0.20) recognizedTone = 'White';
      else if (clipToneMargin < 0.025) recognizedTone = labTone;
    }

    const topType = typeScores[0];
    const topVariety = varietyScores[0];
    const secondVariety = varietyScores[1];
    const topVeining = veiningScores[0];
    const topFinish = finishScores[0];

    // If Vision LLM gave explicit stone type/variety, use it as primary and keep CLIP top varieties as reinforcement
    const recognizedStoneType = (visionRes?.data?.stoneType && String(visionRes.data.stoneType).trim())
      || topType.stoneType;
    const recognizedSubType = (visionRes?.data?.stoneSubType && String(visionRes.data.stoneSubType).trim())
      || topType.id;
    const recognizedVariety = (visionRes?.data?.recognizedVariety && String(visionRes.data.recognizedVariety).trim())
      || topVariety.label;
    const recognizedVeining = (visionRes?.data?.veiningStyle && String(visionRes.data.veiningStyle).trim())
      || topVeining.label;
    const recognizedFinish = (visionRes?.data?.finish && String(visionRes.data.finish).trim())
      || topFinish.label;

    const dominantTones = Array.isArray(visionRes?.data?.dominantTones) && visionRes.data.dominantTones.length
      ? visionRes.data.dominantTones.slice(0, 3).map(String)
      : (Array.isArray(activeLab?.tones) && activeLab.tones.length
          ? activeLab.tones.slice(0, 3).map(String)
          : [recognizedTone.toLowerCase(), 'natural stone']);

    const stage2 = {
      stoneType: recognizedStoneType,
      stoneCategory: topType.category,
      stoneSubType: recognizedSubType,
      recognizedVariety,
      secondaryVariety: secondVariety ? secondVariety.label : null,
      toneFamily: recognizedTone,
      veiningStyle: recognizedVeining,
      finish: recognizedFinish,
      dominantTones,
      summary: (visionRes?.data?.summary && String(visionRes.data.summary).trim())
        || `${recognizedStoneType} (${recognizedVariety} style) · ${recognizedTone} tone · ${recognizedVeining.toLowerCase()}`,
    };

    /* ---------------------------------------------------------------------- */
    /*  STAGE 3: Match Against SlabMatch Inventory (Structured Fusion)        */
    /* ---------------------------------------------------------------------- */
    const topVarietyList = varietyScores.slice(0, 3);
    const recognizedVarietyLower = recognizedVariety.toLowerCase();
    const isQueryRough = /rough|unfinished/i.test(recognizedFinish) || ctxScores[0]?.id === 'raw-slab';

    // Track best matching photo per slab code (SM-xx)
    const bestByCode = new Map();
    let scannedPhotos = 0;

    for (const slab of embData.slabs) {
      if (!slab || !slab.c || !Array.isArray(slab.v) || slab.v.length !== dims) continue;
      scannedPhotos++;

      const code = String(slab.c);
      const liveOverride = liveAvail.map.get(code);
      if (liveOverride?.hidden) continue; // Respect live hidden status

      const staticItem = staticCatalog.get(code);
      const tax = inferSlabTaxonomy(code, slab.n, staticItem);
      const effTone = liveOverride?.tone || tax.tone;

      // 1. Visual similarity against the Stage 1 ISOLATED stone crop
      const visualSim = dotVec(stoneVec, slab.v, dims);

      // 2. Stage 2 variety & stone-type alignment
      let varietyBoost = 0;
      let matchedVarietyName = false;
      const slabNameLower = tax.enName.toLowerCase();

      if (recognizedVarietyLower && slabNameLower.includes(recognizedVarietyLower.split('/')[0].trim())) {
        varietyBoost = 0.95;
        matchedVarietyName = true;
      } else {
        for (let vi = 0; vi < topVarietyList.length; vi++) {
          const vItem = topVarietyList[vi];
          const weight = vi === 0 ? 1.0 : vi === 1 ? 0.65 : 0.4;
          if (vItem.matchTerms.some((term) => slabNameLower.includes(term))) {
            varietyBoost = Math.max(varietyBoost, weight * Math.min(1, Math.max(0.45, vItem.sim * 2.4)));
            if (vi === 0) matchedVarietyName = true;
          }
        }
      }

      const subTypeMatch = tax.subType === recognizedSubType;
      const varietyScore = Math.max(varietyBoost, subTypeMatch ? 0.62 : 0.25);

      // 3. Tone alignment + strict mismatch guardrails (no Green slab for White marble, no Black slab for White marble!)
      let toneScore = 0.55;
      let tonePenalty = 0;
      if (effTone === recognizedTone) {
        toneScore = 1.0;
      } else if (
        (recognizedTone === 'White' && effTone === 'Warm') ||
        (recognizedTone === 'Warm' && effTone === 'White')
      ) {
        toneScore = 0.62; // Ivory/cream & warm white can legitimately overlap (e.g. Calacatta Gold vs Pandora)
      } else if (
        (recognizedTone === 'Green' && effTone === 'Dark') ||
        (recognizedTone === 'Dark' && effTone === 'Green')
      ) {
        toneScore = 0.38;
        tonePenalty = 0.06;
      } else {
        // Opposite tone families (e.g. White vs Dark, White vs Green, Warm vs Green, Dark vs White)
        toneScore = 0.12;
        tonePenalty = 0.16;
      }

      // Extra perceptual guardrails using client Lab stats of isolated crop
      if (activeLab) {
        if (Number(activeLab.brightWhiteRatio) > 0.35 && effTone === 'Dark') tonePenalty += 0.14;
        if (Number(activeLab.greenRatio) < 0.06 && Number(activeLab.neutralRatio) > 0.55 && effTone === 'Green') tonePenalty += 0.12;
        if (Number(activeLab.darkRatio) > 0.65 && effTone === 'White') tonePenalty += 0.14;
      }

      // 4. Finish alignment (avoid pushing rough/unfinished quarry blocks over finished slabs when user uploads an interior)
      let finishScore = 0.75;
      if (!isQueryRough && tax.isRough) finishScore = 0.42;
      else if (isQueryRough && tax.isRough) finishScore = 0.95;
      else if (!isQueryRough && !tax.isRough) finishScore = 0.92;

      const combined =
        visualSim * 0.62 +
        varietyScore * 0.16 +
        toneScore * 0.16 +
        finishScore * 0.06 -
        tonePenalty;

      const prev = bestByCode.get(code);
      if (!prev || combined > prev.combined) {
        bestByCode.set(code, {
          code,
          name: String(slab.n || tax.enName),
          img: String(slab.img || ''),
          visualSim,
          combined,
          toneMatch: effTone === recognizedTone,
          subTypeMatch,
          matchedVarietyName,
          tax,
          effTone,
          liveOverride,
        });
      }
    }

    const rankedLots = Array.from(bestByCode.values()).sort((a, b) => b.combined - a.combined);

    // Pick diverse top 12 lots across families (max 2 lots per named family so results aren't 8 duplicates of one lot)
    const familyCounts = new Map();
    const shortlisted = [];
    for (const item of rankedLots) {
      const fk = item.tax.familyKey || item.code;
      const cnt = familyCounts.get(fk) || 0;
      if (cnt >= 2) continue;
      familyCounts.set(fk, cnt + 1);
      shortlisted.push(item);
      if (shortlisted.length >= 12) break;
    }

    /* ---------------------------------------------------------------------- */
    /*  STAGE 4: Verify Live Inventory Availability                           */
    /* ---------------------------------------------------------------------- */
    const withAvailability = shortlisted.map((item) => {
      const ov = item.liveOverride;
      const available = ov ? ov.available !== false : true;
      const w = ov?.w || item.tax.w || 300;
      const h = ov?.h || item.tax.h || 180;
      const photoCount = ov?.photoCount || item.tax.photoCount || 1;

      const score = Math.round(Math.max(60, Math.min(99, 55 + item.combined * 48)));
      const toneLower = item.effTone.toLowerCase();
      const groupLower = item.tax.tradeGroup.toLowerCase();
      const groupPhrase = groupLower.includes(toneLower) ? groupLower : `${toneLower} ${groupLower}`;

      let reason = 'Matching tone & stone character';
      if (item.matchedVarietyName && item.visualSim >= 0.72) {
        reason = `Exact ${recognizedVariety} family & veining match`;
      } else if (item.matchedVarietyName) {
        reason = `Same stone family (${item.tax.tradeGroup})`;
      } else if (item.subTypeMatch && item.toneMatch && item.visualSim >= 0.68) {
        reason = `Matching ${groupPhrase} & veining`;
      } else if (item.toneMatch && item.visualSim >= 0.64) {
        reason = `Strong visual veining & ${toneLower} palette match`;
      } else if (item.toneMatch) {
        reason = `Similar ${toneLower} stone character`;
      }

      return {
        code: item.code,
        matchedImg: item.img,
        score,
        similarity: Number(item.visualSim.toFixed(4)),
        stoneGroup: item.tax.tradeGroup,
        tone: item.effTone,
        isRough: item.tax.isRough,
        available,
        availabilityStatus: available ? 'available' : 'unavailable',
        availabilityLabel: available ? 'Available in stock' : 'Currently unavailable',
        dimensions: { w, h },
        slabPhotos: photoCount,
        reason,
      };
    });

    // Prioritize Available (In Stock) slabs first, while keeping any top-3 closest unavailable match
    // visible after available options so the user sees both stock alternatives and out-of-stock status
    const topUnavail = withAvailability.slice(0, 3).filter((m) => !m.available);
    const availableMatches = withAvailability.filter((m) => m.available);
    const reserveUnavail = Math.min(2, topUnavail.length);
    const availCap = Math.max(0, 8 - reserveUnavail);
    const pickedAvail = availableMatches.slice(0, availCap);
    const remainingSlots = 8 - pickedAvail.length;
    const pickedUnavail = topUnavail.length
      ? topUnavail.slice(0, remainingSlots)
      : withAvailability.filter((m) => !m.available).slice(0, remainingSlots);
    const orderedMatches = [...pickedAvail, ...pickedUnavail];

    const availInTop = orderedMatches.filter((m) => m.available).length;
    const unavailInTop = orderedMatches.length - availInTop;

    const stage3 = {
      scannedPhotos,
      scannedAlbums: bestByCode.size,
      candidateCount: orderedMatches.length,
      summary: `Matched ${orderedMatches.length} closest lots across ${bestByCode.size} albums (${scannedPhotos} slab photos)`,
    };

    const stage4 = {
      checkedLive: liveAvail.live,
      totalMatched: orderedMatches.length,
      availableCount: availInTop,
      unavailableCount: unavailInTop,
      summary: availInTop > 0
        ? (unavailInTop > 0
            ? `${availInTop} available in stock · ${unavailInTop} currently unavailable`
            : `${availInTop} of ${orderedMatches.length} matched lots available in stock`)
        : 'Closest visual matches are currently out of stock — sourcing on request available',
    };

    if (!orderedMatches.length) {
      return res.status(200).json({
        engine: 'client-fallback',
        reason: 'no_matches',
        stage1,
        stage2,
      });
    }

    return res.status(200).json({
      engine: visionRes ? `slabmatch-4stage-${visionRes.provider}` : 'slabmatch-4stage-clip',
      stage1,
      stage2,
      stage3,
      stage4,
      matches: orderedMatches,
    });
  } catch (err) {
    return res.status(200).json({
      engine: 'client-fallback',
      reason: 'exception',
      detail: String(err?.message || err).slice(0, 160),
    });
  }
}
