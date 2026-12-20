import { $, $$, replaceHeadingTag, slabs } from './utils.js';
import {
  S,
  catalogueLoaded,
  ensureCatalogueData,
  ensureGlobeData,
  ensureSlabSigs,
} from './state.js';

export const ROUTES = {
  home: '/',
  inventory: '/stone-slabs/',
  tabletops: '/stone-tabletops/',
  offers: '/slab-offers/',
  cases: '/projects/',
  production: '/production/',
  about: '/about/',
  inquiry: '/inquiry/',
  samples: '/samples/',
  review: '/match-photo/',
  results: '/match-results/',
  sent: '/inquiry-sent/',
  inquiries: '/inquiries/',
  idetail: '/inquiry-details/',
};

export const ROUTE_TITLES = {
  home: 'SlabMatch – Match a Photo to Available Marble Slabs',
  inventory: 'Stone Slabs Catalogue · SlabMatch',
  tabletops: 'Stone Tabletops · SlabMatch',
  offers: 'Limited Offer Slabs · SlabMatch',
  cases: 'Client Projects · SlabMatch',
  production: 'Stone Production & QC · SlabMatch',
  about: 'About SlabMatch – Direct Quarry Stone Sourcing',
  inquiry: 'Project Inquiry · SlabMatch',
  samples: 'Request Free Stone Samples · SlabMatch',
  review: 'Match Your Stone Photo · SlabMatch',
  results: 'Matched Slab Options · SlabMatch',
  sent: 'Inquiry Sent · SlabMatch',
  inquiries: 'My Inquiries · SlabMatch',
  idetail: 'Inquiry Details · SlabMatch',
};

export const ROUTE_DESCRIPTIONS = {
  home: 'Upload a room or stone photo to match real, available marble slabs from our factory library. Direct sourcing, dry-lay QC, and worldwide export.',
  inventory: 'Browse and filter 1,257 natural marble, quartzite, travertine, and jadeite slabs across 159 albums with live availability and direct inquiry selection.',
  tabletops: 'Request custom-cut natural marble and travertine tabletops fabricated to your dimensions with steel or oak bases from our live slab library.',
  offers: 'Request current discounted end-of-block and clearance marble lots directly from our partner factory floors before public listing.',
  cases: 'Explore completed residential, hospitality, and commercial projects supplied with SlabMatch marble slabs, feature walls, and custom stonework.',
  production: 'See our end-to-end stone fabrication process: digital block scanning, cut-to-size milling, physical dry-lay video QC, and export crating.',
  about: 'Learn how SlabMatch sources, inspects, and exports natural marble directly from quarries and stone markets in Italy, Spain, Turkey, and China.',
  inquiry: 'Submit your selected marble slabs, project dimensions, and delivery details to receive availability confirmation and a direct quote.',
  samples: 'Request free natural stone samples from SlabMatch for genuine architectural, interior design, and builder projects. Courier paid by buyer.',
  review: 'Isolate the natural stone surface in your reference photo before matching it against live SlabMatch slab inventory.',
  results: 'Review visually matched natural marble slabs ranked by tone, veining, and live availability for your project inquiry.',
  sent: 'Your SlabMatch stone inquiry has been recorded. Send it directly via WhatsApp or email for fast availability confirmation.',
  inquiries: 'View your saved SlabMatch inquiry history stored privately in your browser.',
  idetail: 'Inspect the specifications, dimensions, and status of your submitted SlabMatch project inquiry.',
};

const ROUTE_ROBOTS = {
  tabletops: 'noindex, follow',
  offers: 'noindex, follow',
};

export const PATH_TO_VIEW = Object.fromEntries(
  Object.entries(ROUTES).map(([k, p]) => [p.replace(/\/+$/, '') || '/', k])
);

const routeHandlers = {
  inventory: null,
  tabletops: null,
  offers: null,
  results: null,
  inquiry: null,
  inquiries: null,
  idetail: null,
  samples: null,
  openMaterialModal: null,
  updateContactLinks: null,
};

export function registerRouteHandlers(handlers) {
  Object.assign(routeHandlers, handlers);
}

export function normPath(p) {
  let s = String(p || '/').split('?')[0].split('#')[0];
  s = s.replace(/\/index\.html$/i, '/').replace(/\.html$/i, '');
  s = s.replace(/\/+$/, '') || '/';
  return s.toLowerCase();
}

export function viewFromPath(p) {
  return PATH_TO_VIEW[normPath(p)] || null;
}

export function currentView() {
  if (location.hash && location.hash.length > 1) {
    const hv = location.hash.slice(1).split('?')[0].toLowerCase();
    if (ROUTES[hv] || hv === 'detail') return hv;
  }
  return viewFromPath(location.pathname) || 'home';
}

export function resetTop() {
  window.scrollTo(0, 0);
  requestAnimationFrame(() => window.scrollTo(0, 0));
}

export function closeNavDd() {
  const dd = $('#navCatDd');
  const btn = $('#navCatBtn');
  if (dd) {
    dd.classList.remove('is-open');
    if (document.activeElement && dd.contains(document.activeElement)) {
      document.activeElement.blur();
    }
  }
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

export function setDrawerCat(open) {
  const btn = $('#drawerCatBtn');
  const sub = $('#drawerCatSub');
  if (!btn || !sub) return;
  sub.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
}

function setMetaTag(selector, attrName, attrVal, content) {
  let el = $(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function syncSeoMeta(h) {
  const title = ROUTE_TITLES[h] || 'SlabMatch';
  const descText = ROUTE_DESCRIPTIONS[h] || ROUTE_DESCRIPTIONS.home;
  const robots = ROUTE_ROBOTS[h] || 'index, follow';
  const url = 'https://slabmatch.online' + (ROUTES[h] || '/');
  document.title = title;
  const canon = $('link[rel="canonical"]');
  if (canon) canon.href = url;
  setMetaTag('meta[name="description"]', 'name', 'description', descText);
  setMetaTag('meta[name="robots"]', 'name', 'robots', robots);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', descText);
  setMetaTag('meta[property="og:url"]', 'property', 'og:url', url);
  setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', descText);
}

/* Ensure strictly ONE <h1> exists in the DOM for the active view while preserving visual classes */
export function syncViewHeadings(activeViewId) {
  $$('.view h1[data-view-heading], .view h2[data-view-heading]').forEach((el) => {
    const view = el.closest('.view');
    const targetTag = view && view.id === activeViewId ? 'H1' : 'H2';
    replaceHeadingTag(el, targetTag);
  });
}

function getHomeSectionTops() {
  return ['#home .hero-banner', '#home .hero', '.sm-prod-band', '.sm-about-brief', '.sm-home-faq']
    .map((sel) => document.querySelector(sel))
    .filter(Boolean)
    .map((el, i) => (i === 0 ? 0 : Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 68))));
}

export function updatePageCues() {
  const up = $('#catCueUp');
  const dn = $('#catCueDown');
  if (!up || !dn) return;
  if (window.innerWidth <= 1023) {
    up.classList.remove('is-visible');
    dn.classList.remove('is-visible');
    up.setAttribute('aria-hidden', 'true');
    dn.setAttribute('aria-hidden', 'true');
    return;
  }
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const footer = document.querySelector('footer');
  const footerH = footer ? footer.offsetHeight : 64;
  const showUp = window.scrollY > 160;
  const showDown = maxScroll > 100 && window.scrollY < maxScroll - footerH - 24;
  up.classList.toggle('is-visible', showUp);
  dn.classList.toggle('is-visible', showDown);
  up.setAttribute('aria-hidden', String(!showUp));
  dn.setAttribute('aria-hidden', String(!showDown));
}

export function go(v, opts = {}) {
  const key = ROUTES[v] ? v : viewFromPath(v) || 'home';
  const targetPath = ROUTES[key] || '/';
  const search = opts.preserveSearch ? location.search : opts.search || '';
  const targetUrl = targetPath + search;
  const curUrl = location.pathname + location.search + location.hash;
  if (opts.replace || curUrl === targetUrl) {
    history.replaceState({ view: key }, '', targetUrl);
  } else {
    history.pushState({ view: key }, '', targetUrl);
  }
  route();
}

export function route(opts = {}) {
  let h = null;
  let needsReplace = false;
  let preservedSearch = location.search;
  if (location.hash && location.hash.length > 1) {
    const parts = location.hash.slice(1).split('?');
    const hv = parts[0].toLowerCase();
    if (!preservedSearch && parts[1]) preservedSearch = '?' + parts[1];
    if (hv === 'detail') {
      routeHandlers.openMaterialModal?.(S.sel[0] || S.cur || slabs[0]);
      h = 'inventory';
      needsReplace = true;
    } else if (ROUTES[hv]) {
      h = hv;
      needsReplace = true;
    }
  }
  if (!h) {
    const fromPath = viewFromPath(location.pathname);
    if (fromPath) {
      h = fromPath;
      const expected = ROUTES[h] || '/';
      if (location.pathname !== expected || location.hash) needsReplace = true;
    } else {
      h = 'home';
      if (location.pathname !== '/' || location.hash) needsReplace = true;
    }
  }
  const el = document.getElementById(h);
  if (!el || !el.classList.contains('view')) {
    h = 'home';
    needsReplace = true;
  }
  if (needsReplace) {
    history.replaceState({ view: h }, '', (ROUTES[h] || '/') + preservedSearch);
  }
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === h));
  const isCat = h === 'inventory' || h === 'tabletops' || h === 'offers';
  const activePath = ROUTES[h] || '/';
  $$('.top-nav a,#drawer a').forEach((a) => {
    const hr = a.getAttribute('href') || '';
    a.classList.toggle('is-active', hr === activePath || normPath(hr) === normPath(activePath));
  });
  $('#navCatBtn')?.classList.toggle('is-active', isCat);
  $('#drawerCatBtn')?.classList.toggle('is-active', isCat);
  if (isCat) setDrawerCat(true);
  $('#reqBtn')?.classList.toggle('act', h === 'samples');
  closeNavDd();
  $('#drawer')?.classList.remove('on');
  if (!opts.keepScroll) resetTop();
  syncViewHeadings(h);
  syncSeoMeta(h);
  routeHandlers.updateContactLinks?.(h);
  if (h === 'about') ensureGlobeData();
  if (h === 'review' || h === 'results') {
    ensureSlabSigs();
    ensureCatalogueData();
  }
  if (h === 'inventory' || h === 'inquiry' || h === 'samples' || h === 'inquiries' || h === 'idetail') {
    if (!catalogueLoaded) {
      ensureCatalogueData().then(() => {
        const cv = currentView();
        if (cv === 'samples') routeHandlers.updateContactLinks?.('samples', true);
        else routeHandlers[cv]?.();
      });
    }
  }
  routeHandlers[h]?.();
  requestAnimationFrame(updatePageCues);
  window.dispatchEvent(new CustomEvent('sm:route', { detail: { view: h, path: activePath } }));
}

export function initRouterListeners() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  document.addEventListener(
    'click',
    (e) => {
      const st = e.target.closest('[data-scroll-to]');
      if (st) {
        const target = document.querySelector(st.dataset.scrollTo);
        if (target) {
          e.preventDefault();
          const hd = document.querySelector('header');
          const off = hd ? hd.getBoundingClientRect().height : 56;
          window.scrollTo({
            top: Math.max(0, Math.round(target.getBoundingClientRect().top + window.scrollY - off)),
            behavior: 'smooth',
          });
        }
        return;
      }
      const a = e.target.closest('a[href]');
      if (a && !a.target && !a.hasAttribute('download') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
        const href = a.getAttribute('href') || '';
        if (href === '/' || href === '#home') {
          if (currentView() === 'home') {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            document.getElementById('drawer')?.classList.remove('on');
          }
        }
      }
    },
    true
  );

  $('#catBtnDown')?.addEventListener('click', () => {
    if ($('#home')?.classList.contains('on')) {
      const tops = getHomeSectionTops();
      const next = tops.find((y) => y > window.scrollY + 40);
      if (next !== undefined) {
        window.scrollTo({ top: next, behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: window.scrollY + Math.round(window.innerHeight * 0.76), behavior: 'smooth' });
  });

  $('#catBtnUp')?.addEventListener('click', () => {
    if ($('#home')?.classList.contains('on')) {
      const tops = getHomeSectionTops();
      const prev = [...tops].reverse().find((y) => y < window.scrollY - 40);
      if (prev !== undefined) {
        window.scrollTo({ top: prev, behavior: 'smooth' });
        return;
      }
    }
    const next = window.scrollY - Math.round(window.innerHeight * 0.76);
    window.scrollTo({ top: next < 140 ? 0 : next, behavior: 'smooth' });
  });

  addEventListener('scroll', updatePageCues, { passive: true });
  addEventListener('resize', updatePageCues, { passive: true });
  addEventListener('sm:route', () => requestAnimationFrame(updatePageCues));
  addEventListener('load', updatePageCues);
  addEventListener('popstate', () => route());
  addEventListener('hashchange', () => route());
  addEventListener('load', () => {
    if (location.pathname !== '/') resetTop();
  });
}
