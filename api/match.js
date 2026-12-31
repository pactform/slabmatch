import fs from 'node:fs';
import path from 'node:path';

const LIVE_CATALOG_URL = 'https://designvault.org/slabmatch-api/api.php';
const LIVE_CACHE_TTL_MS = 60_000;
// Non-slab showroom installation/furniture albums (installed feature walls & island cabinets)
// Excluded from Visual Slab Matcher so counter/room photos never pull in unrelated cabinet displays
const NON_SLAB_DISPLAY_ALBUMS = new Set(['SM-14', 'SM-97', 'SM-124']);
function isNonSlabDisplayCode(code) {
  const base = String(code || '').replace(/-\d{2}$/, '');
  return NON_SLAB_DISPLAY_ALBUMS.has(base);
}

let cachedEmb = null;
let cachedCatalogMap = null;
let cachedSlabSigs = null;
let cachedSlabTags = null;
let cachedTextBank = null; // { model, dims, bank }
let cachedLiveStatus = { ts: 0, map: null, ok: false };

/* -------------------------------------------------------------------------- */
/*  Data loaders (embeddings, catalog metadata, CIELAB sigs, live stock)      */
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
    // Non-fatal fallback
  }
  cachedCatalogMap = map;
  return map;
}

function loadSlabVisualSigs() {
  if (cachedSlabSigs) return cachedSlabSigs;
  const map = new Map();
  try {
    const sigPath = path.join(process.cwd(), 'slab-sigs.js');
    if (fs.existsSync(sigPath)) {
      const raw = fs.readFileSync(sigPath, 'utf8');
      const idx = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      if (idx !== -1 && end > idx) {
        const parsed = JSON.parse(raw.slice(idx, end + 1));
        for (const [imgKey, sig] of Object.entries(parsed)) {
          const norm = String(imgKey).replace(/^\/+/, '');
          map.set(norm, sig);
        }
      }
    }
  } catch {
    // Non-fatal fallback
  }
  cachedSlabSigs = map;
  return map;
}

function loadSlabTagsMap() {
  if (cachedSlabTags) return cachedSlabTags;
  const map = new Map();
  try {
    const p = path.join(process.cwd(), 'cpanel-api', 'slab-tags.json');
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
      const obj = raw && raw.tags && typeof raw.tags === 'object' ? raw.tags : null;
      if (obj) {
        for (const [k, v] of Object.entries(obj)) {
          if (v && typeof v === 'object') map.set(String(k), v);
        }
      }
    }
  } catch {
    // Optional cache
  }
  cachedSlabTags = map;
  return map;
}

const BASE_COLOR_CLOSE = {
  pure_white: new Set(['warm_white_cream', 'light_grey']),
  warm_white_cream: new Set(['pure_white', 'beige_sand']),
  light_grey: new Set(['pure_white', 'blue_grey']),
  beige_sand: new Set(['warm_white_cream', 'brown_bronze']),
  emerald_green: new Set(['jade_aqua']),
  jade_aqua: new Set(['emerald_green', 'blue_grey']),
  blue_grey: new Set(['light_grey', 'jade_aqua']),
  rose_pink: new Set(['violet_purple', 'warm_white_cream']),
  violet_purple: new Set(['rose_pink']),
  brown_bronze: new Set(['beige_sand', 'charcoal_black']),
  charcoal_black: new Set(['brown_bronze', 'light_grey']),
};

const VEIN_COLOR_CLOSE = {
  black_charcoal: new Set(['cool_grey']),
  cool_grey: new Set(['black_charcoal', 'white']),
  gold_amber: new Set(['brown_rust']),
  brown_rust: new Set(['gold_amber']),
  violet_burgundy: new Set(['pink_rose', 'brown_rust']),
  pink_rose: new Set(['violet_burgundy']),
  green_jade: new Set(['multi_color']),
  white: new Set(['cool_grey']),
};

const PATTERN_CLOSE = {
  linear_veined: new Set(['banded_layered', 'webbed_net']),
  webbed_net: new Set(['linear_veined', 'brecciated_chunky']),
  brecciated_chunky: new Set(['webbed_net']),
  cloudy_watercolor: new Set(['banded_layered']),
  banded_layered: new Set(['linear_veined', 'cloudy_watercolor']),
};

function compareStructuredTags(q, s) {
  if (!q || !s || !q.base_color || !s.base_color) return null;
  const matchField = (qv, sv, closeMap) => {
    if (!qv || !sv) return 0.5;
    if (qv === sv) return 1.0;
    if (closeMap && closeMap[qv] && closeMap[qv].has(sv)) return 0.62;
    return 0.0;
  };

  const baseSim = matchField(q.base_color, s.base_color, BASE_COLOR_CLOSE);
  const veinSim = matchField(q.vein_color, s.vein_color, VEIN_COLOR_CLOSE);
  const patSim = matchField(q.pattern_type, s.pattern_type, PATTERN_CLOSE);
  const densSim = q.vein_density === s.vein_density ? 1.0 : 0.45;
  const dirSim = q.vein_direction === s.vein_direction ? 1.0 : 0.45;
  const distSim = q.color_distribution === s.color_distribution ? 1.0 : 0.40;
  const transSim = q.translucency === s.translucency ? 1.0 : 0.35;
  const contSim = q.contrast_level === s.contrast_level ? 1.0 : 0.45;

  const score =
    baseSim * 0.24 +
    veinSim * 0.26 +
    patSim * 0.18 +
    densSim * 0.08 +
    dirSim * 0.07 +
    distSim * 0.07 +
    transSim * 0.05 +
    contSim * 0.05;

  let penalty = 0;
  // Strong base-color mismatch guardrail (e.g. white/cream marble must not match dark/green/pink slabs)
  const isLightBase = (c) => c === 'pure_white' || c === 'warm_white_cream' || c === 'light_grey' || c === 'beige_sand';
  const isDarkOrVividBase = (c) => c === 'charcoal_black' || c === 'emerald_green' || c === 'jade_aqua' || c === 'rose_pink' || c === 'violet_purple' || c === 'brown_bronze';
  if (isLightBase(q.base_color) && isDarkOrVividBase(s.base_color)) penalty += 0.16;
  if (isDarkOrVividBase(q.base_color) && isLightBase(s.base_color)) penalty += 0.16;
  // Critical differentiator: white stone with black veins vs white stone with brown/gold veins!
  const qBlackVein = q.vein_color === 'black_charcoal' || q.vein_color === 'cool_grey';
  const sBlackVein = s.vein_color === 'black_charcoal' || s.vein_color === 'cool_grey';
  const qWarmVein = q.vein_color === 'gold_amber' || q.vein_color === 'brown_rust';
  const sWarmVein = s.vein_color === 'gold_amber' || s.vein_color === 'brown_rust';
  if (qBlackVein && sWarmVein) penalty += 0.18;
  if (qWarmVein && sBlackVein) penalty += 0.18;
  // Linear veins vs chunky brecciated crystal blocks (e.g. Calacatta vs Pandora)
  if (q.pattern_type === 'linear_veined' && s.pattern_type === 'brecciated_chunky') penalty += 0.14;
  if (q.pattern_type === 'brecciated_chunky' && s.pattern_type === 'linear_veined') penalty += 0.10;
  // Opaque stone vs backlit translucent onyx/crystal
  if (q.translucency === 'opaque' && s.translucency === 'translucent_backlit') penalty += 0.06;

  return {
    score,
    penalty,
    sub: {
      baseSim,
      veinSim,
      patSim: patSim * 0.55 + dirSim * 0.25 + densSim * 0.20,
      texSim: transSim * 0.35 + distSim * 0.35 + contSim * 0.30,
    },
  };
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
          matcherTags: (meta.matcherTags && typeof meta.matcherTags === 'object') ? meta.matcherTags : null,
          tags: Array.isArray(meta.tags) ? meta.tags.filter(Boolean) : null,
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
/*  Stone taxonomy & perceptual CIELAB comparison                             */
/* -------------------------------------------------------------------------- */

function inferSlabTaxonomy(code, name, staticItem, slabSig) {
  const enName = String(name || '').split('|')[0].trim();
  const lower = enName.toLowerCase();
  const familyName = enName
    .replace(/\s*#\d+\s*$/, '')
    .replace(/\s*[-–]\s*(unfinished|rough|narrow|small|joined).*$/i, '')
    .replace(/\s*\((rough|unfinished|leathered|joined)[^)]*\)/gi, '')
    .replace(/\s+\d+\s*$/, '')
    .trim();
  const familyKey = familyName.toLowerCase();

  const isRough = /\b(unfinished|rough)\b/i.test(lower);
  const isLeathered = /\bleathered\b/i.test(lower);

  // Prefer actual perceptual CIELAB tone from slab-sigs.js over rough metadata tags
  let tone = '';
  if (slabSig) {
    tone = inferToneFromLab(slabSig) || '';
  }
  if (!tone) {
    if (/\b(black|versace|nero|dark)\b/.test(lower)) tone = 'Dark';
    else if (/\b(green|jade|jadeite|emerald|aquamarine|peacock|amazon|avocado|prada|blue|mica)\b/.test(lower)) tone = 'Green';
    else if (/\b(venice brown|brown)\b/.test(lower)) tone = 'Warm';
    else if (/\b(white|calacatta|arabescato|panda|ice age|snow on|flying fox)\b/.test(lower)) tone = 'White';
    else tone = staticItem?.tone || 'Warm';
  }

  let subType = 'marble';
  let tradeGroup = 'Natural Marble';
  if (/\bpandora\b/.test(lower)) {
    subType = 'pandora-crystalline';
    tradeGroup = 'Natural Quartzite';
  } else if (/\b(jade|jadeite|aquamarine|emerald|peacock|amazon|prada|avocado|mica|blue crystal|blue goldstone|snow mountain blue)\b/.test(lower)) {
    subType = 'jadeite-emerald';
    tradeGroup = 'Natural Jadeite';
  } else if (/\b(travertine)\b/.test(lower)) {
    subType = 'travertine';
    tradeGroup = 'Natural Travertine';
  } else if (/\b(bulgari|fendi pink|rouge pink|monet|picasso|brescia|patek|venice brown)\b/.test(lower)) {
    subType = 'accent-marble';
    tradeGroup = 'Natural Marble';
  } else if (/\b(versace black|black)\b/.test(lower)) {
    subType = 'dark-marble';
    tradeGroup = 'Natural Marble';
  } else if (/\b(calacatta|arabescato|fendi white|panda white|ice age|snow|carrara)\b/.test(lower)) {
    subType = 'white-marble';
    tradeGroup = 'Natural Marble';
  }

  return {
    code,
    enName,
    familyName: familyName || enName,
    familyKey,
    tone,
    subType,
    tradeGroup,
    isRough,
    isLeathered,
    w: Number(staticItem?.w) || 300,
    h: Number(staticItem?.h) || 180,
    k: staticItem?.k || 'Marble',
    photoCount: Array.isArray(staticItem?.imgs) ? staticItem.imgs.length : 1,
  };
}

function inferToneFromLab(lab) {
  if (!lab || typeof lab !== 'object') return null;
  const meanL = Number(lab.meanL);
  const meanA = Number(lab.meanA);
  const meanB = Number(lab.meanB);
  const neutralRatio = Number(lab.neutralRatio) || 0;
  const greenRatio = Number(lab.greenRatio) || 0;
  const darkRatio = Number(lab.darkRatio) || 0;
  const brightWhiteRatio = Number(lab.brightWhiteRatio) || 0;
  const warmRatio = Number(lab.warmRatio) || 0;
  const pinkRatio = Number(lab.pinkRatio) || 0;
  if (!Number.isFinite(meanL)) return null;

  if (greenRatio >= 0.14 || (meanA <= -4.2 && greenRatio >= 0.08)) return 'Green';
  if (darkRatio >= 0.38 || (meanL < 47 && warmRatio < 0.16 && pinkRatio < 0.12 && meanB < 5.5)) return 'Dark';
  if ((brightWhiteRatio >= 0.38 || meanL >= 74) && warmRatio < 0.18 && pinkRatio < 0.10 && greenRatio < 0.10) return 'White';
  if (neutralRatio >= 0.58 && warmRatio < 0.15 && pinkRatio < 0.08 && greenRatio < 0.10 && meanB < 5.2) return 'Grey';
  if (warmRatio >= 0.18 || pinkRatio >= 0.10 || meanB >= 6.0) return 'Warm';
  if (meanL >= 66 && Math.abs(meanA) < 5 && meanB < 5.5) return 'White';
  if (meanL < 55 && meanB < 5.5) return 'Dark';
  return neutralRatio >= 0.50 && meanB < 5.5 ? 'Grey' : 'Warm';
}

function isStrictColorCompatible(queryTone, slabTone, queryLab, slabSig) {
  if (!queryTone || !slabTone) return true;
  const sGreen = Number(slabSig?.greenRatio) || 0;
  const sWarm = Number(slabSig?.warmRatio) || 0;
  const sPink = Number(slabSig?.pinkRatio) || 0;
  const sDark = Number(slabSig?.darkRatio) || 0;
  const sWhite = Number(slabSig?.brightWhiteRatio) || 0;
  const sB = Number(slabSig?.meanB) || 0;

  if (queryTone === 'Green') {
    return slabTone === 'Green' || sGreen >= 0.14;
  }
  if (queryTone === 'Grey') {
    // Grey stone: ONLY grey or neutral white-grey / charcoal-grey — NEVER green, pink, or yellow/gold!
    if (slabTone === 'Green' || slabTone === 'Warm') return false;
    if (sGreen >= 0.10 || sPink >= 0.08 || sWarm >= 0.16 || sB >= 5.8) return false;
    return slabTone === 'Grey' || slabTone === 'White' || slabTone === 'Dark';
  }
  if (queryTone === 'White') {
    if (slabTone === 'Green' || slabTone === 'Dark' || slabTone === 'Warm') return false;
    if (sGreen >= 0.10 || sPink >= 0.09 || sWarm >= 0.18 || sDark >= 0.35 || sB >= 6.0) return false;
    return slabTone === 'White' || slabTone === 'Grey';
  }
  if (queryTone === 'Dark') {
    if (slabTone === 'Green' || slabTone === 'White' || slabTone === 'Warm') return false;
    if (sGreen >= 0.14 || sWhite >= 0.35 || sPink >= 0.10 || sWarm >= 0.20) return false;
    return slabTone === 'Dark' || slabTone === 'Grey';
  }
  if (queryTone === 'Warm') {
    if (slabTone === 'Green' || slabTone === 'Dark') return false;
    if (sGreen >= 0.12 || sDark >= 0.45) return false;
    return slabTone === 'Warm' || (slabTone === 'White' && sWarm >= 0.08);
  }
  return true;
}

function sparseHistIntersection(qh, sh) {
  if (!Array.isArray(qh) || !Array.isArray(sh) || !qh.length || !sh.length) return null;
  const map = new Map();
  for (let i = 0; i < qh.length; i++) {
    const pair = qh[i];
    if (Array.isArray(pair) && pair.length >= 2) map.set(pair[0], Number(pair[1]) || 0);
  }
  let inter = 0;
  for (let i = 0; i < sh.length; i++) {
    const pair = sh[i];
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const qv = map.get(pair[0]);
    if (qv) inter += Math.min(qv, Number(pair[1]) || 0);
  }
  return Math.max(0, Math.min(1, inter));
}

function oriSim4(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 4 || b.length !== 4) return null;
  const direct = 1 - 0.5 * (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]));
  // 90°-rotated orientation tolerance (weighted 0.90) for vertical wall/waterfall vs horizontal showroom slabs
  const rot90 = 1 - 0.5 * (Math.abs(a[0] - b[2]) + Math.abs(a[1] - b[3]) + Math.abs(a[2] - b[0]) + Math.abs(a[3] - b[1]));
  return Math.max(0, Math.min(1, Math.max(direct, rot90 * 0.90)));
}

function compareLabSigs(q, s) {
  if (!q || !s || !Number.isFinite(Number(q.meanL)) || !Number.isFinite(Number(s.meanL))) {
    return null;
  }
  const dL = Math.abs(Number(q.meanL) - Number(s.meanL));
  const dA = Math.abs(Number(q.meanA) - Number(s.meanA));
  const dB = Math.abs(Number(q.meanB) - Number(s.meanB));
  const dE = Math.hypot(dL * 0.85, dA * 2.4, dB * 2.1);
  const colorProx = Math.exp(-dE / 22);

  const qNeutral = Number(q.neutralRatio) || 0;
  const sNeutral = Number(s.neutralRatio) || 0;
  const qGreen = Number(q.greenRatio) || 0;
  const sGreen = Number(s.greenRatio) || 0;
  const qDark = Number(q.darkRatio) || 0;
  const sDark = Number(s.darkRatio) || 0;
  const qWhite = Number(q.brightWhiteRatio) || 0;
  const sWhite = Number(s.brightWhiteRatio) || 0;
  const qPink = Number(q.pinkRatio) || 0;
  const sPink = Number(s.pinkRatio) || 0;
  const qWarm = Number(q.warmRatio) || 0;
  const sWarm = Number(s.warmRatio) || 0;
  const qB = Number(q.meanB) || 0;
  const sB = Number(s.meanB) || 0;

  const ratioDiff =
    Math.abs(qNeutral - sNeutral) * 0.34 +
    Math.abs(qGreen - sGreen) * 0.30 +
    Math.abs(qDark - sDark) * 0.24 +
    Math.abs(qWhite - sWhite) * 0.24 +
    Math.abs(qPink - sPink) * 0.22 +
    Math.abs(qWarm - sWarm) * 0.24;
  const ratioProx = Math.max(0, 1 - ratioDiff);

  const lSpreadProx = (Number.isFinite(Number(q.lSpread)) && Number.isFinite(Number(s.lSpread)))
    ? Math.max(0, 1 - Math.abs(Number(q.lSpread) - Number(s.lSpread)) / 44)
    : 0.7;

  const hasEdge = Number.isFinite(Number(q.edgeMean)) && Number.isFinite(Number(s.edgeMean));
  const veinProx = hasEdge
    ? Math.max(0, 1 - Math.abs(Number(q.edgeMean) - Number(s.edgeMean)) / 0.10)
    : 0.7;

  const hasStrong = Number.isFinite(Number(q.strongRatio)) && Number.isFinite(Number(s.strongRatio));
  const strongProx = hasStrong
    ? Math.max(0, 1 - Math.abs(Number(q.strongRatio) - Number(s.strongRatio)) / 0.30)
    : veinProx;

  const histInter = sparseHistIntersection(q.h, s.h);

  // V2 rich visual characteristics: base-vs-vein color, 4-bin orientation, anisotropy, multi-scale texture, uniformity
  const hasV2Base = Number.isFinite(Number(q.baseL)) && Number.isFinite(Number(s.baseL));
  const hasV2Vein = Number.isFinite(Number(q.veinL)) && Number.isFinite(Number(s.veinL));
  const oriProx = oriSim4(q.ori4, s.ori4);

  let score;
  let subBase = colorProx;
  let subVeinColor = colorProx;
  let subDir = veinProx * 0.5 + strongProx * 0.5;
  let subTex = lSpreadProx;
  if (hasV2Base && hasV2Vein && oriProx !== null) {
    const dBase = Math.hypot(
      (Number(q.baseL) - Number(s.baseL)) * 0.85,
      (Number(q.baseA) - Number(s.baseA)) * 2.4,
      (Number(q.baseB) - Number(s.baseB)) * 2.1
    );
    const baseProx = Math.exp(-dBase / 20);
    const dVein = Math.hypot(
      (Number(q.veinL) - Number(s.veinL)) * 0.80,
      (Number(q.veinA) - Number(s.veinA)) * 2.0,
      (Number(q.veinB) - Number(s.veinB)) * 1.8
    );
    const veinColorProx = Math.exp(-dVein / 26);
    const densityProx = veinProx * 0.5 + strongProx * 0.5;
    const anisoProx = (Number.isFinite(Number(q.aniso)) && Number(s.aniso) !== undefined && Number.isFinite(Number(s.aniso)))
      ? Math.max(0, 1 - Math.abs(Number(q.aniso) - Number(s.aniso)) / 0.65)
      : 0.75;
    const dirProx = oriProx * 0.6 + anisoProx * 0.4;
    const fineProx = (Number.isFinite(Number(q.fineRatio)) && Number.isFinite(Number(s.fineRatio)))
      ? Math.max(0, 1 - Math.abs(Number(q.fineRatio) - Number(s.fineRatio)) / 0.75)
      : 0.75;
    const unifProx = (Number.isFinite(Number(q.edgeUniformity)) && Number.isFinite(Number(s.edgeUniformity)))
      ? Math.max(0, 1 - Math.abs(Number(q.edgeUniformity) - Number(s.edgeUniformity)) / 0.55)
      : 0.75;
    const texProx = fineProx * 0.55 + unifProx * 0.45;
    const histPart = histInter !== null ? histInter : ratioProx;

    subBase = baseProx * 0.75 + histPart * 0.25;
    subVeinColor = veinColorProx;
    subDir = dirProx * 0.55 + densityProx * 0.45;
    subTex = texProx * 0.65 + lSpreadProx * 0.35;

    score =
      baseProx * 0.24 +
      veinColorProx * 0.18 +
      histPart * 0.16 +
      dirProx * 0.15 +
      densityProx * 0.14 +
      texProx * 0.10 +
      lSpreadProx * 0.03;
  } else {
    score = histInter !== null
      ? (histInter * 0.30 + colorProx * 0.25 + ratioProx * 0.23 + veinProx * 0.10 + strongProx * 0.08 + lSpreadProx * 0.04)
      : (colorProx * 0.34 + ratioProx * 0.32 + veinProx * 0.13 + strongProx * 0.12 + lSpreadProx * 0.09);
  }

  // Hard perceptual guardrails when pixel color/veining evidence is unmistakable
  let penalty = 0;
  if (qGreen > 0.26 && sGreen < 0.05) penalty += 0.18;
  if (qGreen < 0.04 && sGreen > 0.28 && qNeutral > 0.55) penalty += 0.18;
  if (qWhite > 0.45 && qDark < 0.15 && sDark > 0.55) penalty += 0.18;
  if (qDark > 0.55 && qWhite < 0.12 && sWhite > 0.48) penalty += 0.18;
  if (qB < -2.0 && sB > 4.5) penalty += 0.16;
  if (qB > 6.0 && sB < -2.5) penalty += 0.14;
  // Pure neutral white/grey stone must not match warm gold/amber or pink/rose slabs
  if (qNeutral > 0.72 && qWarm < 0.06 && (sWarm > 0.20 || (sNeutral < 0.45 && sB > 6.2))) penalty += 0.20;
  else if (qNeutral > 0.78 && qWarm < 0.05 && (sWarm > 0.12 || sB > 5.5)) penalty += 0.10;
  if (qNeutral > 0.70 && qPink < 0.05 && sPink > 0.12) penalty += 0.18;
  if (qWarm > 0.38 && sWarm < 0.04 && sNeutral > 0.85) penalty += 0.12;
  if (hasStrong && Number(q.strongRatio) > 0.28 && Number(s.strongRatio) < 0.08) penalty += 0.09;
  if (dL > 38) penalty += 0.08;

  // Vein-color & veining-pattern guardrails (prevents linear gold-veined white marble matching dark brecciated Pandora)
  if (hasV2Base && hasV2Vein) {
    const qBaseL = Number(q.baseL);
    const qVeinL = Number(q.veinL);
    const qVeinB = Number(q.veinB);
    const sVeinL = Number(s.veinL);
    const sVeinB = Number(s.veinB);
    const qAniso = Number(q.aniso) || 0;
    const sAniso = Number(s.aniso) || 0;
    // Bright white/cream base with warm gold/amber veins must NOT match heavy dark/charcoal-chunked slabs
    if (qBaseL >= 72 && qDark < 0.14 && qVeinB >= 7.5 && qVeinL >= 40 && (sDark >= 0.22 || sVeinL < 30)) {
      penalty += 0.18;
    }
    // Warm gold/amber veins vs pure cool grey veins (and vice versa)
    if (qVeinB >= 9.0 && sVeinB < 2.2) penalty += 0.08;
    if (qVeinB < 2.2 && sVeinB >= 10.0) penalty += 0.08;
    // Directional linear veining vs non-directional dark chunky/brecciated texture
    if (qAniso >= 0.18 && sAniso < 0.08 && sDark >= 0.18) penalty += 0.08;
  }

  return {
    score,
    penalty,
    dE,
    histInter,
    sub: { baseProx: subBase, veinColorProx: subVeinColor, dirProx: subDir, texProx: subTex },
  };
}

/* -------------------------------------------------------------------------- */
/*  Compact High-Signal CLIP Prompt Bank (24 prompts -> fast & reliable)      */
/* -------------------------------------------------------------------------- */

const STAGE1_STONE_PROMPTS = [
  'close-up surface of natural marble slab with mineral veining',
  'natural quartzite, pandora luxury stone, or onyx slab texture',
  'polished or honed natural stone countertop, feature wall, or tabletop surface',
  'natural travertine, granite, or limestone rock slab surface',
];

const STAGE1_NON_STONE_PROMPTS = [
  'wooden furniture, oak wood flooring, wooden cabinets, or timber',
  'fabric sofa, bed, curtains, clothing, or upholstered cushions',
  'human face, person, portrait, selfie, or people standing',
  'wide view of a factory hall or warehouse with people walking and distant racks',
  'cars, animals, pets, food, plants, sky, or outdoor street',
  'computer screen, mobile app screenshot, document text, or logo',
  'plain solid painted drywall, white plaster ceiling, or stainless steel appliances',
];

const STAGE1_CONTEXT_PROMPTS = [
  { id: 'raw-slab', label: 'Showroom stone slab', prompt: 'full natural stone slab standing upright in a stone showroom' },
  { id: 'countertop', label: 'Kitchen countertop or island', prompt: 'natural marble or travertine kitchen island countertop' },
  { id: 'feature-wall', label: 'Feature wall or backsplash', prompt: 'bookmatched natural stone feature wall or kitchen backsplash' },
  { id: 'tabletop', label: 'Stone tabletop or vanity', prompt: 'natural marble dining table, coffee table, or bathroom vanity' },
  { id: 'closeup', label: 'Close-up stone surface', prompt: 'macro close-up photo filling the frame with natural stone texture' },
];

const STAGE2_STONE_TYPE_PROMPTS = [
  {
    id: 'white-marble',
    stoneType: 'Natural Marble',
    category: 'Natural Marble',
    prompt: 'white or light grey natural marble stone with grey, gold, or black veining',
  },
  {
    id: 'pandora-crystalline',
    stoneType: 'Natural Quartzite',
    category: 'Natural Quartzite',
    prompt: 'luxury crystalline brecciated quartzite stone with large translucent quartz crystals and contrasting mineral chunks',
  },
  {
    id: 'jadeite-emerald',
    stoneType: 'Natural Jadeite',
    category: 'Natural Jadeite',
    prompt: 'emerald green, jade green, turquoise, or glacial blue natural luxury stone with mineral veining',
  },
  {
    id: 'accent-marble',
    stoneType: 'Natural Marble',
    category: 'Natural Marble',
    prompt: 'warm beige, rose pink, blush, caramel, or violet purple veined natural marble',
  },
  {
    id: 'dark-marble',
    stoneType: 'Natural Marble',
    category: 'Natural Marble',
    prompt: 'jet black, obsidian, or dark charcoal natural marble with white or gold veins',
  },
  {
    id: 'travertine',
    stoneType: 'Natural Travertine',
    category: 'Natural Travertine',
    prompt: 'warm beige, ivory, or sand natural travertine limestone with horizontal linear stripes and matte porous texture',
  },
  {
    id: 'granite',
    stoneType: 'Natural Granite',
    category: 'Natural Granite',
    prompt: 'speckled coarse-grained natural granite rock slab with uniform crystals',
  },
];

const STAGE2_TONE_PROMPTS = [
  { tone: 'White', prompt: 'bright white or pale light-grey natural stone surface' },
  { tone: 'Warm', prompt: 'warm cream, ivory, beige, gold, amber, pink, brown, or violet natural stone' },
  { tone: 'Green', prompt: 'emerald green, sage green, forest green, jade, teal, or blue-green natural stone' },
  { tone: 'Dark', prompt: 'black, obsidian, or very dark charcoal natural stone surface' },
];

/* -------------------------------------------------------------------------- */
/*  Math & Resilient Jina CLIP v2 Helper (with 429/5xx retry)                 */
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

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJinaEmbeddings(apiKey, model, dims, inputs) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(450 * attempt);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 11_000) : null;
    try {
      const resp = await fetch('https://api.jina.ai/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          model,
          dimensions: dims,
          normalized: true,
          embedding_type: 'float',
          input: inputs,
        }),
      });
      if (resp.status === 429 || resp.status >= 500) {
        const detail = await resp.text().catch(() => '');
        lastErr = new Error(`Jina HTTP ${resp.status}: ${detail.slice(0, 120)}`);
        lastErr.status = resp.status;
        continue;
      }
      if (!resp.ok) {
        const detail = await resp.text().catch(() => '');
        const err = new Error(`Jina HTTP ${resp.status}: ${detail.slice(0, 140)}`);
        err.status = resp.status;
        throw err;
      }
      const json = await resp.json();
      const rows = Array.isArray(json?.data) ? json.data : [];
      if (rows.length !== inputs.length) {
        throw new Error(`Expected ${inputs.length} embeddings, got ${rows.length}`);
      }
      return rows.map((row) => l2Normalize(row.embedding || [], dims));
    } catch (err) {
      lastErr = err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Jina embeddings request failed');
}

async function fetchGeminiEmbeddings(apiKey, model, dims, inputs) {
  const modelPath = model.startsWith('models/') ? model : `models/${model}`;
  const requests = inputs.map((inp) => {
    let parts;
    if (inp.text) {
      parts = [{ text: inp.text }];
    } else if (inp.image) {
      const m = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(String(inp.image));
      const mimeType = m ? (m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase()) : 'image/jpeg';
      const data = m ? m[2] : String(inp.image);
      parts = [{ inline_data: { mime_type: mimeType, data } }];
    } else {
      parts = [{ text: '' }];
    }
    return {
      model: modelPath,
      content: { parts },
      outputDimensionality: dims,
    };
  });

  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await sleep(450 * attempt);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 12_000) : null;
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${modelPath}:batchEmbedContents`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          signal: ctrl ? ctrl.signal : undefined,
          body: JSON.stringify({ requests }),
        }
      );
      if (resp.status === 429 || resp.status >= 500) {
        const detail = await resp.text().catch(() => '');
        lastErr = new Error(`Gemini Embed HTTP ${resp.status}: ${detail.slice(0, 120)}`);
        continue;
      }
      if (!resp.ok) {
        const detail = await resp.text().catch(() => '');
        throw new Error(`Gemini Embed HTTP ${resp.status}: ${detail.slice(0, 140)}`);
      }
      const json = await resp.json();
      const rows = Array.isArray(json?.embeddings) ? json.embeddings : [];
      if (rows.length !== inputs.length) {
        throw new Error(`Expected ${inputs.length} Gemini embeddings, got ${rows.length}`);
      }
      return rows.map((row) => l2Normalize(row.values || [], dims));
    } catch (err) {
      lastErr = err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Gemini embeddings request failed');
}

async function fetchEmbeddingsUnified(embModel, dims, inputs) {
  const isGemini = String(embModel || '').toLowerCase().includes('gemini');
  if (isGemini) {
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!geminiKey) throw new Error('missing_gemini_api_key');
    return fetchGeminiEmbeddings(geminiKey, embModel, dims, inputs);
  }
  const jinaKey = (process.env.JINA_API_KEY || '').trim();
  if (!jinaKey) throw new Error('missing_jina_api_key');
  return fetchJinaEmbeddings(jinaKey, embModel, dims, inputs);
}

async function getTextPromptBank(model, dims) {
  if (cachedTextBank && cachedTextBank.model === model && cachedTextBank.dims === dims) {
    return cachedTextBank.bank;
  }
  const allTexts = [
    ...STAGE1_STONE_PROMPTS,
    ...STAGE1_NON_STONE_PROMPTS,
    ...STAGE1_CONTEXT_PROMPTS.map((x) => x.prompt),
    ...STAGE2_STONE_TYPE_PROMPTS.map((x) => x.prompt),
    ...STAGE2_TONE_PROMPTS.map((x) => x.prompt),
  ];
  const vecs = await fetchEmbeddingsUnified(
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
  };

  cachedTextBank = { model, dims, bank };
  return bank;
}

/* -------------------------------------------------------------------------- */
/*  Optional Vision LLM Stage 1 + Stage 2 Analyzer (Gemini / OpenAI / Qwen)   */
/* -------------------------------------------------------------------------- */

function normalizeGeminiBox2d(box) {
  if (!Array.isArray(box) || box.length !== 4) return null;
  let [ymin, xmin, ymax, xmax] = box.map((v) => Number(v));
  if (![ymin, xmin, ymax, xmax].every(Number.isFinite)) return null;
  const mx = Math.max(ymin, xmin, ymax, xmax);
  const scale = mx > 100 ? 1000 : (mx > 1.5 ? 100 : 1);
  ymin /= scale; xmin /= scale; ymax /= scale; xmax /= scale;
  return clampBox([xmin, ymin, xmax, ymax]);
}

function normalizeGeminiPolygon2d(poly) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const pts = [];
  for (const pt of poly.slice(0, 12)) {
    if (!Array.isArray(pt) || pt.length !== 2) continue;
    let [y, x] = pt.map((v) => Number(v));
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const mx = Math.max(x, y);
    const scale = mx > 100 ? 1000 : (mx > 1.5 ? 100 : 1);
    x = Math.max(0, Math.min(1, x / scale));
    y = Math.max(0, Math.min(1, y / scale));
    pts.push([Number(x.toFixed(3)), Number(y.toFixed(3))]);
  }
  return pts.length >= 3 ? pts : null;
}

async function runVisionLocateStone(imageDataUrl) {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!geminiKey) return null;
  const dataMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(imageDataUrl);
  if (!dataMatch) return null;
  const mimeType = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
  const base64Data = dataMatch[2];

  const prompt = `You are a precision spatial vision detector for architectural natural stone slabs, countertops, trays, walls, and tables.
Inspect this photo and detect ONLY the primary natural stone surface itself (marble, quartzite, jadeite, travertine, onyx, granite) plus EVERY non-stone object overlapping or sitting on it.

Return ONLY valid JSON using Gemini native 0-1000 integer coordinates ([ymin, xmin, ymax, xmax] for boxes, [[y, x], ...] for polygon):
{
  "hasStone": true,
  "surfaceLabel": "short label e.g. Green & white veined marble vanity tray",
  "stone_box_2d": [ymin, xmin, ymax, xmax],
  "stone_polygon_2d": [[y1, x1], [y2, x2], [y3, x3], [y4, x4]],
  "clean_stone_box_2d": [ymin, xmin, ymax, xmax],
  "exclude_boxes_2d": [[ymin, xmin, ymax, xmax]]
}

CRITICAL RULES:
- Every coordinate is integer 0..1000 (0 = top/left edge, 1000 = bottom/right edge).
- stone_box_2d: tight bounding box around ONLY the foreground natural stone object/slab (ignore mirror reflections, surrounding white desks/vanities, walls, ceilings, wood panels, floors, rugs, sofas, chairs).
- stone_polygon_2d: 4 to 8 ordered [y, x] corner vertices tracing the EXACT real silhouette/perspective edges of the natural stone surface. If the tray, tabletop, or island is viewed at a diagonal angle, output its ACTUAL tilted corner vertices (e.g. topmost corner, rightmost corner, bottommost corner, leftmost corner) — NEVER an axis-aligned rectangle — so surrounding white desk/floor triangles outside the stone are 100% excluded!
- exclude_boxes_2d: list EVERY non-stone object sitting on, mounted on, or overlapping the stone — including BOTH large items (TVs, soundbars, sinks, faucets, chairs, lamps, cabinets) AND small items (watches, rings, necklaces, jewelry, cups, plates, bowls, bottles, books, candles, vases, hands). Return [] only if the stone surface is completely bare.
- clean_stone_box_2d: the largest 100% UNOBSTRUCTED rectangular patch of pure natural stone INSIDE stone_polygon_2d that contains ZERO excluded objects and ZERO surrounding background/desk/wall.
- If there is no clear natural stone surface in the photo, set hasStone to false.`;

  const visionModel = (process.env.GEMINI_VISION_MODEL || 'gemini-3.1-flash-lite').trim();
  const modelsToTry = Array.from(new Set([visionModel, 'gemini-3.1-flash-lite', 'gemini-3.8-flash']));
  let lastErr = 'no_models';
  for (const m of modelsToTry) {
    const mCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const mTimer = mCtrl ? setTimeout(() => mCtrl.abort(), 9000) : null;
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
          signal: mCtrl ? mCtrl.signal : undefined,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: base64Data } }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.1, maxOutputTokens: 520 },
          }),
        }
      );
      if (!resp.ok) {
        lastErr = `${m}:HTTP_${resp.status}`;
        continue;
      }
      const payload = await resp.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        lastErr = `${m}:empty_text`;
        continue;
      }
      const cleaned = String(rawText).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object') {
        const stoneBox = normalizeGeminiBox2d(parsed.stone_box_2d) || clampBox(parsed.stoneBox);
        const stonePolygon = normalizeGeminiPolygon2d(parsed.stone_polygon_2d) || null;
        const cleanStoneBox = normalizeGeminiBox2d(parsed.clean_stone_box_2d) || (Array.isArray(parsed.cleanStoneBox) ? clampBox(parsed.cleanStoneBox) : stoneBox);
        const rawEx = Array.isArray(parsed.exclude_boxes_2d) ? parsed.exclude_boxes_2d : (Array.isArray(parsed.excludeBoxes) ? parsed.excludeBoxes : []);
        const excludeBoxes = rawEx
          .map((b) => (Array.isArray(parsed.exclude_boxes_2d) ? normalizeGeminiBox2d(b) : clampBox(b)))
          .filter(Boolean)
          .slice(0, 12);
        return {
          ok: true,
          provider: m,
          hasStone: parsed.hasStone !== false,
          surfaceLabel: String(parsed.surfaceLabel || 'Natural stone surface').slice(0, 80),
          stoneBox,
          stonePolygon,
          cleanStoneBox,
          excludeBoxes,
        };
      }
    } catch (e) {
      lastErr = `${m}:${e?.name || e?.message || 'err'}`;
    } finally {
      if (mTimer) clearTimeout(mTimer);
    }
  }
  return { ok: false, reason: 'locate_unavailable', detail: lastErr };
}

async function runVisionLLMStage12(imageDataUrl) {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.DASHSCOPE_API_KEY || '').trim();
  if (!geminiKey && !openaiKey) return null;

  const dataMatch = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(imageDataUrl);
  if (!dataMatch) return null;
  const mimeType = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
  const base64Data = dataMatch[2];

  const prompt = `You are a senior natural stone geologist & SlabMatch architectural specialist.
Follow these two steps carefully before any inventory matching:
STAGE 1 — Study the image to identify WHERE the primary natural stone surface is (marble, quartzite, crystalline Pandora/Patagonia stone, jadeite, onyx, travertine, granite, limestone). STRICTLY exclude TVs, black screens, soundbars, mirrors, people, wood floors, wooden wall panels, shelves, cabinets, fabric sofas, chairs, plants, steel racks, and unrelated background. If a TV or furniture sits in front of the stone wall, IGNORE that TV/furniture completely — NEVER treat black TV screens or chair/wood colors as stone base or vein colors. If there is NO clear foreground natural stone surface visible (e.g., portrait, car, food, wood, fabric, screenshot, plain painted wall, or wide warehouse view with people), set hasStone to false.
STAGE 2 — Analyze ONLY that isolated natural stone surface. Mentally compensate for warm yellow indoor bulbs (2700K) or cool blue shadows (7000K) so you identify the TRUE physical base color and vein color of the stone. Recognize its geological stone type (NEVER a color description), real trade variety if recognizable, true color tone family, veining pattern AND vein color, and finish.

Return ONLY valid JSON with this exact schema:
{
  "hasStone": true,
  "stoneConfidence": 0.92,
  "notStoneReason": "",
  "box": [0.15, 0.20, 0.85, 0.80],
  "surfaceContext": "Kitchen island countertop",
  "stoneType": "Natural Marble | Natural Quartzite | Natural Onyx | Natural Jadeite | Natural Travertine | Natural Granite | Natural Limestone",
  "stoneSubType": "white-marble | pandora-crystalline | jadeite-emerald | accent-marble | dark-marble | travertine | granite",
  "recognizedVariety": "EXACT worldwide commercial stone trade name based on veining pattern, color, and mineral structure — e.g. Blue Roma Quartzite, Calacatta Rosa, Breccia Capraia, Rosa Portugal, Arabescato Vagli, Arabescato Corchia, Arabescato Altissimo, Calacatta Gold, Calacatta Viola, Calacatta Borghini, Statuario, Bianco Carrara, Volakas, Pietra Grey, Athens Grey, Fior di Bosco, Grigio Carnico, Nero Marquina, Sahara Noir, Portoro, Verde Alpi, Prada Green, Panda White, Fendi White, Taj Mahal, Patagonia, Pandora, White Macaubas, Super White, Cristallo, Azul Macaubas, Honey Onyx, White Onyx, Green Onyx, Roman Travertine, Silver Travertine, Navona Travertine, Crema Marfil, Botticino, Dark Emperador, Light Emperador, Daino Reale, Rosso Levanto, Four Seasons, Fusion Wow, Baida Jadeite, Blue Jade, Bulgari Purple",
  "alsoKnownAs": "1-2 common commercial aliases if applicable, e.g. Roma Blue, Roma Imperiale (or empty string)",
  "origin": "Typical quarry origin country, e.g. Italy, Brazil, Turkey, Iran, Spain, Greece, Portugal, China, India, Pakistan, Mexico",
  "toneFamily": "White | Grey | Warm | Green | Dark",
  "veiningStyle": "short phrase describing veining pattern and vein color",
  "finish": "Polished | Honed / Matte | Leathered / Textured | Rough / Unfinished",
  "dominantTones": ["tone1", "tone2", "tone3"],
  "summary": "concise 1-sentence expert description of the isolated natural stone",
  "tags": {
    "base_color": "pure_white | warm_white_cream | light_grey | charcoal_black | beige_sand | emerald_green | jade_aqua | blue_grey | rose_pink | violet_purple | brown_bronze",
    "vein_color": "none | black_charcoal | cool_grey | gold_amber | brown_rust | white | green_jade | violet_burgundy | pink_rose | multi_color",
    "pattern_type": "linear_veined | webbed_net | brecciated_chunky | cloudy_watercolor | banded_layered | speckled_granular",
    "vein_density": "minimal | moderate | heavy_dramatic",
    "vein_direction": "diagonal | horizontal | vertical | flowing_organic | chaotic_random",
    "color_distribution": "uniform_base | soft_gradient | zoned_patches | high_contrast_islands",
    "translucency": "opaque | semi_translucent_quartz | translucent_backlit",
    "contrast_level": "low_subtle | medium | high_bold"
  },
  "profile": {
    "baseColors": {
      "primary": "e.g. Warm Ivory White",
      "secondary": "e.g. Pale Warm Grey (or None)",
      "irregularity": "e.g. Soft cloudy cream undertones across mid-slab"
    },
    "veinColors": {
      "primary": "e.g. Warm Amber Gold",
      "secondary": "e.g. Charcoal Grey (or None)",
      "irregularity": "e.g. Subtle rust-brown halos along vein edges"
    },
    "veinCharacteristics": {
      "thickness": "e.g. Mixed fine hairline (1-3 mm) & bold ribbons (15-30 mm)",
      "density": "e.g. Moderate with open breathing areas",
      "branching": "e.g. Forking / dendritic with secondary hairline offshoots",
      "directionality": "e.g. Diagonal sweeping flow",
      "edgeSharpness": "e.g. Soft-feathered with subtle mineral halos (or Crisp-defined)"
    },
    "grainCharacteristics": {
      "structure": "e.g. Fine tight micro-crystalline marble grain",
      "crystalPockets": "e.g. No — tight uniform matrix (or Yes — translucent quartz clusters & mineral flecks)"
    },
    "colorZones": {
      "hasZones": true,
      "areaCoverage": "e.g. ~30% of slab in concentrated upper-right & center pockets (empty if hasZones is false)",
      "baseColor": "e.g. Primary: Translucent Grey / Secondary: Cream / Irregularity: Cloudy transitions",
      "veinColor": "e.g. Primary: Dark Umber / Secondary: Gold flecks / Irregularity: Dense mineral clustering",
      "grain": "e.g. Coarser semi-translucent quartz crystal clusters"
    },
    "specialNotes": "e.g. Distinct brecciated crystal islands; strong diagonal spine ideal for bookmatching"
  }
}
Rules:
- box must be normalized [x0, y0, x1, y1] between 0 and 1 tightly framing ONLY the natural stone surface (exclude cabinets/furniture).
- stoneType MUST be geologically accurate and one of the 7 types above — NEVER a color description:
  * Calacatta, Arabescato (Vagli / Corchia / Altissimo / Classico), Carrara, Statuario, Volakas, Pietra Grey, Athens Grey, Fior di Bosco, Grigio Carnico, Nero Marquina, Sahara Noir, Portoro, Crema Marfil, Emperador, Panda White, Fendi White/Pink, Bulgari/Viola, Prada Green / Verde Alpi -> "Natural Marble" (NOT Quartzite!)
  * Pandora, Patagonia, Taj Mahal, White Macaubas, Super White, Cristallo, Blue Roma, Azul Macaubas, Mont Blanc -> "Natural Quartzite"
  * Honey Onyx, White Onyx, Green Onyx, Pink Onyx -> "Natural Onyx"
  * Baida Jadeite, Emerald Jade, Blue Jade, Amazonite -> "Natural Jadeite"
  * Travertine / Roman Travertine / Silver Travertine / Navona -> "Natural Travertine"
  * Granite -> "Natural Granite"
  * Limestone / Jura / Moca Cream -> "Natural Limestone"
- ALWAYS identify the closest real worldwide commercial trade name in recognizedVariety from its veining, base hue, and mineral structure. Pay close attention to these commonly confused diagnostic stones:
  * Pale ice-blue / cool grey-blue quartzite base with bold copper, rust-brown, and golden crackled/lightning veins -> "Blue Roma Quartzite" (origin: Brazil, alsoKnownAs: "Roma Blue, Roma Imperiale"). Do NOT mislabel as Pandora or Patagonia!
  * Warm blush-pink / salmon-peach brecciated marble with dark charcoal, dark green-black, or burgundy webbed veining -> "Calacatta Rosa" or "Breccia Capraia Pink" (origin: Italy, alsoKnownAs: "Breccia Capraia Pink, Pink Calacatta Viola"). Do NOT mislabel as plain beige marble!
  * Crisp white marble with deep burgundy/cabernet purple brecciated veining -> "Calacatta Viola" (origin: Italy).
  * Translucent cream/white quartz crystal chunks with bold black & amber breccia -> "Pandora" or "Patagonia" (origin: Brazil).
  * Bright white marble with swirling oval/reticulated grey veining -> "Arabescato Vagli" / "Arabescato Corchia" (origin: Italy).
  * Bright white marble with bold diagonal warm gold & grey ribbons -> "Calacatta Gold" (origin: Italy).
  * Warm creamy ivory quartzite with soft wispy flowing beige/gold veins -> "Taj Mahal" (origin: Brazil).
- toneFamily MUST be one of: White, Grey, Warm, Green, Dark (reflecting the stone's TRUE physical color, not warm/cool room lighting).`;

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 14000) : null;

  try {
    if (geminiKey) {
      const visionModel = (process.env.GEMINI_VISION_MODEL || 'gemini-3.1-flash-lite').trim();
      const extractJson = (raw) => {
        if (!raw) return null;
        const cleaned = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
        return JSON.parse(cleaned);
      };

      const modelsToTry = Array.from(new Set([visionModel, 'gemini-3.1-flash-lite', 'gemini-3.8-flash']));
      for (const m of modelsToTry) {
        const mCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const mTimer = mCtrl ? setTimeout(() => mCtrl.abort(), 7500) : null;
        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': geminiKey,
              },
              signal: mCtrl ? mCtrl.signal : undefined,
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
          if (!resp.ok) continue;
          const payload = await resp.json();
          const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
          const parsed = extractJson(rawText);
          if (parsed) return { provider: m, data: parsed };
        } catch {
          // Try next Gemini 3.x model
        } finally {
          if (mTimer) clearTimeout(mTimer);
        }
      }
      return null;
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
/*  Geometry & Veining Helpers                                                */
/* -------------------------------------------------------------------------- */

function clampBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return [0.08, 0.08, 0.92, 0.92];
  let [x0, y0, x1, y1] = box.map((v) => Number(v));
  if (![x0, y0, x1, y1].every(Number.isFinite)) return [0.08, 0.08, 0.92, 0.92];
  const mx = Math.max(x0, y0, x1, y1);
  if (mx > 1.5) {
    const scale = mx > 100 ? 1000 : 100;
    x0 /= scale; y0 /= scale; x1 /= scale; y1 /= scale;
  }
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (y0 > y1) [y0, y1] = [y1, y0];
  x0 = Math.max(0, Math.min(0.9, x0));
  y0 = Math.max(0, Math.min(0.9, y0));
  x1 = Math.max(x0 + 0.06, Math.min(1, x1));
  y1 = Math.max(y0 + 0.06, Math.min(1, y1));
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

function describeVeiningFromLab(lab, subType) {
  if (subType === 'travertine') return 'Linear layered banding';
  if (lab) {
    const lSpread = Number(lab.lSpread) || 0;
    const horiz = Number(lab.horizRatio) || 0.5;
    const edgeMean = Number(lab.edgeMean) || 0;
    const strongRatio = Number(lab.strongRatio) || 0;
    const aniso = Number(lab.aniso) || 0;
    const ori4 = Array.isArray(lab.ori4) && lab.ori4.length === 4 ? lab.ori4 : null;

    // Infer vein color directly from high-gradient vein pixels (veinL, veinA, veinB)
    let veinColor = '';
    if (Number.isFinite(Number(lab.veinL))) {
      const vL = Number(lab.veinL);
      const vA = Number(lab.veinA) || 0;
      const vB = Number(lab.veinB) || 0;
      if (vA <= -5.0) veinColor = 'emerald/jade';
      else if (vA >= 6.5 && vB < 10) veinColor = 'rose/violet';
      else if (vB >= 9.0 && vL >= 36) veinColor = 'gold/amber';
      else if (vB >= 5.0 && vL < 58) veinColor = 'warm taupe';
      else if (vL < 34 && Math.abs(vB) < 7) veinColor = 'charcoal';
      else veinColor = 'grey';
    }

    if (subType === 'pandora-crystalline') {
      return veinColor ? `Crystalline brecciated · ${veinColor} minerals` : 'Crystalline brecciated structure';
    }
    if (subType === 'jadeite-emerald') {
      return veinColor ? `Organic ${veinColor} mineral veining` : 'Organic mineral veining & waves';
    }

    // Infer veining direction & pattern from 4-bin Sobel orientation + anisotropy
    const diagEnergy = ori4 ? (Number(ori4[1]) + Number(ori4[3])) : 0;
    const horizEnergy = ori4 ? Number(ori4[0]) : horiz;
    let pattern = 'Natural';
    if (diagEnergy >= 0.54 && aniso >= 0.12) pattern = 'Diagonal';
    else if ((horizEnergy >= 0.34 && aniso >= 0.15) || (horiz > 0.58 && lSpread < 30)) pattern = 'Linear horizontal';
    else if (lSpread > 42 && (edgeMean > 0.09 || strongRatio > 0.13)) pattern = 'Bold high-contrast';
    else if (lSpread > 28) pattern = 'Flowing';
    else pattern = 'Fine delicate';

    return veinColor ? `${pattern} ${veinColor} veining` : `${pattern} veining`;
  }
  if (subType === 'pandora-crystalline') return 'Crystalline brecciated structure';
  if (subType === 'jadeite-emerald') return 'Organic mineral veining & waves';
  return 'Natural mineral veining';
}

function inferTagsFromLab(lab, toneFamily, subType) {
  const out = {};
  const bL = Number(lab?.baseL ?? lab?.meanL ?? 62);
  const bA = Number(lab?.baseA ?? lab?.meanA ?? 0);
  const bB = Number(lab?.baseB ?? lab?.meanB ?? 4);
  const vL = Number(lab?.veinL ?? lab?.meanL ?? 45);
  const vA = Number(lab?.veinA ?? lab?.meanA ?? 0);
  const vB = Number(lab?.veinB ?? lab?.meanB ?? 4);
  const lSpread = Number(lab?.lSpread ?? 24);
  const edgeMean = Number(lab?.edgeMean ?? 0.06);
  const strongRatio = Number(lab?.strongRatio ?? 0.08);
  const horiz = Number(lab?.horizRatio ?? 0.5);
  const aniso = Number(lab?.aniso ?? 0.1);
  const edgeUniformity = Number(lab?.edgeUniformity ?? 0.6);
  const ori4 = Array.isArray(lab?.ori4) && lab.ori4.length === 4 ? lab.ori4 : null;

  // 1. base_color
  if (bA <= -5.5 && bL < 54) out.base_color = 'emerald_green';
  else if (bA <= -4.0) out.base_color = 'jade_aqua';
  else if (bL < 36 && Math.abs(bB) < 8) out.base_color = 'charcoal_black';
  else if (bL < 52 && bB >= 8) out.base_color = 'brown_bronze';
  else if (bA >= 6.5 && bB < 9 && bL >= 52) out.base_color = 'rose_pink';
  else if (bA >= 6.0 && bB < 3) out.base_color = 'violet_purple';
  else if (bB <= -4.0 && bL >= 42) out.base_color = 'blue_grey';
  else if (bL >= 80 && Math.abs(bA) < 3.5 && bB < 5.5) out.base_color = 'pure_white';
  else if (bL >= 72 && bB >= 5.5 && bB < 14) out.base_color = 'warm_white_cream';
  else if (bL >= 55 && bB >= 9) out.base_color = 'beige_sand';
  else if (bL >= 52 && Math.abs(bB) < 6) out.base_color = 'light_grey';
  else if (toneFamily === 'Green') out.base_color = 'emerald_green';
  else if (toneFamily === 'Dark') out.base_color = 'charcoal_black';
  else if (toneFamily === 'White') out.base_color = 'warm_white_cream';
  else if (toneFamily === 'Grey') out.base_color = 'light_grey';
  else out.base_color = 'beige_sand';

  // 2. vein_color
  if (lSpread < 12 && edgeMean < 0.03) out.vein_color = 'none';
  else if (vA <= -4.8) out.vein_color = 'green_jade';
  else if (vA >= 6.5 && vB < 6 && vL < 52) out.vein_color = 'violet_burgundy';
  else if (vA >= 6.5 && vL >= 52) out.vein_color = 'pink_rose';
  else if (vB >= 11 && vL >= 40) out.vein_color = 'gold_amber';
  else if (vB >= 6.5 && vL < 54) out.vein_color = 'brown_rust';
  else if (vL >= 74 && bL < 48) out.vein_color = 'white';
  else if (vL < 36 && Math.abs(vB) < 7) out.vein_color = 'black_charcoal';
  else out.vein_color = 'cool_grey';

  // 3. pattern_type
  if (subType === 'travertine' || (horiz > 0.62 && aniso >= 0.16 && lSpread < 34)) out.pattern_type = 'banded_layered';
  else if (subType === 'pandora-crystalline' || (lSpread >= 44 && strongRatio >= 0.14)) out.pattern_type = 'brecciated_chunky';
  else if (edgeMean > 0.095 && aniso < 0.10) out.pattern_type = 'webbed_net';
  else if (aniso >= 0.14) out.pattern_type = 'linear_veined';
  else if (edgeMean < 0.045) out.pattern_type = 'cloudy_watercolor';
  else out.pattern_type = 'linear_veined';

  // 4. vein_density
  if (strongRatio >= 0.13 || edgeMean >= 0.095) out.vein_density = 'heavy_dramatic';
  else if (strongRatio <= 0.04 && edgeMean <= 0.045) out.vein_density = 'minimal';
  else out.vein_density = 'moderate';

  // 5. vein_direction
  const diagEnergy = ori4 ? (Number(ori4[1]) + Number(ori4[3])) : 0;
  const horizEnergy = ori4 ? Number(ori4[0]) : horiz;
  const vertEnergy = ori4 ? Number(ori4[2]) : (1 - horiz);
  if (diagEnergy >= 0.54 && aniso >= 0.10) out.vein_direction = 'diagonal';
  else if (horizEnergy >= 0.36 && aniso >= 0.12) out.vein_direction = 'horizontal';
  else if (vertEnergy >= 0.36 && aniso >= 0.12) out.vein_direction = 'vertical';
  else if (lSpread >= 40 && aniso < 0.09) out.vein_direction = 'chaotic_random';
  else out.vein_direction = 'flowing_organic';

  // 6. color_distribution
  if (lSpread >= 44 && edgeUniformity < 0.55) out.color_distribution = 'high_contrast_islands';
  else if (edgeUniformity < 0.62) out.color_distribution = 'zoned_patches';
  else if (lSpread >= 24) out.color_distribution = 'soft_gradient';
  else out.color_distribution = 'uniform_base';

  // 7. translucency
  if (subType === 'pandora-crystalline' || subType === 'jadeite-emerald') out.translucency = 'semi_translucent_quartz';
  else out.translucency = 'opaque';

  // 8. contrast_level
  if (lSpread >= 38 || strongRatio >= 0.12) out.contrast_level = 'high_bold';
  else if (lSpread <= 18 && strongRatio <= 0.05) out.contrast_level = 'low_subtle';
  else out.contrast_level = 'medium';

  return out;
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

  const embData = loadEmbeddings();
  const model = embData?.model || 'jina-clip-v2';
  const isGeminiEmb = String(model).toLowerCase().includes('gemini');
  const apiKey = isGeminiEmb
    ? (process.env.GEMINI_API_KEY || '').trim()
    : (process.env.JINA_API_KEY || '').trim();
  const hasVisionLLM = Boolean(
    (process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || process.env.DASHSCOPE_API_KEY || '').trim()
  );

  if (req.method === 'GET') {
    const count = embData ? embData.slabs.length : 0;
    return res.status(200).json({
      ok: Boolean(apiKey && count > 0),
      engine: isGeminiEmb ? 'slabmatch-4stage-gemini' : 'slabmatch-4stage-ai',
      embeddingModel: model,
      visionModel: (process.env.GEMINI_API_KEY || '').trim() ? (process.env.GEMINI_VISION_MODEL || 'gemini-3.8-flash') : null,
      pipeline: ['locate-stone', 'recognize-type', 'match-inventory', 'check-availability'],
      hasApiKey: Boolean(apiKey),
      hasVisionLLM,
      embeddingsLoaded: count,
      slabSigsLoaded: loadSlabVisualSigs().size,
      slabTagsLoaded: loadSlabTagsMap().size,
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

  // Fast Stage-0 spatial stone locator + obstacle exclusion (TVs, furniture, wood panels)
  if (body && body.mode === 'locate') {
    if (!DATA_URL_RE.test(primaryImageUrl)) {
      return res.status(200).json({ ok: false, reason: 'invalid_image' });
    }
    const loc = await runVisionLocateStone(primaryImageUrl);
    return res.status(200).json(loc || { ok: false, reason: 'locate_unavailable' });
  }

  const rawCandidates = Array.isArray(body?.candidates) ? body.candidates : [];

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

  const dims = Number(embData.dimensions || embData.dims) || 512;
  const staticCatalog = loadStaticCatalogMap();
  const slabSigs = loadSlabVisualSigs();
  const slabTags = loadSlabTagsMap();

  try {
    // Load text bank first if cold (avoids firing two simultaneous embedding bursts on cold start -> prevents 429)
    const textBank = await getTextPromptBank(model, dims);
    const [candVecs, visionRes, liveAvail] = await Promise.all([
      fetchEmbeddingsUnified(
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
      const margin = (maxPos - maxNeg) * 0.70 + (avgPos - avgNeg) * 0.30;

      // Check direct catalogue visual match strength for this candidate (skip non-slab display albums)
      let maxCatalogSim = 0;
      for (const slab of embData.slabs) {
        if (!slab || isNonSlabDisplayCode(slab.c) || !Array.isArray(slab.v) || slab.v.length !== dims) continue;
        const s = dotVec(vec, slab.v, dims);
        if (s > maxCatalogSim) maxCatalogSim = s;
      }

      // Prefer focused stone crops for wide room photos, but never penalize full/large frames
      // when they directly match a real slab photo in our catalogue (>= 0.94)
      const boxArea = (cand.box[2] - cand.box[0]) * (cand.box[3] - cand.box[1]);
      const focusBonus = !userCropped && boxArea < 0.80 && maxCatalogSim < 0.94 ? 0.022 : 0;
      const texBonus = (cand.textureScore - 0.5) * 0.025;
      const catalogBonus = maxCatalogSim >= 0.94 ? (maxCatalogSim - 0.90) * 1.5 : 0;
      const selectionScore = margin + maxPos * 0.40 + focusBonus + texBonus + catalogBonus;

      return { idx, cand, vec, maxPos, maxNeg, margin, maxCatalogSim, selectionScore };
    });

    let bestEval = evals[0];
    if (!userCropped && evals.length > 1) {
      // If any candidate (e.g. full slab photo) has an exact/near-exact direct slab match (>= 0.945), prefer it
      const directHit = evals
        .slice()
        .sort((a, b) => b.maxCatalogSim - a.maxCatalogSim)[0];
      if (directHit && directHit.maxCatalogSim >= 0.945 && directHit.maxPos >= 0.24) {
        bestEval = directHit;
      } else if (visionRes?.data?.hasStone && Array.isArray(visionRes.data.box)) {
        const vBox = clampBox(visionRes.data.box);
        bestEval = evals
          .slice()
          .sort((a, b) => (b.selectionScore + boxIoU(b.cand.box, vBox) * 0.16) - (a.selectionScore + boxIoU(a.cand.box, vBox) * 0.16))[0];
      } else {
        bestEval = evals.slice().sort((a, b) => b.selectionScore - a.selectionScore)[0];
      }
    }

    const stoneVec = bestEval.vec;
    const activeLab = bestEval.cand.lab || body?.clientLab || null;

    // Context classification for the isolated stone surface
    const ctxScores = STAGE1_CONTEXT_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.context[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    // Calibrated Stage 1 non-stone gate:
    // - Real foreground stone crops score maxPos >= 0.255 and positive stone-vs-nonStone margin
    // - Wide warehouse/people scenes (e.g. team.jpg ~0.217) or pure non-stone objects are cleanly rejected
    const minPosGate = userCropped ? 0.225 : 0.252;
    const minMarginGate = userCropped ? -0.02 : 0.005;
    const clipHasStone = bestEval.maxPos >= minPosGate && bestEval.margin >= minMarginGate;
    const visionHasStone = visionRes?.data ? Boolean(visionRes.data.hasStone) : null;
    const hasStone = visionHasStone !== null
      ? (visionHasStone || (bestEval.maxPos >= 0.30 && bestEval.margin >= 0.05))
      : clipHasStone;

    const stoneConfidence = Math.max(
      0.1,
      Math.min(
        0.99,
        visionRes?.data?.stoneConfidence != null
          ? Number(visionRes.data.stoneConfidence)
          : 0.45 + bestEval.margin * 3.0 + (bestEval.maxPos - 0.24) * 1.6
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
        : (visionRes?.data?.notStoneReason || 'No clear foreground natural stone surface detected in this photo. Drag the frame onto the stone surface or upload a closer photo of the marble/stone.'),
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
    /*  STAGE 2: Recognize Geological Stone Type & Perceptual Color Profile   */
    /* ---------------------------------------------------------------------- */
    const typeScores = STAGE2_STONE_TYPE_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.stoneType[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    const toneScores = STAGE2_TONE_PROMPTS.map((item, i) => ({
      ...item,
      sim: dotVec(stoneVec, textBank.tone[i], dims),
    })).sort((a, b) => b.sim - a.sim);

    // Stage 2 Tone: prioritize real pixel CIELAB of the isolated stone crop over noisy CLIP text
    const labTone = inferToneFromLab(activeLab);
    let recognizedTone = labTone || toneScores[0].tone;
    if (visionRes?.data?.toneFamily && ['White', 'Grey', 'Warm', 'Green', 'Dark'].includes(visionRes.data.toneFamily)) {
      recognizedTone = visionRes.data.toneFamily;
    }

    const topGeo = typeScores[0];
    let recognizedStoneType = (visionRes?.data?.stoneType && String(visionRes.data.stoneType).trim()) || topGeo.stoneType;
    let recognizedSubType = (visionRes?.data?.stoneSubType && String(visionRes.data.stoneSubType).trim()) || topGeo.id;

    // Cross-check geological type against strong Lab cues so e.g. emerald green stone isn't labeled white marble
    if (!visionRes?.data?.stoneSubType && activeLab) {
      if (Number(activeLab.greenRatio) > 0.25) {
        recognizedStoneType = 'Natural Jadeite';
        recognizedSubType = 'jadeite-emerald';
      } else if (Number(activeLab.darkRatio) > 0.65 && recognizedSubType === 'white-marble') {
        recognizedStoneType = 'Natural Marble';
        recognizedSubType = 'dark-marble';
      } else if (Number(activeLab.brightWhiteRatio) > 0.45 && recognizedSubType === 'dark-marble') {
        recognizedStoneType = 'Natural Marble';
        recognizedSubType = 'white-marble';
      }
    }

    /* ---------------------------------------------------------------------- */
    /*  STAGE 3: Precision Match Against SlabMatch Inventory                  */
    /*  Primary: Isolated Stone Visual Embedding + Real Pixel CIELAB Match    */
    /* ---------------------------------------------------------------------- */
    const isQueryRawSlab = ctxScores[0]?.id === 'raw-slab';
    const bestByCode = new Map();
    let scannedPhotos = 0;

    for (const slab of embData.slabs) {
      if (!slab || !slab.c || !Array.isArray(slab.v) || slab.v.length !== dims) continue;
      const code = String(slab.c);
      // Skip non-slab furniture/installation display albums (cabinets, kitchen islands, room feature walls)
      if (isNonSlabDisplayCode(code)) continue;
      scannedPhotos++;

      const staticItem = staticCatalog.get(code);
      const albumBase = staticItem?.album || code.replace(/-\d{2}$/, '');
      const liveOverride = liveAvail.map.get(code) || liveAvail.map.get(albumBase);
      if (liveOverride?.hidden) continue;

      const photoImgNorm = String(slab.img || '').replace(/^\/+/, '');
      const primaryImgNorm = String(staticItem?.img || slab.img || '').replace(/^\/+/, '');
      const slabSig = slabSigs.get(photoImgNorm) || slabSigs.get(primaryImgNorm) || null;
      const tax = inferSlabTaxonomy(code, slab.n, staticItem, slabSig);
      const effTone = liveOverride?.tone || tax.tone;

      // 1. Visual cosine similarity between Stage 1 ISOLATED stone crop & slab photo
      const visualSim = dotVec(stoneVec, slab.v, dims);

      // 2. Real pixel CIELAB comparison (when client sent isolated crop Lab + slab-sigs.js exists)
      const labCmp = compareLabSigs(activeLab, slabSig);

      // 2b. Structured 8-category visual filter tags (admin Handbook v1.1 tags override default slab-tags.json)
      const baseTag = slabTags.get(code) || slabTags.get(albumBase) || null;
      const adminTag = liveOverride?.matcherTags || null;
      const sTag = adminTag ? { ...(baseTag || {}), ...adminTag } : baseTag;
      const tagCmp = compareStructuredTags(visionRes?.data?.tags || null, sTag);

      // 3. Subtle geological subtype & finish tie-breakers (kept small so heuristics NEVER override true visual matches!)
      const subTypeMatch = tax.subType === recognizedSubType;
      const subTypeBonus = subTypeMatch ? 0.012 : 0;
      const finishBonus = !isQueryRawSlab && !tax.isRough ? 0.008 : (isQueryRawSlab && tax.isRough ? 0.005 : 0);

      let combined;
      if (visualSim >= 0.945) {
        // Exact / near-exact slab photo match: let real visual similarity dominate cleanly
        const labTie = labCmp ? (labCmp.score * 0.05 - labCmp.penalty * 0.35) : 0;
        combined = visualSim * 0.95 + labTie;
      } else if (labCmp && tagCmp) {
        // Full 3-signal fusion: Gemini multimodal embedding (44%) + v2 6-trait Lab (34%) + 8-category tags (22%)
        combined = visualSim * 0.44 + labCmp.score * 0.34 + tagCmp.score * 0.22 + subTypeBonus + finishBonus - labCmp.penalty - tagCmp.penalty;
      } else if (labCmp) {
        // Interior / alternative photo: blend multimodal semantics (52%) + v2 6-trait visual descriptor (48%) - color guardrails
        combined = visualSim * 0.52 + labCmp.score * 0.48 + subTypeBonus + finishBonus - labCmp.penalty;
      } else if (tagCmp) {
        // Direct API call without clientLab: embedding (72%) + 8-category structured tags (28%)
        combined = visualSim * 0.72 + tagCmp.score * 0.28 + subTypeBonus + finishBonus - tagCmp.penalty;
      } else {
        // Direct API call without clientLab/tags: visual embedding dominates (97%) with gentle tone tiebreaker
        const toneTiebreak = effTone === recognizedTone
          ? 0.015
          : ((recognizedTone === 'White' && effTone === 'Warm') || (recognizedTone === 'Warm' && effTone === 'White') ? 0.008 : 0);
        combined = visualSim * 0.97 + toneTiebreak + subTypeBonus + finishBonus;
      }

      const prev = bestByCode.get(code);
      if (!prev || combined > prev.combined) {
        const tagPen = tagCmp ? tagCmp.penalty : 0;
        const baseScore = (tagCmp?.sub?.baseSim ?? 0.5) * 0.54 + (labCmp?.sub?.baseProx ?? 0.5) * 0.28 + visualSim * 0.18 - tagPen * 0.5;
        const veinColorScore = (tagCmp?.sub?.veinSim ?? 0.5) * 0.58 + (labCmp?.sub?.veinColorProx ?? 0.5) * 0.24 + visualSim * 0.18 - tagPen * 0.6;
        const veinPatternScore = (tagCmp?.sub?.patSim ?? 0.5) * 0.46 + (labCmp?.sub?.dirProx ?? 0.5) * 0.22 + (tagCmp?.sub?.baseSim ?? 0.5) * 0.12 + visualSim * 0.20 - tagPen * 0.4;
        const textureScore = (tagCmp?.sub?.texSim ?? 0.5) * 0.44 + (labCmp?.sub?.texProx ?? 0.5) * 0.22 + (tagCmp?.sub?.baseSim ?? 0.5) * 0.14 + visualSim * 0.20 - tagPen * 0.4;
        bestByCode.set(code, {
          code,
          name: String(slab.n || tax.enName),
          img: String(slab.img || ''),
          visualSim,
          combined,
          baseScore,
          veinColorScore,
          veinPatternScore,
          textureScore,
          labScore: labCmp ? labCmp.score : null,
          labPenalty: labCmp ? labCmp.penalty : 0,
          slabSig,
          toneMatch: effTone === recognizedTone,
          subTypeMatch,
          tax,
          effTone,
          liveOverride,
        });
      }
    }

    const allRanked = Array.from(bestByCode.values()).sort((a, b) => b.combined - a.combined);

    // HARD COLOR-FAMILY LOCK: green -> green, grey -> grey/neutral, white -> white, dark -> dark, warm -> warm
    // (bypassed only for exact same-photo slab matches >= 0.945)
    const colorLocked = allRanked.filter(
      (item) => item.visualSim >= 0.945 || isStrictColorCompatible(recognizedTone, item.effTone, activeLab, item.slabSig)
    );
    const rankedLots = colorLocked.length >= 2 ? colorLocked : allRanked;

    // Refine Stage 2 recognized stone type & variety using Visual Prototype Confirmation.
    // Always report the geological stone type (never a color description).
    // Only confirm "Available in our inventory" when visual similarity + perceptual Lab match
    // genuinely prove it is the exact same stone slab in our catalogue (>= 0.935 showroom / >= 0.95 interior).
    const topVisualMatch = rankedLots[0] || null;
    const minConfirmSim = isQueryRawSlab ? 0.935 : 0.95;
    const labConfirmOk = !topVisualMatch
      ? false
      : (
          (topVisualMatch.labPenalty || 0) < 0.05
          && (topVisualMatch.labScore == null || topVisualMatch.labScore >= 0.76)
        );
    const isConfirmedInCatalogue = Boolean(
      topVisualMatch
      && topVisualMatch.visualSim >= minConfirmSim
      && labConfirmOk
      && (recognizedSubType !== 'travertine' || topVisualMatch.visualSim >= 0.95)
    );
    let recognizedVariety = (visionRes?.data?.recognizedVariety && String(visionRes.data.recognizedVariety).trim()) || '';
    if (isConfirmedInCatalogue && topVisualMatch) {
      // Exact inventory match confirmed: trust our real catalogued stone variety & geological class over LLM guess
      recognizedVariety = topVisualMatch.tax.familyName;
      recognizedStoneType = topVisualMatch.tax.tradeGroup;
      if (!activeLab && topVisualMatch.visualSim >= 0.90) {
        recognizedTone = topVisualMatch.effTone;
      }
    } else if (!recognizedVariety) {
      if (recognizedSubType === 'travertine') {
        recognizedVariety = 'Natural Travertine';
        recognizedStoneType = 'Natural Travertine';
      } else {
        recognizedVariety = recognizedStoneType;
      }
    }

    const recognizedVeining = (visionRes?.data?.veiningStyle && String(visionRes.data.veiningStyle).trim())
      || describeVeiningFromLab(activeLab, recognizedSubType);
    const recognizedFinish = (visionRes?.data?.finish && String(visionRes.data.finish).trim())
      || (isQueryRawSlab && topVisualMatch?.tax.isRough ? 'Rough / Unfinished' : 'Polished');
    const dominantTones = Array.isArray(visionRes?.data?.dominantTones) && visionRes.data.dominantTones.length
      ? visionRes.data.dominantTones.slice(0, 3).map(String)
      : (Array.isArray(activeLab?.tones) && activeLab.tones.length
          ? activeLab.tones.slice(0, 3).map(String)
          : [recognizedTone.toLowerCase(), 'natural stone']);

    const labFallbackTags = inferTagsFromLab(activeLab, recognizedTone, recognizedSubType);
    const topMatchAlbKey = topVisualMatch ? String(topVisualMatch.code || '').replace(/-\d{2}$/, '') : '';
    const catMatchTags = (isConfirmedInCatalogue && topVisualMatch)
      ? (slabTags.get(topVisualMatch.code) || slabTags.get(topMatchAlbKey) || null)
      : null;
    const visionTags = (visionRes?.data?.tags && typeof visionRes.data.tags === 'object') ? visionRes.data.tags : null;
    const mergedTags = {};
    for (const k of ['base_color', 'vein_color', 'pattern_type', 'vein_density', 'vein_direction', 'color_distribution', 'translucency', 'contrast_level']) {
      mergedTags[k] = (catMatchTags && catMatchTags[k])
        || (visionTags && visionTags[k])
        || labFallbackTags[k];
    }

    const rawProfile = (visionRes?.data?.profile && typeof visionRes.data.profile === 'object') ? visionRes.data.profile : null;
    const hasZones = rawProfile?.colorZones
      ? Boolean(rawProfile.colorZones.hasZones)
      : (mergedTags.color_distribution === 'zoned_patches' || mergedTags.color_distribution === 'high_contrast_islands');

    const profile = {
      baseColors: {
        primary: (rawProfile?.baseColors?.primary && String(rawProfile.baseColors.primary).trim()) || '',
        secondary: (rawProfile?.baseColors?.secondary && String(rawProfile.baseColors.secondary).trim()) || '',
        irregularity: (rawProfile?.baseColors?.irregularity && String(rawProfile.baseColors.irregularity).trim()) || '',
      },
      veinColors: {
        primary: (rawProfile?.veinColors?.primary && String(rawProfile.veinColors.primary).trim()) || '',
        secondary: (rawProfile?.veinColors?.secondary && String(rawProfile.veinColors.secondary).trim()) || '',
        irregularity: (rawProfile?.veinColors?.irregularity && String(rawProfile.veinColors.irregularity).trim()) || '',
      },
      veinCharacteristics: {
        thickness: (rawProfile?.veinCharacteristics?.thickness && String(rawProfile.veinCharacteristics.thickness).trim()) || '',
        density: (rawProfile?.veinCharacteristics?.density && String(rawProfile.veinCharacteristics.density).trim()) || '',
        branching: (rawProfile?.veinCharacteristics?.branching && String(rawProfile.veinCharacteristics.branching).trim()) || '',
        directionality: (rawProfile?.veinCharacteristics?.directionality && String(rawProfile.veinCharacteristics.directionality).trim()) || '',
        edgeSharpness: (rawProfile?.veinCharacteristics?.edgeSharpness && String(rawProfile.veinCharacteristics.edgeSharpness).trim()) || '',
      },
      grainCharacteristics: typeof rawProfile?.grainCharacteristics === 'object' && rawProfile.grainCharacteristics
        ? {
            structure: (rawProfile.grainCharacteristics.structure && String(rawProfile.grainCharacteristics.structure).trim()) || '',
            crystalPockets: (rawProfile.grainCharacteristics.crystalPockets && String(rawProfile.grainCharacteristics.crystalPockets).trim()) || '',
          }
        : {
            structure: (typeof rawProfile?.grainCharacteristics === 'string' && rawProfile.grainCharacteristics.trim()) || '',
            crystalPockets: '',
          },
      colorZones: {
        hasZones,
        areaCoverage: hasZones ? ((rawProfile?.colorZones?.areaCoverage && String(rawProfile.colorZones.areaCoverage).trim()) || '') : '',
        baseColor: hasZones ? ((rawProfile?.colorZones?.baseColor && String(rawProfile.colorZones.baseColor).trim()) || '') : '',
        veinColor: hasZones ? ((rawProfile?.colorZones?.veinColor && String(rawProfile.colorZones.veinColor).trim()) || '') : '',
        grain: hasZones ? ((rawProfile?.colorZones?.grain && String(rawProfile.colorZones.grain).trim()) || '') : '',
      },
      specialNotes: (rawProfile?.specialNotes && String(rawProfile.specialNotes).trim()) || '',
    };

    const stage2 = {
      stoneType: recognizedStoneType,
      stoneCategory: topGeo.category,
      stoneSubType: recognizedSubType,
      recognizedVariety,
      alsoKnownAs: (visionRes?.data?.alsoKnownAs && String(visionRes.data.alsoKnownAs).trim()) || '',
      origin: (visionRes?.data?.origin && String(visionRes.data.origin).trim()) || '',
      toneFamily: recognizedTone,
      veiningStyle: recognizedVeining,
      finish: recognizedFinish,
      dominantTones,
      tags: mergedTags,
      profile,
      summary: (visionRes?.data?.summary && String(visionRes.data.summary).trim())
        || `${recognizedStoneType} (${recognizedVariety}) · ${recognizedTone} tone · ${recognizedVeining.toLowerCase()}`,
    };

    // Availability-first deep pool: evaluate up to 40 visually relevant candidates before
    // separating available vs unavailable, capping duplicate angles from the same folder at 2
    // for alternatives (or 3 for exact matches >= 0.92) so out-of-stock families yield diverse in-stock alternatives
    const topCombined = rankedLots[0]?.combined || 0;
    const minCombined = Math.max(0.58, topCombined - 0.13);
    const albumCounts = new Map();
    const shortlisted = [];
    for (const item of rankedLots) {
      if (shortlisted.length >= 1 && (item.labPenalty || 0) >= 0.14) continue;
      if (shortlisted.length >= 2 && (item.combined < minCombined || item.visualSim < 0.62)) continue;
      const albKey = String(item.code || '').replace(/-\d{2}$/, '');
      const albCnt = albumCounts.get(albKey) || 0;
      const maxPerAlb = item.visualSim >= 0.92 ? 3 : 2;
      if (albCnt >= maxPerAlb) continue;
      albumCounts.set(albKey, albCnt + 1);
      shortlisted.push(item);
      if (shortlisted.length >= 40) break;
    }

    /* ---------------------------------------------------------------------- */
    /*  STAGE 4: Verify Live Inventory Availability                           */
    /* ---------------------------------------------------------------------- */
    const formatMatchItem = (item) => {
      const ov = item.liveOverride;
      const staticItem = staticCatalog.get(item.code);
      const available = ov ? ov.available !== false : true;
      const w = ov?.w || item.tax.w || 300;
      const h = ov?.h || item.tax.h || 180;
      const staticImgs = Array.isArray(staticItem?.imgs) ? staticItem.imgs : (staticItem?.img ? [staticItem.img] : []);
      const photoCount = Math.max(staticImgs.length, ov?.photoCount || item.tax.photoCount || 1);

      const normImg = String(item.img || '').replace(/^\/+/, '');
      let matchedIndex = staticImgs.findIndex((u) => String(u).replace(/^\/+/, '') === normImg) + 1;
      if (matchedIndex <= 0) {
        const numMatch = /(\d+)\.[a-z0-9]+$/i.exec(normImg);
        matchedIndex = numMatch ? Math.max(1, Math.min(photoCount, parseInt(numMatch[1], 10))) : 1;
      }
      const slabCode = item.code;
      const albumLocation = photoCount > 1
        ? `Album ${item.code} · Slab #${matchedIndex} of ${photoCount}`
        : `${item.code} · ${item.tax.enName}`;

      const score = Math.round(Math.max(60, Math.min(99, 55 + item.combined * 46)));
      const toneLower = item.effTone.toLowerCase();
      const groupLower = item.tax.tradeGroup.toLowerCase();
      const groupPhrase = groupLower.includes(toneLower) ? groupLower : `${toneLower} ${groupLower}`;

      let reason = 'Matching tone & stone character';
      if (item.visualSim >= 0.88) {
        reason = `Exact visual & veining match (${item.tax.familyName})`;
      } else if (item.visualSim >= 0.78 && item.toneMatch) {
        reason = `Close ${groupPhrase} veining & tone match`;
      } else if (item.visualSim >= 0.72) {
        reason = `Strong visual pattern & ${toneLower} palette match`;
      } else if (recognizedSubType === 'travertine') {
        reason = `Closest available ${toneLower}-tone slab alternative`;
      } else if (item.toneMatch) {
        reason = `Similar ${toneLower} stone character`;
      }

      return {
        code: item.code,
        slabCode,
        albumName: item.tax.enName,
        matchedImg: item.img,
        matchedIndex,
        matchedTotal: photoCount,
        albumLocation,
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
    };

    const withAvailability = shortlisted.map(formatMatchItem);

    // Pre-compute top 8 available slabs for each specialized matching dimension (instant 0ms tab switching!)
    const pickModeTop = (scoreKey) => {
      const sorted = allRanked
        .filter((it) => it.visualSim >= 0.62 && (!it.liveOverride || it.liveOverride.available !== false))
        .sort((a, b) => (b[scoreKey] || 0) - (a[scoreKey] || 0));
      const seenAlb = new Map();
      const picked = [];
      for (const it of sorted) {
        const alb = String(it.code || '').replace(/-\d{2}$/, '');
        const cnt = seenAlb.get(alb) || 0;
        if (cnt >= 2) continue;
        seenAlb.set(alb, cnt + 1);
        picked.push(formatMatchItem(it));
        if (picked.length >= 8) break;
      }
      return picked;
    };

    // Prioritize Available (In Stock) slabs first, while keeping any top-3 closest unavailable match visible
    const topUnavail = withAvailability.slice(0, 3).filter((m) => !m.available);
    const availableMatches = withAvailability.filter((m) => m.available);
    const reserveUnavail = Math.min(2, topUnavail.length);
    const pickedAvail = availableMatches.slice(0, Math.max(0, 8 - reserveUnavail));
    const remainingSlots = 8 - pickedAvail.length;
    const pickedUnavail = topUnavail.length
      ? topUnavail.slice(0, remainingSlots)
      : withAvailability.filter((m) => !m.available).slice(0, remainingSlots);
    const orderedMatches = [...pickedAvail, ...pickedUnavail];

    const availInTop = orderedMatches.filter((m) => m.available).length;
    const unavailInTop = orderedMatches.length - availInTop;
    const topOrdered = orderedMatches[0] || null;

    const stage3 = {
      scannedPhotos,
      scannedAlbums: bestByCode.size,
      candidateCount: orderedMatches.length,
      topMatch: topOrdered
        ? {
            code: topOrdered.code,
            slabCode: topOrdered.slabCode,
            albumName: topOrdered.albumName,
            matchedIndex: topOrdered.matchedIndex,
            matchedTotal: topOrdered.matchedTotal,
            albumLocation: topOrdered.albumLocation,
            score: topOrdered.score,
            available: topOrdered.available,
          }
        : null,
      summary: topOrdered
        ? `Top match: ${topOrdered.albumLocation} (${topOrdered.albumName}) · ${scannedPhotos} photos across ${bestByCode.size} albums`
        : `Matched ${orderedMatches.length} closest lots across ${bestByCode.size} albums (${scannedPhotos} slab photos)`,
    };

    const topVisualAvailable = topVisualMatch
      ? (topVisualMatch.liveOverride ? topVisualMatch.liveOverride.available !== false : true)
      : false;
    let inventoryStatus = 'not_in_inventory';
    if (isConfirmedInCatalogue && topVisualAvailable && availInTop > 0) {
      inventoryStatus = 'in_stock';
    } else if (isConfirmedInCatalogue && !topVisualAvailable) {
      inventoryStatus = 'out_of_stock';
    }
    const inInventory = inventoryStatus === 'in_stock';
    const inventoryLabel = inventoryStatus === 'in_stock'
      ? 'Available in our inventory'
      : inventoryStatus === 'out_of_stock'
        ? (availInTop > 0
            ? 'Currently out of stock — showing closest matching slabs in stock'
            : 'Currently out of stock — sourcing on request available')
        : (availInTop > 0
            ? 'Not available in our inventory — showing closest matching slabs in stock'
            : 'Not available in our inventory — sourcing on request available');

    const stage4 = {
      checkedLive: liveAvail.live,
      inInventory,
      inventoryStatus,
      inventoryLabel,
      totalMatched: orderedMatches.length,
      availableCount: availInTop,
      unavailableCount: unavailInTop,
      summary: inventoryLabel,
    };

    if (!orderedMatches.length) {
      return res.status(200).json({
        engine: 'client-fallback',
        reason: 'no_matches',
        stage1,
        stage2,
      });
    }

    const matchModes = {
      overall: orderedMatches,
      base_color: pickModeTop('baseScore'),
      vein_color: pickModeTop('veinColorScore'),
      vein_pattern: pickModeTop('veinPatternScore'),
      texture: pickModeTop('textureScore'),
    };

    return res.status(200).json({
      engine: visionRes ? `slabmatch-4stage-${visionRes.provider}` : 'slabmatch-4stage-clip',
      stage1,
      stage2,
      stage3,
      stage4,
      matches: orderedMatches,
      matchModes,
    });
  } catch (err) {
    return res.status(200).json({
      engine: 'client-fallback',
      reason: 'exception',
      detail: String(err?.message || err).slice(0, 160),
    });
  }
}
