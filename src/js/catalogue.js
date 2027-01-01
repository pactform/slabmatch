import {
  $,
  $$,
  bases,
  clientCases,
  esc,
  faq,
  safeUrl,
  slabOffers,
  slabs,
  stoneBgClass,
  stoneBgStyle,
  toast,
  tops,
} from './utils.js';
import {
  S,
  allProducts,
  catalogueLoaded,
  ensureCatalogueData,
  getSlabVariant,
  getTone,
  homeProducts,
  isSelected,
  refreshHomeProducts,
  removeStone,
  addStone,
} from './state.js';
import { currentView, go, updatePageCues } from './router.js';

const invFilter = { avail: 'all', type: 'all', tone: 'all', origin: 'all', size: 'all' };
const INV_PAGE_SIZE = 60;
let invVisibleCount = INV_PAGE_SIZE;
let invLastFilterKey = '';
let ttShapeFilter = 'all';
let offerTypeFilter = 'all';
let modalStepHandler = null;
let updateContactLinksFn = null;

export function registerCatalogueCallbacks({ updateContactLinks }) {
  updateContactLinksFn = updateContactLinks;
}

function setModalStatus(stEl, isAvail) {
  if (!stEl) return;
  stEl.textContent = '';
  const s1 = document.createElement('span');
  s1.className = isAvail ? 'st-on' : 'st-off';
  s1.textContent = 'Available';
  const sep = document.createElement('span');
  sep.className = 'st-sep';
  sep.textContent = '·';
  const s2 = document.createElement('span');
  s2.className = isAvail ? 'st-off' : 'st-on is-unavail';
  s2.textContent = 'Unavailable';
  stEl.append(s1, sep, s2);
}

function getStoneGuide(s) {
  const g = window.SLAB_GEOLOGY_GUIDE;
  if (!g || !s) return null;
  const album = s.album || String(s.c || '').replace(/-\d+$/, '');
  return g[album] || g[s.c] || null;
}

function formatTradeSubtitle(guide, displayName) {
  if (!guide || !guide.trade) return '';
  const same = String(displayName || '').toLowerCase().startsWith(guide.trade.toLowerCase());
  if (same || guide.tier === 'LOCAL') return '';
  if (guide.tier === 'TRADE') return `Trade name: ${guide.trade}`;
  if (guide.tier === 'CANDIDATE') return `Also known as ${guide.trade}`;
  if (guide.tier === 'LISTED') return `Also listed as ${guide.trade}`;
  return '';
}

function renderSpecRows(container, rows, guide, displayName) {
  if (!container) return;
  const metaLine = rows.map((r) => `<span>${esc(r[1])}</span>`).join('<span class="sm-dot">·</span>');
  const sub = formatTradeSubtitle(guide, displayName);
  const geoBlock = guide
    ? `<div class="sm-ed-geo">` +
      (guide.geo ? `<p class="sm-ed-label">${esc(guide.geo)}</p>` : '') +
      (guide.form ? `<p class="sm-ed-text">${esc(guide.form)}</p>` : '') +
      `<p class="sm-ed-caveat">Origin and stone type confirmed on inquiry.</p>` +
      `</div>`
    : '';
  container.innerHTML =
    (sub ? `<p class="sm-ed-trade">${esc(sub)}</p>` : '') +
    `<div class="sm-ed-meta">${metaLine}</div>` +
    geoBlock;
}

let invOrderMode = 'random';
const invShuffleRank = new Map();
const slabSearchCache = new WeakMap();
let cachedFamilies = null;
let cachedFamiliesSig = '';
let sugActiveIdx = -1;

function normalizeSearchText(str) {
  return String(str || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[#\-_/|(),.:;–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeQuery(raw) {
  const norm = normalizeSearchText(raw);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter(Boolean);
  const out = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const t = rawTokens[i];
    const smSplit = /^sm(\d+)$/.exec(t);
    if (smSplit) {
      out.push('sm', smSplit[1]);
    } else {
      out.push(t);
    }
  }
  return out;
}

function parseSearchQuery(raw) {
  const norm = normalizeSearchText(raw);
  const tokens = tokenizeQuery(raw);
  const compact = String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const hasNumber = tokens.some((t) => /^\d+$/.test(t));
  return { raw: String(raw || '').trim(), norm, compact, tokens, hasNumber };
}

function levenshteinBounded(a, b, maxDist) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

function buildSearchIndex(name, extraText, code, album) {
  const nameNorm = normalizeSearchText(name);
  const codeNorm = normalizeSearchText(code);
  const albumNorm = normalizeSearchText(album);
  const fullNorm = normalizeSearchText(`${name} ${extraText} ${code} ${album}`);
  const nameWords = nameNorm ? nameNorm.split(' ') : [];
  const words = Array.from(new Set(fullNorm ? fullNorm.split(' ') : []));
  const numSet = new Set();
  for (let i = 0; i < words.length; i++) {
    if (/^\d+$/.test(words[i])) numSet.add(String(parseInt(words[i], 10)));
  }
  const codeCompact = String(code || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const albumCompact = String(album || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return { nameNorm, codeNorm, albumNorm, codeCompact, albumCompact, fullNorm, nameWords, words, numSet };
}

function getSlabSearchIndex(s) {
  let cached = slabSearchCache.get(s);
  if (cached) return cached;
  const g = getStoneGuide(s);
  const guideText = g ? `${g.trade || ''} ${(g.aliases || []).join(' ')} ${g.geo || ''}` : '';
  const extra = `${s.rawName || ''} ${s.k || ''} ${s.tone || ''} ${s.origin || ''} ${guideText}`;
  cached = buildSearchIndex(s.n || '', extra, s.c || '', s.album || '');
  slabSearchCache.set(s, cached);
  return cached;
}

const SEARCH_SYNONYMS = {
  grey: ['gray', 'grey', 'silver'],
  gray: ['grey', 'gray', 'silver'],
  black: ['dark', 'nero', 'obsidian', 'charcoal'],
  dark: ['black', 'nero', 'obsidian'],
  beige: ['warm', 'cream', 'ivory', 'champagne', 'sand'],
  cream: ['warm', 'beige', 'ivory', 'white'],
  ivory: ['warm', 'cream', 'beige', 'white'],
  brown: ['warm', 'coffee', 'bronze', 'amber'],
  gold: ['warm', 'golden', 'yellow', 'calacatta'],
  jade: ['jadeite', 'emerald', 'green'],
  jadeite: ['jade', 'emerald', 'green'],
  rose: ['pink', 'fendi'],
  pink: ['rose', 'fendi'],
  violet: ['purple', 'bulgari', 'lavender'],
  purple: ['violet', 'bulgari', 'lavender'],
  rough: ['unfinished'],
  unfinished: ['rough'],
};

const QUICK_SEARCH_CHIPS = [
  'White',
  'Dark',
  'Green',
  'Warm',
  'Pandora',
  'Fendi White',
  'Snow Mountain Blue',
  'Calacatta',
  'Prada Green',
  'Bulgari',
  'Blue Jade',
];

function scoreSingleToken(idx, tok) {
  let tokScore = 0;
  if (/^\d+$/.test(tok)) {
    const nKey = String(parseInt(tok, 10));
    if (idx.numSet.has(nKey)) return 95;
    for (let j = 0; j < idx.words.length; j++) {
      if (idx.words[j].startsWith(tok)) return 55;
    }
    return 0;
  }
  for (let j = 0; j < idx.nameWords.length; j++) {
    const w = idx.nameWords[j];
    if (w === tok) {
      tokScore = Math.max(tokScore, 110);
      break;
    }
    if (w.startsWith(tok)) tokScore = Math.max(tokScore, 80);
  }
  if (!tokScore) {
    for (let j = 0; j < idx.words.length; j++) {
      const w = idx.words[j];
      if (w === tok) {
        tokScore = Math.max(tokScore, 85);
        break;
      }
      if (w.startsWith(tok)) tokScore = Math.max(tokScore, 60);
    }
  }
  if (!tokScore && idx.codeCompact && idx.codeCompact.includes(tok)) tokScore = 75;
  if (!tokScore && idx.nameNorm.includes(tok)) tokScore = 55;
  if (!tokScore && idx.fullNorm.includes(tok)) tokScore = 40;
  if (!tokScore && /^[a-z]{4,}$/.test(tok)) {
    const maxDist = tok.length >= 7 ? 2 : 1;
    for (let j = 0; j < idx.words.length; j++) {
      const w = idx.words[j];
      if (!/^[a-z]+$/.test(w) || w.length < 3) continue;
      const d = levenshteinBounded(tok, w, maxDist);
      if (d <= maxDist) {
        tokScore = Math.max(tokScore, 28 - d * 6);
        break;
      }
      if (w.length > tok.length) {
        const dp = levenshteinBounded(tok, w.slice(0, tok.length), 1);
        if (dp <= 1) tokScore = Math.max(tokScore, 20);
      }
    }
  }
  return tokScore;
}

function scoreIndexMatch(idx, qs) {
  if (!qs.tokens.length) return 1;
  let score = 0;
  for (let i = 0; i < qs.tokens.length; i++) {
    const tok = qs.tokens[i];
    let tokScore = scoreSingleToken(idx, tok);
    if (!tokScore && SEARCH_SYNONYMS[tok]) {
      const syns = SEARCH_SYNONYMS[tok];
      for (let k = 0; k < syns.length; k++) {
        const sScore = scoreSingleToken(idx, syns[k]);
        if (sScore > 0) {
          tokScore = Math.max(tokScore, Math.round(sScore * 0.65));
        }
      }
    }
    if (!tokScore) return 0;
    score += tokScore;
  }

  if (qs.norm) {
    if (idx.codeNorm === qs.norm || (qs.compact && idx.codeCompact === qs.compact)) score += 600;
    else if (idx.albumNorm === qs.norm || (qs.compact && idx.albumCompact === qs.compact)) score += 350;
    if (idx.nameNorm === qs.norm) score += 260;
    else if (idx.nameNorm.startsWith(qs.norm)) score += 160;
    else if (idx.nameNorm.includes(qs.norm)) score += 85;
  }
  return score;
}

function getBaseStoneName(n) {
  return String(n || '').replace(/\s*#\d+\s*$/, '').trim();
}

function getSeriesStoneName(n) {
  return getBaseStoneName(n)
    .replace(/\s*\((?:rough|unfinished|small|narrow|joined)[^)]*\)\s*$/i, '')
    .replace(/\s*[-–—]\s*(?:small\s+)?(?:unfinished|rough|narrow|joined)\s*slabs?\s*$/i, '')
    .replace(/\s+small\s+slab\s*$/i, '')
    .replace(/\s+\d+$/, '')
    .trim();
}

function getStoneFamilies() {
  const sig = `${allProducts.length}|${allProducts[0]?.c || ''}|${allProducts[allProducts.length - 1]?.c || ''}`;
  if (cachedFamilies && cachedFamiliesSig === sig) return cachedFamilies;
  const map = new Map();
  for (let i = 0; i < allProducts.length; i++) {
    const s = allProducts[i];
    const seriesName = getSeriesStoneName(s.n) || getBaseStoneName(s.n) || s.n || s.c;
    const key = seriesName.toLowerCase();
    let fam = map.get(key);
    if (!fam) {
      fam = {
        key,
        name: seriesName,
        codes: new Set(),
        kind: s.k || '',
        count: 0,
        sample: s,
        extraParts: new Set(),
      };
      map.set(key, fam);
    }
    fam.count++;
    if (s.album) fam.codes.add(s.album);
    else if (s.c) fam.codes.add(s.c);
    if (s.rawName) fam.extraParts.add(getBaseStoneName(s.rawName));
    if (s.k) fam.extraParts.add(s.k);
    if (s.tone) fam.extraParts.add(s.tone);
    if (s.origin) fam.extraParts.add(s.origin);
    const g = getStoneGuide(s);
    if (g) {
      if (g.trade) fam.extraParts.add(g.trade);
      if (g.aliases?.length) fam.extraParts.add(g.aliases.join(' '));
      if (g.geo) fam.extraParts.add(g.geo);
    }
  }
  cachedFamilies = Array.from(map.values()).map((fam) => {
    const codeList = Array.from(fam.codes);
    const codeDisplay =
      codeList.length > 1 ? `${codeList[0]} +${codeList.length - 1}` : codeList[0] || '';
    const extra = `${Array.from(fam.extraParts).join(' ')} ${codeList.join(' ')}`;
    return {
      key: fam.key,
      name: fam.name,
      code: codeDisplay,
      kind: fam.kind,
      count: fam.count,
      sample: fam.sample,
      idx: buildSearchIndex(fam.name, extra, codeList[0] || '', codeList[0] || ''),
    };
  });
  cachedFamilies.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  cachedFamiliesSig = sig;
  return cachedFamilies;
}

function syncSearchClearBtn() {
  const qEl = $('#q');
  const clearBtn = $('#catSearchClear');
  if (!clearBtn || !qEl) return;
  clearBtn.hidden = !qEl.value.length;
}

function closeSearchSuggestions() {
  const sug = $('#catSearchSug');
  const qEl = $('#q');
  if (sug) {
    sug.hidden = true;
    sug.innerHTML = '';
  }
  if (qEl) qEl.setAttribute('aria-expanded', 'false');
  sugActiveIdx = -1;
}

function setActiveSuggestion(nextIdx) {
  const sug = $('#catSearchSug');
  if (!sug || sug.hidden) return;
  const items = sug.querySelectorAll('.cat-sug-item');
  if (!items.length) return;
  sugActiveIdx = ((nextIdx % items.length) + items.length) % items.length;
  items.forEach((el, i) => {
    const on = i === sugActiveIdx;
    el.classList.toggle('is-active', on);
    el.setAttribute('aria-selected', String(on));
    if (on) el.scrollIntoView({ block: 'nearest' });
  });
}

function pickSuggestion(val) {
  const qEl = $('#q');
  if (qEl) {
    qEl.value = val;
    qEl.blur();
  }
  syncSearchClearBtn();
  closeSearchSuggestions();
  renderInv();
}

function renderSearchSuggestions() {
  const sug = $('#catSearchSug');
  const qEl = $('#q');
  if (!sug || !qEl || !catalogueLoaded) return;
  const raw = qEl.value.trim();
  const families = getStoneFamilies();

  // Zero-typing browse mode when search box is focused & empty
  if (!raw) {
    const chipsHtml = QUICK_SEARCH_CHIPS.map(
      (label) => `<button type="button" class="cat-sug-chip" data-sug-val="${esc(label)}">${esc(label)}</button>`
    ).join('');
    const listHtml = families
      .map(
        (fam, idx) =>
          `<button type="button" class="cat-sug-item" role="option" aria-selected="false" data-sug-val="${esc(fam.name)}" data-sug-idx="${idx}"><span class="cat-sug-swatch ${stoneBgClass(fam.sample)}"${stoneBgStyle(fam.sample)} aria-hidden="true"></span><span class="cat-sug-body"><span class="cat-sug-name">${esc(fam.name)}</span><span class="cat-sug-meta">${esc(fam.code ? `${fam.kind} · ${fam.code}` : fam.kind)}</span></span><span class="cat-sug-count">${esc(fam.count === 1 ? '1 slab' : `${fam.count} slabs`)}</span></button>`
      )
      .join('');
    sug.innerHTML =
      `<div class="cat-sug-quick"><p class="cat-sug-head">Quick picks</p><div class="cat-sug-chips">${chipsHtml}</div></div>` +
      `<p class="cat-sug-head cat-sug-head-list">All stones (${families.length})</p>` +
      listHtml;
    sug.hidden = false;
    qEl.setAttribute('aria-expanded', 'true');
    sugActiveIdx = -1;
    return;
  }

  const qs = parseSearchQuery(raw);
  if (!qs.tokens.length) {
    closeSearchSuggestions();
    return;
  }

  const results = [];
  const seenVals = new Set();

  // If user typed a number (e.g. "snow 3" or "154 3"), surface top exact slab matches first
  if (qs.hasNumber) {
    const slabHits = [];
    for (let i = 0; i < allProducts.length; i++) {
      const s = allProducts[i];
      const sc = scoreIndexMatch(getSlabSearchIndex(s), qs);
      if (sc > 0) slabHits.push({ s, sc, i });
    }
    slabHits.sort((a, b) => b.sc - a.sc || a.i - b.i);
    for (let i = 0; i < Math.min(3, slabHits.length); i++) {
      const { s } = slabHits[i];
      const val = s.c || s.n;
      if (seenVals.has(val.toLowerCase())) continue;
      seenVals.add(val.toLowerCase());
      results.push({
        type: 'slab',
        val,
        title: s.n,
        meta: `${s.k} · ${s.c}`,
        badge: 'Slab',
        sample: s,
      });
    }
  }

  // Score deduplicated stone series
  const famHits = [];
  for (let i = 0; i < families.length; i++) {
    const fam = families[i];
    const sc = scoreIndexMatch(fam.idx, qs);
    if (sc > 0) famHits.push({ fam, sc, i });
  }
  famHits.sort((a, b) => b.sc - a.sc || a.i - b.i);

  const maxTotal = 10;
  for (let i = 0; i < famHits.length && results.length < maxTotal; i++) {
    const { fam } = famHits[i];
    if (seenVals.has(fam.name.toLowerCase())) continue;
    seenVals.add(fam.name.toLowerCase());
    results.push({
      type: 'family',
      val: fam.name,
      title: fam.name,
      meta: fam.code ? `${fam.kind} · ${fam.code}` : fam.kind,
      badge: fam.count === 1 ? '1 slab' : `${fam.count} slabs`,
      sample: fam.sample,
    });
  }

  if (!results.length) {
    closeSearchSuggestions();
    return;
  }

  sug.innerHTML = results
    .map(
      (r, idx) =>
        `<button type="button" class="cat-sug-item" role="option" aria-selected="false" data-sug-val="${esc(r.val)}" data-sug-idx="${idx}"><span class="cat-sug-swatch ${stoneBgClass(r.sample)}"${stoneBgStyle(r.sample)} aria-hidden="true"></span><span class="cat-sug-body"><span class="cat-sug-name">${esc(r.title)}</span><span class="cat-sug-meta">${esc(r.meta)}</span></span><span class="cat-sug-count">${esc(r.badge)}</span></button>`
    )
    .join('');
  sug.hidden = false;
  qEl.setAttribute('aria-expanded', 'true');
  sugActiveIdx = -1;
}

function ensureShuffleRanks(list) {
  const missing = [];
  for (let i = 0; i < list.length; i++) {
    const key = list[i].c || String(i);
    if (!invShuffleRank.has(key)) missing.push(key);
  }
  if (!missing.length) return;
  for (let i = missing.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [missing[i], missing[j]] = [missing[j], missing[i]];
  }
  missing.forEach((key) => invShuffleRank.set(key, Math.random()));
}

export function renderInv(keepCount) {
  const grid = $('#invGrid');
  if (!grid) return;
  if (!catalogueLoaded) {
    grid.innerHTML =
      '<div style="padding:36px 0;grid-column:1/-1"><p class="mu">Loading slab library…</p></div>';
    const rCount = $('#catResultCount');
    if (rCount) rCount.textContent = 'Loading slabs…';
    ensureCatalogueData().then(() => {
      if (currentView() === 'inventory') {
        renderInv(keepCount);
        if (document.activeElement === $('#q')) renderSearchSuggestions();
      }
    });
    return;
  }
  const qEl = $('#q');
  const qRaw = qEl ? qEl.value.trim() : '';
  const qs = parseSearchQuery(qRaw);
  const q = qs.norm;
  const filterKey = `${invOrderMode}|${q}|${invFilter.avail}|${invFilter.type}|${invFilter.tone}|${invFilter.origin}|${invFilter.size}`;
  if (!keepCount && filterKey !== invLastFilterKey) {
    invVisibleCount = INV_PAGE_SIZE;
    invLastFilterKey = filterKey;
  }
  const scored = [];
  for (let i = 0; i < allProducts.length; i++) {
    const s = allProducts[i];
    if (invFilter.avail === 'available' && s.available === false) continue;
    if (invFilter.avail === 'unavailable' && s.available !== false) continue;
    if (invFilter.type !== 'all') {
      const mainTypes = ['Marble', 'Granite', 'Quartzite', 'Travertine', 'Onyx', 'Limestone'];
      if (invFilter.type === 'Others') {
        if (mainTypes.includes(s.k)) continue;
      } else if (s.k !== invFilter.type) {
        continue;
      }
    }
    if (invFilter.tone !== 'all' && getTone(s) !== invFilter.tone) continue;
    if (invFilter.origin !== 'all') {
      if (invFilter.origin === 'Direct') {
        if (s.origin) continue;
      } else if (s.origin !== invFilter.origin) continue;
    }
    if (invFilter.size === 'standard' && s.w >= 300) continue;
    if (invFilter.size === 'large' && s.w < 300) continue;
    const sc = qs.tokens.length ? scoreIndexMatch(getSlabSearchIndex(s), qs) : 1;
    if (sc <= 0) continue;
    scored.push({ s, sc, i });
  }
  let l;
  if (qs.tokens.length) {
    // Always order search results by relevance, then natural slab sequence (#01, #02, #03...)
    scored.sort((a, b) => b.sc - a.sc || a.i - b.i);
    l = scored.map((x) => x.s);
  } else {
    l = scored.map((x) => x.s);
    if (invOrderMode === 'random' && l.length > 1) {
      ensureShuffleRanks(allProducts);
      l = l.slice().sort((a, b) => (invShuffleRank.get(a.c) ?? 0) - (invShuffleRank.get(b.c) ?? 0));
    }
  }
  const activeCount = Object.values(invFilter).filter((v) => v !== 'all').length;
  const fBtn = $('#catFilterBtn');
  const fCount = $('#catFilterCount');
  const rCount = $('#catResultCount');
  const rBtn = $('#catFilterReset');
  if (fBtn) fBtn.classList.toggle('has-active', activeCount > 0);
  if (fCount) {
    fCount.hidden = activeCount === 0;
    fCount.textContent = `(${activeCount})`;
  }
  const shown = l.slice(0, invVisibleCount);
  if (rCount) {
    rCount.textContent =
      l.length > shown.length
        ? `Showing ${shown.length} of ${l.length} slabs`
        : `Showing ${l.length} of ${allProducts.length} slabs`;
  }
  if (rBtn) rBtn.hidden = activeCount === 0 && !q;
  if (!l.length) {
    grid.innerHTML =
      '<div style="padding:28px 0;grid-column:1/-1"><p class="mu">No stones match your filters.</p><button type="button" class="lnk sm mt2" id="catEmptyReset">Reset filters →</button></div>';
    return;
  }
  const cardsHtml = shown
    .map((s) => {
      const topMeta = s.origin ? `${s.k} · ${s.origin}` : `${s.k} · ${s.c}`;
      const photoMeta = s.imgs && s.imgs.length > 1 ? ` · ${s.imgs.length} photos` : '';
      const subMeta = `${s.w} × ${s.h} cm · 20 mm${s.price ? ` · ${s.price}` : ''}${photoMeta}`;
      return `<article class="cat-card" data-slab="${esc(s.c)}" role="button" tabindex="0" aria-label="View ${esc(s.n)}"><div class="cat-card-bg ${stoneBgClass(s)}"${stoneBgStyle(s)} role="img" aria-label="${esc(s.n)}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${esc(topMeta)}</p><h3>${esc(s.n)}</h3><p class="cat-card-meta">${esc(subMeta)}</p></div></div></div></article>`;
    })
    .join('');
  const rem = l.length - shown.length;
  const moreHtml =
    rem > 0
      ? `<div style="grid-column:1/-1;display:flex;justify-content:center;padding:24px 0 8px"><button type="button" class="btn o" id="invLoadMore">Load more slabs (${esc(rem)} remaining)</button></div>`
      : '';
  grid.innerHTML = cardsHtml + moreHtml;
  const moreBtn = $('#invLoadMore');
  if (moreBtn) {
    moreBtn.onclick = () => {
      invVisibleCount += INV_PAGE_SIZE;
      renderInv(true);
    };
  }
  requestAnimationFrame(updatePageCues);
}

export function resetInvFilters() {
  invFilter.avail = 'all';
  invFilter.type = 'all';
  invFilter.tone = 'all';
  invFilter.origin = 'all';
  invFilter.size = 'all';
  const qEl = $('#q');
  if (qEl) qEl.value = '';
  syncSearchClearBtn();
  closeSearchSuggestions();
  $$('.cat-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.filterVal === 'all'));
  renderInv();
}

export function syncModalActions() {
  const modal = $('#materialModal');
  const addBtn = $('#mAdd');
  const remBtn = $('#mRemove');
  if (!modal || !addBtn || !remBtn || !S.cur) return;
  const picked = isSelected(S.cur);
  addBtn.textContent = picked ? 'View in inquiry →' : '+ Add to inquiry';
  remBtn.hidden = !picked;
  const mGal = $('#mGallery');
  if (mGal && !mGal.hidden && S.cur && S.cur.baseCode) {
    mGal.querySelectorAll('.sm-modal-thumb').forEach((b, bi) => {
      const vc = `${S.cur.baseCode}-${String(bi + 1).padStart(2, '0')}`;
      b.classList.toggle('is-picked', S.sel.some((x) => x.c === vc));
    });
  }
}

export function openMaterialModal(s) {
  if (!s) return;
  const base = s.baseCode ? allProducts.find((p) => p.c === s.baseCode) || s : s;
  const modal = $('#materialModal');
  const mImg = $('#mImg');
  const mGal = $('#mGallery');
  const mPrev = $('#mPrev');
  const mNext = $('#mNext');
  const mCnt = $('#mCounter');
  const mStage = $('#mStage');
  const isAvail = base.available !== false;
  setModalStatus($('#mStatus'), isAvail);
  const hasMulti = Boolean(base.imgs && base.imgs.length > 1);
  const total = hasMulti ? base.imgs.length : 1;
  let activeIdx = s.variantIdx ? s.variantIdx - 1 : 0;

  function applyVariant(idx) {
    activeIdx = ((idx % total) + total) % total;
    const v = hasMulti ? getSlabVariant(base, activeIdx) : base;
    S.cur = v;
    const cleanImg = v.img ? safeUrl(v.img) : '';
    mImg.className = 'img sm-modal-img ' + stoneBgClass(v);
    mImg.style.backgroundImage = cleanImg ? `url("${cleanImg.replace(/"/g, '\\"')}")` : '';
    mImg.style.backgroundSize = cleanImg ? 'cover' : '';
    mImg.style.backgroundPosition = cleanImg ? 'center' : '';
    $('#mName').textContent = base.n;
    $('#mCode').textContent = hasMulti
      ? `${v.c} · Slab #${v.variantIdx} of ${v.variantTotal} · Natural stone`
      : `${v.c} · Natural stone`;
    if (mCnt) {
      mCnt.hidden = !hasMulti;
      if (hasMulti) mCnt.textContent = `${v.variantIdx} / ${v.variantTotal}`;
    }
    const guide = getStoneGuide(base);
    const rows = [
      ['Stone Type', base.k],
      ['Dimensions', `${base.w} × ${base.h} cm`],
      ['Thickness', '20 mm'],
    ];
    if (hasMulti) rows.unshift(['Selected Piece', `Slab #${v.variantIdx} of ${v.variantTotal}`]);
    if (base.price) rows.push(['Price', base.price]);
    renderSpecRows($('#mSpec'), rows, guide, base.n);
    if (mGal && hasMulti) {
      const thumbs = mGal.querySelectorAll('.sm-modal-thumb');
      thumbs.forEach((b, bi) => {
        const vc = `${base.c}-${String(bi + 1).padStart(2, '0')}`;
        const on = bi === activeIdx;
        b.classList.toggle('is-active', on);
        b.classList.toggle('is-picked', S.sel.some((x) => x.c === vc));
        if (on) b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
    }
    syncModalActions();
  }

  if (mPrev) {
    mPrev.hidden = !hasMulti;
    mPrev.onclick = hasMulti ? () => applyVariant(activeIdx - 1) : null;
  }
  if (mNext) {
    mNext.hidden = !hasMulti;
    mNext.onclick = hasMulti ? () => applyVariant(activeIdx + 1) : null;
  }
  if (mStage) {
    let tx = 0;
    let ty = 0;
    mStage.ontouchstart = hasMulti
      ? (ev) => {
          const t = ev.changedTouches[0];
          tx = t.clientX;
          ty = t.clientY;
        }
      : null;
    mStage.ontouchend = hasMulti
      ? (ev) => {
          const t = ev.changedTouches[0];
          const dx = t.clientX - tx;
          const dy = t.clientY - ty;
          if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            applyVariant(dx < 0 ? activeIdx + 1 : activeIdx - 1);
          }
        }
      : null;
  }
  modalStepHandler = hasMulti ? (dir) => applyVariant(activeIdx + dir) : null;
  if (mGal) {
    if (hasMulti) {
      mGal.hidden = false;
      mGal.innerHTML = base.imgs
        .map((u, i) => {
          const cu = esc(safeUrl(u));
          return `<button type="button" class="sm-modal-thumb" data-modal-idx="${i}" style="background-image:url('${cu}')" aria-label="Slab #${i + 1} of ${base.imgs.length}"><span>#${i + 1}</span></button>`;
        })
        .join('');
      mGal.onclick = (ev) => {
        const b = ev.target.closest('[data-modal-idx]');
        if (!b) return;
        applyVariant(Number(b.dataset.modalIdx));
      };
    } else {
      mGal.hidden = true;
      mGal.innerHTML = '';
    }
  }
  applyVariant(activeIdx);
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#mClose').focus();
}

export function openTopModal(idx) {
  const t = tops[idx];
  if (!t) return;
  const match = allProducts.find((s) => s.t === t[1]) || slabs[0];
  S.cur = match;
  const modal = $('#materialModal');
  const mImg = $('#mImg');
  mImg.className = 'img sm-modal-img ' + stoneBgClass({ t: t[1] });
  mImg.style.backgroundImage = '';
  if ($('#mGallery')) $('#mGallery').hidden = true;
  if ($('#mPrev')) $('#mPrev').hidden = true;
  if ($('#mNext')) $('#mNext').hidden = true;
  if ($('#mCounter')) $('#mCounter').hidden = true;
  modalStepHandler = null;
  setModalStatus($('#mStatus'), true);
  $('#mName').textContent = t[0] + ' Tabletop';
  $('#mCode').textContent = `${t[2]} · Natural stone tabletop`;
  const rows = [
    ['Stone Type', match.k],
    ['Shape', t[2]],
    ['Dimensions', `${t[3]} mm`],
    ['Thickness', '20 mm'],
    ['Top price', `USD ${t[4]}`],
  ];
  renderSpecRows($('#mSpec'), rows);
  syncModalActions();
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#mClose').focus();
}

export function openOfferModal(o) {
  const match = allProducts.find((s) => s.c === o.c) || slabs[0];
  S.cur = match;
  const modal = $('#materialModal');
  const mImg = $('#mImg');
  mImg.className = 'img sm-modal-img ' + stoneBgClass(o);
  mImg.style.backgroundImage = '';
  if ($('#mGallery')) $('#mGallery').hidden = true;
  if ($('#mPrev')) $('#mPrev').hidden = true;
  if ($('#mNext')) $('#mNext').hidden = true;
  if ($('#mCounter')) $('#mCounter').hidden = true;
  modalStepHandler = null;
  setModalStatus($('#mStatus'), true);
  $('#mName').textContent = o.n;
  $('#mCode').textContent = `${o.c} · ${o.lot}`;
  const rows = [
    ['Stone Type', o.k],
    ['Origin', o.origin],
    ['Slab dimensions', `${o.w} × ${o.h} cm`],
    ['Thickness', '20 mm'],
    ['Offer price', o.price],
  ];
  renderSpecRows($('#mSpec'), rows);
  syncModalActions();
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('#mClose').focus();
}

export function closeMaterialModal() {
  const modal = $('#materialModal');
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  document.body.style.overflow = '';
}

export function renderTabletops() {
  const grid = $('#ttGrid');
  if (!grid) return;
  const items = tops.map((t, i) => ({ t, i })).filter((x) => ttShapeFilter === 'all' || x.t[2] === ttShapeFilter);
  grid.innerHTML = items
    .map(
      ({ t, i }) =>
        `<article class="cat-card" data-top-idx="${i}" role="button" tabindex="0" aria-label="View ${esc(t[0])} Tabletop"><div class="cat-card-bg ${stoneBgClass({ t: t[1] })}" role="img" aria-label="${esc(t[0])} tabletop"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${esc(t[2])} · ${esc(t[3])} mm</p><h3>${esc(t[0])}</h3><p class="cat-card-meta">USD ${esc(t[4])} · 20 mm stone top</p></div></div></div></article>`
    )
    .join('');
  const bGrid = $('#ttBasesGrid');
  if (bGrid && !bGrid.children.length) {
    bGrid.innerHTML = bases
      .map(
        (b) =>
          `<article class="tt-base-item"><div class="tt-base-thumb ${stoneBgClass({ t: b[3] })}" role="img" aria-label="${esc(b[0])}"></div><h3>${esc(b[0])}</h3><p>${esc(b[1])}</p><span class="tt-base-price">USD ${esc(b[2])}</span></article>`
      )
      .join('');
  }
  requestAnimationFrame(updatePageCues);
}

export function renderOffers() {
  const grid = $('#offerGrid');
  if (!grid) return;
  const items = slabOffers.filter((o) => offerTypeFilter === 'all' || o.k === offerTypeFilter);
  grid.innerHTML = items
    .map(
      (o) =>
        `<article class="cat-card offer-card" data-offer-code="${esc(o.c)}" role="button" tabindex="0" aria-label="View ${esc(o.n)} offer"><div class="cat-card-bg ${stoneBgClass(o)}" role="img" aria-label="${esc(o.n)}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${esc(o.k)} · ${esc(o.origin)} · ${esc(o.lot)}</p><h3>${esc(o.n)}</h3><p class="cat-card-meta">${esc(o.w)} × ${esc(o.h)} cm · 20 mm</p><div class="offer-price-row"><span class="offer-price-old">${esc(o.oldPrice)}</span><span class="offer-price-new">${esc(o.price)}</span></div></div></div></div></article>`
    )
    .join('');
  requestAnimationFrame(updatePageCues);
}

export function renderHomeProdTrack() {
  const prodTrack = $('#homeProdTrack');
  if (!prodTrack || !catalogueLoaded) return;
  refreshHomeProducts();
  if (!homeProducts.length) return;
  const cardMarkup = homeProducts
    .map((p) => {
      const topMeta = p.origin ? `${p.k} · ${p.origin}` : `${p.k} · ${p.c}`;
      const photoMeta = p.imgs && p.imgs.length > 1 ? ` · ${p.imgs.length} photos` : '';
      const subMeta = `${p.w} × ${p.h} cm · 20 mm${p.price ? ` · ${p.price}` : ''}${photoMeta}`;
      return `<article class="cat-card sm-marquee-card" data-slab="${esc(p.c)}" role="button" tabindex="0" aria-label="View ${esc(p.n)}"><div class="cat-card-bg ${stoneBgClass(p)}"${stoneBgStyle(p)} role="img" aria-label="${esc(p.n)}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${esc(topMeta)}</p><h3>${esc(p.n)}</h3><p class="cat-card-meta">${esc(subMeta)}</p></div></div></div></article>`;
    })
    .join('');
  prodTrack.innerHTML = `<div class="sm-marquee-group">${cardMarkup}</div><div class="sm-marquee-group" aria-hidden="true">${cardMarkup}</div>`;
}

export function renderHomeFaq() {
  const homeFaqItems = [faq[0], faq[3], faq[4], faq[7]];
  const homeFaqEl = $('#homeFaqList');
  if (homeFaqEl) {
    homeFaqEl.innerHTML = homeFaqItems
      .map((f) => `<article class="faq-open"><h3>${esc(f[0])}</h3><p>${esc(f[1])}</p></article>`)
      .join('');
  }
}

export function renderCases() {
  const casesGrid = $('#casesGrid');
  if (casesGrid) {
    casesGrid.innerHTML = clientCases
      .map((c) => {
        const imgUrl = esc(safeUrl(c.img + '?v=hd2'));
        return `<article class="case-card"><div class="case-card-bg" style="background-image:url('${imgUrl}')" role="img" aria-label="${esc(c.title)}"></div></article>`;
      })
      .join('');
  }
}

export function initCatalogueListeners() {
  const qEl = $('#q');
  const sugEl = $('#catSearchSug');
  const searchBox = $('#catSearchBox');
  const clearBtn = $('#catSearchClear');
  if (qEl) {
    syncSearchClearBtn();
    qEl.oninput = () => {
      syncSearchClearBtn();
      renderInv();
      renderSearchSuggestions();
    };
    qEl.addEventListener('focus', () => {
      if (!catalogueLoaded) {
        ensureCatalogueData().then(() => {
          if (document.activeElement === qEl) renderSearchSuggestions();
        });
      } else {
        renderSearchSuggestions();
      }
    });
    qEl.addEventListener('keydown', (e) => {
      if (!sugEl || sugEl.hidden) {
        if (e.key === 'Enter') qEl.blur();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveSuggestion(sugActiveIdx + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveSuggestion(sugActiveIdx <= 0 ? sugEl.querySelectorAll('.cat-sug-item').length - 1 : sugActiveIdx - 1);
      } else if (e.key === 'Enter') {
        const items = sugEl.querySelectorAll('.cat-sug-item');
        if (sugActiveIdx >= 0 && items[sugActiveIdx]) {
          e.preventDefault();
          pickSuggestion(items[sugActiveIdx].dataset.sugVal || '');
        } else {
          closeSearchSuggestions();
          qEl.blur();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSearchSuggestions();
      }
    });
  }
  if (clearBtn && qEl) {
    clearBtn.addEventListener('mousedown', (e) => e.preventDefault());
    clearBtn.addEventListener('click', () => {
      qEl.value = '';
      syncSearchClearBtn();
      renderInv();
      qEl.focus();
      renderSearchSuggestions();
    });
  }
  if (sugEl) {
    sugEl.addEventListener('mousedown', (e) => {
      if (e.target.closest('[data-sug-val]')) e.preventDefault();
    });
    sugEl.addEventListener('click', (e) => {
      const item = e.target.closest('[data-sug-val]');
      if (!item) return;
      pickSuggestion(item.dataset.sugVal || '');
    });
  }
  document.addEventListener('click', (e) => {
    if (searchBox && !searchBox.contains(e.target)) closeSearchSuggestions();
  });

  const orderToggle = $('#catOrderToggle');
  if (orderToggle) {
    orderToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-order]');
      if (!btn) return;
      const next = btn.dataset.order === 'sorted' ? 'sorted' : 'random';
      if (next === invOrderMode) return;
      invOrderMode = next;
      orderToggle.querySelectorAll('[data-order]').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderInv();
    });
  }

  const catFilterBtn = $('#catFilterBtn');
  const catFilterPanel = $('#catFilterPanel');
  if (catFilterBtn && catFilterPanel) {
    catFilterBtn.addEventListener('click', () => {
      const open = catFilterPanel.hidden;
      catFilterPanel.hidden = !open;
      catFilterBtn.classList.toggle('is-open', open);
      catFilterBtn.setAttribute('aria-expanded', String(open));
    });
    catFilterPanel.addEventListener('click', (e) => {
      const chip = e.target.closest('.cat-chip');
      if (chip) {
        const g = chip.dataset.filterGroup;
        const v = chip.dataset.filterVal;
        invFilter[g] = v;
        catFilterPanel
          .querySelectorAll(`.cat-chip[data-filter-group="${g}"]`)
          .forEach((b) => b.classList.toggle('is-active', b === chip));
        renderInv();
        return;
      }
      if (e.target.closest('#catFilterReset')) resetInvFilters();
    });
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('#catEmptyReset')) resetInvFilters();
    const ttBtn = e.target.closest('[data-tt-shape]');
    if (ttBtn) {
      ttShapeFilter = ttBtn.dataset.ttShape;
      $$('[data-tt-shape]').forEach((b) => b.classList.toggle('is-active', b === ttBtn));
      renderTabletops();
    }
    const offBtn = e.target.closest('[data-offer-type]');
    if (offBtn) {
      offerTypeFilter = offBtn.dataset.offerType;
      $$('[data-offer-type]').forEach((b) => b.classList.toggle('is-active', b === offBtn));
      renderOffers();
    }
  });

  document.addEventListener('keydown', (e) => {
    const modal = $('#materialModal');
    if (!modal || modal.hidden || !modalStepHandler) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      modalStepHandler(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      modalStepHandler(1);
    }
  });

  $('#mAdd')?.addEventListener('click', () => {
    const already = isSelected(S.cur);
    if (!already) addStone(S.cur);
    closeMaterialModal();
    if (!already) toast('Added to inquiry');
    go('inquiry');
  });
  $('#mRemove')?.addEventListener('click', () => {
    if (!S.cur) return;
    const removed = removeStone(S.cur.c);
    if (removed) toast(`Removed ${removed.n}`);
  });
  $('#mSample')?.addEventListener('click', () => {
    if (S.cur && !isSelected(S.cur)) addStone(S.cur);
    closeMaterialModal();
    go('samples');
    updateContactLinksFn?.('samples');
  });

  // Lazy-load catalogue-data.js only when scrolling near the homepage marquee band
  const band = document.querySelector('.sm-prod-band');
  if (band) {
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((en) => en.isIntersecting)) {
            io.disconnect();
            ensureCatalogueData();
          }
        },
        { rootMargin: '320px 0px' }
      );
      io.observe(band);
    } else {
      ensureCatalogueData();
    }
  }
}
