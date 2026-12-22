import { $, $$ } from './utils.js';
import { currentView } from './router.js';

export function initAnimations() {
  /* Reversible scroll controller for routed pages and dynamic grids */
  if ('IntersectionObserver' in window) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const targets = new Set();
    const selector = [
      '.view:not(#inquiries) > :not(.hero):not(.hero-banner):not(.sm-about-brief):not(.sm-flow-section):not(.sm-prod-band):not(.sm-aud-section):not(.sm-home-faq):not(.sm-scroll-row):not(.cases-head):not(.case-grid):not(.rev-head):not(.rev-steps):not(.rev-grid):not(.res-ref):not(.res-grid):not(.res-foot):not(.about-head):not(.about-photo):not(.about-icons):not(.about-why):not(.about-trace):not(.about-why-infographic):not(.about-clients):not(.about-foot):not(.prod-head):not(.prod-list):not(.prod-foot):not(.inq-head):not(.inq-grid):not(.cat-topbar):not(.cat-filter-panel):not(.cat-grid-v):not(.cat-edge-cue):not(.tt-grid):not(.tt-bases-section):not(.offer-grid):not(.split):not(.g2):not(.g3):not(.g4):not(.ig-stages):not(#faqList)',
      '.view > .split > *',
      '.view > .g2 > *',
      '.view > .g3 > *',
      '.view > .g4 > *',
      '.view > .ig-stages > *',
      '.view > #faqList > *',
    ].join(',');
    const state = (el, visible) => {
      el.classList.toggle('sm-scroll-visible', visible);
      if (el.matches('.sm-atlas')) el.classList.toggle('sm-atlas-play', visible);
      if (el.matches('.sm-road')) el.classList.toggle('sm-road-play', visible);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          state(target, motion.matches || isIntersecting || target.contains(document.activeElement));
        }
      },
      { rootMargin: '-56px 0px -20px 0px', threshold: 0 }
    );
    const scan = () => {
      for (const el of targets) {
        if (!el.isConnected) {
          observer.unobserve(el);
          targets.delete(el);
        }
      }
      document.querySelectorAll(selector).forEach((el) => {
        if (targets.has(el)) return;
        targets.add(el);
        el.classList.add('sm-scroll-item');
        if (el.matches('.sm-atlas')) el.classList.add('sm-atlas-ready');
        if (el.matches('.sm-road')) el.classList.add('sm-road-ready');
        const r = el.getBoundingClientRect();
        state(el, motion.matches || (r.height > 0 && r.bottom > 56 && r.top < innerHeight - 20));
        observer.observe(el);
      });
    };
    let pending = false;
    const mainEl = $('main');
    if (mainEl) {
      new MutationObserver(() => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
          pending = false;
          scan();
        });
      }).observe(mainEl, { childList: true, subtree: true });
    }
    document.addEventListener('focusin', (event) => {
      const el = event.target.closest('.sm-scroll-item');
      if (el) {
        el.classList.add('sm-focus-reveal');
        state(el, true);
      }
    });
    document.addEventListener('focusout', (event) => {
      const el = event.target.closest('.sm-scroll-item');
      if (el && !el.contains(event.relatedTarget)) el.classList.remove('sm-focus-reveal');
    });
    motion.addEventListener('change', () => {
      for (const el of targets) {
        const r = el.getBoundingClientRect();
        state(el, motion.matches || (r.height > 0 && r.bottom > 56 && r.top < innerHeight - 20));
      }
    });
    addEventListener('sm:route', () => {
      requestAnimationFrame(() => {
        for (const el of targets) {
          const r = el.getBoundingClientRect();
          state(el, motion.matches || (r.height > 0 && r.bottom > 56 && r.top < innerHeight - 20));
        }
      });
    });
    scan();
  }

  /* Section 1 Hero Carousel */
  (() => {
    const banner = document.querySelector('.hero-banner');
    if (!banner) return;
    const slides = [...banner.querySelectorAll('.hc-slide')];
    const dots = [...banner.querySelectorAll('[data-hc-dot]')];
    const pause = banner.querySelector('[data-hc-pause]');
    const count = banner.querySelector('[data-hc-count]');
    const videos = slides.map((slide) => slide.querySelector('.hc-video'));
    if (!slides.length) return;
    let current = 0;
    let timer;
    let paused = false;
    let visible = true;

    const portraitMQ = matchMedia('(max-width: 767px), (orientation: portrait)');
    function syncVideoSources() {
      const isPortrait = portraitMQ.matches;
      videos.forEach((video, idx) => {
        if (!video) return;
        if (video.dataset.srcDesktop === undefined && video.dataset.srcMobile === undefined) return;
        const target = (isPortrait ? video.dataset.srcMobile : video.dataset.srcDesktop) || '';
        const srcEl = video.querySelector('source');
        if (!target) {
          video.pause();
          video.classList.remove('is-ready');
          if (srcEl && srcEl.getAttribute('src')) {
            srcEl.setAttribute('src', '');
            video.load();
          }
          return;
        }
        if (srcEl && srcEl.getAttribute('src') !== target) {
          srcEl.setAttribute('src', target);
          video.load();
          if (idx === current) video.play().catch(() => {});
        }
      });
    }
    syncVideoSources();
    if (portraitMQ.addEventListener) portraitMQ.addEventListener('change', syncVideoSources);
    videos.forEach((video, idx) => {
      if (!video) return;
      const enforceMute = () => {
        video.muted = true;
        video.defaultMuted = true;
        video.volume = 0;
      };
      const markReady = () => {
        enforceMute();
        video.classList.add('is-ready');
        if (current === idx) video.play().catch(() => {});
      };
      enforceMute();
      video.addEventListener('volumechange', enforceMute);
      video.addEventListener('loadeddata', markReady);
      video.addEventListener('canplay', markReady);
      video.addEventListener('error', () => video.classList.remove('is-ready'));
      if (video.readyState >= 2) markReady();
    });

    function schedule() {
      clearTimeout(timer);
      const home = currentView() === 'home';
      banner.classList.toggle('is-paused', paused || !visible || !home || document.hidden);
      if (!paused && visible && home && !document.hidden && slides.length > 1) {
        timer = setTimeout(() => show(current + 1), 5000);
      }
    }

    function show(index) {
      current = (index + slides.length) % slides.length;
      slides.forEach((slide, i) => {
        const active = i === current;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', String(!active));
      });
      dots.forEach((dot, i) => {
        const active = i === current;
        dot.classList.remove('is-active');
        dot.setAttribute('aria-selected', String(active));
        if (active) {
          void dot.offsetWidth;
          dot.classList.add('is-active');
        }
      });
      videos.forEach((video, i) => {
        if (!video) return;
        video.muted = true;
        video.volume = 0;
        const srcEl = video.querySelector('source');
        const hasSrc = Boolean(srcEl && srcEl.getAttribute('src'));
        if (i === current && hasSrc) {
          video.classList.add('is-ready');
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      });
      if (count) count.textContent = String(current + 1).padStart(2, '0') + ' of ' + String(slides.length).padStart(2, '0');
      schedule();
    }

    banner.querySelector('[data-hc-prev]')?.addEventListener('click', () => show(current - 1));
    banner.querySelector('[data-hc-next]')?.addEventListener('click', () => show(current + 1));
    dots.forEach((dot) => dot.addEventListener('click', () => show(Number(dot.dataset.hcDot))));
    pause?.addEventListener('click', () => {
      paused = !paused;
      pause.textContent = paused ? 'Play' : 'Pause';
      pause.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
      pause.setAttribute('aria-pressed', String(paused));
      schedule();
    });
    document.addEventListener('visibilitychange', schedule);
    addEventListener('sm:route', schedule);
    addEventListener('pageshow', schedule);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          const nextVisible = entries[0].isIntersecting;
          if (visible !== nextVisible) {
            visible = nextVisible;
            schedule();
          }
        },
        { threshold: 0.15 }
      ).observe(banner);
    }
    show(0);
  })();

  /* Section 2 auto-reveal */
  (() => {
    const hero = document.querySelector('#home .hero');
    if (!hero) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let revealed = false;
    function sync() {
      if (motion.matches) {
        revealed = true;
        hero.classList.add('is-revealed');
        return;
      }
      const home = document.getElementById('home');
      if (!home || !home.classList.contains('on')) {
        revealed = false;
        hero.classList.remove('is-revealed');
        return;
      }
      const r = hero.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const visiblePx = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 56));
      const ratio = visiblePx / Math.max(1, Math.min(r.height, vh - 56));
      const next = revealed ? ratio >= 0.38 : ratio >= 0.52;
      if (next !== revealed) {
        revealed = next;
        hero.classList.toggle('is-revealed', revealed);
      }
    }
    addEventListener('scroll', sync, { passive: true });
    addEventListener('resize', sync, { passive: true });
    addEventListener('sm:route', () => requestAnimationFrame(sync));
    motion.addEventListener('change', sync);
    sync();
  })();

  /* Additive motion layer */
  (() => {
    if (!('IntersectionObserver' in window)) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const registered = new Set();
    const selectors = 'h1,h2,h3,h4,p,.img,label,button,a,ul,ol,table,.tag,.steps,.sm-area';
    const protectedGraphics =
      '.hero-banner,.hero-copy,.sm-marquee-viewport,.sm-flow-list,.sm-aud-section,.sm-aud-embedded,.sm-scroll-row,.sm-scroll-down,.case-grid,.cat-grid,.cat-grid-v,.cat-topbar,.cat-filter-panel,.cat-edge-cue,.tt-grid,.tt-bases-section,.offer-grid,.sm-modal,.sm-atlas,.sm-road,.sm-process,.hero-opening,.hero-navigation,.rev-head,.rev-steps,.rev-grid,.res-ref,.res-grid,.res-foot,.inq-head,.inq-grid,.about-head,.about-photo,.about-icons,.about-why,.about-trace,.about-why-infographic,.about-clients,.about-foot,#inquiries';
    let pending = false;
    const visible = (el, r = el.getBoundingClientRect()) =>
      r.width > 0 && r.height > 0 && r.bottom > 58 && r.top < innerHeight - 12;
    const update = (el, on, rect) => {
      const focused = el === document.activeElement || el.contains(document.activeElement);
      el.classList.toggle('sm-motion-in', motion.matches || on || focused);
      el.style.setProperty('--sm-motion-offset', rect.bottom < 58 ? '-12px' : '12px');
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) update(entry.target, entry.isIntersecting, entry.boundingClientRect);
      },
      { rootMargin: '-58px 0px -12px 0px', threshold: 0 }
    );
    function scan() {
      pending = false;
      for (const el of registered) {
        if (!el.isConnected) {
          observer.unobserve(el);
          registered.delete(el);
        }
      }
      const view = document.querySelector('.view.on');
      if (!view) return;
      let order = 0;
      const elements = [...view.querySelectorAll(selectors), ...document.querySelectorAll('footer > span,footer a')];
      for (const el of elements) {
        if (el.closest(protectedGraphics) || el.closest('[hidden],.legacy-form')) continue;
        if (el.parentElement.closest(selectors) && el.parentElement.closest(selectors) !== view) continue;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        if (!registered.has(el)) {
          registered.add(el);
          el.classList.add('sm-motion-target');
          el.style.setProperty('--sm-motion-delay', Math.min(order % 4, 3) * 35 + 'ms');
          observer.observe(el);
        }
        update(el, visible(el, rect), rect);
        order++;
      }
    }
    const queue = () => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(scan);
      }
    };
    const mainEl = document.querySelector('main');
    if (mainEl) new MutationObserver(queue).observe(mainEl, { childList: true, subtree: true });
    addEventListener('sm:route', queue);
    addEventListener('pageshow', queue);
    document.addEventListener('click', queue);
    document.addEventListener('toggle', queue, true);
    motion.addEventListener('change', () => {
      for (const el of registered) {
        const r = el.getBoundingClientRect();
        update(el, visible(el, r), r);
      }
    });
    document.addEventListener('focusin', (event) => {
      const el = event.target.closest('.sm-motion-target');
      if (el) el.classList.add('sm-motion-in');
    });
    document.addEventListener('focusout', (event) => {
      const el = event.target.closest('.sm-motion-target');
      if (el)
        requestAnimationFrame(() => {
          const r = el.getBoundingClientRect();
          update(el, visible(el, r), r);
        });
    });
    scan();
  })();

  /* Why China finishing infographic */
  (() => {
    const root = document.getElementById('aboutWhyInfographic');
    if (!root) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const counterEl = root.querySelector('[data-count-to]');
    const craftGrid = root.querySelector('[data-craft-grid]');
    const craftItems = craftGrid ? [...craftGrid.querySelectorAll('[data-craft-item]')] : [];
    let countRaf = 0;
    let craftTimer = 0;
    let craftIdx = 0;
    let craftHovering = false;
    let active = false;
    const craftImg = root.querySelector('#aboutCraftImg');
    const craftVideo = root.querySelector('#aboutCraftVideo');
    const craftLabel = root.querySelector('#aboutCraftLabel');
    const craftDesc = root.querySelector('#aboutCraftDesc');
    let craftSwapTimer = 0;
    let craftLocked = false;

    function setCraft(idx) {
      const target = craftItems[idx];
      if (!target) return;
      craftItems.forEach((el, i) => {
        const on = i === idx;
        el.classList.toggle('is-lit', on);
        el.setAttribute('aria-selected', String(on));
      });
      const nextVideo = target.dataset.craftVideo;
      const nextSrc = target.dataset.craftImg;
      const labelText = target.textContent.trim();
      const descText = target.dataset.craftDesc || '';
      if (craftLabel) craftLabel.textContent = labelText;
      if (craftDesc) craftDesc.textContent = descText;
      if (craftVideo && nextVideo) {
        if (craftVideo.getAttribute('src') !== nextVideo) {
          clearTimeout(craftSwapTimer);
          craftVideo.classList.add('is-swapping');
          craftSwapTimer = setTimeout(() => {
            if (nextSrc) craftVideo.setAttribute('poster', nextSrc);
            craftVideo.setAttribute('src', nextVideo);
            craftVideo.setAttribute('aria-label', `${labelText} stone fabrication`);
            craftVideo.load();
            if (!reduced.matches) craftVideo.play().catch(() => {});
            requestAnimationFrame(() => craftVideo.classList.remove('is-swapping'));
          }, 120);
        } else if (!reduced.matches && craftVideo.paused) {
          craftVideo.play().catch(() => {});
        }
        return;
      }
      if (craftImg && nextSrc && craftImg.getAttribute('src') !== nextSrc) {
        clearTimeout(craftSwapTimer);
        craftImg.classList.add('is-swapping');
        craftSwapTimer = setTimeout(() => {
          craftImg.setAttribute('src', nextSrc);
          craftImg.setAttribute('alt', `${labelText} stone fabrication`);
          requestAnimationFrame(() => craftImg.classList.remove('is-swapping'));
        }, 120);
      }
    }
    const stopCraft = () => {
      clearInterval(craftTimer);
      craftTimer = 0;
      if (craftVideo && !craftVideo.paused) craftVideo.pause();
    };
    const startCraft = () => {
      stopCraft();
      if (!craftItems.length) return;
      setCraft(craftIdx);
      if (reduced.matches) return;
      craftTimer = setInterval(() => {
        if (craftHovering || craftLocked || document.hidden) return;
        craftIdx = (craftIdx + 1) % craftItems.length;
        setCraft(craftIdx);
      }, 6500);
    };
    if (craftGrid) {
      craftItems.forEach((el, i) => {
        el.addEventListener('pointerenter', () => {
          craftHovering = true;
          craftIdx = i;
          setCraft(i);
        });
        el.addEventListener('click', () => {
          craftLocked = true;
          craftIdx = i;
          setCraft(i);
        });
      });
      craftGrid.addEventListener('pointerleave', () => {
        craftHovering = false;
      });
    }
    function animateCounter() {
      if (!counterEl) return;
      const target = Number(counterEl.dataset.countTo) || 10000;
      const suffix = counterEl.dataset.countSuffix || '';
      cancelAnimationFrame(countRaf);
      if (reduced.matches) {
        counterEl.textContent = target.toLocaleString('en-US') + suffix;
        return;
      }
      const startVal = Math.round(target * 0.18);
      const duration = 2400;
      const startTs = performance.now();
      function tick(now) {
        const t = Math.min(1, (now - startTs) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const val = Math.round(startVal + (target - startVal) * eased);
        counterEl.textContent = val.toLocaleString('en-US') + suffix;
        if (t < 1) countRaf = requestAnimationFrame(tick);
        else counterEl.textContent = target.toLocaleString('en-US') + suffix;
      }
      countRaf = requestAnimationFrame(tick);
    }
    const enter = () => {
      if (active) return;
      active = true;
      root.classList.add('is-in');
      animateCounter();
      startCraft();
    };
    const reset = () => {
      active = false;
      root.classList.remove('is-in');
      cancelAnimationFrame(countRaf);
      stopCraft();
    };
    if (!reduced.matches) root.classList.add('is-anim-ready');
    else {
      root.classList.add('is-in');
      setCraft(0);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) enter();
          else {
            const aboutView = document.getElementById('about');
            if (!aboutView || !aboutView.classList.contains('on')) reset();
          }
        },
        { threshold: 0.15 }
      ).observe(root);
    } else enter();
    window.addEventListener('sm:route', () => {
      const aboutView = document.getElementById('about');
      if (!aboutView || !aboutView.classList.contains('on')) reset();
      else {
        requestAnimationFrame(() => {
          const r = root.getBoundingClientRect();
          if (r.height > 0 && r.top < window.innerHeight && r.bottom > 0) enter();
        });
      }
    });
  })();

  /* Unified slow-luxury architectural animation controller */
  (() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches || !('IntersectionObserver' in window)) return;
    document.body.classList.add('sm-page-anim');
    const CARD_SEL = [
      '#invGrid .cat-card',
      '#ttGrid .cat-card',
      '#offerGrid .cat-card',
      '#resGrid .cat-card',
      '#casesGrid .case-card',
      '#ttBasesGrid .tt-base-item',
      '#inqList > *',
      '#xMatch > *',
    ].join(',');
    const MEDIA_SEL = ['.sm-about-img', '.about-photo', '.rev-stage', '.about-globe-stage'].join(',');
    const ITEM_SEL = [
      '.sm-about-body', '.sm-flow-intro', '.sm-flow-list > li', '.sm-prod-head', '.sm-marquee-viewport',
      '.sm-aud-head', '.sm-aud-grid > li', '.sm-home-faq .sm-sec-head', '#homeFaqList .faq-open',
      '.cat-topbar', '.tt-sub-head', '.cases-head', '.prod-head', '.prod-row', '.prod-foot',
      '.prod-hero', '.prod-sec-head', '.prod-cap', '.prod-reel', '.prod-step', '.prod-drylay-banner', '.prod-cta',
      '.about-head', '.about-icons > li', '.about-trace-top', '.about-map-footer', '.about-chain > li',
      '.about-clients', '.about-foot', '.rev-head', '.rev-steps', '.rev-panel-bar', '.rev-checks > li',
      '.rev-actions', '.rev-note', '.res-ref', '.res-foot', '.inq-head', '.inq-material',
      '.inq-panel .inq-section-bar', '.inq-panel .inq-row', '.inq-panel .inq-consent',
      '.inq-panel .inq-actions', '.inq-panel .inq-note',
      '#sent .ok > [data-view-heading]', '#sent .ok > .lead', '#sent .ok > .card', '#sent .ok > .cta',
      '#inquiries > .bar', '#inquiries > .card', '#inquiries > h3', '#inquiries > h2', '#inquiries .ig-st',
      '#idetail > [data-view-heading]', '#idetail > .lead', '#idetail > .split > *', '#idetail > .card',
    ].join(',');
    const ALL_SEL = `${CARD_SEL},${MEDIA_SEL},${ITEM_SEL}`;
    const observed = new WeakSet();
    const io = new IntersectionObserver(
      (entries) => {
        const entering = entries.filter((e) => e.isIntersecting && !e.target.classList.contains('sm-anim-in'));
        if (!entering.length) return;
        entering.sort((a, b) => {
          const ra = a.boundingClientRect;
          const rb = b.boundingClientRect;
          return Math.abs(ra.top - rb.top) > 18 ? ra.top - rb.top : ra.left - rb.left;
        });
        entering.forEach((entry, idx) => {
          const el = entry.target;
          el.style.setProperty('--sm-d', Math.min(idx, 4) * 140 + 'ms');
          el.classList.add('sm-anim-in');
          io.unobserve(el);
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -36px 0px' }
    );
    function registerIn(view) {
      if (!view) return;
      const nodes = [...view.querySelectorAll(ALL_SEL)].filter(
        (el) => !el.closest('[hidden],.legacy-form,#aboutWhyInfographic')
      );
      const immediate = [];
      nodes.forEach((el) => {
        if (!el.classList.contains('sm-anim')) {
          el.classList.add('sm-anim');
          if (el.matches(CARD_SEL)) el.classList.add('sm-anim-card');
          else if (el.matches(MEDIA_SEL)) el.classList.add('sm-anim-media');
        }
        if (!el.classList.contains('sm-anim-in')) {
          const r = el.getBoundingClientRect();
          if (r.height > 0 && r.top < window.innerHeight - 16 && r.bottom > 20) immediate.push(el);
          else if (!observed.has(el)) {
            observed.add(el);
            io.observe(el);
          }
        }
      });
      if (immediate.length) {
        immediate.sort((a, b) => {
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          return Math.abs(ra.top - rb.top) > 18 ? ra.top - rb.top : ra.left - rb.left;
        });
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            immediate.forEach((el, idx) => {
              el.style.setProperty('--sm-d', Math.min(idx, 5) * 135 + 'ms');
              el.classList.add('sm-anim-in');
            });
          })
        );
      }
    }
    let scanQueued = false;
    const queueScan = () => {
      if (scanQueued) return;
      scanQueued = true;
      requestAnimationFrame(() => {
        scanQueued = false;
        const activeView = document.querySelector('.view.on');
        if (activeView) registerIn(activeView);
      });
    };
    const mainEl = $('main');
    if (mainEl) new MutationObserver(queueScan).observe(mainEl, { childList: true, subtree: true });
    window.addEventListener('sm:route', () => {
      $$('.view:not(.on) .sm-anim.sm-anim-in').forEach((el) => {
        el.classList.remove('sm-anim-in');
        el.style.removeProperty('--sm-d');
        observed.delete(el);
      });
      requestAnimationFrame(() => requestAnimationFrame(queueScan));
    });
    reduced.addEventListener('change', () => {
      if (reduced.matches) document.body.classList.remove('sm-page-anim');
    });
    requestAnimationFrame(queueScan);
  })();

  /* Production page: discipline filter tabs & viewport-aware workshop reels */
  (() => {
    const view = document.getElementById('production');
    if (!view) return;
    const filters = [...view.querySelectorAll('[data-prod-filter]')];
    const caps = [...view.querySelectorAll('.prod-cap')];
    filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.prodFilter || 'all';
        filters.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        caps.forEach((card) => {
          const match = key === 'all' || card.dataset.prodGroup === key;
          card.hidden = !match;
          if (match) card.classList.add('sm-anim-in');
        });
      });
    });

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reels = [...view.querySelectorAll('[data-prod-reel] video, .prod-hero video')];
    if (reels.length && 'IntersectionObserver' in window) {
      const reelIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            const v = e.target;
            if (e.isIntersecting && !reduced.matches) v.play().catch(() => {});
            else if (!v.paused) v.pause();
          });
        },
        { threshold: 0.2 }
      );
      reels.forEach((v) => reelIO.observe(v));
    }
    const homeVid = document.querySelector('.sm-about-video');
    if (homeVid && 'IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          const vis = entries.some((e) => e.isIntersecting);
          if (vis && !reduced.matches) homeVid.play().catch(() => {});
          else if (!homeVid.paused) homeVid.pause();
        },
        { threshold: 0.15 }
      ).observe(homeVid);
    }
    reels.forEach((v) => {
      const fig = v.closest('[data-prod-reel]');
      if (!fig) return;
      fig.addEventListener('click', () => {
        if (v.paused) v.play().catch(() => {});
        else v.pause();
      });
    });
  })();
}
