import { $, slabOffers, slabs } from './utils.js';
import {
  S,
  allProducts,
  cloudCatalogueReady,
  hydrateCatalogueFromWindow,
  registerStateCallbacks,
  resolveProductByCode,
  updateInventoryCounts,
} from './state.js';
import {
  ROUTES,
  closeNavDd,
  currentView,
  go,
  initRouterListeners,
  registerRouteHandlers,
  route,
  setDrawerCat,
  updatePageCues,
  viewFromPath,
} from './router.js';
import {
  closeMaterialModal,
  initCatalogueListeners,
  openMaterialModal,
  openOfferModal,
  openTopModal,
  registerCatalogueCallbacks,
  renderCases,
  renderHomeFaq,
  renderHomeProdTrack,
  renderInv,
  renderOffers,
  renderTabletops,
  syncModalActions,
} from './catalogue.js';
import {
  initInquiryListeners,
  renderIdetail,
  renderInq,
  renderInqs,
  updateContactLinks,
} from './inquiry.js';
import { initMatcherListeners, renderRes, setPhoto } from './matcher.js';
import { initAboutGlobe } from './globe.js';
import { initAnimations } from './animations.js';

// Wire cross-module callbacks cleanly (zero circular TDZ)
registerStateCallbacks({
  onRenderHomeProdTrack: renderHomeProdTrack,
  onRenderInv: renderInv,
  onRenderRes: renderRes,
  onRenderInq: renderInq,
  onUpdateContactLinks: updateContactLinks,
  onSyncModalActions: syncModalActions,
  onInitAboutGlobe: initAboutGlobe,
});

registerCatalogueCallbacks({ updateContactLinks });

registerRouteHandlers({
  inventory: renderInv,
  tabletops: renderTabletops,
  offers: renderOffers,
  results: renderRes,
  inquiry: renderInq,
  inquiries: renderInqs,
  idetail: renderIdetail,
  openMaterialModal,
  updateContactLinks,
});

// Sync live slab counts when DOM is ready & after cloud sync
document.addEventListener('DOMContentLoaded', updateInventoryCounts);
if (document.readyState !== 'loading') updateInventoryCounts();
cloudCatalogueReady.then(updateInventoryCounts).catch(() => {});

// Global delegated click & keyboard handlers
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) {
    e.preventDefault();
    go(g.dataset.go);
    return;
  }
  const navLink = e.target.closest('a[href]');
  if (
    navLink &&
    !navLink.hasAttribute('data-scroll-to') &&
    !navLink.hasAttribute('data-inq') &&
    !navLink.target &&
    !navLink.hasAttribute('download') &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey &&
    e.button === 0
  ) {
    const rawHref = navLink.getAttribute('href') || '';
    if (rawHref.startsWith('#') && rawHref.length > 1) {
      const hv = rawHref.slice(1).toLowerCase();
      if (ROUTES[hv]) {
        e.preventDefault();
        go(hv);
        return;
      }
    } else if (rawHref.startsWith('/') && !rawHref.startsWith('//')) {
      const v = viewFromPath(rawHref);
      if (v) {
        e.preventDefault();
        if (v === currentView() && v === 'home') window.scrollTo({ top: 0, behavior: 'smooth' });
        else go(v);
        return;
      }
    }
  }
  if (e.target.closest('[data-demo]')) {
    e.preventDefault();
    setPhoto(null, 'kitchen-inspiration.jpg');
  }
  const d = e.target.closest('[data-slab]');
  if (d && !e.target.closest('[data-pick]')) {
    e.preventDefault();
    const found =
      resolveProductByCode(d.dataset.slab) ||
      allProducts.find((s) => s.c === d.dataset.slab) ||
      slabs[0];
    openMaterialModal(found);
  }
  const topCard = e.target.closest('[data-top-idx]');
  if (topCard) {
    e.preventDefault();
    openTopModal(Number(topCard.dataset.topIdx));
  }
  const offerCard = e.target.closest('[data-offer-code]');
  if (offerCard) {
    e.preventDefault();
    const off = slabOffers.find((o) => o.c === offerCard.dataset.offerCode);
    if (off) openOfferModal(off);
  }
  if (e.target.closest('#navCatBtn')) {
    const dd = $('#navCatDd');
    const btn = $('#navCatBtn');
    const open = !dd.classList.contains('is-open');
    dd.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
    return;
  }
  if (!e.target.closest('#navCatDd')) closeNavDd();
  if (e.target.closest('#drawerCatBtn')) {
    const sub = $('#drawerCatSub');
    setDrawerCat(sub.hidden);
    return;
  }
  if (e.target.id === 'promoClose') {
    $('#promoBar').hidden = true;
    requestAnimationFrame(updatePageCues);
  }
  if (e.target.closest('#menuBtn')) $('#drawer').classList.add('on');
  if (e.target.id === 'drawer' || e.target.closest('#drawer a') || e.target.closest('#drawerClose')) {
    $('#drawer').classList.remove('on');
  }
  if (e.target.id === 'materialModal' || e.target.id === 'mClose') closeMaterialModal();
  if (e.target.closest('[data-upload]')) $('#file')?.click();
  if (e.target.closest('[data-compare-link]')) openMaterialModal(S.sel[0] || S.cur || slabs[0]);
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    $('#drawer')?.classList.remove('on');
    closeNavDd();
    closeMaterialModal();
  }
  if (
    (e.key === 'Enter' || e.key === ' ') &&
    e.target.matches('article[data-slab],article[data-top-idx],article[data-offer-code]')
  ) {
    e.preventDefault();
    e.target.click();
  }
});

// Boot modules
initRouterListeners();
initMatcherListeners();
initCatalogueListeners();
initInquiryListeners();
renderHomeFaq();
renderCases();
if (window.CATALOGUE_SLABS) hydrateCatalogueFromWindow();
route();
initAnimations();
