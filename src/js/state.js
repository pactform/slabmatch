import { $, assetUrl, loadScriptOnce, slabs } from './utils.js';

export const extraCatalogue = [];
export const allProducts = [];
export let catalogueLoaded = false;
let catalogueHydratePromise = null;
export let liveCatalogueSynced = false;
let cloudCatalogueStarted = false;
let _resolveCloudReady = null;
export const cloudCatalogueReady = new Promise((resolve) => {
  _resolveCloudReady = resolve;
});

const homeFeaturedCodes = [
  'SM-01', 'SM-02', 'SM-06', 'SM-07', 'SM-08', 'SM-10', 'SM-13',
  'SM-16', 'SM-19', 'SM-32', 'SM-33', 'SM-34', 'SM-35', 'SM-50',
];
export let homeCatalogue = [];
export let homeProducts = [];

const callbacks = {
  onRenderHomeProdTrack: null,
  onRenderInv: null,
  onRenderRes: null,
  onRenderInq: null,
  onUpdateContactLinks: null,
  onSyncModalActions: null,
  onInitAboutGlobe: null,
};

export function registerStateCallbacks(cbs) {
  Object.assign(callbacks, cbs);
}

export function getTone(s) {
  if (s && s.tone) return s.tone;
  if (s.t === 'cal' || s.t === 'white' || s.t === 'carr') return 'White';
  if (s.t === 'trav' || s.t === 'emp') return 'Warm';
  if (s.t === 'grey' || s.t === 'nero') return 'Dark';
  if (s.t === 'verde') return 'Green';
  return 'Warm';
}

export function getSlabVariant(base, idx) {
  if (!base || !base.imgs || base.imgs.length <= 1) return base;
  const i = Math.max(0, Math.min(base.imgs.length - 1, idx | 0));
  const num = String(i + 1).padStart(2, '0');
  return {
    ...base,
    baseCode: base.c,
    c: `${base.c}-${num}`,
    n: `${base.n} · #${i + 1}`,
    img: base.imgs[i],
    variantIdx: i + 1,
    variantTotal: base.imgs.length,
  };
}

export function resolveProductByCode(code) {
  const direct = allProducts.find((p) => p.c === code);
  if (direct) return direct;
  const m = /^(.+)-(\d{2})$/.exec(String(code || ''));
  if (!m) return null;
  const base = allProducts.find((p) => p.c === m[1]);
  return base ? getSlabVariant(base, parseInt(m[2], 10) - 1) : null;
}

export function refreshHomeProducts() {
  homeCatalogue = homeFeaturedCodes
    .map((c) => extraCatalogue.find((x) => x.c === c || x.c === `${c}-01`))
    .filter(Boolean);
  homeProducts = homeCatalogue.map((s) => ({
    ...s,
    meta: `${s.c} · ${s.w} × ${s.h} cm`,
    foot: s.k,
  }));
}

export function getMatchInventory() {
  const nonSlabDisplays = new Set(['SM-14', 'SM-97', 'SM-124']);
  const pool = allProducts.length ? allProducts : extraCatalogue.length ? extraCatalogue : slabs;
  const seen = new Set();
  return pool.filter((s) => {
    if (!s) return false;
    const baseCode = s.album || String(s.c || '').replace(/-\d{2}$/, '');
    if (nonSlabDisplays.has(baseCode)) return false;
    const key = s.c || `${s.t}:${(s.n || '').toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function getMatchLibrary() {
  return getMatchInventory().filter((s) => s.available !== false);
}

export function getInventoryStats() {
  const inv = getMatchInventory();
  const avail = inv.filter((s) => s.available !== false);
  const photos = inv.reduce((n, s) => n + (Array.isArray(s.imgs) && s.imgs.length ? s.imgs.length : 1), 0);
  return { slabs: avail.length, total: inv.length, unavailable: inv.length - avail.length, photos };
}

export function updateInventoryCounts() {
  const st = getInventoryStats();
  document.querySelectorAll('[data-inv-count]').forEach((el) => {
    const k = el.dataset.invCount;
    const v = st[k];
    if (typeof v === 'number' && v > 0) el.textContent = v.toLocaleString('en-US');
  });
}

function formatPublicSlabName(rawName, nameEnVisible = true, nameZhVisible = false) {
  const parts = String(rawName || '').split('|').map((s) => s.trim());
  const en = parts[0] || '';
  const zh = parts[1] || '';
  const out = [];
  if (nameEnVisible !== false && en) out.push(en);
  if (nameZhVisible === true && zh) out.push(zh);
  return out.join(' | ');
}

export function hydrateCatalogueFromWindow() {
  if (catalogueLoaded) return;
  const raw = Array.isArray(window.CATALOGUE_SLABS) ? window.CATALOGUE_SLABS : [];
  const mapped = raw.map((s) => {
    const rawName = String(s.n || '').trim();
    const nameEnVisible = s.nameEnVisible !== false;
    const nameZhVisible = Boolean(s.nameZhVisible === true);
    return {
      ...s,
      rawName,
      nameEnVisible,
      nameZhVisible,
      n: formatPublicSlabName(rawName, nameEnVisible, nameZhVisible) || s.c || '',
      img: assetUrl(s.img),
      imgs: Array.isArray(s.imgs) ? s.imgs.map(assetUrl) : s.imgs,
    };
  });
  extraCatalogue.push(...mapped);
  allProducts.push(...mapped);
  catalogueLoaded = true;
  hydratePendingSelection();
  callbacks.onRenderHomeProdTrack?.();
  updateInventoryCounts();
}

export function loadCloudCatalogue() {
  if (cloudCatalogueStarted) return cloudCatalogueReady;
  cloudCatalogueStarted = true;
  (async () => {
    try {
      const res = await fetch('https://designvault.org/slabmatch-api/api.php', { cache: 'no-store' });
      if (!res.ok) {
        _resolveCloudReady(false);
        return;
      }
      const data = await res.json();
      if (!data || !data.ok || !Array.isArray(data.suppliers)) {
        _resolveCloudReady(false);
        return;
      }
      let changed = 0;
      data.suppliers.forEach((r) => {
        if (!r || r.category !== '__catalogue__') return;
        let meta = {};
        if (typeof r.products === 'string' && r.products.trim().startsWith('{')) {
          try {
            meta = JSON.parse(r.products);
          } catch {
            meta = {};
          }
        }
        const code = String(r.code || '').trim();
        const matchedIdxs = [];
        if (code) {
          allProducts.forEach((p, idx) => {
            if (p.c === code || p.album === code) matchedIdxs.push(idx);
          });
        }
        if (r.hidden) {
          if (matchedIdxs.length) {
            for (let i = matchedIdxs.length - 1; i >= 0; i--) allProducts.splice(matchedIdxs[i], 1);
            for (let i = extraCatalogue.length - 1; i >= 0; i--) {
              if (extraCatalogue[i].c === code || extraCatalogue[i].album === code) extraCatalogue.splice(i, 1);
            }
            changed++;
          }
          return;
        }
        const photos = Array.isArray(r.photos) ? r.photos.filter(Boolean).map(assetUrl) : [];
        if (!photos.length && !matchedIdxs.length) return;
        const availFlag = meta.available !== false;
        const nameEnVisible = meta.nameEnVisible !== undefined ? Boolean(meta.nameEnVisible) : true;
        const nameZhVisible = meta.nameZhVisible !== undefined ? Boolean(meta.nameZhVisible) : false;
        if (matchedIdxs.length) {
          matchedIdxs.forEach((idx) => {
            const cur = allProducts[idx];
            const rawName = String(r.name || cur.rawName || cur.n || '').trim();
            const displayName = formatPublicSlabName(rawName, nameEnVisible, nameZhVisible) || cur.c || '';
            allProducts[idx] = {
              ...cur,
              rawName,
              nameEnVisible,
              nameZhVisible,
              n: displayName,
              k: String(meta.k || cur.k || 'Marble'),
              w: Number(meta.w) || cur.w || 300,
              h: Number(meta.h) || cur.h || 180,
              available: availFlag,
              supplier: String(meta.supplier || '').trim(),
              supplierVisible: Boolean(meta.supplierVisible === true),
            };
          });
          extraCatalogue.forEach((cur, idx) => {
            if (cur.c === code || cur.album === code) {
              const rawName = String(r.name || cur.rawName || cur.n || '').trim();
              const displayName = formatPublicSlabName(rawName, nameEnVisible, nameZhVisible) || cur.c || '';
              extraCatalogue[idx] = {
                ...cur,
                rawName,
                nameEnVisible,
                nameZhVisible,
                n: displayName,
                k: String(meta.k || cur.k || 'Marble'),
                w: Number(meta.w) || cur.w || 300,
                h: Number(meta.h) || cur.h || 180,
                available: availFlag,
              };
            }
          });
          changed++;
        } else {
          const itemCode = code || 'SM-' + String(allProducts.length + 1);
          const rawName = String(r.name || itemCode).trim();
          const item = {
            c: itemCode,
            rawName,
            nameEnVisible,
            nameZhVisible,
            n: formatPublicSlabName(rawName, nameEnVisible, nameZhVisible) || itemCode,
            k: String(meta.k || 'Marble'),
            tone: String(meta.tone || 'White'),
            w: Number(meta.w) || 300,
            h: Number(meta.h) || 180,
            available: availFlag,
            supplier: String(meta.supplier || '').trim(),
            supplierVisible: Boolean(meta.supplierVisible === true),
            img: photos[0] || '',
            imgs: photos.length ? [photos[0]] : [],
          };
          extraCatalogue.unshift(item);
          allProducts.unshift(item);
          changed++;
        }
      });
      liveCatalogueSynced = true;
      if (changed && document.querySelector('#invGrid') && $('#inventory')?.classList.contains('on')) {
        callbacks.onRenderInv?.();
      }
      if (changed) callbacks.onRenderHomeProdTrack?.();
      updateInventoryCounts();
      _resolveCloudReady(true);
    } catch {
      _resolveCloudReady(false);
    }
  })();
  return cloudCatalogueReady;
}

export function ensureCatalogueData() {
  if (catalogueLoaded) return Promise.resolve(allProducts);
  if (catalogueHydratePromise) return catalogueHydratePromise;
  catalogueHydratePromise = loadScriptOnce('/catalogue-data.js?v=7')
    .then(() => {
      hydrateCatalogueFromWindow();
      loadCloudCatalogue();
      return allProducts;
    })
    .catch((err) => {
      catalogueHydratePromise = null;
      console.warn('[SlabMatch] catalogue-data lazy load failed:', err);
      return allProducts;
    });
  return catalogueHydratePromise;
}

export function ensureSlabSigs() {
  if (window.SLAB_VISUAL_SIGS) return Promise.resolve(window.SLAB_VISUAL_SIGS);
  return loadScriptOnce('/slab-sigs.js?v=4')
    .then(() => window.SLAB_VISUAL_SIGS || null)
    .catch((err) => {
      console.warn('[SlabMatch] slab-sigs lazy load failed:', err);
      return null;
    });
}

let globeLoadPromise = null;
export function ensureGlobeData() {
  if (window.SM_GLOBE_DATA) {
    callbacks.onInitAboutGlobe?.();
    return Promise.resolve(window.SM_GLOBE_DATA);
  }
  if (globeLoadPromise) return globeLoadPromise;
  globeLoadPromise = loadScriptOnce('/globe-data.js?v=1')
    .then(() => {
      callbacks.onInitAboutGlobe?.();
      return window.SM_GLOBE_DATA || null;
    })
    .catch((err) => {
      globeLoadPromise = null;
      console.warn('[SlabMatch] globe-data lazy load failed:', err);
      return null;
    });
  return globeLoadPromise;
}

/* Selection state & localStorage persistence */
let pendingSavedCodes = [];
export function loadSelection() {
  try {
    const raw = localStorage.getItem('sm_sel_codes');
    if (raw === null) return [];
    const codes = JSON.parse(raw);
    if (!Array.isArray(codes)) return [];
    if (!catalogueLoaded) {
      pendingSavedCodes = codes.filter((c) => typeof c === 'string' && c.trim());
      return [];
    }
    const seen = new Set();
    return codes
      .map((c) => resolveProductByCode(c))
      .filter((p) => {
        if (!p || seen.has(p.c)) return false;
        seen.add(p.c);
        return true;
      });
  } catch {
    return [];
  }
}

export function saveSelection() {
  try {
    const codes = catalogueLoaded
      ? S.sel.map((x) => x.c)
      : [...new Set([...pendingSavedCodes, ...S.sel.map((x) => x.c)])];
    localStorage.setItem('sm_sel_codes', JSON.stringify(codes));
  } catch {
    /* ignore quota/storage errors */
  }
}

const initSel = loadSelection();
export const S = {
  cur: initSel[0] || slabs[0],
  sel: initSel,
  photo: null,
  photoName: 'kitchen-inspiration.jpg',
  crop: null,
  userCropped: false,
  matches: null,
  matchMeta: null,
  matching: false,
  matchStage: 0,
  matchAvailOnly: false,
  matchRunId: 0,
};

export const isSelected = (s) => Boolean(s && S.sel.some((x) => x.c === s.c));

export function syncSelection(opts = {}) {
  if (!opts.skipSave) saveSelection();
  if (!S.cur) S.cur = S.sel[0] || allProducts[0];
  const recalc = opts.recalcArea !== false;
  callbacks.onUpdateContactLinks?.('inquiry', recalc);
  callbacks.onUpdateContactLinks?.('samples', recalc);
  if ($('#resGrid')) callbacks.onRenderRes?.();
  if ($('#form')) callbacks.onRenderInq?.();
  callbacks.onSyncModalActions?.();
}

export function hydratePendingSelection() {
  if (!pendingSavedCodes.length) return;
  const codes = pendingSavedCodes;
  pendingSavedCodes = [];
  const seen = new Set(S.sel.map((x) => x.c));
  const resolved = codes
    .map((c) => resolveProductByCode(c))
    .filter((p) => {
      if (!p || seen.has(p.c)) return false;
      seen.add(p.c);
      return true;
    });
  if (resolved.length) {
    S.sel = [...S.sel, ...resolved];
    if (!S.cur) S.cur = S.sel[0];
    syncSelection({ skipSave: true, recalcArea: true });
  }
}

export function addStone(s) {
  if (!s) return;
  if (!isSelected(s)) S.sel = [...S.sel, s];
  S.cur = s;
  syncSelection({ recalcArea: true });
}

export function removeStone(code) {
  const target = S.sel.find((x) => x.c === code);
  if (!target) return null;
  S.sel = S.sel.filter((x) => x.c !== code);
  if (S.cur && S.cur.c === code) S.cur = S.sel[0] || slabs[0];
  syncSelection({ recalcArea: true });
  return target;
}

export function toggleStone(s) {
  if (!s) return false;
  if (isSelected(s)) {
    removeStone(s.c);
    return false;
  }
  addStone(s);
  return true;
}

export function clearStones() {
  S.sel = [];
  syncSelection({ recalcArea: true });
}
