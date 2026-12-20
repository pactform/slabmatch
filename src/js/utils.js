export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/**
 * Escape HTML-sensitive characters (&, <, >, ", ') to prevent XSS.
 * Uses nullish coalescing so numeric 0 renders as "0" rather than "".
 */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

/**
 * Validate URLs before placing them in CSS url(...) or href/src attributes.
 * Blocks javascript:, vbscript:, and non-image data: schemes.
 */
export const safeUrl = (u) => {
  const raw = String(u ?? '').trim();
  if (!raw) return '';
  if (/^(javascript|vbscript):/i.test(raw)) return '';
  if (/^data:/i.test(raw)) {
    return /^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(raw) ? raw : '';
  }
  if (/^(https?:|blob:|\/|\.\/|\.\.\/)/i.test(raw)) return raw;
  if (/^[a-z0-9._\-/]+(\?[a-z0-9._\-=&%]*)?$/i.test(raw)) return raw;
  return '';
};

export const assetUrl = (u) => {
  if (!u) return u;
  const s = String(u);
  if (/^(https?:|data:|blob:|\/)/i.test(s)) return s;
  return '/' + s.replace(/^\.\//, '');
};

export const stoneBgClass = (x) => (x && x.t ? String(x.t).replace(/[^a-z0-9_-]/gi, '') : '');

/* Cards use 640px thumbnails (catalogue-thumbs/) to keep grids light; full-size photos load only in the detail view. */
export const thumbUrl = (u) =>
  String(u ?? '').replace(/(^|\/)catalogue\/(.+?)\.(jpe?g|png|webp)(?=$|\?)/i, '$1catalogue-thumbs/$2.jpg');

export const stoneBgStyle = (x) => {
  if (!x || !x.img) return '';
  const url = safeUrl(thumbUrl(x.img));
  if (!url) return '';
  return ` style="background-image:url('${esc(url)}');background-size:cover;background-position:center"`;
};

/* Promise-cached dynamic script loader (prevents duplicate requests & race conditions) */
const _scriptPromises = new Map();
export function loadScriptOnce(src) {
  if (_scriptPromises.has(src)) return _scriptPromises.get(src);
  const existing = document.querySelector(`script[data-lazy-src="${src}"]`);
  if (existing && existing.dataset.loaded === 'true') return Promise.resolve();
  const promise = new Promise((resolve, reject) => {
    const s = existing || document.createElement('script');
    const onLoad = () => {
      s.dataset.loaded = 'true';
      resolve();
    };
    const onError = () => {
      _scriptPromises.delete(src);
      reject(new Error(`Failed to load ${src}`));
    };
    s.addEventListener('load', onLoad, { once: true });
    s.addEventListener('error', onError, { once: true });
    if (!existing) {
      s.src = src;
      s.async = true;
      s.dataset.lazySrc = src;
      document.head.appendChild(s);
    }
  });
  _scriptPromises.set(src, promise);
  return promise;
}

export const toast = (m) => {
  const t = $('#toast');
  if (!t) return;
  t.textContent = String(m ?? '');
  t.classList.add('on');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('on'), 2200);
};

export const area = (s, q) => (s ? ((s.w * s.h * q) / 1e4).toFixed(2) : '0.00');
export const desc = (s) =>
  s.k === 'Travertine' ? 'Warm tones, layered pattern. Honed finish.' : `Natural veining. ${s.f} finish.`;

export const store = {
  get: () => {
    try {
      const parsed = JSON.parse(localStorage.getItem('sm_inq') || '[]');
      return Array.isArray(parsed) ? parsed.filter((r) => r && typeof r === 'object') : [];
    } catch {
      return [];
    }
  },
  set: (v) => {
    try {
      localStorage.setItem('sm_inq', JSON.stringify(v));
    } catch {
      /* ignore quota/storage errors */
    }
  },
};

/* Safely change a heading element's tag without using innerHTML */
export function replaceHeadingTag(el, nextTag) {
  if (!el || el.tagName === nextTag) return el;
  const next = document.createElement(nextTag);
  for (const attr of el.attributes) next.setAttribute(attr.name, attr.value);
  while (el.firstChild) next.appendChild(el.firstChild);
  el.replaceWith(next);
  return next;
}

export const slabs = [
  { c: 'IV-028', n: 'Ivory Travertine', t: 'trav', w: 280, h: 140, k: 'Travertine', m: 96 },
  { c: 'CG-014', n: 'Calacatta Gold', t: 'cal', w: 320, h: 160, k: 'Marble', m: 84 },
  { c: 'PG-012', n: 'Pietra Grey', t: 'grey', w: 300, h: 170, k: 'Marble', m: 68 },
  { c: 'VA-006', n: 'Verde Alpi', t: 'verde', w: 290, h: 180, k: 'Marble', m: 61 },
  { c: 'CG-015', n: 'Calacatta Gold', t: 'cal', w: 310, h: 160, k: 'Marble', available: false },
  { c: 'IV-029', n: 'Ivory Travertine', t: 'trav', w: 285, h: 145, k: 'Travertine', available: false },
];

export const tops = [
  ['Calacatta White', 'white', 'Rectangle', '1400 × 800', '260'],
  ['Carrara White', 'carr', 'Rectangle', '1200 × 600', '150'],
  ['Calacatta Gold', 'cal', 'Round', 'Ø900', '320'],
  ['Nero Marquina', 'nero', 'Rectangle', '1600 × 900', '180'],
  ['Travertine', 'trav', 'Square', '1200 × 1200', '140'],
];

export const bases = [
  ['Black Double Pedestal', 'Powder-coated steel · Up to 1600 × 900 mm', '140', 'b1'],
  ['Black X-Frame', 'Powder-coated steel · Up to 1800 × 950 mm', '160', 'b2'],
  ['Brass Twin Pedestal', 'Brushed brass steel · Rectangle or Ø900 tops', '220', 'b3'],
  ['Oak Trestle', 'Solid oak, matte finish · Up to 1600 × 900 mm', '190', 'b4'],
];

export const slabOffers = [
  { c: 'TR-106', n: 'Travertine', t: 'trav', origin: 'Turkey', w: 300, h: 180, k: 'Travertine', oldPrice: 'USD 85 per m²', price: 'USD 72.25 per m²', lot: '6 slabs left' },
  { c: 'ED-104', n: 'Emperador Dark', t: 'emp', origin: 'Spain', w: 270, h: 160, k: 'Marble', oldPrice: 'USD 95 per m²', price: 'USD 83.60 per m²', lot: '4 slabs left' },
  { c: 'CR-102', n: 'Carrara White', t: 'carr', origin: 'Italy', w: 280, h: 160, k: 'Marble', oldPrice: 'USD 120 per m²', price: 'USD 108 per m²', lot: '8 slabs left' },
  { c: 'CG-103', n: 'Calacatta Gold', t: 'cal', origin: 'Italy', w: 300, h: 190, k: 'Marble', oldPrice: 'USD 290 per m²', price: 'USD 260 per m²', lot: '5 slabs left' },
  { c: 'NM-105', n: 'Nero Marquina', t: 'nero', origin: 'Spain', w: 280, h: 170, k: 'Marble', oldPrice: 'USD 125 per m²', price: 'USD 110 per m²', lot: '7 slabs left' },
  { c: 'PG-012', n: 'Pietra Grey', t: 'grey', origin: 'Direct stock', w: 300, h: 170, k: 'Marble', oldPrice: 'USD 115 per m²', price: 'USD 98 per m²', lot: '5 slabs left' },
];

export const faq = [
  ['How do you source and match slabs?', 'We source across quarries and stone markets. Send a name or photo; we inspect candidates and source alternatives if needed.'],
  ['Is matching done automatically by AI?', 'Matching is visual and preliminary. Our team reviews every shortlist.'],
  ['What are the payment terms?', 'Paid in full before shipping. Terms are on the proforma invoice.'],
  ['Can I get samples before ordering?', 'Yes. Free for genuine buyers; you pay courier.'],
  ['What QC do you do before shipment?', 'Digital and physical dry-lay, with video before packing.'],
  ['Can I visit the factory?', 'Yes. Factory visits are welcome.'],
  ['Do you offer standalone QC for stone sourcing?', 'Yes. Standalone on-site QC is available before packing and shipping.'],
  ['Do you handle export and shipping?', 'Yes. Production, inspection, packing, documents, and shipping.'],
  ['Can I order one slab or a small quantity?', 'Yes. Tell us your quantity in the inquiry form.'],
  ['What shipping methods and lead times are available?', 'Confirmed per project.'],
  ['How is export packing handled?', 'Packing and inspection are done before shipping.'],
  ['What export documents are provided?', 'Prepared with your shipment and listed on the proforma invoice.'],
  ['How do I maintain the marble?', 'pH-neutral cleaner, soft cloth. Avoid acid and abrasives.'],
];

export const clientCases = [
  { img: '/case-villa-living.jpg', cat: 'Residential', title: 'Private Villa Living', stone: 'Calacatta Gold', desc: 'Feature wall & flooring' },
  { img: '/case-bath.jpg', cat: 'Residential', title: 'Master Bathroom', stone: 'Ivory Travertine', desc: 'Wall cladding & vanity' },
  { img: '/case-island.jpg', cat: 'Residential', title: 'Kitchen Island', stone: 'Pietra Grey', desc: 'Waterfall island & backsplash' },
  { img: '/case-lobby.jpg', cat: 'Hospitality', title: 'Hotel Reception', stone: 'Verde Alpi', desc: 'Reception desk' },
  { img: '/case-bar.jpg', cat: 'Commercial', title: 'Lounge Bar', stone: 'Nero Marquina', desc: 'Mitred bar counter' },
  { img: '/case-stair.jpg', cat: 'Residential', title: 'Villa Staircase', stone: 'Carrara White', desc: 'Floating stair treads' },
  { img: '/case-powder.jpg', cat: 'Residential', title: 'Powder Room', stone: 'Emperador Dark', desc: 'Carved sink & backlit wall' },
  { img: '/ref-dining.jpg', cat: 'Residential', title: 'Private Dining', stone: 'Calacatta White', desc: 'Dining tabletop & walls' },
  { img: '/ref-lounge.jpg', cat: 'Commercial', title: 'Showroom Lounge', stone: 'Calacatta Gold', desc: 'Wall cladding & tables' },
  { img: '/case-dining-suite.jpg', cat: 'Hospitality', title: 'Dining Suite', stone: 'Ivory Travertine', desc: 'Custom marble tabletops' },
  { img: '/hero-wall.jpg', cat: 'Residential', title: 'Feature Wall', stone: 'Calacatta Gold', desc: 'Bookmatched wall slabs' },
  { img: '/case-kitchen.jpg', cat: 'Residential', title: 'Residence Kitchen', stone: 'Ivory Travertine', desc: 'Countertop & splashback' },
  { img: '/case-stone-lot.jpg', cat: 'Sourcing', title: 'Villa Stone Lot', stone: 'Calacatta · Travertine', desc: 'Multi-slab project selection' },
  { img: '/case-drylay.jpg', cat: 'Fabrication', title: 'Dry-Lay Package', stone: 'Calacatta Gold', desc: 'Cut-to-size & video QC' },
  { img: '/case-spec.jpg', cat: 'Commercial', title: 'Material Specification', stone: '5-Stone Palette', desc: 'Commercial interior fit-out' },
];

export const SLAB_IMG_MAP = {
  trav: '/ivory-travertine.jpg',
  cal: '/calacatta-gold.jpg',
  grey: '/pietra-grey.jpg',
  verde: '/verde-alpi.jpg',
  white: '/calacatta-white.jpg',
  carr: '/carrara-white.jpg',
  emp: '/emperador-dark.jpg',
  nero: '/nero-marquina.jpg',
};
