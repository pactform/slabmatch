(() => {
  'use strict';

  const STORAGE_KEY = 'slabmatch_suppliers_v1';
  const CAT_ADMIN_KEY = 'slabmatch_catalogue_admin_v1';
  const CAT_CATEGORY = '__catalogue__';
  const TRIP_KEY = 'slabmatch_trip_v1';
  const FAV_KEY = 'slabmatch_favs_v1';
  const GUEST_KEY = 'slabmatch_guest_v1';
  const GAL_GUEST_LOCK_KEY = 'slabmatch_gal_guest_lock_v1';
  const GUEST_UNLOCK_PASS = 'Tdv12345';
  const AUTH_KEY = 'slabmatch_auth_v1';
  const GAODE_CFG_KEY = 'slabmatch_gaode_cfg_v1';

  const CLOUD_API_URL = 'https://designvault.org/slabmatch-api/api.php';
  const RESOLVE_API_URL = 'https://designvault.org/slabmatch-api/resolve.php';

  const DEFAULT_GAODE_CFG = {
    key: 'e60c498184f4c1fab125f5ee8cd1b77b',
    jscode: '5868bd7f7d67e9880e2a36401a72337e'
  };
  const FALLBACK_TEAM_PASS = 'slabmatch2026';

  const CATEGORIES = {
    marble:      { label: 'Marble',     full: 'Marble Slabs',           code: 'SL01', color: '#e5c158' },
    granite:     { label: 'Granite',    full: 'Granite Slabs',          code: 'SL02', color: '#94a3b8' },
    travertine:  { label: 'Travertine', full: 'Travertine & Limestone', code: 'SL03', color: '#f97316' },
    quartzite:   { label: 'Quartzite',  full: 'Quartzite & Onyx',       code: 'SL04', color: '#10b981' },
    fabrication: { label: 'CNC',        full: 'CNC & Fabrication',      code: 'SL05', color: '#ec4899' },
    mosaic:      { label: 'Mosaics',    full: 'Mosaics & Inlay',        code: 'SL06', color: '#a855f7' },
    quarry:      { label: 'Quarry',     full: 'Block Yard / Quarry',    code: 'SL07', color: '#3b82f6' },
    discounted:  { label: 'Special Offer', full: 'Special Offer Slabs', code: 'SL08', color: '#ef4444' }
  };

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ==== STATE ==== */
  let gaodeCfg = loadGaodeCfg();
  let amapLoadPromise = null;
  let suppliers = loadSuppliers();
  let trip = loadTrip();
  let favSet = loadFavs();
  let guestMode = false;
  try { localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ }
  let authUser = loadAuth();

  let activeCatFilter = 'all';
  let activePaneView = 'list';
  let selectedId = null;
  let pendingQuickItems = [];
  let pendingFormPhotos = [];
  let pendingFormStars = null;
  let catalogueItems = [];
  let pendingCatPhotos = [];
  let loadedWorkbook = null;
  let tempDropPin = null;
  let pickLocationMode = false;
  let markerById = new Map();

  let routeMode = 'drive';
  let routeLayerGroup = null;
  let userLocation = null;
  let userLocMarker = null;

  let galFavOnly = false;
  let galGuestView = (function () { try { return localStorage.getItem(GAL_GUEST_LOCK_KEY) === '1'; } catch { return false; } })();
  let lbItems = [];
  let lbIdx = 0;
  let lbZoom = 1;
  let ppSupplierId = null;
  let ppMode = 'trip';
  let ppSelected = new Set();
  let authDialogMode = 'login';

  /* ==== LOAD / SAVE HELPERS ==== */
  function loadGaodeCfg() {
    try {
      const p = JSON.parse(localStorage.getItem(GAODE_CFG_KEY) || '{}');
      return {
        key: (p.key && String(p.key).trim()) || DEFAULT_GAODE_CFG.key,
        jscode: (p.jscode && String(p.jscode).trim()) || DEFAULT_GAODE_CFG.jscode
      };
    } catch { return { ...DEFAULT_GAODE_CFG }; }
  }

  function normSupplier(s) {
    const catKey = CATEGORIES[s.category] ? s.category : 'marble';
    const catPrefix = CATEGORIES[catKey].code;
    let code = String(s.code || '').trim();
    if (code) {
      const parts = code.split('-');
      const seq = parts.length > 1 ? parts[parts.length - 1].trim() : code;
      code = `${catPrefix}-${seq}`;
    }
    return {
      id: String(s.id || ('sm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6))),
      name: String(s.name || 'Unnamed Supplier').trim(),
      category: catKey,
      code,
      contact: String(s.contact || '').trim(),
      notes: String(s.notes || '').trim(),
      products: String(s.products || '').trim(),
      address: String(s.address || '').trim(),
      lat: Number(s.lat) || 0,
      lng: Number(s.lng) || 0,
      photos: Array.isArray(s.photos) ? s.photos.filter(Boolean) : [],
      videos: Array.isArray(s.videos) ? s.videos.filter(Boolean) : [],
      hidden: Boolean(s.hidden)
    };
  }

  function loadSuppliers() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((s) => s && !String(s.id || '').startsWith('sm-seed-')).map(normSupplier);
    } catch { return []; }
  }
  function saveSuppliers() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(suppliers)); } catch { /* quota */ }
  }

  function loadTrip() {
    try {
      const p = JSON.parse(localStorage.getItem(TRIP_KEY) || 'null');
      if (p && Array.isArray(p.stops)) return p;
    } catch { /* ignore */ }
    return { title: 'Stone Supplier Visit Itinerary', client: '', start: '', end: '', allPhotos: true, clientVer: false, stops: [] };
  }
  function saveTrip() {
    try { localStorage.setItem(TRIP_KEY, JSON.stringify(trip)); } catch { /* ignore */ }
  }

  function loadFavs() {
    try {
      const p = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return new Set(Array.isArray(p) ? p : []);
    } catch { return new Set(); }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...favSet])); } catch { /* ignore */ }
  }

  function loadAuth() {
    try {
      const p = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
      if (p && p.email) return p;
    } catch { /* ignore */ }
    return null;
  }

  function toast(msg) {
    const el = $('#smToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('is-on'), 2800);
  }

  /* ==== DISPLAY HELPERS (GUEST MODE AWARE) ==== */
  function visibleSuppliers() {
    return guestMode ? suppliers.filter((s) => !s.hidden) : suppliers;
  }

  function displayName(s) {
    if (!guestMode) return s.name;
    const cat = CATEGORIES[s.category] || CATEGORIES.marble;
    return `${cat.label} · ${s.code || 'Code'}`;
  }

  function displaySub(s) {
    if (guestMode) return (CATEGORIES[s.category] || CATEGORIES.marble).full;
    return s.address || s.products || s.notes || (CATEGORIES[s.category] || CATEGORIES.marble).full;
  }

  /* ==== ZERO-LOSS OFFLINE-FIRST CLOUD SYNC ==== */
  const PENDING_KEY = 'slabmatch_pending_v1';
  function loadPending() {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING_KEY) || '{}');
      return {
        upserts: p.upserts && typeof p.upserts === 'object' ? p.upserts : {},
        deletes: Array.isArray(p.deletes) ? p.deletes : []
      };
    } catch { return { upserts: {}, deletes: [] }; }
  }
  function savePending(p) {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify(p)); } catch { /* ignore */ }
  }
  function queuePending(payload) {
    const p = loadPending();
    if (payload.action === 'upsert' && payload.supplier?.id) {
      p.upserts[payload.supplier.id] = payload.supplier;
      p.deletes = p.deletes.filter((id) => id !== payload.supplier.id);
    } else if (payload.action === 'bulk_upsert' && Array.isArray(payload.suppliers)) {
      payload.suppliers.forEach((s) => {
        if (s && s.id) {
          p.upserts[s.id] = s;
          p.deletes = p.deletes.filter((id) => id !== s.id);
        }
      });
    } else if (payload.action === 'delete' && payload.id) {
      delete p.upserts[payload.id];
      if (!p.deletes.includes(payload.id)) p.deletes.push(payload.id);
    }
    savePending(p);
  }
  function clearPendingFor(payload) {
    const p = loadPending();
    if (payload.action === 'upsert' && payload.supplier?.id) {
      delete p.upserts[payload.supplier.id];
    } else if (payload.action === 'bulk_upsert' && Array.isArray(payload.suppliers)) {
      payload.suppliers.forEach((s) => { if (s && s.id) delete p.upserts[s.id]; });
    } else if (payload.action === 'delete' && payload.id) {
      p.deletes = p.deletes.filter((id) => id !== payload.id);
    }
    savePending(p);
  }

  async function flushPendingSync() {
    const p = loadPending();
    const ups = Object.values(p.upserts);
    for (const sup of ups) {
      const res = await rawCloudPost({ action: 'upsert', supplier: sup });
      if (res && res.ok) delete p.upserts[sup.id];
    }
    const remDel = [];
    for (const id of p.deletes) {
      const res = await rawCloudPost({ action: 'delete', id });
      if (!(res && res.ok)) remDel.push(id);
    }
    p.deletes = remDel;
    savePending(p);
    return p;
  }

  async function rawCloudPost(payload) {
    try {
      const res = await fetch(CLOUD_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      });
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }

  async function cloudPost(payload) {
    const isMutation = ['upsert', 'bulk_upsert', 'delete'].includes(payload?.action);
    if (isMutation) queuePending(payload);
    const data = await rawCloudPost(payload);
    if (isMutation && data && data.ok) clearPendingFor(payload);
    return data;
  }

  async function cloudFetchSuppliers(showToast) {
    try {
      const remaining = await flushPendingSync();
      const res = await fetch(CLOUD_API_URL, { cache: 'no-store' });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.suppliers)) {
        const delSet = new Set(remaining.deletes || []);
        const remoteMap = new Map();
        const catMap = new Map();
        data.suppliers
          .filter((s) => s && !String(s.id || '').startsWith('sm-seed-') && !delSet.has(s.id))
          .forEach((s) => {
            if (s.category === CAT_CATEGORY) catMap.set(s.id, normCatalogueRow(s));
            else remoteMap.set(s.id, normSupplier(s));
          });
        /* Preserve any unsynced local upserts so refresh NEVER loses data */
        Object.values(remaining.upserts || {}).forEach((s) => {
          if (!s || !s.id) return;
          if (s.category === CAT_CATEGORY) catMap.set(s.id, normCatalogueRow(s));
          else remoteMap.set(s.id, normSupplier(s));
        });
        suppliers = Array.from(remoteMap.values());
        catalogueItems = Array.from(catMap.values());
        saveSuppliers();
        saveCatalogueItems();
        renderAll();
        renderCatAdminList();
        if (!$('#galleryOverlay')?.hidden) renderGalleryGrid();
        if (suppliers.length && !showToast) fitAllMarkers();
        if (showToast) toast(`Synced ${suppliers.length} suppliers & ${catalogueItems.length} catalogue items.`);
        return true;
      }
    } catch {
      if (showToast) toast('Offline: using local cache.');
    }
    return false;
  }

  async function uploadMediaFile(file) {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${CLOUD_API_URL}?action=upload_media`, { method: 'POST', body: fd });
      if (res.ok) {
        const d = await res.json();
        if (d && d.ok && d.url) return d.url;
      }
    } catch { /* fallback to compressed dataURL for images */ }
    if (file.type.startsWith('image/')) {
      return await compressImageToDataUrl(file, 1100, 0.78);
    }
    return URL.createObjectURL(file);
  }

  function compressImageToDataUrl(file, maxSide, quality) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = r.result;
      };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  /* ==== WGS-84 to GCJ-02 (so GPS & OSM align accurately on Gaode China map tiles) ==== */
  function outOfChina(lat, lng) {
    return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
  }
  function wgs2gcj(lat, lng) {
    if (outOfChina(lat, lng)) return { lat, lng };
    const a = 6378245.0, ee = 0.00669342162296594323;
    const x = lng - 105.0, y = lat - 35.0;
    let dLat = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
      + (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0
      + (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0
      + (160.0 * Math.sin(y / 12.0 * Math.PI) + 320.0 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
    let dLng = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
      + (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0
      + (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0
      + (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
    const radLat = lat / 180.0 * Math.PI;
    let magic = Math.sin(radLat);
    magic = 1 - ee * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180.0) / ((a * (1 - ee)) / (magic * sqrtMagic) * Math.PI);
    dLng = (dLng * 180.0) / (a / sqrtMagic * Math.cos(radLat) * Math.PI);
    return { lat: lat + dLat, lng: lng + dLng };
  }

  /* ==== AMAP SDK ==== */
  function loadAMapSDK() {
    if (!gaodeCfg.key) return Promise.resolve(null);
    if (window.AMap && window.AMap.Geocoder && window.AMap.PlaceSearch) return Promise.resolve(window.AMap);
    if (amapLoadPromise) return amapLoadPromise;
    amapLoadPromise = new Promise((resolve) => {
      window._AMapSecurityConfig = { securityJsCode: gaodeCfg.jscode || '' };
      const s = document.createElement('script');
      s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(gaodeCfg.key)}&plugin=AMap.Geocoder,AMap.PlaceSearch,AMap.Driving,AMap.Walking,AMap.Riding,AMap.Transfer`;
      s.async = true;
      s.onload = () => {
        if (!window.AMap) { resolve(null); return; }
        if (window.AMap.Geocoder && window.AMap.PlaceSearch) { resolve(window.AMap); return; }
        window.AMap.plugin(['AMap.Geocoder', 'AMap.PlaceSearch', 'AMap.Driving', 'AMap.Walking', 'AMap.Riding', 'AMap.Transfer'], () => {
          resolve(window.AMap);
        });
      };
      s.onerror = () => { amapLoadPromise = null; resolve(null); };
      document.head.appendChild(s);
    });
    return amapLoadPromise;
  }

  /* ==== PANE SWITCHING ==== */
  function setPaneView(view, opts = {}) {
    const shell = $('#studioShell');
    if (opts.toggleIfSame && activePaneView === view && !shell.classList.contains('is-pane-collapsed')) {
      shell.classList.add('is-pane-collapsed');
      setTimeout(() => map.invalidateSize(), 260);
      return;
    }
    shell.classList.remove('is-pane-collapsed');
    activePaneView = view;
    document.querySelectorAll('[data-pane-view]').forEach((el) => {
      el.hidden = el.dataset.paneView !== view;
    });
    document.querySelectorAll('[data-rail-view]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.railView === view);
    });
    if (view === 'apikey') {
      $('#gaodeKeyInput').value = gaodeCfg.key || '';
      $('#gaodeSecInput').value = gaodeCfg.jscode || '';
      syncAccountStatusUI();
    } else if (view === 'trip') {
      renderTripView();
    } else if (view === 'route') {
      populateRouteSelects();
    } else if (view === 'catalogue') {
      if (!$('#catEditId')?.value) resetCatAdminForm();
      renderCatAdminList();
    }
    setTimeout(() => map.invalidateSize(), 260);
  }

  document.querySelectorAll('[data-rail-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.railView;
      if (target === 'manual') {
        resetManualForm();
        $('#addModalTitle').textContent = 'Add Stone Supplier';
      }
      setPaneView(target, { toggleIfSame: target === 'list' });
    });
  });

  document.querySelectorAll('[data-back-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      endPickLocation();
      resetManualForm();
      setPaneView('list');
    });
  });

  document.querySelectorAll('[data-open-tool]').forEach((btn) => {
    btn.addEventListener('click', () => setPaneView(btn.dataset.openTool));
  });

  $('#headAddBtn')?.addEventListener('click', () => {
    resetManualForm();
    $('#addModalTitle').textContent = 'Add Stone Supplier';
    setPaneView('manual');
    $('#supName').focus();
  });

  /* ==== LEAFLET MAP ==== */
  const map = L.map('supplierMap', { center: [24.2, 115.2], zoom: 6, zoomControl: true });
  const layers = {
    detailed: L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', { subdomains: ['1', '2', '3', '4'], maxZoom: 18, attribution: '&copy; Gaode AMap' }),
    satellite: L.tileLayer('https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}', { subdomains: ['1', '2', '3', '4'], maxZoom: 18, attribution: '&copy; Gaode Satellite' })
  };
  let activeBaseLayer = layers.detailed.addTo(map);

  document.querySelectorAll('.map-layers button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.layer;
      if (!layers[key]) return;
      map.removeLayer(activeBaseLayer);
      activeBaseLayer = layers[key].addTo(map);
      document.querySelectorAll('.map-layers button').forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  const plainGroup = L.layerGroup();
  const clusterGroup = (typeof L.markerClusterGroup === 'function')
    ? L.markerClusterGroup({ maxClusterRadius: 48, showCoverageOnHover: false })
    : L.layerGroup();
  let useClusters = false;
  plainGroup.addTo(map);
  routeLayerGroup = L.layerGroup().addTo(map);

  function createPinIcon(catKey, isSelected, tripNum) {
    const color = (CATEGORIES[catKey] || CATEGORIES.marble).color;
    if (tripNum) {
      return L.divIcon({
        className: 'sm-dot-pin',
        html: `<div style="width:26px;height:26px;border-radius:50%;background:#bfa066;color:#111;border:2.5px solid #fff;font-weight:700;font-size:11px;display:grid;place-items:center;box-shadow:0 3px 10px rgba(0,0,0,.5)">${tripNum}</div>`,
        iconSize: [26, 26], iconAnchor: [13, 13], popupAnchor: [0, -14]
      });
    }
    const size = isSelected ? 22 : 16;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size + 8}" height="${size + 8}" viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="${isSelected ? 10 : 8.5}" fill="${color}" stroke="#ffffff" stroke-width="${isSelected ? 3.2 : 2.5}" style="filter:drop-shadow(0 2px 6px rgba(0,0,0,0.4))"/>
    </svg>`;
    return L.divIcon({ className: 'sm-dot-pin', html: svg, iconSize: [size + 8, size + 8], iconAnchor: [(size + 8) / 2, (size + 8) / 2], popupAnchor: [0, -(size + 8) / 2] });
  }

  const FEAT_KEY = 'slabmatch_feat_photos_v1';
  let featPhotoMap = loadFeatMap();

  function loadFeatMap() {
    try {
      const p = JSON.parse(localStorage.getItem(FEAT_KEY) || '{}');
      return (p && typeof p === 'object') ? p : {};
    } catch { return {}; }
  }
  function saveFeatMap() {
    try { localStorage.setItem(FEAT_KEY, JSON.stringify(featPhotoMap)); } catch { /* ignore */ }
  }
  function getStarredPhotos(s) {
    if (!s || !Array.isArray(s.photos) || !s.photos.length) return [];
    if (Array.isArray(featPhotoMap[s.id])) {
      return featPhotoMap[s.id].filter((u) => s.photos.includes(u)).slice(0, 4);
    }
    return s.photos.slice(0, 4);
  }
  function getGalleryPhotos(s) {
    if (!s || !Array.isArray(s.photos) || !s.photos.length) return [];
    if (Array.isArray(featPhotoMap[s.id])) {
      return featPhotoMap[s.id].filter((u) => s.photos.includes(u));
    }
    return s.photos.slice(0, 4);
  }
  function isPhotoStarred(s, url) {
    if (!s || !url) return false;
    const saved = featPhotoMap[s.id];
    if (Array.isArray(saved)) return saved.includes(url);
    return s.photos.indexOf(url) >= 0 && s.photos.indexOf(url) < 4;
  }
  function toggleStarPhoto(s, idx) {
    const url = s.photos[idx];
    if (!url) return;
    let list = Array.isArray(featPhotoMap[s.id])
      ? featPhotoMap[s.id].filter((u) => s.photos.includes(u))
      : s.photos.slice(0, Math.min(4, s.photos.length));

    const pos = list.indexOf(url);
    if (pos !== -1) {
      list.splice(pos, 1);
      featPhotoMap[s.id] = list;
      saveFeatMap();
      persistSupplierUpdate(s, `Removed from favorites (${list.length}/4).`);
    } else {
      if (list.length >= 4) {
        toast('Max 4 favorite photos (unstar one first).');
        return;
      }
      list.push(url);
      featPhotoMap[s.id] = list;
      saveFeatMap();
      /* Keep starred photos ordered at the front of s.photos so they sync to cloud order too */
      const rest = s.photos.filter((u) => !list.includes(u));
      s.photos = [...list, ...rest];
      persistSupplierUpdate(s, `Starred favorite photo (${list.length}/4).`);
    }
  }

  function popupHtml(s) {
    const cat = CATEGORIES[s.category] || CATEGORIES.marble;
    const inTrip = trip.stops.some((st) => st.id === s.id);
    const amapUrl = `https://uri.amap.com/navigation?to=${s.lng},${s.lat},${encodeURIComponent(displayName(s))}&mode=car&coordinate=amap&callnative=1`;
    const featPhotos = getStarredPhotos(s);
    const canEditPhotos = !guestMode && s.photos.length > 0;
    const photosStrip = featPhotos.length
      ? `<div class="sm-pop-photos" data-pop-sup="${esc(s.id)}">${featPhotos.map((u, i) => `<button type="button" class="sm-pop-ph" ${!guestMode && featPhotos.length > 1 ? 'draggable="true"' : ''} data-pop-photo="${esc(s.id)}" data-pop-pidx="${i}" title="${!guestMode ? 'Click to view · Drag to reorder' : 'View photo'}"><img src="${esc(u)}" alt="" loading="lazy">${!guestMode ? `<span class="sm-pop-ph-idx">${i + 1}</span>` : ''}</button>`).join('')}</div>${canEditPhotos ? `<div class="sm-pop-ph-bar"><span>${featPhotos.length > 1 ? 'Drag to reorder' : 'Map photo'}</span><button type="button" class="sm-pop-ph-pick" data-pop-pick="${esc(s.id)}">★ Pick Photos (${featPhotos.length}/${Math.min(4, s.photos.length)})</button></div>` : ''}`
      : (canEditPhotos ? `<div class="sm-pop-ph-bar"><span>No photos shown on map</span><button type="button" class="sm-pop-ph-pick" data-pop-pick="${esc(s.id)}">★ Pick Photos (0/${Math.min(4, s.photos.length)})</button></div>` : '');
    return `
      <div class="sm-pop-cat" style="color:${cat.color}">${esc(cat.full)}${s.code ? ' · ' + esc(s.code) : ''}</div>
      <div class="sm-pop-name">${esc(displayName(s))}</div>
      <div class="sm-pop-meta">
        ${!guestMode && s.address ? `<div><strong>Address:</strong> ${esc(s.address)}</div>` : ''}
        ${!guestMode && s.contact ? `<div><strong>Contact:</strong> ${esc(s.contact)}</div>` : ''}
        ${s.products ? `<div><strong>Products:</strong> ${esc(s.products.split('\n')[0])}</div>` : ''}
        <div><strong>Coords:</strong> ${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}</div>
      </div>
      ${photosStrip}
      <div class="sm-pop-actions">
        <button type="button" class="sm-pop-btn is-gold" data-pop-detail="${esc(s.id)}">Details</button>
        <button type="button" class="sm-pop-btn" data-pop-trip="${esc(s.id)}">${inTrip ? 'In Trip ✓' : '+ Trip'}</button>
        <a class="sm-pop-btn" href="${amapUrl}" target="_blank" rel="noopener">AMap</a>
        <button type="button" class="sm-pop-btn" data-pop-edit="${esc(s.id)}">Edit</button>
        <button type="button" class="sm-pop-btn is-del" data-pop-del="${esc(s.id)}">Delete</button>
      </div>
    `;
  }

  /* ==== RENDER CATEGORY PILLS, LIST, MARKERS ==== */
  function getFilteredSuppliers() {
    const q = ($('#dirSearch')?.value || '').trim().toLowerCase();
    return visibleSuppliers().filter((s) => {
      if (activeCatFilter === 'hidden_sup') {
        if (!s.hidden) return false;
      } else if (activeCatFilter !== 'all' && s.category !== activeCatFilter) {
        return false;
      }
      if (!q) return true;
      const hay = guestMode
        ? [s.code, (CATEGORIES[s.category] || {}).full].join(' ').toLowerCase()
        : [s.name, s.code, s.address, s.contact, s.notes, s.products, (CATEGORIES[s.category] || {}).full].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function renderCategoryPills() {
    const wrap = $('#catFilterPills');
    if (!wrap) return;
    const vis = visibleSuppliers();
    const counts = { all: vis.length };
    vis.forEach((s) => { counts[s.category] = (counts[s.category] || 0) + 1; });

    let html = `<button type="button" class="atlas-cat${activeCatFilter === 'all' ? ' is-active' : ''}" data-cat="all">All (${counts.all})</button>`;
    Object.entries(CATEGORIES).forEach(([key, cfg]) => {
      const c = counts[key] || 0;
      html += `<button type="button" class="atlas-cat${activeCatFilter === key ? ' is-active' : ''}" data-cat="${key}"><i style="background:${cfg.color}"></i>${cfg.label}${c ? ' (' + c + ')' : ''}</button>`;
    });
    if (!guestMode) {
      const hidCnt = suppliers.filter((s) => s.hidden).length;
      html += `<button type="button" class="atlas-cat${activeCatFilter === 'hidden_sup' ? ' is-active' : ''}" data-cat="hidden_sup"><i style="background:#8a7250"></i>Hidden (${hidCnt})</button>`;
    }
    wrap.innerHTML = html;
    wrap.querySelectorAll('.atlas-cat').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCatFilter = btn.dataset.cat;
        renderAll();
      });
    });
  }

  function renderMarkers(list) {
    plainGroup.clearLayers();
    clusterGroup.clearLayers();
    markerById.clear();
    const tripOrder = new Map();
    trip.stops.forEach((st, i) => tripOrder.set(st.id, i + 1));

    const target = useClusters ? clusterGroup : plainGroup;
    list.forEach((s) => {
      if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) return;
      const m = L.marker([s.lat, s.lng], { icon: createPinIcon(s.category, s.id === selectedId, tripOrder.get(s.id)) });
      m.bindPopup(popupHtml(s), { maxWidth: 290 });
      m.on('click', () => { selectedId = s.id; highlightSelectedRow(); });
      target.addLayer(m);
      markerById.set(s.id, m);
    });
  }

  function renderList(list) {
    const wrap = $('#dirList');
    const countEl = $('#supCount');
    if (countEl) countEl.textContent = String(list.length);
    if (!wrap) return;

    if (!list.length) {
      wrap.innerHTML = `<div style="padding:26px 12px;color:var(--mu);font-size:12px;line-height:1.6">No stone suppliers yet. Click <strong>+ Add</strong> or <strong>Import</strong> to add your first quarry or slab factory.</div>`;
      return;
    }

    const tripIds = new Set(trip.stops.map((st) => st.id));
    wrap.innerHTML = list.map((s) => {
      const cat = CATEGORIES[s.category] || CATEGORIES.marble;
      const thumb = s.photos && s.photos[0];
      return `
        <div class="atlas-row-item${s.id === selectedId ? ' is-selected' : ''}${s.hidden ? ' is-hidden-sup' : ''}" data-sup-id="${esc(s.id)}">
          <span class="atlas-row-bar" style="background:${cat.color}"></span>
          <div class="atlas-row-body">
            <div class="atlas-row-top">
              <span class="atlas-row-name">${esc(displayName(s))}</span>
              <span class="atlas-row-code">${esc(s.code || '')}</span>
            </div>
            <div class="atlas-row-sub">${esc(displaySub(s))}</div>
            <div class="atlas-row-tags">
              ${s.photos.length ? `<span class="mini-tag">${s.photos.length} photo${s.photos.length > 1 ? 's' : ''}</span>` : ''}
              ${s.videos.length ? `<span class="mini-tag">${s.videos.length} vid</span>` : ''}
              ${tripIds.has(s.id) ? `<span class="mini-tag is-gold">In Trip</span>` : ''}
              ${s.hidden ? `<span class="mini-tag is-hide">Hidden</span>` : ''}
            </div>
            <div style="display:flex;gap:6px;margin-top:5px;flex-wrap:wrap">
              <button type="button" class="sm-pop-btn" data-row-trip="${esc(s.id)}">${tripIds.has(s.id) ? 'In Trip ✓' : '+ Trip'}</button>
              <button type="button" class="sm-pop-btn" data-row-edit="${esc(s.id)}">Edit</button>
              <button type="button" class="sm-pop-btn is-del" data-row-del="${esc(s.id)}">Delete</button>
            </div>
          </div>
          ${thumb ? `<img class="atlas-row-thumb" src="${esc(thumb)}" alt="" loading="lazy">` : ''}
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('.atlas-row-item').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        openSupplierDetail(row.dataset.supId);
      });
    });
    wrap.querySelectorAll('[data-row-trip]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); toggleTripStop(b.dataset.rowTrip); });
    });
    wrap.querySelectorAll('[data-row-edit]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); openEditSupplier(b.dataset.rowEdit); });
    });
    wrap.querySelectorAll('[data-row-del]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); deleteSupplier(b.dataset.rowDel); });
    });
  }

  function highlightSelectedRow() {
    document.querySelectorAll('.atlas-row-item').forEach((r) => r.classList.toggle('is-selected', r.dataset.supId === selectedId));
  }

  function updateTripBadge() {
    const n = trip.stops.length;
    const b = $('#tripBadge');
    if (b) { b.textContent = String(n); b.hidden = n === 0; }
    const tc = $('#tripCount');
    if (tc) tc.textContent = String(n);
  }

  function renderAll() {
    renderCategoryPills();
    const list = getFilteredSuppliers();
    renderList(list);
    renderMarkers(list);
    updateTripBadge();
    if (activePaneView === 'detail' && selectedId) renderDetailView(selectedId);
    if (activePaneView === 'trip') renderTripView();
  }

  function fitAllMarkers() {
    const list = getFilteredSuppliers().filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && (s.lat !== 0 || s.lng !== 0));
    if (!list.length) { toast('No supplier pins on map yet.'); return; }
    const bounds = L.latLngBounds(list.map((s) => [s.lat, s.lng]));
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 13 });
  }

  /* ==== SUPPLIER FULL DETAIL VIEW (PHOTOS, VIDEOS, HIDE, TRIP, DIRECTIONS) ==== */
  function openSupplierDetail(id) {
    const s = suppliers.find((x) => x.id === id);
    if (!s) return;
    selectedId = id;
    highlightSelectedRow();
    map.setView([s.lat, s.lng], Math.max(map.getZoom(), 14), { animate: true });
    renderDetailView(id);
    setPaneView('detail');
  }

  function renderDetailView(id) {
    const s = suppliers.find((x) => x.id === id);
    const body = $('#detailBody');
    if (!s || !body) return;
    const cat = CATEGORIES[s.category] || CATEGORIES.marble;
    const inTrip = trip.stops.some((st) => st.id === s.id);
    const isFav = favSet.has(s.id);
    const favBtn = $('#detFavBtn');
    if (favBtn) {
      favBtn.textContent = isFav ? '♥ Saved' : '♡ Save';
      favBtn.style.color = isFav ? '#e86a7c' : '';
      favBtn.onclick = () => { toggleFav(s.id); renderDetailView(s.id); };
    }

    const amapUrl = `https://uri.amap.com/navigation?to=${s.lng},${s.lat},${encodeURIComponent(displayName(s))}&mode=car&coordinate=amap&callnative=1`;

    const starCount = s.photos.filter((u) => isPhotoStarred(s, u)).length;
    const photosHtml = s.photos.length
      ? `<div class="det-photo-grid" id="detPhotoGrid">${s.photos.map((url, idx) => {
          const starred = isPhotoStarred(s, url);
          return `
          <div class="det-photo-tile${starred ? ' is-feat' : ''}" draggable="true" data-open-lb="${idx}" data-photo-idx="${idx}">
            <img src="${esc(url)}" alt="Photo ${idx + 1}" loading="lazy">
            <span class="det-photo-idx">${idx + 1}</span>
            ${!guestMode ? `
            <div class="det-photo-ops">
              <button type="button" class="det-photo-op${starred ? ' is-on' : ''}" data-feat-photo="${idx}" title="${starred ? 'Unstar favorite' : 'Star favorite (max 4 on map popup)'}">★</button>
              <button type="button" class="det-photo-op is-del" data-del-photo="${idx}" title="Remove photo">×</button>
            </div>` : ''}
          </div>`;
        }).join('')}</div><p class="f-note" style="margin-top:4px">Drag photos to reorder (hold &amp; drag on mobile).</p>`
      : `<p class="f-note">No photos uploaded yet.</p>`;

    const videosHtml = s.videos.length
      ? `<div class="det-vid-list">${s.videos.map((url, idx) => `
          <div class="det-vid-row">
            <span style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Video ${idx + 1}</span>
            <div style="display:flex;gap:6px">
              <button type="button" class="btn is-sm" data-play-vid="${idx}">Play</button>
              ${!guestMode ? `<button type="button" class="btn is-sm is-danger" data-del-vid="${idx}">×</button>` : ''}
            </div>
          </div>`).join('')}</div>`
      : `<p class="f-note">No videos uploaded yet.</p>`;

    body.innerHTML = `
      <div>
        <div class="det-hero-cat" style="color:${cat.color}">${esc(cat.full)}${s.code ? ' · ' + esc(s.code) : ''}${s.hidden ? ' · HIDDEN' : ''}</div>
        <h2 class="det-title">${esc(displayName(s))}</h2>
      </div>

      <div class="f-actions">
        <button type="button" class="btn is-gold is-sm" id="detTripBtn">${inTrip ? 'Remove from Trip' : '+ Add to Trip'}</button>
        <button type="button" class="btn is-sm" id="detDirBtn">Directions</button>
        <a class="btn is-sm" href="${amapUrl}" target="_blank" rel="noopener">Open AMap</a>
      </div>

      <div class="det-meta-grid">
        ${!guestMode && s.contact ? `<div class="det-meta-row"><span>Contact</span><strong>${esc(s.contact)}</strong></div>` : ''}
        ${!guestMode && s.address ? `<div class="det-meta-row"><span>Address</span><strong>${esc(s.address)}</strong></div>` : ''}
        ${s.products ? `<div class="det-meta-row"><span>Products &amp; Specialties</span><strong>${esc(s.products)}</strong></div>` : ''}
        ${!guestMode && s.notes ? `<div class="det-meta-row"><span>Notes</span><strong>${esc(s.notes)}</strong></div>` : ''}
        <div class="det-meta-row"><span>Coordinates</span><strong>${s.lat.toFixed(5)}, ${s.lng.toFixed(5)}</strong></div>
      </div>

      <div class="f-group">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="f-label">Photos (${s.photos.length}) · ★ ${starCount}/4 on map</span>
          ${!guestMode ? `<button type="button" class="f-link" id="detAddPhotoBtn">+ Upload Photos</button>` : ''}
        </div>
        ${photosHtml}
      </div>

      <div class="f-group">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="f-label">Videos (${s.videos.length})</span>
          ${!guestMode ? `<button type="button" class="f-link" id="detAddVideoBtn">+ Upload Video</button>` : ''}
        </div>
        ${videosHtml}
      </div>

      ${!guestMode ? `
      <div class="f-divider"></div>
      <div class="f-actions">
        <button type="button" class="btn is-sm" id="detEditBtn">Edit Details</button>
        <button type="button" class="btn is-sm" id="detHideBtn">${s.hidden ? 'Unhide' : 'Hide'}</button>
        <button type="button" class="btn is-sm is-danger" id="detDelBtn">Delete</button>
      </div>` : ''}
    `;

    $('#detTripBtn')?.addEventListener('click', () => { toggleTripStop(s.id); renderDetailView(s.id); });
    $('#detDirBtn')?.addEventListener('click', () => {
      setPaneView('route');
      populateRouteSelects();
      $('#routeToSel').value = s.id;
    });
    $('#detEditBtn')?.addEventListener('click', () => openEditSupplier(s.id));
    $('#detHideBtn')?.addEventListener('click', () => toggleHideSupplier(s.id));
    $('#detDelBtn')?.addEventListener('click', () => deleteSupplier(s.id));
    $('#detAddPhotoBtn')?.addEventListener('click', () => $('#detPhotoInput').click());
    $('#detAddVideoBtn')?.addEventListener('click', () => $('#detVideoInput').click());

    body.querySelectorAll('[data-open-lb]').forEach((tile) => {
      tile.addEventListener('click', (e) => {
        if (e.target.closest('button') || tile.dataset.justDragged === '1') return;
        const idx = Number(tile.dataset.openLb);
        openLightbox(s.photos.map((u) => ({ type: 'image', url: u, supId: s.id, caption: displayName(s) })), idx);
      });
    });

    /* Drag-and-drop photo reordering (Desktop HTML5 + Mobile Touch Hold-Drag) */
    const photoGrid = body.querySelector('#detPhotoGrid');
    if (photoGrid && s.photos.length > 1) {
      let dragFrom = -1;
      let dropTo = -1;
      let touchHoldTimer = null;
      let touchDragging = false;

      function applyPhotoReorder(from, to) {
        if (from < 0 || to < 0 || from === to || from >= s.photos.length || to >= s.photos.length) return;
        const [moved] = s.photos.splice(from, 1);
        s.photos.splice(to, 0, moved);
        if (Array.isArray(featPhotoMap[s.id])) {
          const starSet = new Set(featPhotoMap[s.id]);
          featPhotoMap[s.id] = s.photos.filter((u) => starSet.has(u)).slice(0, 4);
          saveFeatMap();
        }
        persistSupplierUpdate(s, `Moved photo #${from + 1} to #${to + 1}.`);
      }

      photoGrid.querySelectorAll('.det-photo-tile').forEach((tile) => {
        tile.addEventListener('dragstart', (e) => {
          dragFrom = Number(tile.dataset.photoIdx);
          tile.classList.add('is-dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(dragFrom));
          }
        });
        tile.addEventListener('dragover', (e) => {
          e.preventDefault();
          const idx = Number(tile.dataset.photoIdx);
          if (idx !== dragFrom) {
            photoGrid.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
            tile.classList.add('is-drop-target');
            dropTo = idx;
          }
        });
        tile.addEventListener('dragleave', () => tile.classList.remove('is-drop-target'));
        tile.addEventListener('drop', (e) => {
          e.preventDefault();
          const toIdx = Number(tile.dataset.photoIdx);
          tile.classList.remove('is-drop-target');
          applyPhotoReorder(dragFrom, toIdx);
          dragFrom = -1; dropTo = -1;
        });
        tile.addEventListener('dragend', () => {
          tile.classList.remove('is-dragging');
          photoGrid.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
          dragFrom = -1; dropTo = -1;
        });

        /* Mobile touch hold & drag */
        tile.addEventListener('touchstart', (e) => {
          if (e.target.closest('button')) return;
          const idx = Number(tile.dataset.photoIdx);
          touchHoldTimer = setTimeout(() => {
            touchDragging = true;
            dragFrom = idx;
            dropTo = idx;
            tile.classList.add('is-dragging');
            tile.dataset.justDragged = '1';
            if (navigator.vibrate) navigator.vibrate(15);
          }, 180);
        }, { passive: true });

        tile.addEventListener('touchmove', (e) => {
          if (!touchDragging) {
            clearTimeout(touchHoldTimer);
            return;
          }
          if (e.cancelable) e.preventDefault();
          const t = e.touches[0];
          const el = document.elementFromPoint(t.clientX, t.clientY)?.closest('.det-photo-tile');
          photoGrid.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
          if (el && photoGrid.contains(el)) {
            const idx = Number(el.dataset.photoIdx);
            if (idx !== dragFrom) {
              el.classList.add('is-drop-target');
              dropTo = idx;
            }
          }
        }, { passive: false });

        const endTouch = () => {
          clearTimeout(touchHoldTimer);
          if (!touchDragging) return;
          touchDragging = false;
          tile.classList.remove('is-dragging');
          photoGrid.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
          const from = dragFrom, to = dropTo;
          dragFrom = -1; dropTo = -1;
          setTimeout(() => { delete tile.dataset.justDragged; }, 80);
          applyPhotoReorder(from, to);
        };
        tile.addEventListener('touchend', endTouch);
        tile.addEventListener('touchcancel', endTouch);
      });
    }
    body.querySelectorAll('[data-feat-photo]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStarPhoto(s, Number(btn.dataset.featPhoto));
      });
    });
    body.querySelectorAll('[data-del-photo]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.delPhoto);
        s.photos.splice(idx, 1);
        persistSupplierUpdate(s, 'Photo removed.');
      });
    });
    body.querySelectorAll('[data-play-vid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.playVid);
        openLightbox(s.videos.map((u, i) => ({ type: 'video', url: u, supId: s.id, caption: `${displayName(s)} · Video ${i + 1}` })), idx);
      });
    });
    body.querySelectorAll('[data-del-vid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delVid);
        s.videos.splice(idx, 1);
        persistSupplierUpdate(s, 'Video removed.');
      });
    });
  }

  async function persistSupplierUpdate(s, msg) {
    saveSuppliers();
    renderAll();
    if (msg) toast(msg);
    await cloudPost({ action: 'upsert', supplier: s });
  }

  $('#detPhotoInput')?.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    const s = suppliers.find((x) => x.id === selectedId);
    if (!s || !files.length) return;
    toast(`Uploading ${files.length} photo(s)…`);
    for (const f of files) {
      const url = await uploadMediaFile(f);
      if (url) s.photos.push(url);
    }
    await persistSupplierUpdate(s, `Added ${files.length} photo(s).`);
  });

  $('#detVideoInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const s = suppliers.find((x) => x.id === selectedId);
    if (!s || !file) return;
    toast('Uploading video…');
    const url = await uploadMediaFile(file);
    if (url) {
      s.videos.push(url);
      await persistSupplierUpdate(s, 'Video added.');
    }
  });

  /* ==== MAP POPUP DELEGATION & CLICK-TO-PIN ==== */
  function bindPopupPhotoDrag(popup) {
    if (guestMode || !popup) return;
    const root = popup.getElement();
    if (!root) return;
    const strip = root.querySelector('.sm-pop-photos[data-pop-sup]');
    if (!strip) return;
    const supId = strip.dataset.popSup;
    const s = suppliers.find((x) => x.id === supId);
    if (!s) return;
    const tiles = [...strip.querySelectorAll('.sm-pop-ph')];
    if (tiles.length < 2) return;

    let dragFrom = -1;
    let dropTo = -1;
    let touchHoldTimer = null;
    let touchDragging = false;

    function applyPopupReorder(from, to) {
      const curList = getStarredPhotos(s);
      if (from < 0 || to < 0 || from === to || from >= curList.length || to >= curList.length) return;
      const next = [...curList];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      featPhotoMap[s.id] = next;
      saveFeatMap();
      const rest = s.photos.filter((u) => !next.includes(u));
      s.photos = [...next, ...rest];
      saveSuppliers();
      renderList(getFilteredSuppliers());
      if (selectedId === s.id && $('#paneViewDetail') && !$('#paneViewDetail').hidden) {
        renderDetailView(s.id);
      }
      popup.setContent(popupHtml(s));
      bindPopupPhotoDrag(popup);
      toast(`Moved map photo #${from + 1} to #${to + 1}.`);
      cloudPost({ action: 'upsert', supplier: s });
    }

    tiles.forEach((tile) => {
      tile.addEventListener('dragstart', (e) => {
        dragFrom = Number(tile.dataset.popPidx);
        tile.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(dragFrom));
        }
      });
      tile.addEventListener('dragover', (e) => {
        e.preventDefault();
        const idx = Number(tile.dataset.popPidx);
        if (idx !== dragFrom) {
          strip.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
          tile.classList.add('is-drop-target');
          dropTo = idx;
        }
      });
      tile.addEventListener('dragleave', () => tile.classList.remove('is-drop-target'));
      tile.addEventListener('drop', (e) => {
        e.preventDefault();
        const toIdx = Number(tile.dataset.popPidx);
        tile.classList.remove('is-drop-target');
        applyPopupReorder(dragFrom, toIdx);
        dragFrom = -1; dropTo = -1;
      });
      tile.addEventListener('dragend', () => {
        tile.classList.remove('is-dragging');
        strip.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
        dragFrom = -1; dropTo = -1;
      });

      /* Mobile touch hold & drag inside popup */
      tile.addEventListener('touchstart', (e) => {
        const idx = Number(tile.dataset.popPidx);
        touchHoldTimer = setTimeout(() => {
          touchDragging = true;
          dragFrom = idx;
          dropTo = idx;
          tile.classList.add('is-dragging');
          tile.dataset.justDragged = '1';
          if (map.dragging) map.dragging.disable();
          if (navigator.vibrate) navigator.vibrate(15);
        }, 180);
      }, { passive: true });

      tile.addEventListener('touchmove', (e) => {
        if (!touchDragging) {
          clearTimeout(touchHoldTimer);
          return;
        }
        if (e.cancelable) e.preventDefault();
        const t = e.touches[0];
        const el = document.elementFromPoint(t.clientX, t.clientY)?.closest('.sm-pop-ph');
        strip.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
        if (el && strip.contains(el)) {
          const idx = Number(el.dataset.popPidx);
          if (idx !== dragFrom) {
            el.classList.add('is-drop-target');
            dropTo = idx;
          }
        }
      }, { passive: false });

      const endTouch = () => {
        clearTimeout(touchHoldTimer);
        if (!touchDragging) return;
        touchDragging = false;
        if (map.dragging) map.dragging.enable();
        tile.classList.remove('is-dragging');
        strip.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
        const from = dragFrom, to = dropTo;
        dragFrom = -1; dropTo = -1;
        setTimeout(() => { delete tile.dataset.justDragged; }, 80);
        applyPopupReorder(from, to);
      };
      tile.addEventListener('touchend', endTouch);
      tile.addEventListener('touchcancel', endTouch);
    });
  }

  map.on('popupopen', (e) => bindPopupPhotoDrag(e.popup));

  document.addEventListener('click', (e) => {
    const pk = e.target.closest('[data-pop-pick]');
    if (pk) {
      openSupplierDetail(pk.dataset.popPick);
      if (window.innerWidth <= 1024) $('#studioShell')?.classList.remove('is-pane-collapsed');
      setTimeout(() => {
        const g = $('#detPhotoGrid');
        if (g) g.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      return;
    }
    const pph = e.target.closest('[data-pop-photo]');
    if (pph) {
      if (pph.dataset.justDragged === '1') return;
      const s = suppliers.find((x) => x.id === pph.dataset.popPhoto);
      if (s) {
        const list = getStarredPhotos(s);
        openLightbox(list.map((u) => ({ type: 'image', url: u, supId: s.id, caption: displayName(s) })), Number(pph.dataset.popPidx) || 0);
      }
      return;
    }
    const det = e.target.closest('[data-pop-detail]');
    if (det) { openSupplierDetail(det.dataset.popDetail); return; }
    const tr = e.target.closest('[data-pop-trip]');
    if (tr) { toggleTripStop(tr.dataset.popTrip); map.closePopup(); return; }
    const ed = e.target.closest('[data-pop-edit]');
    if (ed) { openEditSupplier(ed.dataset.popEdit); map.closePopup(); return; }
    const dl = e.target.closest('[data-pop-del]');
    if (dl) { deleteSupplier(dl.dataset.popDel); map.closePopup(); return; }
  });

  function placePreviewPin(lat, lng, label) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (tempDropPin) map.removeLayer(tempDropPin);
    const pinIcon = L.divIcon({
      className: 'sm-preview-pin',
      html: `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44" style="filter:drop-shadow(0 4px 10px rgba(0,0,0,0.55))">
        <path d="M17 2C8.7 2 2 8.7 2 17c0 10.6 15 25 15 25s15-14.4 15-25C32 8.7 25.3 2 17 2z" fill="#bfa066" stroke="#11100e" stroke-width="2.5"/>
        <circle cx="17" cy="17" r="6" fill="#11100e" stroke="#ffffff" stroke-width="2"/>
      </svg>`,
      iconSize: [34, 44],
      iconAnchor: [17, 42],
      popupAnchor: [0, -38]
    });
    tempDropPin = L.marker([lat, lng], { icon: pinIcon, draggable: true, zIndexOffset: 1000 }).addTo(map);
    tempDropPin.bindTooltip(label || 'Preview pin (drag to adjust)', { direction: 'top', offset: [0, -36] });
    tempDropPin.on('dragend', () => {
      const p = tempDropPin.getLatLng();
      $('#supLat').value = p.lat.toFixed(6);
      $('#supLng').value = p.lng.toFixed(6);
      toast('Pin position adjusted.');
    });
  }

  map.on('click', (e) => {
    if (guestMode) return;
    const { lat, lng } = e.latlng;
    placePreviewPin(lat, lng, 'Selected location (drag to adjust)');
    $('#supLat').value = lat.toFixed(6);
    $('#supLng').value = lng.toFixed(6);

    if (pickLocationMode) {
      endPickLocation();
      setPaneView('manual');
      toast('New location picked from map.');
      return;
    }
    if (activePaneView !== 'manual') {
      resetManualForm();
      placePreviewPin(lat, lng, 'New supplier pin (drag to adjust)');
      $('#supLat').value = lat.toFixed(6);
      $('#supLng').value = lng.toFixed(6);
      $('#addModalTitle').textContent = 'Add Stone Supplier';
      setPaneView('manual');
    }
    toast('Coordinates captured from map.');
  });

  /* ==== ADD / EDIT SUPPLIER ==== */
  function normSeqNum(seq) {
    const clean = String(seq || '').trim();
    return /^\d+$/.test(clean) ? String(parseInt(clean, 10)).padStart(4, '0') : clean.toUpperCase();
  }

  function findDuplicateSupplierCode(catCode, seqCode, excludeId) {
    const c1 = String(catCode || '').trim().toUpperCase();
    const c2 = normSeqNum(seqCode);
    if (!c1 || !c2) return null;
    return suppliers.find((s) => {
      if (!s || (excludeId && s.id === excludeId)) return false;
      const parts = String(s.code || '').split('-');
      const sPrefix = (parts.length > 1 ? parts[0] : (CATEGORIES[s.category] || CATEGORIES.marble).code).trim().toUpperCase();
      const sSeq = normSeqNum(parts.length > 1 ? parts[1] : parts[0]);
      return sPrefix === c1 && sSeq === c2;
    }) || null;
  }

  function nextSeqForCategory(catKey, excludeId) {
    const codePrefix = (CATEGORIES[catKey] || CATEGORIES.marble).code;
    const used = new Set();
    let maxNum = 0;
    suppliers.forEach((s) => {
      if (!s || (excludeId && s.id === excludeId)) return;
      const parts = String(s.code || '').split('-');
      const sPrefix = (parts.length > 1 ? parts[0] : '').trim().toUpperCase();
      if (s.category !== catKey && sPrefix !== codePrefix) return;
      const m = String(parts.length > 1 ? parts[1] : s.code || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > 0) {
          used.add(n);
          maxNum = Math.max(maxNum, n);
        }
      }
    });
    let next = maxNum + 1;
    while (used.has(next)) next++;
    return { catCode: codePrefix, seqCode: String(next).padStart(4, '0') };
  }

  function checkSupCodeDuplicate() {
    const warn = $('#supCodeWarn');
    const seqIn = $('#supSeqCode');
    if (!warn || !seqIn) return null;
    const cat = $('#supCategory')?.value || 'marble';
    const c1 = (CATEGORIES[cat] || CATEGORIES.marble).code;
    const c2 = (seqIn.value || '').trim();
    const editId = $('#editId')?.value || '';
    const dup = c2 ? findDuplicateSupplierCode(c1, c2, editId) : null;
    if (dup) {
      const next = nextSeqForCategory(cat, editId);
      warn.textContent = `⚠ ${c1}-${normSeqNum(c2)} is already used by "${dup.name}". Next available: ${next.seqCode}`;
      warn.hidden = false;
      seqIn.style.borderColor = 'var(--danger)';
    } else {
      warn.textContent = '';
      warn.hidden = true;
      seqIn.style.borderColor = '';
    }
    return dup;
  }

  function syncNextCodeInputs() {
    const cat = $('#supCategory').value;
    const editId = $('#editId').value;
    const { catCode, seqCode } = nextSeqForCategory(cat, editId);
    $('#supCatCode').value = catCode;
    if (!editId) {
      $('#supSeqCode').value = seqCode;
    } else if (findDuplicateSupplierCode(catCode, $('#supSeqCode').value, editId)) {
      $('#supSeqCode').value = seqCode;
    }
    checkSupCodeDuplicate();
  }

  function renderFormPhotoPreview() {
    const box = $('#formPhotoPreview');
    if (!box) return;
    if (!pendingFormPhotos.length) { box.hidden = true; box.innerHTML = ''; return; }
    if (Array.isArray(pendingFormStars)) {
      pendingFormStars = pendingFormStars.filter((u) => pendingFormPhotos.includes(u)).slice(0, 4);
    }
    box.hidden = false;
    box.innerHTML = pendingFormPhotos.map((u, idx) => {
      const starred = Array.isArray(pendingFormStars) ? pendingFormStars.includes(u) : idx < 4;
      return `
      <div class="det-photo-tile${starred ? ' is-feat' : ''}" draggable="true" data-form-pidx="${idx}">
        <img src="${esc(u)}" alt="">
        <span class="det-photo-idx">${idx + 1}</span>
        <div class="det-photo-ops">
          <button type="button" class="det-photo-op${starred ? ' is-on' : ''}" data-star-form-ph="${idx}" title="${starred ? 'Unstar (hide from map popup)' : 'Star (show on map popup, max 4)'}">★</button>
          <button type="button" class="det-photo-op is-del" data-rm-form-ph="${idx}" title="Remove photo">×</button>
        </div>
      </div>`;
    }).join('');

    box.querySelectorAll('[data-star-form-ph]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(b.dataset.starFormPh);
        const url = pendingFormPhotos[idx];
        if (!url) return;
        let list = Array.isArray(pendingFormStars)
          ? pendingFormStars.filter((u) => pendingFormPhotos.includes(u))
          : pendingFormPhotos.slice(0, Math.min(4, pendingFormPhotos.length));
        const pos = list.indexOf(url);
        if (pos !== -1) {
          list.splice(pos, 1);
          pendingFormStars = list;
        } else {
          if (list.length >= 4) { toast('Max 4 favorite photos (unstar one first).'); return; }
          list.push(url);
          pendingFormStars = list;
          const rest = pendingFormPhotos.filter((u) => !list.includes(u));
          pendingFormPhotos = [...list, ...rest];
        }
        renderFormPhotoPreview();
      });
    });

    box.querySelectorAll('[data-rm-form-ph]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const [removed] = pendingFormPhotos.splice(Number(b.dataset.rmFormPh), 1);
        if (Array.isArray(pendingFormStars)) {
          pendingFormStars = pendingFormStars.filter((u) => u !== removed);
        }
        renderFormPhotoPreview();
      });
    });

    /* Drag-and-drop photo reordering in Add/Edit form (Desktop + Mobile Touch) */
    if (pendingFormPhotos.length > 1) {
      let dragFrom = -1;
      let dropTo = -1;
      let touchHoldTimer = null;
      let touchDragging = false;

      function applyFormReorder(from, to) {
        if (from < 0 || to < 0 || from === to || from >= pendingFormPhotos.length || to >= pendingFormPhotos.length) return;
        const [moved] = pendingFormPhotos.splice(from, 1);
        pendingFormPhotos.splice(to, 0, moved);
        if (Array.isArray(pendingFormStars)) {
          const starSet = new Set(pendingFormStars);
          pendingFormStars = pendingFormPhotos.filter((u) => starSet.has(u)).slice(0, 4);
        }
        renderFormPhotoPreview();
      }

      box.querySelectorAll('.det-photo-tile').forEach((tile) => {
        tile.addEventListener('dragstart', (e) => {
          dragFrom = Number(tile.dataset.formPidx);
          tile.classList.add('is-dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', String(dragFrom));
          }
        });
        tile.addEventListener('dragover', (e) => {
          e.preventDefault();
          const idx = Number(tile.dataset.formPidx);
          if (idx !== dragFrom) {
            box.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
            tile.classList.add('is-drop-target');
            dropTo = idx;
          }
        });
        tile.addEventListener('dragleave', () => tile.classList.remove('is-drop-target'));
        tile.addEventListener('drop', (e) => {
          e.preventDefault();
          const toIdx = Number(tile.dataset.formPidx);
          tile.classList.remove('is-drop-target');
          applyFormReorder(dragFrom, toIdx);
          dragFrom = -1; dropTo = -1;
        });
        tile.addEventListener('dragend', () => {
          tile.classList.remove('is-dragging');
          box.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
          dragFrom = -1; dropTo = -1;
        });

        tile.addEventListener('touchstart', (e) => {
          if (e.target.closest('button')) return;
          const idx = Number(tile.dataset.formPidx);
          touchHoldTimer = setTimeout(() => {
            touchDragging = true;
            dragFrom = idx;
            dropTo = idx;
            tile.classList.add('is-dragging');
            if (navigator.vibrate) navigator.vibrate(15);
          }, 180);
        }, { passive: true });

        tile.addEventListener('touchmove', (e) => {
          if (!touchDragging) { clearTimeout(touchHoldTimer); return; }
          if (e.cancelable) e.preventDefault();
          const t = e.touches[0];
          const el = document.elementFromPoint(t.clientX, t.clientY)?.closest('.det-photo-tile');
          box.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
          if (el && box.contains(el)) {
            const idx = Number(el.dataset.formPidx);
            if (idx !== dragFrom) { el.classList.add('is-drop-target'); dropTo = idx; }
          }
        }, { passive: false });

        const endTouch = () => {
          clearTimeout(touchHoldTimer);
          if (!touchDragging) return;
          touchDragging = false;
          tile.classList.remove('is-dragging');
          box.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
          const from = dragFrom, to = dropTo;
          dragFrom = -1; dropTo = -1;
          applyFormReorder(from, to);
        };
        tile.addEventListener('touchend', endTouch);
        tile.addEventListener('touchcancel', endTouch);
      });
    }
  }

  function resetManualForm() {
    $('#manualForm').reset();
    $('#editId').value = '';
    $('#saveSupBtn').textContent = 'Save Supplier';
    $('#cancelEditBtn').hidden = true;
    pendingFormPhotos = [];
    pendingFormStars = null;
    renderFormPhotoPreview();
    if (tempDropPin) { map.removeLayer(tempDropPin); tempDropPin = null; }
    syncNextCodeInputs();
  }

  function openEditSupplier(id) {
    const s = suppliers.find((x) => x.id === id);
    if (!s) return;
    $('#editId').value = s.id;
    $('#supName').value = s.name;
    $('#supCategory').value = s.category;
    const parts = (s.code || '').split('-');
    $('#supCatCode').value = (CATEGORIES[s.category] || CATEGORIES.marble).code;
    $('#supSeqCode').value = parts[1] || (parts[0] && /^\d+$/.test(parts[0]) ? parts[0] : '0001');
    $('#supContact').value = s.contact || '';
    $('#supProducts').value = s.products || '';
    $('#supNotes').value = s.notes || '';
    $('#supAddress').value = s.address || '';
    $('#supLat').value = s.lat;
    $('#supLng').value = s.lng;
    pendingFormPhotos = [...(s.photos || [])];
    pendingFormStars = getStarredPhotos(s);
    renderFormPhotoPreview();
    $('#addModalTitle').textContent = 'Edit Stone Supplier';
    $('#saveSupBtn').textContent = 'Save Changes';
    $('#cancelEditBtn').hidden = false;
    checkSupCodeDuplicate();
    setPaneView('manual');
  }

  function startPickLocation() {
    pickLocationMode = true;
    $('#pickBanner').hidden = false;
    if (window.innerWidth <= 1024) $('#studioShell').classList.add('is-pane-collapsed');
    toast('Click anywhere on the map to set the pin.');
  }
  function endPickLocation() {
    pickLocationMode = false;
    $('#pickBanner').hidden = true;
  }

  $('#pickLocationBtn')?.addEventListener('click', startPickLocation);
  $('#cancelPickBtn')?.addEventListener('click', () => { endPickLocation(); setPaneView('manual'); });
  $('#formAddPhotosBtn')?.addEventListener('click', () => $('#formPhotoInput').click());
  $('#formPhotoInput')?.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    toast(`Processing ${files.length} photo(s)…`);
    for (const f of files) {
      const url = await uploadMediaFile(f);
      if (url) pendingFormPhotos.push(url);
    }
    renderFormPhotoPreview();
  });

  $('#supCategory')?.addEventListener('change', syncNextCodeInputs);
  $('#supSeqCode')?.addEventListener('input', checkSupCodeDuplicate);
  $('#supSeqCode')?.addEventListener('blur', () => {
    const v = ($('#supSeqCode')?.value || '').trim();
    if (v && /^\d+$/.test(v)) $('#supSeqCode').value = normSeqNum(v);
    checkSupCodeDuplicate();
  });
  $('#cancelEditBtn')?.addEventListener('click', () => { resetManualForm(); setPaneView('list'); });

  $('#manualForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = $('#editId').value;
    const existing = editId ? suppliers.find((x) => x.id === editId) : null;
    const cat = $('#supCategory').value;
    const c1 = (CATEGORIES[cat] || CATEGORIES.marble).code;
    const rawSeq = ($('#supSeqCode').value || '').trim();
    const c2 = rawSeq ? normSeqNum(rawSeq) : nextSeqForCategory(cat, editId).seqCode;
    $('#supSeqCode').value = c2;
    const dup = findDuplicateSupplierCode(c1, c2, editId);
    if (dup) {
      checkSupCodeDuplicate();
      const next = nextSeqForCategory(cat, editId);
      $('#supSeqCode')?.focus();
      toast(`Code ${c1}-${c2} is already used by "${dup.name}". Try ${next.seqCode}.`);
      return;
    }
    const lat = parseFloat($('#supLat').value);
    const lng = parseFloat($('#supLng').value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast('Enter valid coordinates or click the map.');
      return;
    }

    const item = normSupplier({
      id: editId || ('sm-' + Date.now()),
      name: $('#supName').value.trim(),
      category: cat,
      code: `${c1}-${c2}`,
      contact: $('#supContact').value.trim(),
      products: $('#supProducts').value.trim(),
      notes: $('#supNotes').value.trim(),
      address: $('#supAddress').value.trim(),
      lat, lng,
      photos: [...pendingFormPhotos],
      videos: existing ? [...(existing.videos || [])] : [],
      hidden: existing ? Boolean(existing.hidden) : false
    });

    if (editId) {
      const idx = suppliers.findIndex((x) => x.id === editId);
      if (idx !== -1) suppliers[idx] = item;
    } else {
      suppliers.unshift(item);
    }

    if (Array.isArray(pendingFormStars)) {
      featPhotoMap[item.id] = pendingFormStars.filter((u) => item.photos.includes(u)).slice(0, 4);
      saveFeatMap();
    } else if (Array.isArray(featPhotoMap[item.id])) {
      featPhotoMap[item.id] = featPhotoMap[item.id].filter((u) => item.photos.includes(u)).slice(0, 4);
      saveFeatMap();
    }

    saveSuppliers();
    selectedId = item.id;
    resetManualForm();
    renderAll();
    openSupplierDetail(item.id);
    const synced = await cloudPost({ action: 'upsert', supplier: item });
    toast(synced && synced.ok ? (editId ? 'Updated & synced to cloud.' : 'Saved & synced to cloud.') : 'Saved locally.');
  });

  async function toggleHideSupplier(id) {
    const s = suppliers.find((x) => x.id === id);
    if (!s) return;
    s.hidden = !s.hidden;
    await persistSupplierUpdate(s, s.hidden ? 'Supplier hidden from Guest Mode.' : 'Supplier visible again.');
  }

  async function deleteSupplier(id) {
    const s = suppliers.find((x) => x.id === id);
    if (!s) return;
    if (!confirm(`Delete "${s.name}" from Stone Suppliers?`)) return;
    suppliers = suppliers.filter((x) => x.id !== id);
    trip.stops = trip.stops.filter((st) => st.id !== id);
    saveTrip();
    saveSuppliers();
    if (selectedId === id) selectedId = null;
    renderAll();
    setPaneView('list');
    await cloudPost({ action: 'delete', id });
    toast('Supplier deleted.');
  }

  /* ==== GEOCODING (GAODE POI-FIRST FOR BUILDING ACCURACY + CLEANED ADDRESS + GEOCODER + OSM) ==== */
  function extractChinaCity(text) {
    const m = String(text || '').match(/([\u4e00-\u9fa5]{2,6}市)/);
    return m ? m[1] : '全国';
  }

  function cleanChinaAddressForPoi(addr) {
    let s = String(addr || '').trim();
    /* Strip floor/unit/building suffixes like 1栋七层, B座3楼, 201室 that break exact POI matching */
    s = s.replace(/[A-Za-z0-9一二三四五六七八九十]+(?:栋|座|幢|号楼|楼|层|室|单元|车间).*$/u, '').trim();
    /* Strip leading province/city/district to get crisp street+number query */
    const short = s.replace(/^[\u4e00-\u9fa5]{2,6}省/, '').replace(/^[\u4e00-\u9fa5]{2,6}市/, '');
    return { stripped: s, short: short || s };
  }

  function amapPlaceSearch(AMap, keyword, city) {
    return new Promise((resolve) => {
      if (!keyword) { resolve(null); return; }
      try {
        new AMap.PlaceSearch({ city: city || '全国', citylimit: Boolean(city && city !== '全国'), pageSize: 5 }).search(keyword, (status, result) => {
          const pois = result?.poiList?.pois || [];
          const poi = pois[0];
          if (status === 'complete' && poi?.location) {
            const fullAddr = [poi.pname, poi.cityname, poi.adname, poi.address || ''].filter(Boolean).join('');
            resolve({ lat: poi.location.lat, lng: poi.location.lng, display: fullAddr || poi.name, poiName: poi.name, source: 'Gaode POI' });
          } else resolve(null);
        });
      } catch { resolve(null); }
    });
  }

  function amapGeocoder(AMap, query, city) {
    return new Promise((resolve) => {
      if (!query) { resolve(null); return; }
      try {
        new AMap.Geocoder({ city: city || '全国' }).getLocation(query, (status, result) => {
          if (status === 'complete' && result?.geocodes?.length) {
            const g = result.geocodes[0];
            const loc = g.location;
            resolve({ lat: loc.lat, lng: loc.lng, display: g.formattedAddress || query, poiName: '', level: g.level || '', source: `Gaode ${g.level || 'Road'}` });
          } else resolve(null);
        });
      } catch { resolve(null); }
    });
  }

  async function geocodeAddress(query, opts = {}) {
    const addr = (opts.address || query || '').trim();
    const name = (opts.name || '').trim();
    const city = extractChinaCity(addr || name);
    if (!addr && !name) return null;

    const AMap = await loadAMapSDK();
    if (AMap) {
      /* 1. Exact company/factory POI by Supplier Name (+ city from address) */
      if (name) {
        const byName = await amapPlaceSearch(AMap, name, city);
        if (byName) return byName;
        if (city !== '全国') {
          const byNameAny = await amapPlaceSearch(AMap, name, '全国');
          if (byNameAny) return byNameAny;
        }
      }
      /* 2. Cleaned address POI (strips floor/building suffixes like 1栋七层 so street number matches exact factory!) */
      if (addr) {
        const { stripped, short } = cleanChinaAddressForPoi(addr);
        const byShort = await amapPlaceSearch(AMap, short, city);
        if (byShort) return byShort;
        if (stripped !== short) {
          const byStripped = await amapPlaceSearch(AMap, stripped, city);
          if (byStripped) return byStripped;
        }
        const byRaw = await amapPlaceSearch(AMap, addr, city);
        if (byRaw) return byRaw;
      }
      /* 3. Fallback to AMap.Geocoder (with stripped floor suffix first, then raw) */
      const { stripped } = cleanChinaAddressForPoi(addr || name);
      const byGeo = await amapGeocoder(AMap, stripped || addr || name, city);
      if (byGeo) return byGeo;
    }

    try {
      const q = addr || name;
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const arr = await res.json();
      if (arr && arr[0]) {
        const gcj = wgs2gcj(parseFloat(arr[0].lat), parseFloat(arr[0].lon));
        return { lat: gcj.lat, lng: gcj.lng, display: arr[0].display_name, poiName: '', source: 'OSM' };
      }
    } catch { /* ignore */ }
    return null;
  }

  $('#geocodeBtn')?.addEventListener('click', async () => {
    const name = $('#supName').value.trim();
    const addr = $('#supAddress').value.trim();
    if (!addr && !name) { toast('Enter a supplier name or address first.'); return; }
    const btn = $('#geocodeBtn');
    btn.textContent = '…'; btn.disabled = true;
    const res = await geocodeAddress(addr || name, { name, address: addr });
    btn.textContent = 'Geocode'; btn.disabled = false;
    if (!res) { toast('Location not found. Click the map to drop a pin.'); return; }
    $('#supLat').value = res.lat.toFixed(6);
    $('#supLng').value = res.lng.toFixed(6);
    if (!addr && res.display) $('#supAddress').value = res.display;
    const label = res.poiName || name || res.display || 'Located pin (drag to adjust)';
    placePreviewPin(res.lat, res.lng, label);
    map.setView([res.lat, res.lng], 16, { animate: true });
    toast(`Located${res.poiName ? ': ' + res.poiName : ''} (${res.source}). Drag pin if needed.`);
  });

  ['supLat', 'supLng'].forEach((id) => {
    $('#' + id)?.addEventListener('change', () => {
      const lat = parseFloat($('#supLat').value);
      const lng = parseFloat($('#supLng').value);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        placePreviewPin(lat, lng, $('#supName').value.trim() || 'Preview pin (drag to adjust)');
        map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: true });
      }
    });
  });

  /* ==== QUICK IMPORT (WITH SERVER RESOLVE.PHP + EXCEL WIZARD) ==== */
  function extractCoordsFromText(text) {
    let decoded = text;
    try { decoded = decodeURIComponent(decodeURIComponent(text)); } catch { try { decoded = decodeURIComponent(text); } catch { /* ignore */ } }
    const latLonPair = decoded.match(/(?:^|[?&])lat=(-?\d+\.\d+).*?(?:lon|lng)=(-?\d+\.\d+)/i)
      || decoded.match(/(?:^|[?&])(?:lon|lng)=(-?\d+\.\d+).*?lat=(-?\d+\.\d+)/i);
    if (latLonPair) {
      let a = parseFloat(latLonPair[1]), b = parseFloat(latLonPair[2]);
      if (a > 60 && b < 60) return { lat: b, lng: a };
      if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { lat: a, lng: b };
    }
    const urlMatch = decoded.match(/[?&](?:p|position|location|center|coord|point|q)=([0-9.\-]+)[,%2C]+([0-9.\-]+)/i)
      || decoded.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (urlMatch) {
      let a = parseFloat(urlMatch[1]), b = parseFloat(urlMatch[2]);
      if (a > 60 && b < 60) return { lat: b, lng: a };
      return { lat: a, lng: b };
    }
    const plain = decoded.match(/(-?\d{1,3}\.\d{3,})\s*[,，\s]\s*(-?\d{1,3}\.\d{3,})/);
    if (plain) {
      let a = parseFloat(plain[1]), b = parseFloat(plain[2]);
      if (a > 60 && b < 60) return { lat: b, lng: a };
      if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { lat: a, lng: b };
    }
    return null;
  }

  function guessCategory(text) {
    const t = (text || '').toLowerCase();
    if (/granite|花岗/.test(t)) return 'granite';
    if (/travertine|limestone|洞石|石灰/.test(t)) return 'travertine';
    if (/quartzite|onyx|奢石|玉石|石英/.test(t)) return 'quartzite';
    if (/cnc|fabricat|waterjet|加工|雕刻/.test(t)) return 'fabrication';
    if (/mosaic|inlay|拼花|马赛克/.test(t)) return 'mosaic';
    if (/quarry|block|矿|荒料/.test(t)) return 'quarry';
    if (/discount|clearance|promo|sale|特价|清仓|处理|折扣/.test(t)) return 'discounted';
    return 'marble';
  }

  async function resolveShortUrl(shortUrl) {
    /* 1. Try our own cPanel resolve.php first */
    try {
      const r = await fetch(`${RESOLVE_API_URL}?url=${encodeURIComponent(shortUrl)}`);
      if (r.ok) {
        const d = await r.json();
        if (d && d.ok && (d.lat || d.finalUrl !== shortUrl)) {
          return { finalUrl: d.finalUrl || shortUrl, lat: d.lat, lng: d.lng, name: d.name || '' };
        }
      }
    } catch { /* fallback */ }

    /* 2. Public fallback */
    try {
      const r2 = await fetch(`https://unshorten.me/json/${encodeURIComponent(shortUrl)}`);
      if (r2.ok) {
        const d2 = await r2.json();
        if (d2 && d2.resolved_url) return { finalUrl: d2.resolved_url, lat: null, lng: null, name: '' };
      }
    } catch { /* ignore */ }
    return { finalUrl: shortUrl, lat: null, lng: null, name: '' };
  }

  async function parseQuickLines() {
    const raw = ($('#quickInput').value || '').trim();
    if (!raw) { toast('Paste at least one link or address.'); return; }
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const btn = $('#parsePreviewBtn');
    btn.textContent = 'Parsing…'; btn.disabled = true;

    pendingQuickItems = [];
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      let resolvedName = '';
      let coords = extractCoordsFromText(line);

      const shortMatch = line.match(/https?:\/\/(?:surl\.amap\.com|j\.map\.baidu\.com|maps\.app\.goo\.gl|goo\.gl\/maps|map\.qq\.com)\S*/i);
      if (shortMatch && !coords) {
        const res = await resolveShortUrl(shortMatch[0]);
        if (res.lat && res.lng) coords = { lat: Number(res.lat), lng: Number(res.lng) };
        else if (res.finalUrl) coords = extractCoordsFromText(res.finalUrl);
        if (res.name) resolvedName = res.name;
      }

      const cleanText = line.replace(/https?:\/\/\S+/g, '').trim();
      let name = resolvedName || cleanText.split(/[,，|·]/)[0].trim() || `Stone Supplier ${i + 1}`;
      let address = cleanText;

      if (!coords && cleanText) {
        const g = await geocodeAddress(cleanText);
        if (g) { coords = { lat: g.lat, lng: g.lng }; address = g.display || cleanText; }
      }

      const cat = guessCategory(line + ' ' + name);
      pendingQuickItems.push({
        name, category: cat, address: address || name,
        lat: coords ? coords.lat : null, lng: coords ? coords.lng : null,
        status: coords ? 'ready' : 'needs-pin'
      });
    }

    btn.textContent = 'Parse & Preview'; btn.disabled = false;
    renderQuickPreview();
  }

  function renderQuickPreview() {
    const wrap = $('#quickPreviewWrap');
    const list = $('#quickPreviewList');
    if (!pendingQuickItems.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    list.innerHTML = pendingQuickItems.map((item, idx) => `
      <div class="atlas-preview-row">
        <div class="atlas-preview-main">
          <span class="atlas-preview-name">${esc(item.name)}</span>
          <span class="atlas-preview-meta">${esc((CATEGORIES[item.category] || CATEGORIES.marble).full)}${item.lat ? ` · ${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}` : ' · Click Pick to place'}</span>
        </div>
        ${item.status === 'ready'
          ? '<span class="atlas-preview-tag">Ready</span>'
          : `<button type="button" class="btn is-sm" data-quick-pick="${idx}">Pick</button>`}
      </div>`).join('');

    list.querySelectorAll('[data-quick-pick]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = pendingQuickItems[Number(b.dataset.quickPick)];
        if (!it) return;
        resetManualForm();
        $('#supName').value = it.name;
        $('#supCategory').value = it.category;
        syncNextCodeInputs();
        $('#supAddress').value = it.address;
        $('#addModalTitle').textContent = 'Pick Location on Map';
        setPaneView('manual');
        startPickLocation();
      });
    });
  }

  $('#parsePreviewBtn')?.addEventListener('click', parseQuickLines);
  $('#redetectBtn')?.addEventListener('click', parseQuickLines);
  $('#clearQuickBtn')?.addEventListener('click', () => {
    $('#quickInput').value = '';
    pendingQuickItems = [];
    $('#quickPreviewWrap').hidden = true;
  });

  $('#commitPreviewBtn')?.addEventListener('click', async () => {
    const ready = pendingQuickItems.filter((x) => x.status === 'ready');
    if (!ready.length) { toast('No ready items with coordinates.'); return; }
    const added = [];
    ready.forEach((item) => {
      const { catCode, seqCode } = nextSeqForCategory(item.category);
      const sup = normSupplier({
        id: 'sm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        name: item.name, category: item.category, code: `${catCode}-${seqCode}`,
        address: item.address, lat: item.lat, lng: item.lng
      });
      suppliers.unshift(sup);
      added.push(sup);
    });
    saveSuppliers();
    pendingQuickItems = [];
    $('#quickInput').value = '';
    $('#quickPreviewWrap').hidden = true;
    renderAll();
    fitAllMarkers();
    setPaneView('list');
    await cloudPost({ action: 'bulk_upsert', suppliers: added, mode: 'append' });
    toast(`Added ${added.length} supplier(s) to map.`);
  });

  /* ==== EXCEL / CSV / JSON IMPORT WIZARD + TEMPLATE ==== */
  $('#downloadTemplateBtn')?.addEventListener('click', () => {
    if (typeof XLSX === 'undefined') { toast('Excel library still loading.'); return; }
    const rows = [{
      Name: 'Example Yunfu Marble Co.',
      Category: 'marble',
      Code: 'SL01-0001',
      Contact: 'Mr. Chen / WeChat',
      Products: 'Calacatta Gold 20mm; Arabescato slabs',
      Notes: 'MOQ 1 bundle, 10-day lead time',
      Address: 'Yunfu Stone City, Guangdong, China',
      Lat: 22.9285,
      Lng: 112.0445
    }];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stone Suppliers');
    XLSX.writeFile(wb, 'slabmatch-suppliers-template.xlsx');
    toast('Downloaded Excel template.');
  });

  $('#importExcelBtn')?.addEventListener('click', () => $('#excelFileInput').click());
  $('#excelFileInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(await file.text());
        const arr = Array.isArray(parsed) ? parsed : (parsed.suppliers || []);
        await commitImportedRecords(arr, 'append');
      } catch { toast('Invalid JSON file.'); }
      return;
    }

    if (typeof XLSX === 'undefined') { toast('Excel parser not loaded.'); return; }
    try {
      const buf = await file.arrayBuffer();
      loadedWorkbook = XLSX.read(buf, { type: 'array' });
      const sel = $('#impSheetSel');
      sel.innerHTML = loadedWorkbook.SheetNames.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
      const firstRows = XLSX.utils.sheet_to_json(loadedWorkbook.Sheets[loadedWorkbook.SheetNames[0]]);
      $('#impSummaryNote').textContent = `Loaded "${file.name}" (${firstRows.length} rows on "${loadedWorkbook.SheetNames[0]}").`;
      $('#excelWizardBox').hidden = false;
    } catch { toast('Could not read Excel/CSV file.'); }
  });

  $('#impSheetSel')?.addEventListener('change', () => {
    if (!loadedWorkbook) return;
    const name = $('#impSheetSel').value;
    const rows = XLSX.utils.sheet_to_json(loadedWorkbook.Sheets[name]);
    $('#impSummaryNote').textContent = `Selected sheet "${name}" (${rows.length} rows).`;
  });

  $('#impCommitExcelBtn')?.addEventListener('click', async () => {
    if (!loadedWorkbook) return;
    const sheetName = $('#impSheetSel').value;
    const mode = $('#impModeSel').value;
    const rows = XLSX.utils.sheet_to_json(loadedWorkbook.Sheets[sheetName]);
    await commitImportedRecords(rows, mode);
    $('#excelWizardBox').hidden = true;
    loadedWorkbook = null;
  });

  async function commitImportedRecords(rows, mode) {
    const imported = [];
    for (const r of rows) {
      const name = String(r.Name || r.name || r.Supplier || r.Factory || '').trim();
      if (!name) continue;
      let lat = parseFloat(r.Lat ?? r.lat ?? r.Latitude ?? r.latitude);
      let lng = parseFloat(r.Lng ?? r.lng ?? r.Longitude ?? r.longitude);
      const addr = String(r.Address || r.address || '').trim();
      if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && addr) {
        const g = await geocodeAddress(addr);
        if (g) { lat = g.lat; lng = g.lng; }
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const cat = CATEGORIES[String(r.Category || r.category || '').toLowerCase()]
        ? String(r.Category || r.category).toLowerCase()
        : guessCategory(String(r.Category || r.category || '') + ' ' + name);
      const { catCode, seqCode } = nextSeqForCategory(cat);
      imported.push(normSupplier({
        id: r.id || ('sm-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)),
        name, category: cat,
        code: String(r.Code || r.code || `${catCode}-${seqCode}`),
        contact: String(r.Contact || r.contact || ''),
        products: String(r.Products || r.products || ''),
        notes: String(r.Notes || r.notes || ''),
        address: addr, lat, lng,
        photos: Array.isArray(r.photos) ? r.photos : [],
        videos: Array.isArray(r.videos) ? r.videos : [],
        hidden: Boolean(r.hidden)
      }));
    }
    if (!imported.length) { toast('No rows with valid coordinates found.'); return; }
    if (mode === 'replace') suppliers = imported;
    else suppliers = [...imported, ...suppliers];
    saveSuppliers();
    renderAll();
    fitAllMarkers();
    setPaneView('list');
    await cloudPost({ action: 'bulk_upsert', suppliers: imported, mode });
    toast(`Imported ${imported.length} supplier(s).`);
  }

  /* ==== VISUAL GALLERY & FAVORITES & LIGHTBOX ==== */
  function toggleFav(supId) {
    if (favSet.has(supId)) favSet.delete(supId);
    else favSet.add(supId);
    saveFavs();
    updateGalFavCount();
  }

  function updateGalFavCount() {
    const el = $('#galFavCount');
    if (el) el.textContent = String(favSet.size);
  }

  function openGalleryOverlay() {
    const sel = $('#galCatSel');
    sel.innerHTML = `<option value="all">All Categories</option>` +
      Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}">${v.full}</option>`).join('');
    updateGalFavCount();
    renderGalleryGrid();
    $('#galleryOverlay').hidden = false;
  }

  function syncGalGuestBtn() {
    const btn = $('#galGuestBtn');
    const closeBtn = $('#galCloseBtn');
    const lockPill = $('#galLockPill');
    const heading = $('#galHeading');
    const isGuest = galGuestView || guestMode;
    if (btn) {
      btn.classList.toggle('is-gold', isGuest);
      btn.setAttribute('aria-pressed', isGuest ? 'true' : 'false');
      btn.textContent = isGuest ? 'Unlock Staff View' : 'Guest Mode';
    }
    if (closeBtn) closeBtn.hidden = Boolean(galGuestView);
    if (lockPill) lockPill.hidden = !galGuestView;
    if (heading) heading.textContent = isGuest ? 'Private Stone Gallery' : 'Visual Gallery';
  }

  function openGalleryPhotoPicker(supId) {
    const s = suppliers.find((x) => x.id === supId);
    if (!s || !s.photos.length) return;
    ppMode = 'gallery';
    ppSupplierId = supId;
    ppSelected = new Set(getGalleryPhotos(s));
    $('#ppTitle').textContent = `Guest View Photos · ${s.code || s.name}`;
    if ($('#ppDesc')) $('#ppDesc').textContent = 'Select 1 or more photos to display in Visual Gallery & Guest View. Unselect all (0) to hide photos in Guest View.';
    renderPhotoPickerGrid(s);
    $('#photoPickDialog').hidden = false;
  }

  function renderGalleryGrid() {
    const grid = $('#galGrid');
    if (!grid) return;
    syncGalGuestBtn();
    const isGuest = galGuestView || guestMode;
    const q = ($('#galSearch').value || '').trim().toLowerCase();
    const cat = $('#galCatSel').value || 'all';

    const list = visibleSuppliers().filter((s) => {
      if (isGuest && s.hidden) return false;
      if (cat !== 'all' && s.category !== cat) return false;
      if (galFavOnly && !favSet.has(s.id)) return false;
      if (!q) return true;
      const hay = isGuest
        ? [s.code, (CATEGORIES[s.category] || {}).full, (CATEGORIES[s.category] || {}).label, s.products].join(' ').toLowerCase()
        : [displayName(s), s.code, s.products, s.address].join(' ').toLowerCase();
      return hay.includes(q);
    });

    if ($('#galSubtitle')) {
      $('#galSubtitle').textContent = `${list.length} collection${list.length === 1 ? '' : 's'}`;
    }

    if (!list.length) {
      grid.innerHTML = `<p class="f-note" style="grid-column:1/-1;padding:24px">No matching suppliers in gallery.</p>`;
      return;
    }

    grid.innerHTML = list.map((s) => {
      const c = CATEGORIES[s.category] || CATEGORIES.marble;
      const chosenPhotos = getGalleryPhotos(s);
      const thumb = chosenPhotos[0] || '';
      const isFav = favSet.has(s.id);
      const inTrip = trip.stops.some((st) => st.id === s.id);
      const titleText = isGuest ? (s.code || `${c.code}`) : displayName(s);
      const subText = isGuest ? c.full : displaySub(s);
      const extraCount = chosenPhotos.length > 4 ? chosenPhotos.length - 4 : 0;
      let mediaInner = `<div class="gal-media-empty">${s.photos.length ? (isGuest ? 'No photo selected' : `0/${s.photos.length} selected`) : 'No photo yet'}</div>`;
      if (chosenPhotos.length === 1) {
        mediaInner = `<img src="${esc(chosenPhotos[0])}" alt="" loading="lazy">`;
      } else if (chosenPhotos.length > 1) {
        const shown = chosenPhotos.slice(0, 4);
        const cls = shown.length === 2 ? 'is-2' : (shown.length === 3 ? 'is-3' : 'is-4');
        mediaInner = `<div class="gal-collage ${cls}">${shown.map((u, idx) => `
          <button type="button" class="gal-c-tile" data-gal-open="${esc(s.id)}" data-gal-idx="${idx}" title="View photo ${idx + 1}">
            <img src="${esc(u)}" alt="" loading="lazy">
            ${idx === 3 && extraCount > 0 ? `<span class="gal-thumb-more">+${extraCount}</span>` : ''}
          </button>`).join('')}</div>`;
      }
      return `
        <div class="gal-card">
          <div class="gal-media"${chosenPhotos.length <= 1 ? ` data-gal-open="${esc(s.id)}" data-gal-idx="0"` : ''}>
            ${mediaInner}
            <button type="button" class="gal-heart${isFav ? ' is-fav' : ''}" data-gal-fav="${esc(s.id)}" aria-label="Favorite">${isFav ? '♥' : '♡'}</button>
            ${chosenPhotos.length ? `<span class="gal-cnt">${chosenPhotos.length} photo${chosenPhotos.length > 1 ? 's' : ''}</span>` : ''}
          </div>
          <div class="gal-body">
            <div class="gal-cat" style="color:${c.color}">${esc(c.label)}${s.code ? ' · ' + esc(s.code) : ''}</div>
            <div class="gal-name" title="${esc(titleText)}">${esc(titleText)}</div>
            <div class="gal-sub" title="${esc(subText)}">${esc(subText)}</div>
            <div class="gal-actions">
              ${!isGuest && s.photos.length ? `<button type="button" class="btn is-sm" data-gal-pick="${esc(s.id)}" title="Choose which photos show in Gallery &amp; Guest View">Photos</button>` : ''}
              ${!isGuest ? `<button type="button" class="btn is-sm is-full" data-gal-map="${esc(s.id)}">Map</button>` : ''}
              <button type="button" class="btn is-sm${isGuest ? ' is-full' : ''}${inTrip ? ' is-gold' : ''}" data-gal-trip="${esc(s.id)}">${inTrip ? 'In Trip' : '+ Trip'}</button>
            </div>
          </div>
        </div>`;
    }).join('');

    grid.querySelectorAll('[data-gal-fav]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); toggleFav(b.dataset.galFav); renderGalleryGrid(); });
    });
    grid.querySelectorAll('[data-gal-pick]').forEach((b) => {
      b.addEventListener('click', (e) => { e.stopPropagation(); openGalleryPhotoPicker(b.dataset.galPick); });
    });
    grid.querySelectorAll('[data-gal-open]').forEach((m) => {
      m.addEventListener('click', () => {
        const s = suppliers.find((x) => x.id === m.dataset.galOpen);
        if (!s) return;
        const chosen = getGalleryPhotos(s);
        const startIdx = Number(m.dataset.galIdx) || 0;
        const cap = isGuest ? (s.code || (CATEGORIES[s.category] || CATEGORIES.marble).code) : displayName(s);
        if (chosen.length) {
          openLightbox(chosen.map((u) => ({ type: 'image', url: u, supId: s.id, caption: cap })), startIdx);
        } else if (!isGuest) {
          $('#galleryOverlay').hidden = true;
          openSupplierDetail(s.id);
        }
      });
    });
    grid.querySelectorAll('[data-gal-map]').forEach((b) => {
      b.addEventListener('click', () => { $('#galleryOverlay').hidden = true; openSupplierDetail(b.dataset.galMap); });
    });
    grid.querySelectorAll('[data-gal-trip]').forEach((b) => {
      b.addEventListener('click', () => { toggleTripStop(b.dataset.galTrip); renderGalleryGrid(); });
    });
  }

  $('#openGalleryBtn')?.addEventListener('click', openGalleryOverlay);
  $('#galGuestBtn')?.addEventListener('click', () => {
    if (!galGuestView) {
      galGuestView = true;
      try { localStorage.setItem(GAL_GUEST_LOCK_KEY, '1'); } catch { /* ignore */ }
      renderGalleryGrid();
      toast('Guest Mode locked. Password required to exit.');
    } else {
      openAuthDialog('gal_guest_unlock');
    }
  });
  $('#galCloseBtn')?.addEventListener('click', () => {
    if (galGuestView) {
      openAuthDialog('gal_guest_unlock');
      return;
    }
    $('#galleryOverlay').hidden = true;
  });
  $('#galSearch')?.addEventListener('input', renderGalleryGrid);
  $('#galCatSel')?.addEventListener('change', renderGalleryGrid);
  $('#galFavOnlyBtn')?.addEventListener('click', () => {
    galFavOnly = !galFavOnly;
    $('#galFavOnlyBtn').classList.toggle('is-gold', galFavOnly);
    renderGalleryGrid();
  });

  function openLightbox(items, idx) {
    lbItems = items;
    lbIdx = Math.max(0, Math.min(idx, items.length - 1));
    lbZoom = 1;
    renderLightbox();
    $('#lightboxOverlay').hidden = false;
  }

  function renderLightbox() {
    const it = lbItems[lbIdx];
    if (!it) return;
    $('#lbCaption').textContent = `${it.caption || ''} (${lbIdx + 1} / ${lbItems.length})`;
    const img = $('#lbImg');
    const vid = $('#lbVid');
    if (it.type === 'video') {
      img.hidden = true;
      vid.hidden = false;
      vid.src = it.url;
    } else {
      vid.pause(); vid.hidden = true;
      img.hidden = false;
      img.src = it.url;
      img.style.transform = `scale(${lbZoom})`;
    }
    const isFav = it.supId && favSet.has(it.supId);
    $('#lbFavBtn').textContent = isFav ? '♥ Saved' : '♡ Save';
    $('#lbFavBtn').style.color = isFav ? '#e86a7c' : '';
    $('#lbPrevBtn').hidden = lbItems.length <= 1;
    $('#lbNextBtn').hidden = lbItems.length <= 1;
  }

  $('#lbCloseBtn')?.addEventListener('click', () => { $('#lbVid').pause(); $('#lightboxOverlay').hidden = true; });
  $('#lbPrevBtn')?.addEventListener('click', () => { lbIdx = (lbIdx - 1 + lbItems.length) % lbItems.length; lbZoom = 1; renderLightbox(); });
  $('#lbNextBtn')?.addEventListener('click', () => { lbIdx = (lbIdx + 1) % lbItems.length; lbZoom = 1; renderLightbox(); });
  $('#lbZoomInBtn')?.addEventListener('click', () => { lbZoom = Math.min(3, lbZoom + 0.35); $('#lbImg').style.transform = `scale(${lbZoom})`; });
  $('#lbZoomOutBtn')?.addEventListener('click', () => { lbZoom = Math.max(0.6, lbZoom - 0.35); $('#lbImg').style.transform = `scale(${lbZoom})`; });
  $('#lbFavBtn')?.addEventListener('click', () => {
    const it = lbItems[lbIdx];
    if (it && it.supId) { toggleFav(it.supId); renderLightbox(); }
  });

  /* ==== TRIP ITINERARY BUILDER + PPT / PDF / EXCEL EXPORTS ==== */
  function haversineKm(aLat, aLng, bLat, bLng) {
    const R = 6371;
    const dLat = (bLat - aLat) * Math.PI / 180;
    const dLng = (bLng - aLng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * Math.PI / 180) * Math.cos(bLat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatLeg(a, b) {
    const km = haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.25;
    const mins = Math.max(8, Math.round((km / 48) * 60));
    return `~${km.toFixed(1)} km · ${mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + ' min'} drive`;
  }

  function toggleTripStop(id) {
    const idx = trip.stops.findIndex((st) => st.id === id);
    if (idx !== -1) {
      trip.stops.splice(idx, 1);
      toast('Removed from Trip Itinerary.');
    } else {
      trip.stops.push({ id, day: 1, codename: '', chosenPhotos: null });
      toast('Added to Trip Itinerary.');
    }
    saveTrip();
    renderAll();
  }

  function renderTripView() {
    $('#tripTitle').value = trip.title || '';
    $('#tripClient').value = trip.client || '';
    $('#tripStart').value = trip.start || '';
    $('#tripEnd').value = trip.end || '';
    $('#tripAllPhotos').checked = trip.allPhotos !== false;
    $('#tripClientVer').checked = Boolean(trip.clientVer);

    const wrap = $('#tripStopsList');
    const resolved = trip.stops.map((st) => ({ st, s: suppliers.find((x) => x.id === st.id) })).filter((x) => x.s);
    if (!resolved.length) {
      wrap.innerHTML = `<p class="f-note">No stops yet. Click <strong>+ Trip</strong> on any supplier to build your factory visit schedule.</p>`;
      return;
    }

    let html = '';
    resolved.forEach(({ st, s }, idx) => {
      if (idx > 0) {
        html += `<div class="trip-leg-pill">↓ ${formatLeg(resolved[idx - 1].s, s)}</div>`;
      }
      const chosenCnt = Array.isArray(st.chosenPhotos) ? st.chosenPhotos.length : s.photos.length;
      html += `
        <div class="trip-stop-card">
          <div class="trip-stop-head">
            <div style="display:flex;align-items:center;gap:8px;min-width:0">
              <span class="trip-stop-num">${idx + 1}</span>
              <div style="min-width:0">
                <div class="atlas-row-name">${esc(trip.clientVer && st.codename ? st.codename : displayName(s))}</div>
                <div class="atlas-row-sub">${esc((CATEGORIES[s.category] || CATEGORIES.marble).full)}${st.codename ? ' · ' + esc(st.codename) : ''}</div>
              </div>
            </div>
            <select class="f-sel" style="width:74px;padding:4px 6px;font-size:11px" data-trip-day="${idx}">
              ${[1, 2, 3, 4, 5, 6, 7].map((d) => `<option value="${d}"${Number(st.day || 1) === d ? ' selected' : ''}>Day ${d}</option>`).join('')}
            </select>
          </div>
          <div class="f-actions">
            <button type="button" class="btn is-sm" data-trip-up="${idx}" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn is-sm" data-trip-dn="${idx}" ${idx === resolved.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="btn is-sm" data-trip-ph="${esc(s.id)}">Photos (${chosenCnt})</button>
            <button type="button" class="btn is-sm is-danger" data-trip-rm="${idx}">Remove</button>
          </div>
        </div>`;
    });
    if (!guestMode) {
      const hidCnt = suppliers.filter((s) => s.hidden).length;
      html += `<button type="button" class="atlas-cat${activeCatFilter === 'hidden_sup' ? ' is-active' : ''}" data-cat="hidden_sup"><i style="background:#8a7250"></i>Hidden (${hidCnt})</button>`;
    }
    wrap.innerHTML = html;

    wrap.querySelectorAll('[data-trip-day]').forEach((sel) => {
      sel.addEventListener('change', () => { trip.stops[Number(sel.dataset.tripDay)].day = Number(sel.value); saveTrip(); });
    });
    wrap.querySelectorAll('[data-trip-up]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.tripUp);
        if (i > 0) { [trip.stops[i - 1], trip.stops[i]] = [trip.stops[i], trip.stops[i - 1]]; saveTrip(); renderAll(); }
      });
    });
    wrap.querySelectorAll('[data-trip-dn]').forEach((b) => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.tripDn);
        if (i < trip.stops.length - 1) { [trip.stops[i + 1], trip.stops[i]] = [trip.stops[i], trip.stops[i + 1]]; saveTrip(); renderAll(); }
      });
    });
    wrap.querySelectorAll('[data-trip-rm]').forEach((b) => {
      b.addEventListener('click', () => { trip.stops.splice(Number(b.dataset.tripRm), 1); saveTrip(); renderAll(); });
    });
    wrap.querySelectorAll('[data-trip-ph]').forEach((b) => {
      b.addEventListener('click', () => openPhotoPicker(b.dataset.tripPh));
    });
  }

  ['tripTitle', 'tripClient', 'tripStart', 'tripEnd'].forEach((id) => {
    $('#' + id)?.addEventListener('input', () => {
      trip.title = $('#tripTitle').value;
      trip.client = $('#tripClient').value;
      trip.start = $('#tripStart').value;
      trip.end = $('#tripEnd').value;
      saveTrip();
    });
  });
  $('#tripAllPhotos')?.addEventListener('change', () => { trip.allPhotos = $('#tripAllPhotos').checked; saveTrip(); });
  $('#tripClientVer')?.addEventListener('change', () => { trip.clientVer = $('#tripClientVer').checked; saveTrip(); renderTripView(); });

  $('#btnGenCodes')?.addEventListener('click', () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    trip.stops.forEach((st, i) => { st.codename = `Factory ${letters[i] || (i + 1)}`; });
    trip.clientVer = true;
    saveTrip();
    renderTripView();
    toast('Assigned Factory A, B, C… codenames.');
  });

  $('#btnClearTrip')?.addEventListener('click', () => {
    if (!trip.stops.length) return;
    if (!confirm('Clear all stops from Trip Itinerary?')) return;
    trip.stops = [];
    saveTrip();
    renderAll();
    toast('Trip cleared.');
  });

  /* Photo Picker Modal for Itinerary */
  function openPhotoPicker(supId) {
    const s = suppliers.find((x) => x.id === supId);
    const st = trip.stops.find((x) => x.id === supId);
    if (!s || !st) return;
    if (!s.photos.length) { toast('This supplier has no photos yet.'); return; }
    ppMode = 'trip';
    ppSupplierId = supId;
    ppSelected = new Set(Array.isArray(st.chosenPhotos) ? st.chosenPhotos : s.photos);
    $('#ppTitle').textContent = `Photos for ${displayName(s)}`;
    if ($('#ppDesc')) $('#ppDesc').textContent = "Select which photos to include on this supplier's PowerPoint & PDF slide.";
    renderPhotoPickerGrid(s);
    $('#photoPickDialog').hidden = false;
  }

  function renderPhotoPickerGrid(s) {
    const g = $('#ppGrid');
    g.innerHTML = s.photos.map((u, i) => `
      <div class="pp-item${ppSelected.has(u) ? ' is-picked' : ''}" data-pp-idx="${i}">
        <img src="${esc(u)}" alt="">
        <span class="pp-check">${ppSelected.has(u) ? '✓' : ''}</span>
      </div>`).join('');
    g.querySelectorAll('[data-pp-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const u = s.photos[Number(el.dataset.ppIdx)];
        if (ppSelected.has(u)) ppSelected.delete(u); else ppSelected.add(u);
        renderPhotoPickerGrid(s);
      });
    });
  }

  $('#ppAllBtn')?.addEventListener('click', () => {
    const s = suppliers.find((x) => x.id === ppSupplierId);
    if (!s) return;
    ppSelected = new Set(s.photos);
    renderPhotoPickerGrid(s);
  });
  $('#ppNoneBtn')?.addEventListener('click', () => {
    const s = suppliers.find((x) => x.id === ppSupplierId);
    if (!s) return;
    ppSelected = new Set();
    renderPhotoPickerGrid(s);
  });
  $('#ppCancelBtn')?.addEventListener('click', () => { $('#photoPickDialog').hidden = true; });
  $('#ppDoneBtn')?.addEventListener('click', () => {
    if (ppMode === 'gallery') {
      const s = suppliers.find((x) => x.id === ppSupplierId);
      if (s) {
        featPhotoMap[s.id] = s.photos.filter((u) => ppSelected.has(u));
        saveFeatMap();
        renderAll();
        renderGalleryGrid();
        toast(`Selected ${featPhotoMap[s.id].length} photo(s) for Gallery & Guest View.`);
      }
    } else {
      const st = trip.stops.find((x) => x.id === ppSupplierId);
      if (st) { st.chosenPhotos = [...ppSelected]; saveTrip(); renderTripView(); }
    }
    $('#photoPickDialog').hidden = true;
  });

  function getResolvedTripStops() {
    return trip.stops.map((st, idx) => {
      const s = suppliers.find((x) => x.id === st.id);
      if (!s) return null;
      const name = (trip.clientVer || guestMode) ? (st.codename || `${(CATEGORIES[s.category] || CATEGORIES.marble).label} ${s.code || (idx + 1)}`) : s.name;
      const photos = Array.isArray(st.chosenPhotos) ? st.chosenPhotos : (trip.allPhotos ? s.photos : s.photos.slice(0, 4));
      return { st, s, idx, name, photos };
    }).filter(Boolean);
  }

  async function urlToDataUrl(url) {
    if (url.startsWith('data:')) return url;
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      return await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsDataURL(blob);
      });
    } catch { return null; }
  }

  /* Export PowerPoint (.pptx) */
  $('#btnExportPPT')?.addEventListener('click', async () => {
    const items = getResolvedTripStops();
    if (!items.length) { toast('Add at least one stop to your trip first.'); return; }
    if (typeof PptxGenJS === 'undefined') { toast('PowerPoint library still loading.'); return; }
    toast('Generating PowerPoint…');
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';

    /* Cover Slide */
    const s1 = pptx.addSlide();
    s1.background = { color: '0F0E0C' };
    s1.addText('SLABMATCH', { x: 0.7, y: 0.6, w: 4, h: 0.4, fontSize: 13, bold: true, color: 'BFA066', charSpacing: 4 });
    s1.addText(trip.title || 'Stone Supplier Visit Itinerary', { x: 0.7, y: 1.9, w: 8.6, h: 1.1, fontSize: 30, bold: true, color: 'F3EFE6' });
    const sub = [trip.client ? `Prepared for: ${trip.client}` : '', trip.start ? `${trip.start}${trip.end ? ' to ' + trip.end : ''}` : '', `${items.length} Stone Suppliers`].filter(Boolean).join('   |   ');
    s1.addText(sub, { x: 0.7, y: 3.1, w: 8.6, h: 0.5, fontSize: 13, color: 'BFA066' });

    /* Overview Table Slide */
    const s2 = pptx.addSlide();
    s2.background = { color: '0F0E0C' };
    s2.addText('Itinerary Overview', { x: 0.6, y: 0.4, w: 8, h: 0.5, fontSize: 20, bold: true, color: 'F3EFE6' });
    const rows = [[
      { text: '#', options: { bold: true, color: '111111', fill: 'BFA066' } },
      { text: 'Day', options: { bold: true, color: '111111', fill: 'BFA066' } },
      { text: 'Supplier', options: { bold: true, color: '111111', fill: 'BFA066' } },
      { text: 'Category', options: { bold: true, color: '111111', fill: 'BFA066' } },
      { text: 'Drive Leg', options: { bold: true, color: '111111', fill: 'BFA066' } }
    ]];
    items.forEach((it, i) => {
      const leg = i > 0 ? formatLeg(items[i - 1].s, it.s) : 'Start';
      rows.push([
        { text: String(i + 1), options: { color: 'F3EFE6', fill: '171613' } },
        { text: `Day ${it.st.day || 1}`, options: { color: 'F3EFE6', fill: '171613' } },
        { text: it.name, options: { color: 'F3EFE6', fill: '171613' } },
        { text: (CATEGORIES[it.s.category] || CATEGORIES.marble).full, options: { color: 'BFA066', fill: '171613' } },
        { text: leg, options: { color: 'A8A296', fill: '171613' } }
      ]);
    });
    s2.addTable(rows, { x: 0.6, y: 1.1, w: 8.8, fontSize: 10.5, border: { color: '2A2823', pt: 0.5 } });

    /* Individual Supplier Slides */
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const sl = pptx.addSlide();
      sl.background = { color: '0F0E0C' };
      sl.addText(`STOP ${i + 1} · DAY ${it.st.day || 1} · ${(CATEGORIES[it.s.category] || CATEGORIES.marble).full.toUpperCase()}`, { x: 0.6, y: 0.4, w: 8.8, h: 0.35, fontSize: 10, bold: true, color: 'BFA066' });
      sl.addText(it.name, { x: 0.6, y: 0.78, w: 8.8, h: 0.55, fontSize: 22, bold: true, color: 'F3EFE6' });

      const infoLines = [];
      if (!trip.clientVer && !guestMode && it.s.address) infoLines.push(`Address: ${it.s.address}`);
      if (!trip.clientVer && !guestMode && it.s.contact) infoLines.push(`Contact: ${it.s.contact}`);
      if (it.s.products) infoLines.push(`Products: ${it.s.products.replace(/\n/g, ', ')}`);
      if (!trip.clientVer && !guestMode && it.s.notes) infoLines.push(`Notes: ${it.s.notes}`);
      infoLines.push(`Coordinates: ${it.s.lat.toFixed(5)}, ${it.s.lng.toFixed(5)}`);
      sl.addText(infoLines.join('\n'), { x: 0.6, y: 1.45, w: 4.1, h: 3.6, fontSize: 11, color: 'D8D3C8', valign: 'top' });

      const phs = it.photos.slice(0, 4);
      for (let p = 0; p < phs.length; p++) {
        const data = await urlToDataUrl(phs[p]);
        if (!data) continue;
        const col = p % 2, row = Math.floor(p / 2);
        sl.addImage({ data, x: 5.0 + col * 2.25, y: 1.45 + row * 1.85, w: 2.1, h: 1.7 });
      }
    }

    await pptx.writeFile({ fileName: `slabmatch-itinerary-${new Date().toISOString().slice(0, 10)}.pptx` });
    toast('PowerPoint (.pptx) downloaded.');
  });

  /* Export PDF (.pdf) */
  $('#btnExportPDF')?.addEventListener('click', async () => {
    const items = getResolvedTripStops();
    if (!items.length) { toast('Add at least one stop to your trip first.'); return; }
    const jsPDF = window.jspdf?.jsPDF;
    if (!jsPDF) { toast('PDF library still loading.'); return; }
    toast('Generating PDF…');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    /* Cover */
    doc.setFillColor(15, 14, 12);
    doc.rect(0, 0, 297, 210, 'F');
    doc.setTextColor(191, 160, 102);
    doc.setFontSize(12);
    doc.text('SLABMATCH  ·  STONE SUPPLIER ITINERARY', 20, 30);
    doc.setTextColor(243, 239, 230);
    doc.setFontSize(28);
    doc.text(trip.title || 'Stone Supplier Visit Itinerary', 20, 68);
    doc.setFontSize(12);
    doc.setTextColor(180, 173, 160);
    doc.text([trip.client ? `Client: ${trip.client}` : '', trip.start ? `Dates: ${trip.start} - ${trip.end || ''}` : '', `Stops: ${items.length}`].filter(Boolean).join('   |   '), 20, 84);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      doc.addPage();
      doc.setFillColor(15, 14, 12);
      doc.rect(0, 0, 297, 210, 'F');
      doc.setTextColor(191, 160, 102);
      doc.setFontSize(10);
      doc.text(`STOP ${i + 1}  ·  DAY ${it.st.day || 1}  ·  ${(CATEGORIES[it.s.category] || CATEGORIES.marble).full.toUpperCase()}`, 18, 22);
      doc.setTextColor(243, 239, 230);
      doc.setFontSize(20);
      doc.text(it.name, 18, 34);

      doc.setFontSize(11);
      doc.setTextColor(210, 204, 192);
      let y = 50;
      const lines = [];
      if (i > 0) lines.push(`From previous stop: ${formatLeg(items[i - 1].s, it.s)}`);
      if (!trip.clientVer && !guestMode && it.s.address) lines.push(`Address: ${it.s.address}`);
      if (!trip.clientVer && !guestMode && it.s.contact) lines.push(`Contact: ${it.s.contact}`);
      if (it.s.products) lines.push(`Products: ${it.s.products.replace(/\n/g, ', ')}`);
      if (!trip.clientVer && !guestMode && it.s.notes) lines.push(`Notes: ${it.s.notes}`);
      lines.push(`Coordinates: ${it.s.lat.toFixed(5)}, ${it.s.lng.toFixed(5)}`);
      lines.forEach((ln) => {
        const wrapped = doc.splitTextToSize(ln, 118);
        doc.text(wrapped, 18, y);
        y += wrapped.length * 6 + 4;
      });

      const phs = it.photos.slice(0, 4);
      for (let p = 0; p < phs.length; p++) {
        const data = await urlToDataUrl(phs[p]);
        if (!data) continue;
        const col = p % 2, row = Math.floor(p / 2);
        try { doc.addImage(data, 'JPEG', 148 + col * 68, 44 + row * 68, 62, 60); } catch { /* ignore unsupported format */ }
      }
    }

    doc.save(`slabmatch-itinerary-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast('PDF downloaded.');
  });

  /* Export Trip Excel (.xlsx) */
  $('#btnExportTripXlsx')?.addEventListener('click', () => {
    const items = getResolvedTripStops();
    if (!items.length) { toast('Add at least one stop to your trip first.'); return; }
    if (typeof XLSX === 'undefined') { toast('Excel library still loading.'); return; }
    const rows = items.map((it, i) => ({
      Stop: i + 1,
      Day: `Day ${it.st.day || 1}`,
      Supplier: it.name,
      Category: (CATEGORIES[it.s.category] || CATEGORIES.marble).full,
      Code: it.s.code || '',
      DriveLeg: i > 0 ? formatLeg(items[i - 1].s, it.s) : 'Start',
      Contact: (trip.clientVer || guestMode) ? '' : it.s.contact,
      Address: (trip.clientVer || guestMode) ? '' : it.s.address,
      Products: it.s.products,
      Notes: (trip.clientVer || guestMode) ? '' : it.s.notes,
      Lat: it.s.lat,
      Lng: it.s.lng,
      AMapLink: `https://uri.amap.com/navigation?to=${it.s.lng},${it.s.lat},${encodeURIComponent(it.name)}&mode=car`
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Trip Itinerary');
    XLSX.writeFile(wb, `slabmatch-itinerary-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast('Trip Excel (.xlsx) downloaded.');
  });

  /* ==== DIRECTIONS / ROUTE PLANNER & NEAREST GPS ==== */
  function populateRouteSelects() {
    const vis = visibleSuppliers();
    const fromSel = $('#routeFromSel');
    const toSel = $('#routeToSel');
    if (!fromSel || !toSel) return;
    const opts = vis.map((s) => `<option value="${esc(s.id)}">${esc(displayName(s))}</option>`).join('');
    fromSel.innerHTML = `<option value="__gps__">My Current GPS Location</option>` + opts;
    toSel.innerHTML = opts || `<option value="">No suppliers available</option>`;
  }

  document.querySelectorAll('#routeModePills .mode-pill').forEach((b) => {
    b.addEventListener('click', () => {
      routeMode = b.dataset.rmode;
      document.querySelectorAll('#routeModePills .mode-pill').forEach((x) => x.classList.toggle('is-active', x === b));
    });
  });

  function locateUserAndNearest(openRouteView) {
    if (!navigator.geolocation) { toast('Geolocation not supported by browser.'); return; }
    toast('Locating your GPS position…');
    navigator.geolocation.getCurrentPosition((pos) => {
      userLocation = wgs2gcj(pos.coords.latitude, pos.coords.longitude);
      if (userLocMarker) map.removeLayer(userLocMarker);
      userLocMarker = L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 9, color: '#ffffff', weight: 3, fillColor: '#528cd9', fillOpacity: 1
      }).addTo(map).bindPopup('<strong>Your Location</strong>');
      map.setView([userLocation.lat, userLocation.lng], 12, { animate: true });

      const ranked = visibleSuppliers()
        .map((s) => ({ s, km: haversineKm(userLocation.lat, userLocation.lng, s.lat, s.lng) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 10);

      const list = $('#nearestList');
      if (list) {
        list.innerHTML = ranked.length
          ? ranked.map(({ s, km }) => `
              <div class="route-card" style="cursor:pointer" data-near-id="${esc(s.id)}">
                <div style="display:flex;justify-content:space-between;gap:8px">
                  <strong style="font-size:12px">${esc(displayName(s))}</strong>
                  <span style="color:var(--gold);font-size:11px;font-weight:600">${km.toFixed(1)} km</span>
                </div>
                <span style="font-size:11px;color:var(--mu)">${esc(displaySub(s))}</span>
              </div>`).join('')
          : `<p class="f-note">No suppliers in database yet.</p>`;
        list.querySelectorAll('[data-near-id]').forEach((c) => {
          c.addEventListener('click', () => openSupplierDetail(c.dataset.nearId));
        });
      }
      if (openRouteView) setPaneView('route');
      toast('Found your location & nearest suppliers.');
    }, () => toast('Location permission denied.'));
  }

  $('#locateBtn')?.addEventListener('click', () => locateUserAndNearest(true));
  $('#mobLocateBtn')?.addEventListener('click', () => locateUserAndNearest(true));
  $('#routeLocateBtn')?.addEventListener('click', () => locateUserAndNearest(false));

  $('#calcRouteBtn')?.addEventListener('click', async () => {
    const fromVal = $('#routeFromSel').value;
    const toVal = $('#routeToSel').value;
    const toSup = suppliers.find((x) => x.id === toVal);
    if (!toSup) { toast('Select a destination supplier.'); return; }

    let fromPt = null;
    if (fromVal === '__gps__') {
      if (!userLocation) { toast('Click "Locate Me" first or select a supplier as Start Point.'); return; }
      fromPt = { lat: userLocation.lat, lng: userLocation.lng, name: 'My Location' };
    } else {
      const fSup = suppliers.find((x) => x.id === fromVal);
      if (fSup) fromPt = { lat: fSup.lat, lng: fSup.lng, name: displayName(fSup) };
    }
    if (!fromPt) return;

    routeLayerGroup.clearLayers();
    let pathPts = [[fromPt.lat, fromPt.lng], [toSup.lat, toSup.lng]];
    let distKm = haversineKm(fromPt.lat, fromPt.lng, toSup.lat, toSup.lng) * 1.25;
    let speedKmh = routeMode === 'walk' ? 4.5 : routeMode === 'bike' ? 14 : routeMode === 'transit' ? 28 : 48;
    let mins = Math.max(5, Math.round((distKm / speedKmh) * 60));
    let sourceLabel = 'Estimated route';

    const AMap = await loadAMapSDK();
    if (AMap) {
      const amapRoute = await new Promise((resolve) => {
        try {
          const Cls = routeMode === 'walk' ? AMap.Walking : routeMode === 'bike' ? AMap.Riding : routeMode === 'transit' ? AMap.Transfer : AMap.Driving;
          if (!Cls) { resolve(null); return; }
          const svc = new Cls({ city: '全国' });
          svc.search([fromPt.lng, fromPt.lat], [toSup.lng, toSup.lat], (status, res) => {
            const r0 = res?.routes?.[0] || res?.plans?.[0];
            if (status === 'complete' && r0) {
              const pts = [];
              (r0.steps || r0.rides || []).forEach((st) => {
                (st.path || []).forEach((p) => pts.push([p.lat, p.lng]));
              });
              resolve({ pts: pts.length ? pts : null, distM: r0.distance, timeS: r0.time });
            } else resolve(null);
          });
        } catch { resolve(null); }
      });
      if (amapRoute) {
        if (amapRoute.pts) pathPts = amapRoute.pts;
        if (amapRoute.distM) distKm = amapRoute.distM / 1000;
        if (amapRoute.timeS) mins = Math.max(1, Math.round(amapRoute.timeS / 60));
        sourceLabel = 'Gaode AMap Routing';
      }
    }

    const line = L.polyline(pathPts, { color: '#bfa066', weight: 4.5, opacity: 0.92 }).addTo(routeLayerGroup);
    map.fitBounds(line.getBounds(), { padding: [48, 48] });

    const navMode = routeMode === 'walk' ? 'walk' : routeMode === 'bike' ? 'ride' : routeMode === 'transit' ? 'bus' : 'car';
    const navUrl = `https://uri.amap.com/navigation?from=${fromPt.lng},${fromPt.lat},${encodeURIComponent(fromPt.name)}&to=${toSup.lng},${toSup.lat},${encodeURIComponent(displayName(toSup))}&mode=${navMode}&coordinate=amap&callnative=1`;

    const box = $('#routeResultBox');
    box.hidden = false;
    box.innerHTML = `
      <div style="font-size:11px;color:var(--gold);text-transform:uppercase;letter-spacing:.06em">${esc(sourceLabel)} · ${esc(routeMode)}</div>
      <div style="font-size:15px;font-weight:600">${distKm.toFixed(1)} km · ${mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + ' min'}</div>
      <div style="font-size:11px;color:var(--mu)">${esc(fromPt.name)} → ${esc(displayName(toSup))}</div>
      <a class="btn is-gold is-sm" style="margin-top:4px" href="${navUrl}" target="_blank" rel="noopener">Open Turn-by-Turn in AMap</a>
    `;
  });

  $('#clearRouteBtn')?.addEventListener('click', () => {
    routeLayerGroup.clearLayers();
    $('#routeResultBox').hidden = true;
  });

  /* ==== GUEST MODE & TEAM LOGIN ==== */
  function applyGuestModeUI() {
    guestMode = false;
    renderAll();
    syncAccountStatusUI();
  }

  function syncAccountStatusUI() {
    const el = $('#acctStatusText');
    if (!el) return;
    if (guestMode) el.textContent = 'Guest Mode (Client Presentation)';
    else if (authUser && authUser.email) el.textContent = `Signed in as ${authUser.email}`;
    else el.textContent = 'Signed Out (Read-Only)';
  }

  function openAuthDialog(mode) {
    authDialogMode = mode;
    $('#authErr').hidden = true;
    $('#authPass').value = '';
    $('#authPass').type = 'password';
    if ($('#authPassToggle')) {
      $('#authPassToggle').innerHTML = EYE_OFF_SVG;
      const svg = $('#authPassToggle svg');
      if (svg) { svg.setAttribute('width', '16'); svg.setAttribute('height', '16'); }
      $('#authPassToggle').setAttribute('aria-label', 'Show password');
    }
    if (mode === 'gal_guest_unlock') {
      $('#authDialogTitle').textContent = 'Unlock Guest Mode';
      $('#authDialogDesc').textContent = 'Enter the staff password to unlock Guest Mode and return to full team view.';
      $('#authEmailWrap').hidden = true;
      $('#authSubmitBtn').textContent = 'Unlock';
    } else if (mode === 'guest_exit') {
      $('#authDialogTitle').textContent = 'Exit Guest Mode';
      $('#authDialogDesc').textContent = 'Enter the team password to reveal supplier names, contacts, and editing tools.';
      $('#authEmailWrap').hidden = true;
      $('#authSubmitBtn').textContent = 'Turn Off Guest Mode';
    } else {
      $('#authDialogTitle').textContent = 'Team Sign In';
      $('#authDialogDesc').textContent = 'Sign in with your SlabMatch team credentials.';
      $('#authEmailWrap').hidden = false;
      $('#authEmail').value = authUser?.email || 'team@slabmatch.com';
      $('#authSubmitBtn').textContent = 'Sign In';
    }
    $('#authDialog').hidden = false;
    setTimeout(() => (mode === 'guest_exit' || mode === 'gal_guest_unlock' ? $('#authPass') : $('#authEmail')).focus(), 60);
  }

  function handleGuestToggle() {
    if (!guestMode) {
      if (confirm('Turn on Guest Mode? Real supplier names, contacts, hidden suppliers, and edit buttons will be hidden for client presentation.')) {
        guestMode = true;
        localStorage.setItem(GUEST_KEY, '1');
        applyGuestModeUI();
        toast('Guest Mode enabled.');
      }
    } else {
      openAuthDialog('guest_exit');
    }
  }

  $('#guestBtn')?.addEventListener('click', handleGuestToggle);
  $('#acctGuestBtn')?.addEventListener('click', handleGuestToggle);
  $('#mobGuestTile')?.addEventListener('click', handleGuestToggle);
  $('#bannerExitGuestBtn')?.addEventListener('click', () => openAuthDialog('guest_exit'));
  $('#acctLoginBtn')?.addEventListener('click', () => openAuthDialog('login'));
  $('#acctLogoutBtn')?.addEventListener('click', () => {
    if (!confirm('Sign out of your team session?')) return;
    authUser = null;
    localStorage.removeItem(AUTH_KEY);
    syncAccountStatusUI();
    showLoginGate();
    toast('Signed out.');
  });

  $('#authCancelBtn')?.addEventListener('click', () => { $('#authDialog').hidden = true; });
  $('#authPassToggle')?.addEventListener('click', () => {
    const inp = $('#authPass');
    const btn = $('#authPassToggle');
    if (!inp || !btn) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.innerHTML = show ? EYE_ON_SVG : EYE_OFF_SVG;
    const svg = btn.querySelector('svg');
    if (svg) { svg.setAttribute('width', '16'); svg.setAttribute('height', '16'); }
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    inp.focus();
  });
  $('#authPass')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('#authSubmitBtn')?.click(); }
  });
  $('#authSubmitBtn')?.addEventListener('click', async () => {
    const pass = $('#authPass').value;
    const email = ($('#authEmail').value || '').trim();
    const errEl = $('#authErr');
    errEl.hidden = true;

    if (authDialogMode === 'gal_guest_unlock') {
      if (pass === GUEST_UNLOCK_PASS) {
        galGuestView = false;
        try { localStorage.removeItem(GAL_GUEST_LOCK_KEY); } catch { /* ignore */ }
        $('#authDialog').hidden = true;
        renderGalleryGrid();
        toast('Guest Mode unlocked.');
      } else {
        errEl.textContent = 'Incorrect password.';
        errEl.hidden = false;
        $('#authPass').select();
      }
      return;
    }

    if (authDialogMode === 'guest_exit') {
      if (pass === GUEST_UNLOCK_PASS || pass === FALLBACK_TEAM_PASS) {
        guestMode = false;
        localStorage.removeItem(GUEST_KEY);
        $('#authDialog').hidden = true;
        applyGuestModeUI();
        toast('Guest Mode turned off.');
      } else {
        errEl.textContent = 'Incorrect password.';
        errEl.hidden = false;
      }
    } else {
      const res = await cloudPost({ action: 'login', email, password: pass });
      if ((res && res.ok) || pass === FALLBACK_TEAM_PASS) {
        authUser = { email: email || 'team@slabmatch.com', role: 'team' };
        localStorage.setItem(AUTH_KEY, JSON.stringify(authUser));
        guestMode = false;
        localStorage.removeItem(GUEST_KEY);
        $('#authDialog').hidden = true;
        applyGuestModeUI();
        toast('Signed in.');
      } else {
        errEl.textContent = 'Invalid email or password.';
        errEl.hidden = false;
      }
    }
  });

  /* ==== EXPORTS, BACKUP ZIP & RESTORE JSON ==== */
  function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  $('#exportXlsxBtn')?.addEventListener('click', () => {
    if (typeof XLSX === 'undefined') { toast('Excel library still loading.'); return; }
    const rows = suppliers.map((s) => ({
      Name: s.name, Category: s.category, Code: s.code, Contact: s.contact,
      Products: s.products, Notes: s.notes, Address: s.address,
      Lat: s.lat, Lng: s.lng, Hidden: s.hidden ? 'Yes' : 'No', Photos: s.photos.length
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stone Suppliers');
    XLSX.writeFile(wb, `slabmatch-suppliers-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast('Exported Excel (.xlsx).');
  });

  $('#exportCsvBtn')?.addEventListener('click', () => {
    const headers = ['Name', 'Category', 'Code', 'Contact', 'Products', 'Notes', 'Address', 'Lat', 'Lng'];
    const rows = [headers.join(',')].concat(suppliers.map((s) => [
      s.name, s.category, s.code, s.contact, s.products, s.notes, s.address, s.lat, s.lng
    ].map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')));
    downloadBlob(new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' }), `slabmatch-suppliers-${new Date().toISOString().slice(0, 10)}.csv`);
    toast('Exported CSV.');
  });

  $('#exportJsonBtn')?.addEventListener('click', () => {
    downloadBlob(new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), suppliers, trip }, null, 2)], { type: 'application/json' }), `slabmatch-backup-${new Date().toISOString().slice(0, 10)}.json`);
    toast('Backup JSON downloaded.');
  });

  $('#backupZipBtn')?.addEventListener('click', async () => {
    if (typeof JSZip === 'undefined') { toast('JSZip library still loading.'); return; }
    toast('Packaging Backup ZIP (data + photos)…');
    const zip = new JSZip();
    zip.file('suppliers.json', JSON.stringify({ exportedAt: new Date().toISOString(), suppliers, trip }, null, 2));
    const folder = zip.folder('photos');
    let phCount = 0;
    for (const s of suppliers) {
      for (let i = 0; i < (s.photos || []).length; i++) {
        try {
          const u = s.photos[i];
          const res = await fetch(u);
          const blob = await res.blob();
          const safe = (s.code || s.id).replace(/[^a-zA-Z0-9_-]/g, '_');
          folder.file(`${safe}_photo_${i + 1}.jpg`, blob);
          phCount++;
        } catch { /* skip unreachable external image */ }
      }
    }
    const content = await zip.generateAsync({ type: 'blob' });
    downloadBlob(content, `slabmatch-full-backup-${new Date().toISOString().slice(0, 10)}.zip`);
    toast(`Backup ZIP ready (${suppliers.length} suppliers, ${phCount} photos).`);
  });

  $('#restoreJsonBtn')?.addEventListener('click', () => $('#restoreJsonInput').click());
  $('#restoreJsonInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const arr = Array.isArray(parsed) ? parsed : (parsed.suppliers || []);
      if (!arr.length) { toast('No suppliers found in backup.'); return; }
      const replace = confirm(`Found ${arr.length} suppliers in backup.\nClick OK to REPLACE current database, or Cancel to MERGE.`);
      const norm = arr.map(normSupplier);
      suppliers = replace ? norm : [...norm, ...suppliers.filter((x) => !norm.some((n) => n.id === x.id))];
      saveSuppliers();
      renderAll();
      fitAllMarkers();
      await cloudPost({ action: 'bulk_upsert', suppliers: norm, mode: replace ? 'replace' : 'append' });
      toast(`Restored ${norm.length} supplier(s).`);
    } catch { toast('Invalid JSON backup file.'); }
  });

  /* ==== CLUSTER, SYNC, API KEY, RESPONSIVE DRAWER ==== */
  function toggleCluster() {
    useClusters = !useClusters;
    $('#clusterToggle').checked = useClusters;
    $('#clusterBtn')?.classList.toggle('is-active', useClusters);
    $('#mobClusterBtn')?.classList.toggle('is-active', useClusters);
    if (useClusters) { map.removeLayer(plainGroup); clusterGroup.addTo(map); }
    else { map.removeLayer(clusterGroup); plainGroup.addTo(map); }
    renderAll();
  }

  $('#clusterBtn')?.addEventListener('click', toggleCluster);
  $('#mobClusterBtn')?.addEventListener('click', toggleCluster);
  $('#centerMapBtn')?.addEventListener('click', fitAllMarkers);
  $('#mobCenterBtn')?.addEventListener('click', fitAllMarkers);
  $('#syncBtn')?.addEventListener('click', () => cloudFetchSuppliers(true));
  $('#dataSyncBtn')?.addEventListener('click', () => cloudFetchSuppliers(true));
  $('#mobSyncTile')?.addEventListener('click', () => cloudFetchSuppliers(true));
  $('#dirSearch')?.addEventListener('input', renderAll);

  $('#saveGaodeBtn')?.addEventListener('click', () => {
    const key = ($('#gaodeKeyInput').value || '').trim();
    const jscode = ($('#gaodeSecInput').value || '').trim();
    if (!key) { toast('Please enter a valid Gaode Key.'); return; }
    gaodeCfg = { key, jscode };
    localStorage.setItem(GAODE_CFG_KEY, JSON.stringify(gaodeCfg));
    amapLoadPromise = null;
    loadAMapSDK();
    toast('Gaode API key saved.');
  });

  $('#resetGaodeBtn')?.addEventListener('click', () => {
    gaodeCfg = { ...DEFAULT_GAODE_CFG };
    localStorage.removeItem(GAODE_CFG_KEY);
    $('#gaodeKeyInput').value = gaodeCfg.key;
    $('#gaodeSecInput').value = gaodeCfg.jscode;
    amapLoadPromise = null;
    loadAMapSDK();
    toast('Reset to default Gaode key.');
  });

  function collapsePane() {
    const pane = $('#studioPane');
    if (pane) { pane.classList.remove('is-expanded', 'is-dragging'); pane.style.transform = ''; }
    $('#studioShell')?.classList.add('is-pane-collapsed');
    setTimeout(() => map.invalidateSize(), 340);
  }
  $('#paneScrim')?.addEventListener('click', collapsePane);
  document.querySelectorAll('[data-close-pane]').forEach((b) => b.addEventListener('click', collapsePane));

  /* GPU-Accelerated 60/120fps Touch & Pointer Drag for Mobile Bottom Sheet */
  (function initDraggableMobileSheet() {
    const pane = $('#studioPane');
    const handle = $('#paneHandle');
    const scrim = $('#paneScrim');
    if (!pane || !handle) return;

    let dragging = false;
    let startY = 0;
    let baseOffset = 0;
    let currentOffset = 0;
    let lastY = 0;
    let lastT = 0;
    let velocity = 0;
    let moved = false;
    let rafId = 0;

    function halfOffsetPx() {
      return Math.round(window.innerHeight * 0.22);
    }

    function getClientY(e) {
      return e.touches ? e.touches[0].clientY : e.clientY;
    }

    function paintOffset() {
      rafId = 0;
      pane.style.transform = `translate3d(0, ${currentOffset}px, 0)`;
      if (scrim) {
        const sheetH = pane.offsetHeight || window.innerHeight * 0.86;
        const vis = Math.max(0, Math.min(1, 1 - currentOffset / sheetH));
        scrim.style.transition = 'none';
        scrim.style.opacity = String((vis * 0.95).toFixed(3));
      }
    }

    function onStart(e) {
      if (window.innerWidth > 767) return;
      if (e.target.closest('button, input, select, textarea, a')) return;
      dragging = true;
      moved = false;
      startY = lastY = getClientY(e);
      lastT = performance.now();
      velocity = 0;
      baseOffset = pane.classList.contains('is-expanded') ? 0 : halfOffsetPx();
      currentOffset = baseOffset;
      pane.classList.add('is-dragging');
    }

    function onMove(e) {
      if (!dragging) return;
      const y = getClientY(e);
      const dy = y - startY;
      if (Math.abs(dy) > 4) moved = true;

      const now = performance.now();
      const dt = Math.max(4, now - lastT);
      velocity = velocity * 0.4 + ((y - lastY) / dt) * 0.6;
      lastY = y;
      lastT = now;

      let next = baseOffset + dy;
      /* Soft rubber-band resistance if pulled above top */
      if (next < 0) next = next * 0.22;
      currentOffset = next;

      if (!rafId) rafId = requestAnimationFrame(paintOffset);
      if (e.cancelable) e.preventDefault();
    }

    function onEnd() {
      if (!dragging) return;
      dragging = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      pane.classList.remove('is-dragging');
      if (scrim) { scrim.style.transition = ''; scrim.style.opacity = ''; }

      const half = halfOffsetPx();
      const sheetH = pane.offsetHeight || window.innerHeight * 0.86;

      if (!moved) {
        /* Tap handle toggles between half and expanded */
        pane.style.transform = '';
        pane.classList.toggle('is-expanded');
        return;
      }

      pane.style.transform = '';
      if (velocity > 0.55 || currentOffset > half + sheetH * 0.28) {
        collapsePane();
      } else if (velocity < -0.45 || currentOffset < half * 0.45) {
        pane.classList.add('is-expanded');
      } else {
        pane.classList.remove('is-expanded');
      }
    }

    handle.addEventListener('touchstart', onStart, { passive: true });
    handle.addEventListener('mousedown', onStart);
    pane.querySelectorAll('.pane-head').forEach((hd) => {
      hd.addEventListener('touchstart', onStart, { passive: true });
      hd.addEventListener('mousedown', onStart);
    });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchend', onEnd);
    window.addEventListener('mouseup', onEnd);
  })();

  /* Prevent iOS Safari page-level pinch-zoom while keeping Leaflet map zoom intact */
  document.addEventListener('gesturestart', (e) => { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', (e) => { e.preventDefault(); }, { passive: false });

  window.addEventListener('online', () => cloudFetchSuppliers(false));
  if (window.innerWidth <= 1024) $('#studioShell')?.classList.add('is-pane-collapsed');
  window.addEventListener('resize', () => setTimeout(() => map.invalidateSize(), 220));

  /* ==== CATALOGUE ADMIN (ADD & EDIT ALL WEBSITE PRODUCTS) ==== */
  const EYE_ON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  let catAdminFilter = 'all';

  function resolveCatImg(u) {
    if (!u) return '';
    if (/^(https?:|data:)/i.test(u)) return u;
    return u.replace(/^\.?\//, '');
  }

  function catImgFallbackAttr(u) {
    const clean = String(u || '').replace(/^\.?\//, '');
    if (!clean || /^(https?:|data:)/i.test(clean)) return '';
    return ` onerror="if(!this.dataset.r){this.dataset.r='1';this.src='https://slabmatch.online/${esc(clean)}';}"`;
  }

  function normCatalogueRow(r) {
    let meta = {};
    if (typeof r.products === 'string' && r.products.trim().startsWith('{')) {
      try { meta = JSON.parse(r.products); } catch { /* ignore */ }
    } else if (r.meta && typeof r.meta === 'object') {
      meta = r.meta;
    }
    const isMapDraft = Boolean(meta.fromMap || r.fromMap);
    return {
      id: String(r.id || ('cat-' + Date.now())),
      code: String(r.code || '').trim(),
      name: String(r.name || '').trim(),
      k: meta.k !== undefined ? String(meta.k) : (r.k !== undefined ? String(r.k) : (isMapDraft ? '' : 'Marble')),
      tone: meta.tone !== undefined ? String(meta.tone) : (r.tone !== undefined ? String(r.tone) : (isMapDraft ? '' : 'White')),
      w: meta.w !== undefined ? (Number(meta.w) || 0) : (r.w !== undefined ? (Number(r.w) || 0) : (isMapDraft ? 0 : 300)),
      h: meta.h !== undefined ? (Number(meta.h) || 0) : (r.h !== undefined ? (Number(r.h) || 0) : (isMapDraft ? 0 : 180)),
      available: meta.available !== false,
      starred: Boolean(meta.starred === true || r.starred === true),
      tags: Array.isArray(meta.tags) ? meta.tags.filter(Boolean) : (Array.isArray(r.tags) ? r.tags.filter(Boolean) : []),
      matcherTags: (meta.matcherTags && typeof meta.matcherTags === 'object') ? meta.matcherTags : ((r.matcherTags && typeof r.matcherTags === 'object') ? r.matcherTags : null),
      nameEnVisible: meta.nameEnVisible !== undefined ? Boolean(meta.nameEnVisible) : (r.nameEnVisible !== undefined ? Boolean(r.nameEnVisible) : true),
      nameZhVisible: meta.nameZhVisible !== undefined ? Boolean(meta.nameZhVisible) : (r.nameZhVisible !== undefined ? Boolean(r.nameZhVisible) : false),
      supplier: String(meta.supplier || r.supplier || '').trim(),
      supplierVisible: Boolean(meta.supplierVisible === true || r.supplierVisible === true),
      photos: Array.isArray(r.photos) ? r.photos.filter(Boolean) : [],
      hidden: Boolean(r.hidden),
      fromMap: isMapDraft,
      sourceSupplierId: String(meta.sourceSupplierId || r.sourceSupplierId || ''),
      sourceSupplierName: String(meta.sourceSupplierName || r.sourceSupplierName || ''),
      isMapDraftOnly: Boolean(r.isMapDraftOnly),
      isBuiltIn: Boolean(r.isBuiltIn),
      isOverridden: Boolean(r.isOverridden)
    };
  }

  function toCloudCatalogueRow(item) {
    return {
      id: item.id,
      name: item.name,
      category: CAT_CATEGORY,
      code: item.code,
      contact: '',
      notes: '',
      products: JSON.stringify({
        k: item.k,
        tone: item.tone,
        w: item.w,
        h: item.h,
        available: item.available !== false,
        starred: Boolean(item.starred),
        tags: Array.isArray(item.tags) ? item.tags.filter(Boolean) : [],
        matcherTags: (item.matcherTags && typeof item.matcherTags === 'object') ? item.matcherTags : null,
        nameEnVisible: item.nameEnVisible !== false,
        nameZhVisible: Boolean(item.nameZhVisible),
        supplier: item.supplier || '',
        supplierVisible: Boolean(item.supplierVisible),
        fromMap: Boolean(item.fromMap),
        sourceSupplierId: item.sourceSupplierId || '',
        sourceSupplierName: item.sourceSupplierName || ''
      }),
      address: '',
      lat: 0,
      lng: 0,
      photos: [...(item.photos || [])],
      videos: [],
      hidden: Boolean(item.hidden)
    };
  }

  function hashMapPhotoKey(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function getMapPhotoDrafts(existingUrls, existingIds) {
    const drafts = [];
    const seen = new Set(existingUrls);
    suppliers.forEach((sup) => {
      if (!sup || sup.category === CAT_CATEGORY || !Array.isArray(sup.photos) || !sup.photos.length) return;
      sup.photos.forEach((rawUrl) => {
        const u = String(rawUrl || '').trim();
        if (!u) return;
        const normU = u.replace(/^\/+/, '');
        const draftId = `cat-map-${hashMapPhotoKey(`${sup.id}|${normU}`)}`;
        if (existingIds.has(draftId) || seen.has(normU)) return;
        seen.add(normU);
        drafts.push(normCatalogueRow({
          id: draftId,
          code: '',
          name: '',
          k: '',
          tone: '',
          w: 0,
          h: 0,
          available: true,
          starred: false,
          tags: [],
          nameEnVisible: true,
          nameZhVisible: false,
          supplier: sup.name || '',
          supplierVisible: false,
          photos: [u],
          hidden: true,
          fromMap: true,
          sourceSupplierId: sup.id,
          sourceSupplierName: sup.name || '',
          isMapDraftOnly: true,
          isBuiltIn: false,
          isOverridden: false
        }));
      });
    });
    return drafts;
  }

  function getBuiltInCatalogue() {
    const src = Array.isArray(window.CATALOGUE_SLABS) ? window.CATALOGUE_SLABS : [];
    return src.map((s) => normCatalogueRow({
      id: 'cat-' + s.c,
      code: s.c,
      name: s.n,
      k: s.k,
      tone: s.tone,
      w: s.w,
      h: s.h,
      available: s.available !== false,
      starred: Boolean(s.starred),
      tags: Array.isArray(s.tags) ? s.tags.filter(Boolean) : [],
      nameEnVisible: s.nameEnVisible !== false,
      nameZhVisible: Boolean(s.nameZhVisible),
      supplier: s.supplier || '',
      supplierVisible: Boolean(s.supplierVisible),
      photos: Array.isArray(s.imgs) && s.imgs.length ? s.imgs : (s.img ? [s.img] : []),
      hidden: false,
      isBuiltIn: true,
      isOverridden: false
    }));
  }

  function getMergedCatalogue() {
    const builtIn = getBuiltInCatalogue();
    const builtInCodes = new Set(builtIn.map((b) => b.code));
    const overrideByCode = new Map();
    const customAdded = [];
    const existingUrls = new Set();
    const existingIds = new Set();

    builtIn.forEach((b) => {
      existingIds.add(b.id);
      (b.photos || []).forEach((u) => existingUrls.add(String(u).replace(/^\/+/, '')));
    });

    catalogueItems.forEach((it) => {
      existingIds.add(it.id);
      (it.photos || []).forEach((u) => existingUrls.add(String(u).replace(/^\/+/, '')));
      if (it.code && builtInCodes.has(it.code)) {
        overrideByCode.set(it.code, { ...it, isBuiltIn: true, isOverridden: true });
      } else {
        customAdded.push({ ...it, isBuiltIn: false, isOverridden: true });
      }
    });

    const mapDrafts = getMapPhotoDrafts(existingUrls, existingIds);
    const mergedBuiltIn = builtIn.map((b) => overrideByCode.get(b.code) || b);
    return [...mapDrafts, ...customAdded, ...mergedBuiltIn];
  }

  function loadCatalogueItems() {
    try {
      const arr = JSON.parse(localStorage.getItem(CAT_ADMIN_KEY) || '[]');
      return Array.isArray(arr) ? arr.map(normCatalogueRow) : [];
    } catch { return []; }
  }

  function saveCatalogueItems() {
    try { localStorage.setItem(CAT_ADMIN_KEY, JSON.stringify(catalogueItems)); } catch { /* ignore */ }
  }

  function nextCatalogueCode() {
    let maxNum = 162;
    getMergedCatalogue().forEach((it) => {
      const m = String(it.code || '').match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `SM-${maxNum + 1}`;
  }

  function renderCatSupplierMenu(filterText) {
    const menu = $('#catSupplierMenu');
    if (!menu) return;
    const q = String(filterText || '').trim().toLowerCase();
    const seen = new Set();
    const items = [];
    suppliers.forEach((s) => {
      if (!s || s.category === CAT_CATEGORY || !s.name) return;
      const key = s.name.trim().toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ name: s.name.trim(), code: s.code || '' });
    });
    items.sort((a, b) => a.name.localeCompare(b.name));
    const matched = q
      ? items.filter((it) => it.name.toLowerCase().includes(q) || it.code.toLowerCase().includes(q))
      : items;
    if (!matched.length) {
      menu.innerHTML = `<div class="cat-combo-empty">${q ? 'No matching supplier — type to use custom name' : 'No suppliers saved yet'}</div>`;
      return;
    }
    menu.innerHTML = matched.slice(0, 60).map((it) => (
      `<button type="button" class="cat-combo-item" data-pick-sup="${esc(it.name)}">` +
      `<span class="cat-combo-item-main">${esc(it.name)}</span>` +
      (it.code ? `<span class="cat-combo-item-code">${esc(it.code)}</span>` : '') +
      `</button>`
    )).join('');
    menu.querySelectorAll('[data-pick-sup]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if ($('#catSupplier')) $('#catSupplier').value = btn.dataset.pickSup || '';
        menu.hidden = true;
      });
    });
  }

  function syncCatSupplierList() {
    if ($('#catSupplierMenu') && !$('#catSupplierMenu').hidden) {
      renderCatSupplierMenu($('#catSupplier')?.value || '');
    }
  }

  $('#catSupplier')?.addEventListener('focus', () => {
    renderCatSupplierMenu($('#catSupplier')?.value || '');
    if ($('#catSupplierMenu')) $('#catSupplierMenu').hidden = false;
  });
  $('#catSupplier')?.addEventListener('input', () => {
    renderCatSupplierMenu($('#catSupplier')?.value || '');
    if ($('#catSupplierMenu')) $('#catSupplierMenu').hidden = false;
  });
  $('#catSupplierArrow')?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const menu = $('#catSupplierMenu');
    if (!menu) return;
    if (!menu.hidden) { menu.hidden = true; return; }
    renderCatSupplierMenu('');
    menu.hidden = false;
    $('#catSupplier')?.focus();
  });

  function syncCatSupplierVisUI(isVis) {
    const btn = $('#catSupplierVisBtn');
    const hid = $('#catSupplierVis');
    if (hid) hid.value = isVis ? '1' : '0';
    if (!btn) return;
    btn.classList.toggle('is-vis', Boolean(isVis));
    btn.setAttribute('aria-pressed', isVis ? 'true' : 'false');
    btn.innerHTML = `${isVis ? EYE_ON_SVG : EYE_OFF_SVG}<span id="catSupplierVisLabel">${isVis ? 'Visible' : 'Hidden'}</span>`;
  }

  $('#catSupplierVisBtn')?.addEventListener('click', () => {
    const cur = $('#catSupplierVis')?.value === '1';
    syncCatSupplierVisUI(!cur);
  });

  function syncCatSlabVisUI(isHidden) {
    const btn = $('#catSlabVisBtn');
    const hid = $('#catHidden');
    if (hid) hid.value = isHidden ? '1' : '0';
    if (!btn) return;
    const isVis = !isHidden;
    btn.classList.toggle('is-vis', isVis);
    btn.setAttribute('aria-pressed', isVis ? 'true' : 'false');
    btn.innerHTML = `${isVis ? EYE_ON_SVG : EYE_OFF_SVG}<span id="catSlabVisLabel">${isVis ? 'Visible' : 'Hidden'}</span>`;
  }

  $('#catSlabVisBtn')?.addEventListener('click', () => {
    const curHidden = $('#catHidden')?.value === '1';
    syncCatSlabVisUI(!curHidden);
  });

  function syncCatNameEnVisUI(isVis) {
    const btn = $('#catNameEnVisBtn');
    const hid = $('#catNameEnVis');
    if (hid) hid.value = isVis ? '1' : '0';
    if (!btn) return;
    btn.classList.toggle('is-vis', Boolean(isVis));
    btn.setAttribute('aria-pressed', isVis ? 'true' : 'false');
    btn.innerHTML = `${isVis ? EYE_ON_SVG : EYE_OFF_SVG}<span id="catNameEnVisLabel">${isVis ? 'Visible' : 'Hidden'}</span>`;
  }

  $('#catNameEnVisBtn')?.addEventListener('click', () => {
    const cur = $('#catNameEnVis')?.value !== '0';
    syncCatNameEnVisUI(!cur);
  });

  function syncCatNameZhVisUI(isVis) {
    const btn = $('#catNameZhVisBtn');
    const hid = $('#catNameZhVis');
    if (hid) hid.value = isVis ? '1' : '0';
    if (!btn) return;
    btn.classList.toggle('is-vis', Boolean(isVis));
    btn.setAttribute('aria-pressed', isVis ? 'true' : 'false');
    btn.innerHTML = `${isVis ? EYE_ON_SVG : EYE_OFF_SVG}<span id="catNameZhVisLabel">${isVis ? 'Visible' : 'Hidden'}</span>`;
  }

  $('#catNameZhVisBtn')?.addEventListener('click', () => {
    const cur = $('#catNameZhVis')?.value === '1';
    syncCatNameZhVisUI(!cur);
  });

  const STAR_ON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const STAR_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';

  const STONE_TYPE_CODE_MAP = {
    Marble: 'SM01',
    Travertine: 'SM02',
    Quartzite: 'SM03',
    Granite: 'SM04',
    Onyx: 'SM05',
    Limestone: 'SM06',
    Others: 'SM07'
  };

  const STONE_VARIANT_PRESETS = {
    Quartzite: [
      { code: '0101', name: 'Patagonia' },
      { code: '0102', name: 'Absolut Patagonia' },
      { code: '0103', name: 'Patagonia Blanco' },
      { code: '0104', name: 'Patagonia Oro' },
      { code: '0105', name: 'Patagonia Rosa' },
      { code: '0106', name: 'Patagonia Azul' },
      { code: '0107', name: 'Patagonia Albite Vittro' },
      { code: '0108', name: 'Alpinus Patagonia' },
      { code: '0109', name: 'Patagonia Verde' },
      { code: '0110', name: 'Patagonia Negro' }
    ]
  };

  /* Stone Tagging Handbook v1.1 — 82-Color sRGB Swatch Dictionary (Pages 4–6) */
  const HANDBOOK_PALETTE = [
    // Light & neutral tones (Page 4)
    { name: 'Pure white', fam: 'WHITE', hex: '#FFFFFF', tone: 'White', baseKey: 'pure_white', veinKey: 'white' },
    { name: 'Snow white', fam: 'WHITE', hex: '#FFFAFA', tone: 'White', baseKey: 'pure_white', veinKey: 'white' },
    { name: 'Milky white', fam: 'WHITE', hex: '#F3F3EB', tone: 'White', baseKey: 'pure_white', veinKey: 'white' },
    { name: 'Off-white', fam: 'WHITE', hex: '#F6F3ED', tone: 'White', baseKey: 'warm_white_cream', veinKey: 'white' },
    { name: 'Ivory', fam: 'WHITE', hex: '#FFFFF0', tone: 'White', baseKey: 'warm_white_cream', veinKey: 'white' },
    { name: 'Alabaster', fam: 'WHITE', hex: '#EDE7DC', tone: 'White', baseKey: 'warm_white_cream', veinKey: 'white' },
    { name: 'Cream', fam: 'CREAM', hex: '#FFF2CE', tone: 'Warm', baseKey: 'warm_white_cream', veinKey: 'gold_amber' },
    { name: 'Vanilla', fam: 'CREAM', hex: '#F3E5AB', tone: 'Warm', baseKey: 'warm_white_cream', veinKey: 'gold_amber' },
    { name: 'Buttercream', fam: 'CREAM', hex: '#F9E6A0', tone: 'Warm', baseKey: 'warm_white_cream', veinKey: 'gold_amber' },
    { name: 'Champagne', fam: 'CREAM', hex: '#EFD9B5', tone: 'Warm', baseKey: 'warm_white_cream', veinKey: 'gold_amber' },
    { name: 'Light beige', fam: 'BEIGE', hex: '#E4D6C2', tone: 'Warm', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Sandy beige', fam: 'BEIGE', hex: '#CEB696', tone: 'Warm', baseKey: 'beige_sand', veinKey: 'brown_rust' },
    { name: 'Honey beige', fam: 'BEIGE', hex: '#D3A46F', tone: 'Warm', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Greige', fam: 'BEIGE', hex: '#B5ABA0', tone: 'Grey', baseKey: 'light_grey', veinKey: 'cool_grey' },
    { name: 'Camel', fam: 'BEIGE', hex: '#B78757', tone: 'Warm', baseKey: 'beige_sand', veinKey: 'brown_rust' },
    { name: 'Silver grey', fam: 'GREY', hex: '#CBCDCF', tone: 'Grey', baseKey: 'light_grey', veinKey: 'cool_grey' },
    { name: 'Pearl grey', fam: 'GREY', hex: '#DDDDD7', tone: 'Grey', baseKey: 'light_grey', veinKey: 'cool_grey' },
    { name: 'Ash grey', fam: 'GREY', hex: '#A5A7A3', tone: 'Grey', baseKey: 'light_grey', veinKey: 'cool_grey' },
    { name: 'Smoke grey', fam: 'GREY', hex: '#858788', tone: 'Grey', baseKey: 'light_grey', veinKey: 'cool_grey' },
    { name: 'Slate grey', fam: 'GREY', hex: '#637481', tone: 'Grey', baseKey: 'blue_grey', veinKey: 'cool_grey' },
    { name: 'Graphite', fam: 'GREY', hex: '#43474D', tone: 'Dark', baseKey: 'charcoal_black', veinKey: 'black_charcoal' },
    { name: 'Charcoal', fam: 'GREY', hex: '#323437', tone: 'Dark', baseKey: 'charcoal_black', veinKey: 'black_charcoal' },
    { name: 'Jet black', fam: 'BLACK', hex: '#131416', tone: 'Dark', baseKey: 'charcoal_black', veinKey: 'black_charcoal' },
    { name: 'Soft black', fam: 'BLACK', hex: '#252326', tone: 'Dark', baseKey: 'charcoal_black', veinKey: 'black_charcoal' },
    { name: 'Brownish black', fam: 'BLACK', hex: '#2E221E', tone: 'Dark', baseKey: 'charcoal_black', veinKey: 'black_charcoal' },
    { name: 'Bluish black', fam: 'BLACK', hex: '#18232E', tone: 'Dark', baseKey: 'charcoal_black', veinKey: 'black_charcoal' },
    // Warm tones (Page 5)
    { name: 'Taupe', fam: 'BROWN', hex: '#877569', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Tan', fam: 'BROWN', hex: '#D2B48C', tone: 'Warm', baseKey: 'beige_sand', veinKey: 'brown_rust' },
    { name: 'Caramel', fam: 'BROWN', hex: '#B87534', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Coffee', fam: 'BROWN', hex: '#78503C', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Chocolate', fam: 'BROWN', hex: '#633A2B', tone: 'Dark', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Chestnut', fam: 'BROWN', hex: '#934D36', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Espresso', fam: 'BROWN', hex: '#402920', tone: 'Dark', baseKey: 'brown_bronze', veinKey: 'black_charcoal' },
    { name: 'Pale yellow', fam: 'YELLOW', hex: '#FFF0A6', tone: 'Warm', baseKey: 'warm_white_cream', veinKey: 'gold_amber' },
    { name: 'Lemon', fam: 'YELLOW', hex: '#F4E040', tone: 'Gold', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Mustard', fam: 'YELLOW', hex: '#D4A820', tone: 'Gold', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Ochre', fam: 'YELLOW', hex: '#B78029', tone: 'Gold', baseKey: 'brown_bronze', veinKey: 'gold_amber' },
    { name: 'Pale gold', fam: 'GOLD', hex: '#E9CF88', tone: 'Gold', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Champagne gold', fam: 'GOLD', hex: '#DABE86', tone: 'Gold', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Honey gold', fam: 'GOLD', hex: '#D29832', tone: 'Gold', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Antique gold', fam: 'GOLD', hex: '#AB873B', tone: 'Gold', baseKey: 'brown_bronze', veinKey: 'gold_amber' },
    { name: 'Amber', fam: 'GOLD', hex: '#F3A426', tone: 'Gold', baseKey: 'beige_sand', veinKey: 'gold_amber' },
    { name: 'Peach', fam: 'ORANGE', hex: '#F4C5A1', tone: 'Warm', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Apricot', fam: 'ORANGE', hex: '#F5AC74', tone: 'Warm', baseKey: 'rose_pink', veinKey: 'gold_amber' },
    { name: 'Tangerine', fam: 'ORANGE', hex: '#F3812C', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Terracotta', fam: 'ORANGE', hex: '#C7694D', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Rust', fam: 'ORANGE', hex: '#A34723', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Burnt orange', fam: 'ORANGE', hex: '#C75113', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Blush pink', fam: 'PINK', hex: '#EFC3C5', tone: 'Pink', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Dusty pink', fam: 'PINK', hex: '#C59498', tone: 'Pink', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Rose pink', fam: 'PINK', hex: '#D87E95', tone: 'Pink', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Salmon pink', fam: 'PINK', hex: '#EE9887', tone: 'Pink', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Coral pink', fam: 'PINK', hex: '#F17F79', tone: 'Pink', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Peach pink', fam: 'PINK', hex: '#EBB49F', tone: 'Pink', baseKey: 'rose_pink', veinKey: 'pink_rose' },
    { name: 'Brick red', fam: 'RED', hex: '#A54335', tone: 'Warm', baseKey: 'brown_bronze', veinKey: 'brown_rust' },
    { name: 'Crimson', fam: 'RED', hex: '#BA173A', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Ruby red', fam: 'RED', hex: '#9B183A', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Burgundy', fam: 'RED', hex: '#70233B', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Maroon', fam: 'RED', hex: '#681F23', tone: 'Dark', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Wine red', fam: 'RED', hex: '#592336', tone: 'Dark', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    // Cool tones (Page 6)
    { name: 'Mint', fam: 'GREEN', hex: '#A6DAC1', tone: 'Green', baseKey: 'jade_aqua', veinKey: 'green_jade' },
    { name: 'Sage', fam: 'GREEN', hex: '#A3AD91', tone: 'Green', baseKey: 'emerald_green', veinKey: 'green_jade' },
    { name: 'Jade green', fam: 'GREEN', hex: '#429879', tone: 'Green', baseKey: 'jade_aqua', veinKey: 'green_jade' },
    { name: 'Olive', fam: 'GREEN', hex: '#818343', tone: 'Green', baseKey: 'emerald_green', veinKey: 'green_jade' },
    { name: 'Moss', fam: 'GREEN', hex: '#637743', tone: 'Green', baseKey: 'emerald_green', veinKey: 'green_jade' },
    { name: 'Emerald', fam: 'GREEN', hex: '#16744D', tone: 'Green', baseKey: 'emerald_green', veinKey: 'green_jade' },
    { name: 'Forest green', fam: 'GREEN', hex: '#244F36', tone: 'Green', baseKey: 'emerald_green', veinKey: 'green_jade' },
    { name: 'Dark green', fam: 'GREEN', hex: '#17382C', tone: 'Green', baseKey: 'emerald_green', veinKey: 'green_jade' },
    { name: 'Ice blue', fam: 'BLUE', hex: '#D6EAF0', tone: 'Blue', baseKey: 'blue_grey', veinKey: 'blue_grey' },
    { name: 'Sky blue', fam: 'BLUE', hex: '#96C7E8', tone: 'Blue', baseKey: 'blue_grey', veinKey: 'blue_grey' },
    { name: 'Steel blue', fam: 'BLUE', hex: '#557E9A', tone: 'Blue', baseKey: 'blue_grey', veinKey: 'blue_grey' },
    { name: 'Petrol blue', fam: 'BLUE', hex: '#215667', tone: 'Blue', baseKey: 'blue_grey', veinKey: 'blue_grey' },
    { name: 'Cobalt', fam: 'BLUE', hex: '#244FA1', tone: 'Blue', baseKey: 'blue_grey', veinKey: 'blue_grey' },
    { name: 'Navy', fam: 'BLUE', hex: '#1B2B4D', tone: 'Dark', baseKey: 'blue_grey', veinKey: 'black_charcoal' },
    { name: 'Aqua', fam: 'BLUE-GREEN', hex: '#78D8D9', tone: 'Blue', baseKey: 'jade_aqua', veinKey: 'green_jade' },
    { name: 'Turquoise', fam: 'BLUE-GREEN', hex: '#3EBDB4', tone: 'Green', baseKey: 'jade_aqua', veinKey: 'green_jade' },
    { name: 'Teal', fam: 'BLUE-GREEN', hex: '#197977', tone: 'Green', baseKey: 'jade_aqua', veinKey: 'green_jade' },
    { name: 'Lavender', fam: 'PURPLE', hex: '#C8BBE3', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Lilac', fam: 'PURPLE', hex: '#C8A4D6', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Mauve', fam: 'PURPLE', hex: '#B68DAA', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Violet', fam: 'PURPLE', hex: '#7650A6', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Plum', fam: 'PURPLE', hex: '#713D64', tone: 'Pink', baseKey: 'violet_purple', veinKey: 'violet_burgundy' },
    { name: 'Aubergine', fam: 'PURPLE', hex: '#42233F', tone: 'Dark', baseKey: 'violet_purple', veinKey: 'violet_burgundy' }
  ];
  const PALETTE_BY_NAME = new Map(HANDBOOK_PALETTE.map((c) => [c.name.toLowerCase(), c]));
  let pendingCatTags = [];

  function syncCatStarUI(isStarred) {
    const btn = $('#catStarBtn');
    const hid = $('#catStarred');
    if (hid) hid.value = isStarred ? '1' : '0';
    if (!btn) return;
    btn.classList.toggle('is-starred', Boolean(isStarred));
    btn.setAttribute('aria-pressed', isStarred ? 'true' : 'false');
    btn.innerHTML = `${isStarred ? STAR_ON_SVG : STAR_OFF_SVG}<span id="catStarLabel">${isStarred ? 'Checked' : 'Unchecked'}</span>`;
  }

  $('#catStarBtn')?.addEventListener('click', () => {
    const cur = $('#catStarred')?.value === '1';
    syncCatStarUI(!cur);
  });

  const CUSTOM_VARIANTS_KEY = 'slabmatch_custom_variants_v1';

  function loadCustomVariants() {
    try {
      const obj = JSON.parse(localStorage.getItem(CUSTOM_VARIANTS_KEY) || '{}');
      return obj && typeof obj === 'object' ? obj : {};
    } catch { return {}; }
  }

  function saveCustomVariant(stoneType, code, name) {
    if (!stoneType || !code) return;
    const all = loadCustomVariants();
    const list = Array.isArray(all[stoneType]) ? all[stoneType] : [];
    const builtIn = STONE_VARIANT_PRESETS[stoneType] || [];
    if (builtIn.some((p) => p.code === code)) return;
    const idx = list.findIndex((p) => p.code === code);
    const entry = { code, name: String(name || '').trim() };
    if (idx !== -1) list[idx] = entry;
    else list.push(entry);
    list.sort((a, b) => a.code.localeCompare(b.code));
    all[stoneType] = list;
    try { localStorage.setItem(CUSTOM_VARIANTS_KEY, JSON.stringify(all)); } catch { /* ignore */ }
  }

  function getVariantPresetsForType(stoneType) {
    const builtIn = STONE_VARIANT_PRESETS[stoneType] || [];
    const custom = loadCustomVariants()[stoneType] || [];
    const seen = new Set(builtIn.map((p) => p.code));
    return [...builtIn, ...custom.filter((p) => p && p.code && !seen.has(p.code))];
  }

  function renderCatVariantMenu(filterText) {
    const menu = $('#catVariantMenu');
    if (!menu) return;
    const stoneType = $('#catKind')?.value || '';
    const presets = getVariantPresetsForType(stoneType);
    const q = String(filterText || '').trim().toLowerCase();
    const matched = q
      ? presets.filter((p) => p.code.toLowerCase().includes(q) || (p.name || '').toLowerCase().includes(q))
      : presets;
    if (!matched.length) {
      menu.innerHTML = `<div class="cat-combo-empty">${stoneType ? 'Type a new 4-digit code (e.g. 0201 Name)' : 'Select Stone Type first'}</div>`;
      return;
    }
    menu.innerHTML = matched.map((p) => {
      const full = `${p.code}${p.name ? ' ' + p.name : ''}`;
      return `<button type="button" class="cat-combo-item" data-pick-var="${esc(full)}">` +
        `<span class="cat-combo-item-main">${esc(p.name || p.code)}</span>` +
        `<span class="cat-combo-item-code">${esc(p.code)}</span>` +
        `</button>`;
    }).join('');
    menu.querySelectorAll('[data-pick-var]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if ($('#catVariantCode')) $('#catVariantCode').value = btn.dataset.pickVar || '';
        menu.hidden = true;
        composeCatProductCode();
      });
    });
  }

  function syncCatVariantOptions(stoneType) {
    if ($('#catVariantMenu') && !$('#catVariantMenu').hidden) {
      renderCatVariantMenu($('#catVariantCode')?.value || '');
    }
  }

  $('#catVariantCode')?.addEventListener('focus', () => {
    renderCatVariantMenu($('#catVariantCode')?.value || '');
    if ($('#catVariantMenu')) $('#catVariantMenu').hidden = false;
  });
  $('#catVariantCode')?.addEventListener('input', () => {
    renderCatVariantMenu($('#catVariantCode')?.value || '');
    if ($('#catVariantMenu')) $('#catVariantMenu').hidden = false;
  });
  $('#catVariantArrow')?.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const menu = $('#catVariantMenu');
    if (!menu) return;
    if (!menu.hidden) { menu.hidden = true; return; }
    renderCatVariantMenu('');
    menu.hidden = false;
    $('#catVariantCode')?.focus();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#catSupplierCombo') && $('#catSupplierMenu')) $('#catSupplierMenu').hidden = true;
    if (!e.target.closest('#catVariantCombo') && $('#catVariantMenu')) $('#catVariantMenu').hidden = true;
    if (!e.target.closest('#catBaseColorCombo') && $('#catBaseColorMenu')) $('#catBaseColorMenu').hidden = true;
    if (!e.target.closest('#catVeinColorCombo') && $('#catVeinColorMenu')) $('#catVeinColorMenu').hidden = true;
  });

  function extractVariantDigits(raw) {
    const m = String(raw || '').trim().match(/^(\d{2,4})/);
    return m ? m[1] : '';
  }

  function syncLockedCodePrefix(kind) {
    const prefix = STONE_TYPE_CODE_MAP[kind] || '';
    const pfxEl = $('#catCodePrefix');
    if (pfxEl) {
      pfxEl.textContent = prefix ? `${prefix}-` : 'SM—';
      pfxEl.classList.toggle('is-empty', !prefix);
    }
    return prefix;
  }

  function syncFullCodeValue() {
    const kind = $('#catKind')?.value || '';
    const prefix = syncLockedCodePrefix(kind);
    const sufEl = $('#catCodeSuffix');
    const cleanSuf = (sufEl?.value || '').replace(/[^0-9-]/g, '').slice(0, 10);
    if (sufEl && sufEl.value !== cleanSuf) sufEl.value = cleanSuf;
    const full = prefix ? `${prefix}-${cleanSuf}` : '';
    if ($('#catCode')) $('#catCode').value = full;
    return full;
  }

  function composeCatProductCode() {
    const kind = $('#catKind')?.value || '';
    const prefix = syncLockedCodePrefix(kind);
    const rawVar = ($('#catVariantCode')?.value || '').trim();
    const varDigits = extractVariantDigits(rawVar);
    const seqDigits = ($('#catSeqCode')?.value || '').replace(/\D+/g, '').slice(0, 3);
    const hint = $('#catCodeHint');
    if (varDigits || seqDigits) {
      if ($('#catCodeSuffix')) $('#catCodeSuffix').value = `${varDigits}${seqDigits}`;
    }
    syncFullCodeValue();
    if (!prefix) {
      if (hint) hint.textContent = 'Select Stone Type first to lock SM01–SM07 prefix.';
      return;
    }
    const presetName = rawVar.replace(/^\d{2,4}\s*/, '').trim();
    if (hint) {
      const parts = [`${prefix} (${kind}) locked`];
      if (varDigits) parts.push(`${varDigits}${presetName ? ` ${presetName}` : ''}`);
      if (seqDigits) parts.push(`#${seqDigits}`);
      hint.textContent = `Code: ${parts.join(' · ')}`;
    }
  }

  $('#catKind')?.addEventListener('change', () => {
    syncCatVariantOptions($('#catKind')?.value || '');
    composeCatProductCode();
  });
  $('#catVariantCode')?.addEventListener('input', composeCatProductCode);
  $('#catSeqCode')?.addEventListener('input', composeCatProductCode);
  $('#catCodeSuffix')?.addEventListener('input', syncFullCodeValue);

  function syncCatTagsEnabledUI(enabled) {
    const chk = $('#catEnableTagsChk');
    const box = $('#catTagsBox');
    if (chk) chk.checked = Boolean(enabled);
    if (box) box.hidden = !enabled;
  }

  $('#catEnableTagsChk')?.addEventListener('change', (e) => {
    syncCatTagsEnabledUI(Boolean(e.target.checked));
  });

  function extractSwatchHex(tag) {
    const m = String(tag || '').match(/#[0-9A-Fa-f]{6}/);
    return m ? m[0] : '';
  }

  function renderHandbookSwatchMenu(role, filterText) {
    const menuId = role === 'base' ? '#catBaseColorMenu' : '#catVeinColorMenu';
    const inpId = role === 'base' ? '#catBaseColorIn' : '#catVeinColorIn';
    const menu = $(menuId);
    if (!menu) return;
    const q = String(filterText || '').trim().toLowerCase();
    const extra = role === 'vein'
      ? [{ name: 'Multi-color', fam: 'MIXED', hex: '#bfa066' }, { name: 'None (no veins)', fam: 'NONE', hex: '#2a2824' }]
      : [];
    const pool = [...extra, ...HANDBOOK_PALETTE];
    const matched = q
      ? pool.filter((c) => c.name.toLowerCase().includes(q) || c.fam.toLowerCase().includes(q) || c.hex.toLowerCase().includes(q))
      : pool;
    if (!matched.length) {
      menu.innerHTML = '<div class="cat-combo-empty">No matching swatch</div>';
      return;
    }
    menu.innerHTML = matched.map((c) => {
      const label = role === 'base' ? `Base: ${c.name} (${c.hex})` : `Vein: ${c.name} (${c.hex})`;
      return `<button type="button" class="cat-combo-item" data-pick-swatch="${esc(label)}">` +
        `<span style="display:flex;align-items:center;gap:8px;min-width:0"><span class="cat-combo-swatch" style="background:${esc(c.hex)}"></span><span class="cat-combo-item-main">${esc(c.name)}</span></span>` +
        `<span class="cat-combo-item-code">${esc(c.fam)}</span>` +
        `</button>`;
    }).join('');
    menu.querySelectorAll('[data-pick-swatch]').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const tag = btn.dataset.pickSwatch || '';
        if (tag && !pendingCatTags.includes(tag)) {
          pendingCatTags.push(tag);
          renderCatTagPicker();
        }
        if ($(inpId)) $(inpId).value = '';
        menu.hidden = true;
      });
    });
  }

  [['base', '#catBaseColorIn', '#catBaseColorArrow', '#catBaseColorMenu'],
   ['vein', '#catVeinColorIn', '#catVeinColorArrow', '#catVeinColorMenu']].forEach(([role, inpSel, arrSel, menuSel]) => {
    $(inpSel)?.addEventListener('focus', () => {
      renderHandbookSwatchMenu(role, $(inpSel)?.value || '');
      if ($(menuSel)) $(menuSel).hidden = false;
    });
    $(inpSel)?.addEventListener('input', () => {
      renderHandbookSwatchMenu(role, $(inpSel)?.value || '');
      if ($(menuSel)) $(menuSel).hidden = false;
    });
    $(arrSel)?.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const menu = $(menuSel);
      if (!menu) return;
      if (!menu.hidden) { menu.hidden = true; return; }
      renderHandbookSwatchMenu(role, '');
      menu.hidden = false;
      $(inpSel)?.focus();
    });
  });

  function buildMatcherTagsFromHandbook(tags) {
    if (!Array.isArray(tags) || !tags.length) return { matcherTags: null, tone: '' };
    const out = {};
    let derivedTone = '';
    const veinMatches = [];
    for (const raw of tags) {
      const t = String(raw || '').trim();
      const low = t.toLowerCase();
      if (low.startsWith('base:')) {
        const namePart = t.slice(5).replace(/\s*\(#[0-9a-f]{6}\)\s*/i, '').trim().toLowerCase();
        const pal = PALETTE_BY_NAME.get(namePart);
        if (pal) {
          if (!out.base_color) out.base_color = pal.baseKey;
          if (!derivedTone) derivedTone = pal.tone;
        }
      } else if (low.startsWith('vein:')) {
        const namePart = t.slice(5).replace(/\s*\(#[0-9a-f]{6}\)\s*/i, '').trim().toLowerCase();
        if (namePart.includes('multi')) out.vein_color = 'multi_color';
        else if (namePart.includes('none')) out.vein_color = 'none';
        else {
          const pal = PALETTE_BY_NAME.get(namePart);
          if (pal) veinMatches.push(pal.veinKey);
        }
      } else if (low.startsWith('pattern:') || low.startsWith('network:') || low.startsWith('body:')) {
        if (/brecciated|fragmented|mosaic|crystalline|block|angular/.test(low)) out.pattern_type = 'brecciated_chunky';
        else if (/spiderweb|reticulated|networked|braided/.test(low)) out.pattern_type = 'webbed_net';
        else if (/banded|striped|layered|folded|striated/.test(low)) out.pattern_type = 'banded_layered';
        else if (/clouded|mottled|landscape|swirled/.test(low)) out.pattern_type = 'cloudy_watercolor';
        else if (/speckled|granular|conglomeratic|pitted/.test(low)) out.pattern_type = 'speckled_granular';
        else if (/veined|linear|tree|flowing/.test(low)) out.pattern_type = 'linear_veined';
      } else if (low.startsWith('density:')) {
        if (/very sparse|sparse/.test(low)) out.vein_density = 'minimal';
        else if (/moderate/.test(low)) out.vein_density = 'moderate';
        else if (/dense/.test(low)) out.vein_density = 'heavy_dramatic';
      } else if (low.startsWith('direction:')) {
        if (/diagonal/.test(low)) out.vein_direction = 'diagonal';
        else if (/horizontal/.test(low)) out.vein_direction = 'horizontal';
        else if (/vertical/.test(low)) out.vein_direction = 'vertical';
        else if (/multi/.test(low)) out.vein_direction = 'chaotic_random';
      } else if (low.startsWith('distribution:')) {
        if (/uniform/.test(low)) out.color_distribution = 'uniform_base';
        else if (/gradient/.test(low)) out.color_distribution = 'soft_gradient';
        else if (/zoned/.test(low)) out.color_distribution = 'zoned_patches';
        else if (/island/.test(low)) out.color_distribution = 'high_contrast_islands';
      } else if (low.startsWith('optical:')) {
        if (/backlit|translucent \/ backlit/.test(low)) out.translucency = 'translucent_backlit';
        else if (/semi-translucent|translucent|glassy/.test(low)) out.translucency = 'semi_translucent_quartz';
        else if (/opaque/.test(low)) out.translucency = 'opaque';
      } else if (low.startsWith('contrast:')) {
        if (/low|subtle/.test(low)) out.contrast_level = 'low_subtle';
        else if (/medium/.test(low)) out.contrast_level = 'medium';
        else if (/high|bold/.test(low)) out.contrast_level = 'high_bold';
      } else if (/^(white|warm|dark|green|grey|pink|blue|gold)$/i.test(t) && !derivedTone) {
        derivedTone = t[0].toUpperCase() + t.slice(1).toLowerCase();
      }
    }
    if (!out.vein_color && veinMatches.length) {
      out.vein_color = new Set(veinMatches).size > 1 ? 'multi_color' : veinMatches[0];
    }
    return { matcherTags: Object.keys(out).length ? out : null, tone: derivedTone };
  }

  function renderCatTagPicker() {
    const list = $('#catSelectedTags');
    if (!list) return;
    if (!pendingCatTags.length) {
      list.innerHTML = '<span class="cat-tag-empty">No tags selected yet. Pick from the handbook fields above.</span>';
      return;
    }
    list.innerHTML = pendingCatTags.map((tag) => {
      const hex = extractSwatchHex(tag);
      const sw = hex ? `<span class="cat-tag-swatch" style="background:${esc(hex)}"></span>` : '';
      return `<button type="button" class="cat-tag-chip" data-cat-tag="${esc(tag)}" title="Click to remove">${sw}<span>${esc(tag)} ×</span></button>`;
    }).join('');
    list.querySelectorAll('[data-cat-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.catTag;
        const idx = pendingCatTags.indexOf(t);
        if (idx !== -1) pendingCatTags.splice(idx, 1);
        renderCatTagPicker();
      });
    });
  }

  ['#catTagVeinSel', '#catTagPatSel', '#catTagOptSel', '#catTagRelSel'].forEach((sel) => {
    $(sel)?.addEventListener('change', (e) => {
      const val = (e.target.value || '').trim();
      if (val && !pendingCatTags.includes(val)) {
        pendingCatTags.push(val);
        renderCatTagPicker();
      }
      e.target.value = '';
    });
  });

  function addCustomCatTag() {
    const inp = $('#catCustomTagInput');
    const val = (inp?.value || '').trim();
    if (!val) return;
    if (!pendingCatTags.includes(val)) pendingCatTags.push(val);
    if (inp) inp.value = '';
    renderCatTagPicker();
  }

  $('#catAddTagBtn')?.addEventListener('click', addCustomCatTag);
  $('#catCustomTagInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomCatTag();
    }
  });

  function formatCatDisplayName(it) {
    const parts = String(it?.name || '').split('|').map((s) => s.trim());
    const en = parts[0] || '';
    const zh = parts[1] || '';
    const out = [];
    if (it?.nameEnVisible !== false && en) out.push(en);
    if (it?.nameZhVisible === true && zh) out.push(zh);
    return out.join(' | ');
  }

  function renderCatAdminPhotos() {
    const box = $('#catPhotoPreview');
    if (!box) return;
    if (!pendingCatPhotos.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = pendingCatPhotos.map((u, idx) => `
      <div class="det-photo-tile${idx === 0 ? ' is-feat' : ''}" draggable="true" data-cat-pidx="${idx}">
        <img src="${esc(resolveCatImg(u))}"${catImgFallbackAttr(u)} alt="">
        <span class="det-photo-idx">${idx === 0 ? 'Cover' : idx + 1}</span>
        <div class="det-photo-ops">
          <span></span>
          <button type="button" class="det-photo-op is-del" data-rm-cat-ph="${idx}" title="Remove photo">×</button>
        </div>
      </div>`).join('');

    box.querySelectorAll('[data-rm-cat-ph]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        pendingCatPhotos.splice(Number(b.dataset.rmCatPh), 1);
        renderCatAdminPhotos();
      });
    });

    if (pendingCatPhotos.length > 1) {
      let dragFrom = -1;
      let dropTo = -1;
      let touchHoldTimer = null;
      let touchDragging = false;

      function applyCatReorder(from, to) {
        if (from < 0 || to < 0 || from === to || from >= pendingCatPhotos.length || to >= pendingCatPhotos.length) return;
        const [moved] = pendingCatPhotos.splice(from, 1);
        pendingCatPhotos.splice(to, 0, moved);
        renderCatAdminPhotos();
      }

      box.querySelectorAll('.det-photo-tile').forEach((tile) => {
        tile.addEventListener('dragstart', (e) => {
          dragFrom = Number(tile.dataset.catPidx);
          tile.classList.add('is-dragging');
          if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragFrom)); }
        });
        tile.addEventListener('dragover', (e) => {
          e.preventDefault();
          const idx = Number(tile.dataset.catPidx);
          if (idx !== dragFrom) {
            box.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
            tile.classList.add('is-drop-target');
            dropTo = idx;
          }
        });
        tile.addEventListener('dragleave', () => tile.classList.remove('is-drop-target'));
        tile.addEventListener('drop', (e) => {
          e.preventDefault();
          const toIdx = Number(tile.dataset.catPidx);
          tile.classList.remove('is-drop-target');
          applyCatReorder(dragFrom, toIdx);
          dragFrom = -1; dropTo = -1;
        });
        tile.addEventListener('dragend', () => {
          tile.classList.remove('is-dragging');
          box.querySelectorAll('.is-drop-target').forEach((el) => el.classList.remove('is-drop-target'));
          dragFrom = -1; dropTo = -1;
        });

        tile.addEventListener('touchstart', (e) => {
          if (e.target.closest('button')) return;
          const idx = Number(tile.dataset.catPidx);
          touchHoldTimer = setTimeout(() => {
            touchDragging = true;
            dragFrom = idx;
            dropTo = idx;
            tile.classList.add('is-dragging');
            if (navigator.vibrate) navigator.vibrate(15);
          }, 180);
        }, { passive: true });

        tile.addEventListener('touchmove', (e) => {
          if (!touchDragging) { clearTimeout(touchHoldTimer); return; }
          if (e.cancelable) e.preventDefault();
          const t = e.touches[0];
          const el = document.elementFromPoint(t.clientX, t.clientY)?.closest('.det-photo-tile');
          box.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
          if (el && box.contains(el)) {
            const idx = Number(el.dataset.catPidx);
            if (idx !== dragFrom) { el.classList.add('is-drop-target'); dropTo = idx; }
          }
        }, { passive: false });

        const endTouch = () => {
          clearTimeout(touchHoldTimer);
          if (!touchDragging) return;
          touchDragging = false;
          tile.classList.remove('is-dragging');
          box.querySelectorAll('.is-drop-target').forEach((n) => n.classList.remove('is-drop-target'));
          const from = dragFrom, to = dropTo;
          dragFrom = -1; dropTo = -1;
          applyCatReorder(from, to);
        };
        tile.addEventListener('touchend', endTouch);
        tile.addEventListener('touchcancel', endTouch);
      });
    }
  }

  function resetCatAdminForm() {
    $('#catAdminForm')?.reset();
    if ($('#catEditId')) $('#catEditId').value = '';
    if ($('#catCode')) $('#catCode').value = '';
    if ($('#catCodeSuffix')) $('#catCodeSuffix').value = '';
    syncLockedCodePrefix('');
    if ($('#catVariantCode')) $('#catVariantCode').value = '';
    if ($('#catSeqCode')) $('#catSeqCode').value = '';
    if ($('#catCodeHint')) $('#catCodeHint').textContent = 'Select Stone Type first to lock SM01–SM07 prefix.';
    if ($('#catW')) $('#catW').value = '300';
    if ($('#catH')) $('#catH').value = '180';
    if ($('#catAvail')) $('#catAvail').value = 'true';
    if ($('#catSupplier')) $('#catSupplier').value = '';
    syncCatStarUI(false);
    syncCatVariantOptions('');
    syncCatSupplierVisUI(false);
    syncCatSlabVisUI(false);
    syncCatNameEnVisUI(true);
    syncCatNameZhVisUI(false);
    syncCatSupplierList();
    pendingCatTags = [];
    syncCatTagsEnabledUI(false);
    renderCatTagPicker();
    if ($('#catSaveBtn')) $('#catSaveBtn').textContent = 'Save to Catalogue';
    if ($('#catAdminTitle')) $('#catAdminTitle').textContent = 'Add Catalogue Product';
    pendingCatPhotos = [];
    renderCatAdminPhotos();
  }

  function openCatalogueOverlay() {
    if (guestMode) { toast('Catalogue Manager is for team members only.'); return; }
    syncCatSupplierList();
    renderCatAdminList();
    $('#catalogueOverlay').hidden = false;
  }

  function closeCatalogueOverlay() {
    $('#catalogueOverlay').hidden = true;
  }

  function openCatEditDialog(isEdit) {
    if (!isEdit) resetCatAdminForm();
    $('#catEditDialog').hidden = false;
  }

  function closeCatEditDialog() {
    $('#catEditDialog').hidden = true;
  }

  $('#openCatAdminBtn')?.addEventListener('click', openCatalogueOverlay);
  $('#mobCatAdminTile')?.addEventListener('click', () => {
    $('#studioShell')?.classList.add('is-pane-collapsed');
    openCatalogueOverlay();
  });
  $('#catCloseBtn')?.addEventListener('click', closeCatalogueOverlay);
  $('#catNewProductBtn')?.addEventListener('click', () => openCatEditDialog(false));
  $('#catDialogCloseBtn')?.addEventListener('click', closeCatEditDialog);
  $('#catEditDialog')?.addEventListener('click', (e) => {
    if (e.target === $('#catEditDialog')) closeCatEditDialog();
  });

  function openEditCatItem(codeOrId) {
    const it = getMergedCatalogue().find((x) => x.id === codeOrId || (x.code && x.code === codeOrId));
    if (!it) return;
    const parts = (it.name || '').split('|').map((s) => s.trim());
    syncCatSupplierList();
    $('#catEditId').value = it.id;
    const mappedKind = STONE_TYPE_CODE_MAP[it.k] ? it.k : (it.k ? 'Others' : '');
    $('#catKind').value = mappedKind;
    syncLockedCodePrefix(mappedKind);
    const rawCode = String(it.code || '').trim();
    const newFmtMatch = rawCode.match(/^SM\d{2}-(\d{4})(\d{2,3})$/i);
    const legacySuf = rawCode.replace(/^SM\d{0,2}-/i, '').replace(/[^0-9-]/g, '');
    if ($('#catCodeSuffix')) $('#catCodeSuffix').value = newFmtMatch ? `${newFmtMatch[1]}${newFmtMatch[2]}` : legacySuf;
    syncFullCodeValue();
    $('#catNameEn').value = parts[0] || '';
    $('#catNameZh').value = parts[1] || '';
    $('#catSupplier').value = it.supplier || '';
    syncCatStarUI(Boolean(it.starred));
    syncCatSupplierVisUI(Boolean(it.supplierVisible));
    syncCatSlabVisUI(Boolean(it.hidden));
    syncCatNameEnVisUI(it.nameEnVisible !== false);
    syncCatNameZhVisUI(Boolean(it.nameZhVisible));
    syncCatVariantOptions(mappedKind);
    if ($('#catVariantCode')) {
      if (newFmtMatch) {
        const preset = getVariantPresetsForType(mappedKind).find((p) => p.code === newFmtMatch[1]);
        $('#catVariantCode').value = preset ? `${preset.code}${preset.name ? ' ' + preset.name : ''}` : newFmtMatch[1];
      } else {
        $('#catVariantCode').value = '';
      }
    }
    if ($('#catSeqCode')) $('#catSeqCode').value = newFmtMatch ? newFmtMatch[2] : '';
    if ($('#catCodeHint')) {
      const pfx = STONE_TYPE_CODE_MAP[mappedKind];
      $('#catCodeHint').textContent = pfx
        ? `Prefix ${pfx}- (${mappedKind}) is locked to Stone Type.`
        : 'Select Stone Type first to lock SM01–SM07 prefix.';
    }
    pendingCatTags = Array.isArray(it.tags) && it.tags.length
      ? [...it.tags]
      : (it.tone ? [it.tone] : []);
    syncCatTagsEnabledUI(pendingCatTags.length > 0);
    renderCatTagPicker();
    $('#catW').value = it.w ? String(it.w) : '';
    $('#catH').value = it.h ? String(it.h) : '';
    $('#catAvail').value = it.isMapDraftOnly ? '' : (it.available === false ? 'false' : 'true');
    pendingCatPhotos = [...(it.photos || [])];
    renderCatAdminPhotos();
    $('#catAdminTitle').textContent = it.code ? `Edit ${it.code}` : (it.fromMap ? 'Complete Map Slab Details' : 'Edit Slab');
    $('#catSaveBtn').textContent = 'Save Changes';
    openCatEditDialog(true);
  }

  async function upsertCatalogueItem(item, msg) {
    const idx = catalogueItems.findIndex((x) => x.id === item.id || (item.code && x.code === item.code));
    if (idx !== -1) catalogueItems[idx] = item;
    else catalogueItems.unshift(item);
    saveCatalogueItems();
    renderCatAdminList();
    const synced = await cloudPost({ action: 'upsert', supplier: toCloudCatalogueRow(item) });
    if (msg) toast(synced && synced.ok ? msg : 'Saved locally (will sync when online).');
  }

  function isFactoryHiddenForItem(it) {
    if (!it.supplierVisible && (it.supplier || it.sourceSupplierName)) return true;
    if (it.sourceSupplierId) {
      const sup = suppliers.find((s) => s.id === it.sourceSupplierId);
      if (sup && sup.hidden) return true;
    }
    if (it.supplier) {
      const supByName = suppliers.find((s) => s.name && s.name.toLowerCase() === it.supplier.toLowerCase());
      if (supByName && supByName.hidden) return true;
    }
    return false;
  }

  function renderCatAdminList() {
    const list = $('#catAdminList');
    const countEl = $('#catAdminCount');
    const all = getMergedCatalogue();
    const mapDrafts = all.filter((it) => it.isMapDraftOnly);
    const catalogOnly = all.filter((it) => !it.isMapDraftOnly);
    const starredCount = catalogOnly.filter((it) => it.starred).length;
    const unstarredCount = catalogOnly.length - starredCount;
    if ($('#catDDAllCnt')) $('#catDDAllCnt').textContent = String(catalogOnly.length);
    if ($('#catDDStarCnt')) $('#catDDStarCnt').textContent = String(starredCount);
    if ($('#catDDUnstarCnt')) $('#catDDUnstarCnt').textContent = String(unstarredCount);
    if ($('#catDDMapCnt')) $('#catDDMapCnt').textContent = String(mapDrafts.length);
    const q = ($('#catAdminSearch')?.value || '').trim().toLowerCase();
    const typeVal = ($('#catTypeFilter')?.value || 'all');
    const pool = catAdminFilter === 'from_map' ? mapDrafts : catalogOnly;
    const filtered = pool.filter((it) => {
      if (typeVal !== 'all') {
        const mainTypes = ['Marble', 'Granite', 'Quartzite', 'Travertine', 'Onyx', 'Limestone'];
        if (typeVal === 'Others') {
          if (mainTypes.includes(it.k)) return false;
        } else if (it.k !== typeVal) {
          return false;
        }
      }
      if (catAdminFilter === 'starred' && !it.starred) return false;
      if (catAdminFilter === 'unstarred' && it.starred) return false;
      if (catAdminFilter === 'custom' && !it.isOverridden) return false;
      if (catAdminFilter === 'has_sup' && !it.supplier) return false;
      if (catAdminFilter === 'hidden_slab' && !it.hidden) return false;
      if (catAdminFilter === 'hidden_factory' && !isFactoryHiddenForItem(it)) return false;
      if (q && ![it.code, it.name, it.k, it.tone, ...(it.tags || []), it.supplier, it.sourceSupplierName].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    if (countEl) {
      countEl.textContent = catAdminFilter === 'from_map'
        ? `${filtered.length} of ${mapDrafts.length} map photos`
        : `${filtered.length} of ${catalogOnly.length} products`;
    }
    if (!list) return;
    if (!filtered.length) {
      list.innerHTML = '<p class="f-note" style="grid-column:1/-1">No matching catalogue products.</p>';
      return;
    }
    list.innerHTML = filtered.map((it) => {
      const cover = it.photos[0] || '';
      const coverSrc = resolveCatImg(cover);
      const displayCode = it.code || 'FROM MAP';
      const shownName = formatCatDisplayName(it);
      const displayName = shownName || (it.name ? 'Name hidden' : 'Untitled slab (fill details)');
      const dims = (it.w && it.h) ? `${it.w}×${it.h} cm` : 'Size not set';
      const subParts = [it.k || 'Type not set', it.tone || 'Tone not set', dims];
      const facHidden = isFactoryHiddenForItem(it);
      const facName = it.supplier || it.sourceSupplierName || '';
      return `
      <div class="gal-card${it.hidden ? ' is-hidden' : ''}">
        <div class="gal-media" data-cat-lb="${esc(it.id)}" title="Click to view all ${it.photos.length} photo(s)">
          ${coverSrc
            ? `<img src="${esc(coverSrc)}"${catImgFallbackAttr(cover)} alt="${esc(displayName)}" loading="lazy">`
            : '<div class="gal-media-empty">No photo</div>'}
          <button type="button" class="gal-star-btn${it.starred ? ' is-starred' : ''}" data-cat-star="${esc(it.id)}" aria-pressed="${it.starred ? 'true' : 'false'}" title="${it.starred ? 'Checked (click to remove star)' : 'Unchecked (click to star)'}">${it.starred ? STAR_ON_SVG : STAR_OFF_SVG}</button>
          <span class="gal-cnt">${it.photos.length} photo${it.photos.length === 1 ? '' : 's'}</span>
          ${it.hidden ? '<span class="gal-hidden-badge">Hidden</span>' : ''}
        </div>
        <div class="gal-body">
          <div class="gal-cat">${esc(displayCode)}${it.code && it.fromMap ? ' · FROM MAP' : ''}${it.isOverridden && it.isBuiltIn ? ' · EDITED' : (!it.isBuiltIn && !it.fromMap ? ' · NEW' : '')}${it.available === false ? ' · UNAVAILABLE' : ''}</div>
          <div class="gal-name" title="${esc(displayName)}">${shownName ? esc(shownName) : `<em style="color:var(--mu)">${esc(displayName)}</em>`}</div>
          <div class="gal-sub">${esc(subParts.join(' · '))}</div>
          ${(it.tags && it.tags.length) ? `<div class="cat-card-tags">${it.tags.slice(0, 5).map((t) => `<span class="cat-card-tag">${esc(t)}</span>`).join('')}${it.tags.length > 5 ? `<span class="cat-card-tag">+${it.tags.length - 5}</span>` : ''}</div>` : ''}
          <div class="cat-admin-sup">
            <button type="button" class="cat-eye-btn${it.supplierVisible ? ' is-vis' : ''}" data-cat-eye="${esc(it.id)}" title="${it.supplierVisible ? 'Click to hide factory name' : 'Click to reveal factory name'}">${it.supplierVisible ? EYE_ON_SVG : EYE_OFF_SVG}</button>
            <span>Factory: ${it.supplierVisible ? (facName ? esc(facName) : '<em>Not set</em>') : `<em>Hidden${facHidden && facName ? ' (Factory hidden)' : ''}</em>`}</span>
          </div>
          <div class="cat-admin-ops">
            <button type="button" class="btn is-sm" data-cat-edit="${esc(it.id)}">Edit</button>
            <button type="button" class="btn is-sm" data-cat-hide="${esc(it.id)}">${it.hidden ? 'Show Slab' : 'Hide Slab'}</button>
            ${!it.isBuiltIn && !it.isMapDraftOnly
              ? `<button type="button" class="btn is-sm is-danger" data-cat-del="${esc(it.id)}">Delete</button>`
              : (it.isOverridden && it.isBuiltIn ? `<button type="button" class="btn is-sm" data-cat-reset="${esc(it.id)}" title="Revert edits to default">Reset</button>` : '')}
          </div>
        </div>
      </div>`;
    }).join('');

    list.querySelectorAll('[data-cat-star]').forEach((b) => {
      b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const it = getMergedCatalogue().find((x) => x.id === b.dataset.catStar);
        if (!it) return;
        const nextStar = !it.starred;
        const updated = normCatalogueRow({ ...it, starred: nextStar, isMapDraftOnly: false });
        await upsertCatalogueItem(updated, nextStar ? 'Marked as checked ★ (internal only).' : 'Star removed.');
      });
    });

    list.querySelectorAll('[data-cat-lb]').forEach((el) => {
      el.addEventListener('click', () => {
        const it = getMergedCatalogue().find((x) => x.id === el.dataset.catLb);
        if (!it || !it.photos.length) return;
        const lbName = formatCatDisplayName(it) || it.code || 'Slab';
        openLightbox(
          it.photos.map((u, i) => ({ type: 'image', url: resolveCatImg(u), supId: it.id, caption: `${it.code} · ${lbName} (${i + 1}/${it.photos.length})` })),
          0
        );
      });
    });

    list.querySelectorAll('[data-cat-edit]').forEach((b) => {
      b.addEventListener('click', () => openEditCatItem(b.dataset.catEdit));
    });
    list.querySelectorAll('[data-cat-eye]').forEach((b) => {
      b.addEventListener('click', async () => {
        const it = getMergedCatalogue().find((x) => x.id === b.dataset.catEye);
        if (!it) return;
        const nextVis = !it.supplierVisible;
        const updated = normCatalogueRow({ ...it, supplierVisible: nextVis, isMapDraftOnly: false });
        await upsertCatalogueItem(updated, nextVis ? 'Factory name shown (internal only).' : 'Factory name hidden.');
      });
    });
    list.querySelectorAll('[data-cat-hide]').forEach((b) => {
      b.addEventListener('click', async () => {
        const it = getMergedCatalogue().find((x) => x.id === b.dataset.catHide);
        if (!it) return;
        const updated = normCatalogueRow({ ...it, hidden: !it.hidden, isMapDraftOnly: false });
        await upsertCatalogueItem(updated, updated.hidden ? 'Hidden from public catalogue.' : 'Visible on public catalogue.');
      });
    });
    list.querySelectorAll('[data-cat-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        const it = catalogueItems.find((x) => x.id === b.dataset.catDel);
        if (!it || !confirm(`Delete "${it.name}" from catalogue?`)) return;
        catalogueItems = catalogueItems.filter((x) => x.id !== it.id);
        saveCatalogueItems();
        renderCatAdminList();
        await cloudPost({ action: 'delete', id: it.id });
        toast('Deleted from catalogue.');
      });
    });
    list.querySelectorAll('[data-cat-reset]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.dataset.catReset;
        if (!confirm('Revert this built-in product back to default?')) return;
        catalogueItems = catalogueItems.filter((x) => x.id !== id);
        saveCatalogueItems();
        renderCatAdminList();
        await cloudPost({ action: 'delete', id });
        toast('Reverted to default.');
      });
    });
  }

  $('#catAdminSearch')?.addEventListener('input', renderCatAdminList);

  function closeToolbarDropdowns(exceptId) {
    ['catFilterDD', 'catTypeDD'].forEach((id) => {
      if (id === exceptId) return;
      const wrap = $(`#${id}`);
      const menu = $(`#${id}Menu`);
      const btn = $(`#${id}Btn`);
      if (wrap) wrap.classList.remove('is-open');
      if (menu) menu.hidden = true;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
  }

  function wireToolbarDropdown(id, onPick) {
    const wrap = $(`#${id}`);
    const btn = $(`#${id}Btn`);
    const menu = $(`#${id}Menu`);
    const lbl = $(`#${id}Label`);
    if (!wrap || !btn || !menu) return;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = menu.hidden;
      closeToolbarDropdowns(willOpen ? id : null);
      menu.hidden = !willOpen;
      wrap.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    menu.querySelectorAll('.cat-dd-opt').forEach((opt) => {
      opt.addEventListener('click', () => {
        menu.querySelectorAll('.cat-dd-opt').forEach((o) => o.classList.toggle('is-active', o === opt));
        const text = opt.querySelector('span')?.textContent || opt.textContent.trim();
        if (lbl) lbl.textContent = text;
        closeToolbarDropdowns();
        onPick(opt);
      });
    });
  }

  wireToolbarDropdown('catFilterDD', (opt) => {
    catAdminFilter = opt.dataset.ddFilter || 'all';
    renderCatAdminList();
  });

  wireToolbarDropdown('catTypeDD', (opt) => {
    if ($('#catTypeFilter')) $('#catTypeFilter').value = opt.dataset.ddType || 'all';
    renderCatAdminList();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.cat-dd')) closeToolbarDropdowns();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeToolbarDropdowns();
  });

  $('#catAddPhotosBtn')?.addEventListener('click', () => $('#catPhotoInput')?.click());
  $('#catPhotoInput')?.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    toast(`Uploading ${files.length} slab photo(s)…`);
    for (const f of files) {
      const url = await uploadMediaFile(f);
      if (url) pendingCatPhotos.push(url);
    }
    renderCatAdminPhotos();
  });

  $('#catCancelBtn')?.addEventListener('click', () => { resetCatAdminForm(); closeCatEditDialog(); });

  $('#catAdminForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const en = ($('#catNameEn').value || '').trim();
    const zh = ($('#catNameZh').value || '').trim();
    const stoneKind = $('#catKind').value || '';
    const prefix = STONE_TYPE_CODE_MAP[stoneKind] || '';
    const suffix = ($('#catCodeSuffix')?.value || '').replace(/[^0-9-]/g, '').trim();
    if (!stoneKind || !prefix) { toast('Please select a Stone Type first so the SM01–SM07 prefix is locked.'); return; }
    if (!suffix) { toast('Please enter the numeric product code after ' + prefix + '-.'); return; }
    const code = `${prefix}-${suffix}`.toUpperCase();
    if (!en) { toast('Please enter an English stone name.'); return; }
    if (!pendingCatPhotos.length) { toast('Please upload at least 1 slab photo.'); return; }

    const editId = $('#catEditId').value;
    const existing = editId ? getMergedCatalogue().find((x) => x.id === editId) : null;
    if ($('#catSaveVariantChk')?.checked && stoneKind) {
      const rawVar = ($('#catVariantCode')?.value || '').trim();
      const varCode = extractVariantDigits(rawVar);
      if (varCode) {
        const varLabel = rawVar.replace(/^\d{2,4}\s*/, '').trim() || en;
        saveCustomVariant(stoneKind, varCode, varLabel);
      }
    }
    const tagsEnabled = $('#catEnableTagsChk') ? $('#catEnableTagsChk').checked : true;
    const finalTags = tagsEnabled ? [...pendingCatTags] : [];
    const mapped = buildMatcherTagsFromHandbook(finalTags);
    const derivedTone = mapped.tone || (existing ? (existing.tone || '') : '');
    const item = normCatalogueRow({
      id: editId || ('cat-' + Date.now()),
      code,
      name: zh ? `${en} | ${zh}` : en,
      k: stoneKind,
      tone: derivedTone,
      tags: finalTags,
      matcherTags: mapped.matcherTags,
      starred: $('#catStarred')?.value === '1',
      w: parseInt($('#catW').value, 10) || 0,
      h: parseInt($('#catH').value, 10) || 0,
      available: $('#catAvail').value !== 'false',
      nameEnVisible: $('#catNameEnVis')?.value !== '0',
      nameZhVisible: $('#catNameZhVis')?.value === '1',
      supplier: ($('#catSupplier')?.value || '').trim(),
      supplierVisible: $('#catSupplierVis')?.value === '1',
      photos: [...pendingCatPhotos],
      hidden: $('#catHidden')?.value === '1',
      fromMap: existing ? Boolean(existing.fromMap) : false,
      sourceSupplierId: existing ? (existing.sourceSupplierId || '') : '',
      sourceSupplierName: existing ? (existing.sourceSupplierName || '') : '',
      isMapDraftOnly: false
    });

    resetCatAdminForm();
    closeCatEditDialog();
    await upsertCatalogueItem(item, editId ? 'Updated & live on slabmatch.online!' : 'Added & live on slabmatch.online!');
  });

  /* ==== MANDATORY FULL-SCREEN LOGIN GATE & INIT ==== */
  let studioBooted = false;
  function bootStudio() {
    if (studioBooted) return;
    studioBooted = true;
    catalogueItems = loadCatalogueItems();
    syncNextCodeInputs();
    applyGuestModeUI();
    if (galGuestView) openGalleryOverlay();
    loadAMapSDK();
    cloudFetchSuppliers(false);
  }
  function showLoginGate() {
    const gate = $('#loginGate');
    if (!gate) return;
    if ($('#gateErr')) $('#gateErr').hidden = true;
    if ($('#gatePass')) { $('#gatePass').value = ''; $('#gatePass').type = 'password'; }
    gate.hidden = false;
    setTimeout(() => $('#gatePass')?.focus(), 60);
  }
  $('#gatePassToggle')?.addEventListener('click', () => {
    const inp = $('#gatePass');
    const btn = $('#gatePassToggle');
    if (!inp || !btn) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.innerHTML = show ? EYE_ON_SVG : EYE_OFF_SVG;
    const svg = btn.querySelector('svg');
    if (svg) { svg.setAttribute('width', '16'); svg.setAttribute('height', '16'); }
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    inp.focus();
  });
  $('#loginGateForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = ($('#gateEmail')?.value || '').trim();
    const pass = $('#gatePass')?.value || '';
    const errEl = $('#gateErr');
    const btn = $('#gateSubmitBtn');
    if (errEl) errEl.hidden = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Signing in…'; }
    try {
      const res = await cloudPost({ action: 'login', email, password: pass });
      if ((res && res.ok) || pass === FALLBACK_TEAM_PASS || pass === GUEST_UNLOCK_PASS) {
        authUser = { email: email || 'team@slabmatch.com', role: 'team' };
        try { localStorage.setItem(AUTH_KEY, JSON.stringify(authUser)); } catch { /* ignore */ }
        guestMode = false;
        try { localStorage.removeItem(GUEST_KEY); } catch { /* ignore */ }
        if ($('#loginGate')) $('#loginGate').hidden = true;
        bootStudio();
        syncAccountStatusUI();
        toast('Signed in.');
      } else {
        if (errEl) { errEl.textContent = 'Invalid email or password.'; errEl.hidden = false; }
        $('#gatePass')?.select();
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Sign In'; }
    }
  });

  if (authUser && authUser.email) {
    if ($('#loginGate')) $('#loginGate').hidden = true;
    bootStudio();
  } else {
    showLoginGate();
  }
})();
