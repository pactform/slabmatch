(() => {
  'use strict';

  const STORAGE_KEY = 'slabmatch_suppliers_v1';
  const CLOUD_API_URL = 'https://re-sourcedesign.com/slabmatch-api/api.php';
  const GAODE_CFG_KEY = 'slabmatch_gaode_cfg_v1';
  const DEFAULT_GAODE_CFG = {
    key: 'e60c498184f4c1fab125f5ee8cd1b77b',
    jscode: '5868bd7f7d67e9880e2a36401a72337e'
  };

  function loadGaodeCfg() {
    try {
      const raw = localStorage.getItem(GAODE_CFG_KEY);
      if (!raw) return { ...DEFAULT_GAODE_CFG };
      const parsed = JSON.parse(raw);
      return {
        key: (parsed && typeof parsed.key === 'string' && parsed.key.trim()) ? parsed.key.trim() : DEFAULT_GAODE_CFG.key,
        jscode: (parsed && typeof parsed.jscode === 'string' && parsed.jscode.trim()) ? parsed.jscode.trim() : DEFAULT_GAODE_CFG.jscode
      };
    } catch {
      return { ...DEFAULT_GAODE_CFG };
    }
  }

  let gaodeCfg = loadGaodeCfg();
  let amapLoadPromise = null;

  function loadAMapSDK() {
    if (!gaodeCfg.key) return Promise.resolve(null);
    if (window.AMap && window.AMap.Geocoder) return Promise.resolve(window.AMap);
    if (amapLoadPromise) return amapLoadPromise;
    amapLoadPromise = new Promise((resolve) => {
      window._AMapSecurityConfig = { securityJsCode: gaodeCfg.jscode || '' };
      const s = document.createElement('script');
      s.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(gaodeCfg.key)}&plugin=AMap.Geocoder,AMap.PlaceSearch`;
      s.async = true;
      s.onload = () => resolve(window.AMap || null);
      s.onerror = () => { amapLoadPromise = null; resolve(null); };
      document.head.appendChild(s);
    });
    return amapLoadPromise;
  }

  const CATEGORIES = {
    marble:      { label: 'Marble',     full: 'Marble Slabs',          code: '01', color: '#bfa066' },
    granite:     { label: 'Granite',    full: 'Granite Slabs',         code: '02', color: '#8a97a6' },
    travertine:  { label: 'Travertine', full: 'Travertine & Limestone',code: '03', color: '#d49a5a' },
    quartzite:   { label: 'Quartzite',  full: 'Quartzite & Onyx',      code: '04', color: '#3e9f82' },
    fabrication: { label: 'CNC',        full: 'CNC & Fabrication',     code: '05', color: '#d96387' },
    mosaic:      { label: 'Mosaics',    full: 'Mosaics & Inlay',       code: '06', color: '#9872d6' },
    quarry:      { label: 'Quarry',     full: 'Block Yard / Quarry',   code: '07', color: '#528cd9' }
  };

  const DEFAULT_SUPPLIERS = [
    {
      id: 'sm-seed-1',
      name: 'Yunfu Classic Marble Yard',
      code: '01-0001',
      category: 'marble',
      contact: 'Mr. Chen · WeChat: yfmarble01',
      address: 'G324 Stone Industrial Corridor, Yuncheng, Yunfu, Guangdong',
      lat: 22.9285,
      lng: 112.0445,
      notes: 'Calacatta Gold, Carrara White, 20mm bookmatched slab lots'
    },
    {
      id: 'sm-seed-2',
      name: 'Yunfu Luxury Quartzite & Onyx Hub',
      code: '04-0002',
      category: 'quartzite',
      contact: 'Ms. Lin · +86 138 0000 1024',
      address: 'Hekou Stone Trade Zone, Yunfu, Guangdong',
      lat: 22.9122,
      lng: 112.0910,
      notes: 'Backlit onyx, Verde Alpi, exotic quartzite slabs'
    },
    {
      id: 'sm-seed-3',
      name: 'Foshan Waterjet & CNC Stone Works',
      code: '05-0003',
      category: 'fabrication',
      contact: 'Workshop Lead · WeChat: fscncstone',
      address: 'Chancheng District, Foshan, Guangdong',
      lat: 23.0218,
      lng: 113.1214,
      notes: 'Curved panels, fluted carving, brass inlay & mitered lamination'
    },
    {
      id: 'sm-seed-4',
      name: 'Shunde Travertine & Limestone Depot',
      code: '03-0004',
      category: 'travertine',
      contact: 'Sales Desk · +86 139 0000 3310',
      address: 'Lecong, Shunde, Foshan, Guangdong',
      lat: 22.9570,
      lng: 113.0955,
      notes: 'Ivory travertine, Roman honed slabs, vein-cut & cross-cut'
    },
    {
      id: 'sm-seed-5',
      name: 'Foshan Stone Mosaics & Marquetry Studio',
      code: '06-0005',
      category: 'mosaic',
      contact: 'Design Team · WeChat: fsmosaic',
      address: 'Nanhai District, Foshan, Guangdong',
      lat: 23.0585,
      lng: 113.1490,
      notes: 'Herringbone marble mosaics, custom floor medallions, dry-lay QC'
    },
    {
      id: 'sm-seed-6',
      name: 'Guangzhou Architectural Granite Supply',
      code: '02-0006',
      category: 'granite',
      contact: 'Export Team · +86 136 0000 8821',
      address: 'Panyu District, Guangzhou, Guangdong',
      lat: 22.9389,
      lng: 113.3842,
      notes: 'Flamed & honed granite slabs, exterior cladding & paving'
    },
    {
      id: 'sm-seed-7',
      name: 'Fujian Coastal Stone Block Yard',
      code: '07-0007',
      category: 'quarry',
      contact: 'Block Sourcing · WeChat: fjblocks',
      address: 'Nan\'an, Quanzhou, Fujian',
      lat: 24.6960,
      lng: 118.4310,
      notes: 'Raw imported quarry blocks, gangsaw cutting & full-scale dry-lay'
    }
  ];

  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let suppliers = loadSuppliers();
  let activeCatFilter = 'all';
  let activePaneView = 'list';
  let selectedId = null;
  let pendingQuickItems = [];
  let tempDropPin = null;
  let markerById = new Map();

  function loadSuppliers() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_SUPPLIERS.map((s) => ({ ...s }));
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length ? parsed : DEFAULT_SUPPLIERS.map((s) => ({ ...s }));
    } catch {
      return DEFAULT_SUPPLIERS.map((s) => ({ ...s }));
    }
  }

  function saveSuppliers() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(suppliers)); } catch { /* ignore */ }
  }

  async function cloudFetchSuppliers() {
    try {
      const res = await fetch(CLOUD_API_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.suppliers)) {
        if (data.suppliers.length) {
          suppliers = data.suppliers;
          saveSuppliers();
          renderAll();
          fitAllMarkers();
        } else if (suppliers.length) {
          /* First-time seed into empty cloud DB */
          cloudPost({ action: 'bulk_upsert', suppliers });
        }
      }
    } catch { /* offline or api.php not uploaded yet: stay on localStorage */ }
  }

  async function cloudPost(payload) {
    try {
      const res = await fetch(CLOUD_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data && data.ok);
    } catch {
      return false;
    }
  }

  function toast(msg) {
    const el = $('#smToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('is-on'), 2600);
  }

  function nextSeqForCategory(catKey) {
    const codePrefix = (CATEGORIES[catKey] || CATEGORIES.marble).code;
    let maxNum = 0;
    suppliers.forEach((s) => {
      const m = String(s.code || '').match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return { catCode: codePrefix, seqCode: String(maxNum + 1).padStart(4, '0') };
  }

  function syncNextCodeInputs() {
    if ($('#editId').value) return;
    const cat = $('#supCategory').value;
    const { catCode, seqCode } = nextSeqForCategory(cat);
    $('#supCatCode').value = catCode;
    $('#supSeqCode').value = seqCode;
  }

  /* Pane Switching (no blocking modals!) */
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
      resetManualForm();
      setPaneView('list');
    });
  });

  $('#headAddBtn')?.addEventListener('click', () => {
    resetManualForm();
    $('#addModalTitle').textContent = 'Add Stone Supplier';
    setPaneView('manual');
    $('#supName').focus();
  });

  /* Minimalist Circular Pin with Crisp White Ring */
  function createPinIcon(catKey, isSelected) {
    const color = (CATEGORIES[catKey] || CATEGORIES.marble).color;
    const size = isSelected ? 22 : 16;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size + 8}" height="${size + 8}" viewBox="0 0 28 28">
      <circle cx="14" cy="14" r="${isSelected ? 10 : 8.5}" fill="${color}" stroke="#ffffff" stroke-width="${isSelected ? 3.2 : 2.5}" style="filter:drop-shadow(0 2px 6px rgba(0,0,0,0.4))"/>
    </svg>`;
    return L.divIcon({
      className: 'sm-dot-pin',
      html: svg,
      iconSize: [size + 8, size + 8],
      iconAnchor: [(size + 8) / 2, (size + 8) / 2],
      popupAnchor: [0, -(size + 8) / 2]
    });
  }

  /* Map Tiles: Detailed (Gaode) / Dark (Carto Dark Matter) / Satellite (Gaode) */
  const layers = {
    detailed: L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      attribution: '&copy; AutoNavi · SlabMatch'
    }),
    dark: L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO · SlabMatch'
    }),
    satellite: L.layerGroup([
      L.tileLayer('https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}', {
        subdomains: ['1', '2', '3', '4'],
        maxZoom: 18,
        attribution: '&copy; AutoNavi Satellite · SlabMatch'
      }),
      L.tileLayer('https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}', {
        subdomains: ['1', '2', '3', '4'],
        maxZoom: 18
      })
    ])
  };
  let activeBaseLayer = layers.detailed;

  const map = L.map('supplierMap', {
    center: [23.02, 113.12],
    zoom: 9,
    layers: [activeBaseLayer],
    zoomControl: true
  });

  $('#mapLayerSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-layer]');
    if (!btn) return;
    const key = btn.dataset.layer;
    if (!layers[key] || layers[key] === activeBaseLayer) return;
    map.removeLayer(activeBaseLayer);
    activeBaseLayer = layers[key];
    map.addLayer(activeBaseLayer);
    $('#mapLayerSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
  });

  const plainLayer = L.layerGroup().addTo(map);
  const clusterLayer = typeof L.markerClusterGroup === 'function'
    ? L.markerClusterGroup({ maxClusterRadius: 48, showCoverageOnHover: false })
    : L.layerGroup();

  function getFilteredSuppliers() {
    const q = ($('#dirSearch').value || '').trim().toLowerCase();
    return suppliers.filter((s) => {
      if (activeCatFilter !== 'all' && s.category !== activeCatFilter) return false;
      if (!q) return true;
      const hay = `${s.name} ${s.code || ''} ${s.address || ''} ${s.contact || ''} ${s.notes || ''} ${(CATEGORIES[s.category] || {}).full || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderMarkers() {
    plainLayer.clearLayers();
    clusterLayer.clearLayers();
    markerById.clear();

    const useCluster = $('#clusterToggle').checked;
    if (useCluster) {
      if (map.hasLayer(plainLayer)) map.removeLayer(plainLayer);
      if (!map.hasLayer(clusterLayer)) map.addLayer(clusterLayer);
    } else {
      if (map.hasLayer(clusterLayer)) map.removeLayer(clusterLayer);
      if (!map.hasLayer(plainLayer)) map.addLayer(plainLayer);
    }

    const targetLayer = useCluster ? clusterLayer : plainLayer;
    getFilteredSuppliers().forEach((s) => {
      if (!Number.isFinite(Number(s.lat)) || !Number.isFinite(Number(s.lng))) return;
      const cat = CATEGORIES[s.category] || CATEGORIES.marble;
      const marker = L.marker([Number(s.lat), Number(s.lng)], {
        icon: createPinIcon(s.category, s.id === selectedId)
      });

      const amapUrl = `https://uri.amap.com/marker?position=${encodeURIComponent(s.lng + ',' + s.lat)}&name=${encodeURIComponent(s.name)}`;
      const gmapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.lat + ',' + s.lng)}`;

      marker.bindPopup(`
        <div class="sm-pop-cat">${esc(cat.full)}${s.code ? ' · ' + esc(s.code) : ''}</div>
        <h3 class="sm-pop-name">${esc(s.name)}</h3>
        <div class="sm-pop-meta">
          ${s.address ? `<div><strong>Address:</strong> ${esc(s.address)}</div>` : ''}
          ${s.contact ? `<div><strong>Contact:</strong> ${esc(s.contact)}</div>` : ''}
          ${s.notes ? `<div><strong>Stones:</strong> ${esc(s.notes)}</div>` : ''}
          <div><strong>Coords:</strong> ${Number(s.lat).toFixed(5)}, ${Number(s.lng).toFixed(5)}</div>
        </div>
        <div class="sm-pop-actions">
          <button type="button" class="sm-pop-btn" data-pop-edit="${esc(s.id)}">Edit</button>
          <a class="sm-pop-btn" href="${amapUrl}" target="_blank" rel="noopener">Amap ↗</a>
          <a class="sm-pop-btn" href="${gmapUrl}" target="_blank" rel="noopener">Google ↗</a>
          <button type="button" class="sm-pop-btn is-del" data-pop-del="${esc(s.id)}">Delete</button>
        </div>
      `);
      marker.on('click', () => {
        selectedId = s.id;
        renderDirectory();
      });
      targetLayer.addLayer(marker);
      markerById.set(s.id, marker);
    });
  }

  function renderCategoryPills() {
    const wrap = $('#catFilterPills');
    const items = [
      `<button type="button" class="atlas-cat${activeCatFilter === 'all' ? ' is-active' : ''}" data-cat="all">All</button>`
    ];
    Object.entries(CATEGORIES).forEach(([key, cfg]) => {
      items.push(
        `<button type="button" class="atlas-cat${activeCatFilter === key ? ' is-active' : ''}" data-cat="${key}"><i style="background:${cfg.color}"></i>${esc(cfg.label)}</button>`
      );
    });
    wrap.innerHTML = items.join('');
  }

  function renderDirectory() {
    const filtered = getFilteredSuppliers();
    $('#supCount').textContent = String(filtered.length);
    const list = $('#dirList');
    if (!filtered.length) {
      list.innerHTML = '<p class="f-note" style="padding:14px 8px">No stone suppliers match your filter.</p>';
      return;
    }
    list.innerHTML = filtered.map((s) => {
      const cat = CATEGORIES[s.category] || CATEGORIES.marble;
      return `
        <div class="atlas-row-item${s.id === selectedId ? ' is-selected' : ''}" data-sup-id="${esc(s.id)}" role="button" tabindex="0">
          <span class="atlas-row-bar" style="background:${cat.color}"></span>
          <div class="atlas-row-top">
            <span class="atlas-row-name">${esc(s.name)}</span>
            ${s.code ? `<span class="atlas-row-code">${esc(s.code)}</span>` : ''}
          </div>
          <div class="atlas-row-sub">${esc(s.notes || s.address || cat.full)}</div>
        </div>
      `;
    }).join('');
  }

  function renderAll() {
    renderCategoryPills();
    renderDirectory();
    renderMarkers();
    syncNextCodeInputs();
  }

  function fitAllMarkers() {
    const pts = getFilteredSuppliers()
      .filter((s) => Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)))
      .map((s) => [Number(s.lat), Number(s.lng)]);
    if (!pts.length) { map.setView([23.02, 113.12], 9); return; }
    if (pts.length === 1) { map.flyTo(pts[0], 13, { duration: 0.7 }); return; }
    map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 13 });
  }

  /* Click anywhere on map -> drop temporary pin & switch side pane smoothly to Add Supplier (without blocking the map!) */
  map.on('click', (e) => {
    const lat = Number(e.latlng.lat.toFixed(6));
    const lng = Number(e.latlng.lng.toFixed(6));
    if (tempDropPin) map.removeLayer(tempDropPin);
    tempDropPin = L.circleMarker([lat, lng], {
      radius: 8, color: '#bfa066', weight: 2, fillColor: '#11100e', fillOpacity: 0.9, dashArray: '3 3'
    }).addTo(map);
    $('#supLat').value = lat;
    $('#supLng').value = lng;
    if (activePaneView !== 'manual') {
      $('#addModalTitle').textContent = 'Add Stone Supplier';
      setPaneView('manual');
    }
    toast(`Pinned ${lat.toFixed(4)}, ${lng.toFixed(4)}`);
  });

  /* Popup Edit / Delete */
  document.addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-pop-edit]');
    if (editBtn) {
      const target = suppliers.find((s) => s.id === editBtn.dataset.popEdit);
      if (target) startEdit(target);
      return;
    }
    const delBtn = e.target.closest('[data-pop-del]');
    if (delBtn) {
      const id = delBtn.dataset.popDel;
      const target = suppliers.find((s) => s.id === id);
      if (!target) return;
      suppliers = suppliers.filter((s) => s.id !== id);
      if (selectedId === id) selectedId = null;
      saveSuppliers();
      cloudPost({ action: 'delete', id });
      map.closePopup();
      renderAll();
      toast(`Removed ${target.name}`);
    }
  });

  function startEdit(s) {
    $('#editId').value = s.id;
    $('#supName').value = s.name || '';
    const parts = String(s.code || '').split('-');
    $('#supCatCode').value = parts[0] || (CATEGORIES[s.category] || CATEGORIES.marble).code;
    $('#supSeqCode').value = parts[1] || '';
    $('#supCategory').value = s.category || 'marble';
    $('#supContact').value = s.contact || '';
    $('#supAddress').value = s.address || '';
    $('#supLat').value = s.lat;
    $('#supLng').value = s.lng;
    $('#supNotes').value = s.notes || '';
    $('#saveSupBtn').textContent = 'Update Supplier';
    $('#cancelEditBtn').hidden = false;
    $('#addModalTitle').textContent = 'Edit Supplier';
    setPaneView('manual');
  }

  function resetManualForm() {
    $('#manualForm').reset();
    $('#editId').value = '';
    $('#saveSupBtn').textContent = 'Save Supplier';
    $('#cancelEditBtn').hidden = true;
    if (tempDropPin) { map.removeLayer(tempDropPin); tempDropPin = null; }
    syncNextCodeInputs();
  }

  $('#manualForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#supName').value.trim();
    const lat = parseFloat($('#supLat').value);
    const lng = parseFloat($('#supLng').value);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast('Enter supplier name and valid coordinates');
      return;
    }
    const c1 = $('#supCatCode').value.trim(), c2 = $('#supSeqCode').value.trim();
    const record = {
      id: $('#editId').value || `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      code: c1 && c2 ? `${c1}-${c2}` : (c1 || c2 || ''),
      category: $('#supCategory').value,
      contact: $('#supContact').value.trim(),
      address: $('#supAddress').value.trim(),
      lat,
      lng,
      notes: $('#supNotes').value.trim()
    };
    const idx = suppliers.findIndex((x) => x.id === record.id);
    if (idx >= 0) { suppliers[idx] = record; toast(`Updated ${record.name}`); }
    else { suppliers.unshift(record); toast(`Added ${record.name}`); }
    selectedId = record.id;
    saveSuppliers();
    cloudPost({ action: 'upsert', supplier: record });
    resetManualForm();
    setPaneView('list');
    renderAll();
    map.flyTo([record.lat, record.lng], 13, { duration: 0.7 });
    setTimeout(() => { const mk = markerById.get(record.id); if (mk && mk.openPopup) mk.openPopup(); }, 750);
  });

  $('#cancelEditBtn').addEventListener('click', () => { resetManualForm(); setPaneView('list'); });
  $('#supCategory').addEventListener('change', syncNextCodeInputs);

  /* Geocoding: Gaode (AMap) Geocoder + PlaceSearch first, OpenStreetMap Nominatim fallback */
  async function geocodeWithGaode(query) {
    const AMap = await loadAMapSDK();
    if (!AMap) return null;

    const byAddr = await new Promise((resolve) => {
      try {
        const geocoder = new AMap.Geocoder({ extensions: 'base' });
        geocoder.getLocation(query, (status, result) => {
          const loc = status === 'complete' && result && result.geocodes && result.geocodes[0] && result.geocodes[0].location;
          if (loc) resolve({ lat: Number(loc.lat), lng: Number(loc.lng), address: result.geocodes[0].formattedAddress || '', source: 'Gaode' });
          else resolve(null);
        });
      } catch { resolve(null); }
    });
    if (byAddr) return byAddr;

    return new Promise((resolve) => {
      try {
        const ps = new AMap.PlaceSearch({ pageSize: 1 });
        ps.search(query, (status, result) => {
          const poi = status === 'complete' && result && result.poiList && result.poiList.pois && result.poiList.pois[0];
          if (poi && poi.location) {
            resolve({ lat: Number(poi.location.lat), lng: Number(poi.location.lng), address: poi.address || poi.name || '', source: 'Gaode POI' });
          } else resolve(null);
        });
      } catch { resolve(null); }
    });
  }

  async function geocodeAddress(query) {
    if (!query || !query.trim()) return null;
    const q = query.trim();
    const gaodeHit = await geocodeWithGaode(q);
    if (gaodeHit && Number.isFinite(gaodeHit.lat) && Number.isFinite(gaodeHit.lng)) return gaodeHit;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, {
        headers: { 'Accept-Language': 'en,zh-CN' }
      });
      if (!res.ok) return null;
      const rows = await res.json();
      if (Array.isArray(rows) && rows[0]) return { lat: parseFloat(rows[0].lat), lng: parseFloat(rows[0].lon), source: 'OSM' };
    } catch { /* ignore */ }
    return null;
  }

  $('#geocodeBtn').addEventListener('click', async () => {
    const addr = $('#supAddress').value.trim() || $('#supName').value.trim();
    if (!addr) { toast('Enter an address or supplier name first'); return; }
    $('#geocodeBtn').textContent = '…';
    const hit = await geocodeAddress(addr);
    $('#geocodeBtn').textContent = 'Geocode';
    if (!hit) { toast('Location not found - click directly on the map'); return; }
    $('#supLat').value = hit.lat.toFixed(6);
    $('#supLng').value = hit.lng.toFixed(6);
    if (!$('#supAddress').value.trim() && hit.address) $('#supAddress').value = hit.address;
    map.flyTo([hit.lat, hit.lng], 13, { duration: 0.7 });
    toast(`Located via ${hit.source || 'Geocoder'}`);
  });

  $('#apiKeyForm').addEventListener('submit', (e) => {
    e.preventDefault();
    gaodeCfg = {
      key: $('#gaodeKeyInput').value.trim(),
      jscode: $('#gaodeSecInput').value.trim()
    };
    try { localStorage.setItem(GAODE_CFG_KEY, JSON.stringify(gaodeCfg)); } catch { /* ignore */ }
    amapLoadPromise = null;
    setPaneView('list');
    toast('Gaode API key saved');
  });

  /* Quick Import Parser */
  function guessCategory(text) {
    const t = String(text || '').toLowerCase();
    if (/granite|花岗岩|麻石/.test(t)) return 'granite';
    if (/travertine|limestone|洞石|莱姆石/.test(t)) return 'travertine';
    if (/quartzite|onyx|奢石|玉石|石英石/.test(t)) return 'quartzite';
    if (/cnc|waterjet|cut|carv|fabricat|lamination|水刀|加工|异形/.test(t)) return 'fabrication';
    if (/mosaic|inlay|marquetry|马赛克|拼花/.test(t)) return 'mosaic';
    if (/quarry|block|荒料|矿山/.test(t)) return 'quarry';
    return 'marble';
  }

  function unwrapConsentUrl(url) {
    let out = String(url || '').trim();
    try {
      const u = new URL(out);
      if (u.hostname.includes('consent.google.') && u.searchParams.get('continue')) {
        out = u.searchParams.get('continue');
      }
    } catch { /* ignore */ }
    return out;
  }

  function isShortMapUrl(url) {
    return /^https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|surl\.amap\.com|uri\.amap\.com|j\.map\.baidu\.com|apis\.map\.qq\.com|map\.qq\.com)/i.test(url);
  }

  async function resolveShortMapUrl(url) {
    const cleanUrl = String(url || '').trim();
    if (!cleanUrl) return cleanUrl;

    /* 1. Try local Express backend endpoint first */
    try {
      const r = await fetch('/api/resolve-map-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleanUrl })
      });
      if (r.ok) {
        const d = await r.json();
        if (d && d.resolvedUrl && d.resolvedUrl !== cleanUrl) {
          return unwrapConsentUrl(d.resolvedUrl);
        }
      }
    } catch { /* static host fallback */ }

    /* 2. Static-host fallback: unshorten.me JSON API (CORS-enabled) */
    try {
      const r = await fetch(`https://unshorten.me/json/${encodeURIComponent(cleanUrl)}`);
      if (r.ok) {
        const d = await r.json();
        if (d && d.success && d.resolved_url) {
          return unwrapConsentUrl(d.resolved_url);
        }
      }
    } catch { /* fallback to next */ }

    /* 3. Secondary static-host fallback: allorigins */
    try {
      const r = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(cleanUrl)}`);
      if (r.ok) {
        const d = await r.json();
        if (d && d.status && d.status.url) {
          return unwrapConsentUrl(d.status.url);
        }
      }
    } catch { /* ignore */ }

    return cleanUrl;
  }

  function extractCoordsFromText(line) {
    const decoded = (() => { try { return decodeURIComponent(line); } catch { return line; } })();
    const text = `${line} ${decoded}`;

    /* Google Maps exact pin coordinates: !3dLAT!4dLNG */
    let m = text.match(/!3d([+-]?\d+\.\d+)!4d([+-]?\d+\.\d+)/i);
    if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };

    /* Tencent map: coord=lat,lng */
    m = text.match(/coord=([+-]?\d+\.\d+)\s*,\s*([+-]?\d+\.\d+)/i);
    if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };

    /* Gaode / Amap: position=lng,lat or location=lng,lat */
    m = text.match(/(?:position|location|to)=([+-]?\d+\.\d+)\s*,\s*([+-]?\d+\.\d+)/i);
    if (m) return { lat: parseFloat(m[2]), lng: parseFloat(m[1]) };

    /* Google Maps @lat,lng or q=lat,lng or ll=lat,lng or center=lat,lng */
    m = text.match(/(?:@|(?:q|ll|center)=)([+-]?\d+\.\d+)\s*,\s*([+-]?\d+\.\d+)/i);
    if (m) return { lat: parseFloat(m[1]), lng: parseFloat(m[2]) };

    /* Generic pair of decimal coordinates */
    m = text.match(/([+-]?\d{1,3}\.\d{3,})\s*[,，\s]\s*([+-]?\d{1,3}\.\d{3,})/);
    if (m) {
      const a = parseFloat(m[1]), b = parseFloat(m[2]);
      if (Math.abs(a) > 60 && Math.abs(b) <= 60) return { lat: b, lng: a };
      if (Math.abs(a) <= 90 && Math.abs(b) <= 180) return { lat: a, lng: b };
    }
    return null;
  }

  function extractNameFromUrl(url) {
    if (!url) return '';
    const decoded = (() => { try { return decodeURIComponent(url); } catch { return url; } })();
    /* Google Maps /maps/place/Place+Name/... */
    let m = decoded.match(/\/maps\/place\/([^/@?#]+)/i);
    if (m) {
      const n = m[1].replace(/\+/g, ' ').trim();
      if (n && !/^[+-]?\d+\.\d+,[+-]?\d+\.\d+$/.test(n)) return n;
    }
    /* Gaode / Tencent name= or title= or poiname= */
    m = url.match(/(?:name|title|poiname)=([^&;]+)/i);
    if (m) {
      try { return decodeURIComponent(m[1]).replace(/\+/g, ' ').trim(); } catch { return m[1]; }
    }
    return '';
  }

  async function parseQuickLines() {
    const raw = $('#quickInput').value.trim();
    if (!raw) { toast('Paste links or supplier lines first'); return; }
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    $('#parsePreviewBtn').textContent = 'Parsing…';
    pendingQuickItems = [];

    for (const origLine of lines) {
      let workingLine = origLine;
      const urlMatch = origLine.match(/https?:\/\/\S+/i);
      let resolvedUrl = urlMatch ? urlMatch[0] : '';

      if (resolvedUrl && isShortMapUrl(resolvedUrl) && !extractCoordsFromText(origLine)) {
        resolvedUrl = await resolveShortMapUrl(resolvedUrl);
        workingLine = `${origLine} ${resolvedUrl}`;
      }

      const coords = extractCoordsFromText(workingLine);
      let name = extractNameFromUrl(resolvedUrl) || extractNameFromUrl(origLine);

      const clean = origLine
        .replace(/https?:\/\/\S+/gi, '')
        .replace(/([+-]?\d{1,3}\.\d{3,})\s*[,，\s]\s*([+-]?\d{1,3}\.\d{3,})/g, '')
        .replace(/^[\s\-·•\d.)]+/, '')
        .trim();
      const parts = clean.split(/[|｜,，\-]/).map((p) => p.trim()).filter(Boolean);
      if (!name) name = parts[0] || 'Unnamed Stone Supplier';
      const address = parts.slice(1).join(', ') || (clean && clean !== name ? clean : '');

      let lat = coords ? coords.lat : null;
      let lng = coords ? coords.lng : null;
      if ((lat === null || lng === null) && (address || clean || (name && name !== 'Unnamed Stone Supplier'))) {
        const hit = await geocodeAddress(address || clean || name);
        if (hit) { lat = hit.lat; lng = hit.lng; }
      }
      pendingQuickItems.push({ name, address, category: guessCategory(`${origLine} ${name}`), lat, lng, notes: '' });
    }
    $('#parsePreviewBtn').textContent = 'Parse & Preview';
    renderQuickPreview();
  }

  function renderQuickPreview() {
    const wrap = $('#quickPreviewWrap');
    const list = $('#quickPreviewList');
    if (!pendingQuickItems.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    list.innerHTML = pendingQuickItems.map((item, idx) => {
      const ok = Number.isFinite(item.lat) && Number.isFinite(item.lng);
      const cat = CATEGORIES[item.category] || CATEGORIES.marble;
      return `
        <div class="atlas-preview-row">
          <div class="atlas-preview-main">
            <span class="atlas-preview-name">${esc(item.name)}</span>
            <span class="atlas-preview-meta">${esc(cat.label)}${item.address ? ' · ' + esc(item.address) : ''}${ok ? ` · ${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}` : ''}</span>
            ${!ok ? `<button type="button" class="f-link" style="justify-self:start;font-size:10.5px;margin-top:2px" data-pick-quick="${idx}">Pick on map</button>` : ''}
          </div>
          <span class="atlas-preview-tag${ok ? '' : ' is-warn'}">${ok ? 'Pin ready' : 'Needs pin'}</span>
        </div>
      `;
    }).join('');
  }

  $('#quickPreviewList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-quick]');
    if (!btn) return;
    const item = pendingQuickItems[Number(btn.dataset.pickQuick)];
    if (!item) return;
    $('#supName').value = item.name === 'Unnamed Stone Supplier' ? '' : item.name;
    $('#supAddress').value = item.address || '';
    $('#supCategory').value = item.category || 'marble';
    syncNextCodeInputs();
    $('#addModalTitle').textContent = 'Pick Pin on Map';
    setPaneView('manual');
    toast('Click anywhere on the map to set coordinates');
  });

  $('#parsePreviewBtn').addEventListener('click', parseQuickLines);
  $('#redetectBtn').addEventListener('click', parseQuickLines);

  $('#commitPreviewBtn').addEventListener('click', () => {
    const ready = pendingQuickItems.filter((i) => Number.isFinite(i.lat) && Number.isFinite(i.lng));
    if (!ready.length) { toast('No items have coordinates yet'); return; }
    const newlyAdded = [];
    ready.forEach((item) => {
      const { catCode, seqCode } = nextSeqForCategory(item.category);
      const rec = {
        id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: item.name,
        code: `${catCode}-${seqCode}`,
        category: item.category,
        contact: item.contact || '',
        address: item.address || '',
        lat: item.lat,
        lng: item.lng,
        notes: item.notes || ''
      };
      suppliers.unshift(rec);
      newlyAdded.push(rec);
    });
    saveSuppliers();
    cloudPost({ action: 'bulk_upsert', suppliers: newlyAdded });
    pendingQuickItems = [];
    $('#quickInput').value = '';
    $('#quickPreviewWrap').hidden = true;
    setPaneView('list');
    renderAll();
    fitAllMarkers();
    toast(`Added ${ready.length} supplier${ready.length === 1 ? '' : 's'}`);
  });

  /* Excel / CSV / JSON Import */
  $('#importExcelBtn').addEventListener('click', () => $('#excelFileInput').click());
  $('#excelFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        const data = JSON.parse(await file.text());
        if (Array.isArray(data)) {
          let added = 0;
          data.forEach((row) => {
            if (!row || !row.name) return;
            suppliers.unshift({
              id: row.id || `sm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: String(row.name),
              code: String(row.code || ''),
              category: CATEGORIES[row.category] ? row.category : guessCategory(row.category || row.name),
              contact: String(row.contact || ''),
              address: String(row.address || ''),
              lat: parseFloat(row.lat),
              lng: parseFloat(row.lng),
              notes: String(row.notes || '')
            });
            added++;
          });
          saveSuppliers();
          setPaneView('list');
          renderAll();
          fitAllMarkers();
          toast(`Imported ${added} suppliers`);
        }
        return;
      }
      if (typeof XLSX === 'undefined') { toast('Spreadsheet engine loading - try again'); return; }
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      if (!rows.length) { toast('Spreadsheet is empty'); return; }
      pendingQuickItems = rows.map((r) => {
        const pick = (...keys) => {
          for (const k of Object.keys(r)) {
            const nk = k.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (keys.some((w) => nk.includes(w))) return String(r[k]).trim();
          }
          return '';
        };
        const name = pick('name', 'company', 'supplier', 'factory') || 'Unnamed Supplier';
        const address = pick('address', 'location', 'city', 'addr');
        const contact = pick('contact', 'phone', 'wechat', 'tel');
        const notes = pick('note', 'spec', 'product', 'marble');
        const lat = parseFloat(pick('lat'));
        const lng = parseFloat(pick('lng', 'lon'));
        return {
          name, address, contact, notes,
          category: guessCategory(`${pick('category', 'stone', 'type')} ${notes} ${name}`),
          lat: Number.isFinite(lat) ? lat : null,
          lng: Number.isFinite(lng) ? lng : null
        };
      });
      renderQuickPreview();
      toast(`Loaded ${pendingQuickItems.length} rows`);
    } catch {
      toast('Could not read file (.xlsx, .csv, .json)');
    }
  });

  /* Export CSV & JSON */
  function downloadFile(filename, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  $('#exportCsvBtn').addEventListener('click', () => {
    const cols = ['code', 'name', 'category', 'contact', 'address', 'lat', 'lng', 'notes'];
    const lines = [cols.join(','), ...suppliers.map((s) => cols.map((c) => `"${String(s[c] ?? '').replace(/"/g, '""')}"`).join(','))];
    downloadFile('slabmatch-stone-suppliers.csv', lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast('Exported CSV');
  });
  $('#exportJsonBtn').addEventListener('click', () => {
    downloadFile('slabmatch-stone-suppliers.json', JSON.stringify(suppliers, null, 2), 'application/json');
    toast('Downloaded JSON backup');
  });

  /* Rail Cluster Toggle, Mobile/Tablet Sheet Controls, Filters, Search & Directory Click */
  const isCompactScreen = () => window.matchMedia('(max-width: 1024px)').matches;
  const collapsePane = () => {
    $('#studioShell').classList.add('is-pane-collapsed');
    document.querySelectorAll('[data-rail-view]').forEach((b) => b.classList.remove('is-active'));
    setTimeout(() => map.invalidateSize(), 260);
  };

  /* Start collapsed on mobile/tablet so the map greets the user full-screen */
  if (isCompactScreen()) {
    $('#studioShell').classList.add('is-pane-collapsed');
    document.querySelectorAll('[data-rail-view]').forEach((b) => b.classList.remove('is-active'));
  }

  $('#paneScrim')?.addEventListener('click', collapsePane);
  $('#paneHandle')?.addEventListener('click', collapsePane);
  document.querySelectorAll('[data-close-pane]').forEach((b) => b.addEventListener('click', collapsePane));

  function toggleCluster() {
    const next = !$('#clusterToggle').checked;
    $('#clusterToggle').checked = next;
    ['#clusterBtn', '#mobClusterBtn'].forEach((sel) => {
      const el = $(sel);
      if (el) {
        el.classList.toggle('is-active', next);
        el.setAttribute('aria-pressed', String(next));
      }
    });
    renderMarkers();
    toast(next ? 'Grouping nearby pins' : 'Showing individual pins');
  }
  $('#clusterBtn')?.addEventListener('click', toggleCluster);
  $('#mobClusterBtn')?.addEventListener('click', toggleCluster);
  $('#mobCenterBtn')?.addEventListener('click', fitAllMarkers);

  $('#catFilterPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    activeCatFilter = btn.dataset.cat;
    renderCategoryPills();
    renderDirectory();
    renderMarkers();
  });
  $('#dirSearch').addEventListener('input', () => { renderDirectory(); renderMarkers(); });
  $('#dirList').addEventListener('click', (e) => {
    const row = e.target.closest('[data-sup-id]');
    if (!row) return;
    const s = suppliers.find((x) => x.id === row.dataset.supId);
    if (!s) return;
    selectedId = s.id;
    renderDirectory();
    renderMarkers();
    if (isCompactScreen()) collapsePane();
    map.flyTo([Number(s.lat), Number(s.lng)], 13, { duration: 0.7 });
    setTimeout(() => { const mk = markerById.get(s.id); if (mk && mk.openPopup) mk.openPopup(); }, 750);
  });
  $('#centerMapBtn').addEventListener('click', fitAllMarkers);
  window.addEventListener('resize', () => map.invalidateSize());

  renderAll();
  fitAllMarkers();
  cloudFetchSuppliers();
})();
