import {
  $,
  $$,
  area,
  esc,
  slabs,
  stoneBgClass,
  stoneBgStyle,
  store,
  toast,
} from './utils.js';
import {
  S,
  addStone,
  allProducts,
  clearStones,
  loadSelection,
  removeStone,
  syncSelection,
} from './state.js';
import { go } from './router.js';

const SQFT_PER_M2 = 10.7639;

function getAreaUnit(section) {
  const active = section.querySelector('[data-area-unit].is-active');
  return active ? active.dataset.areaUnit : 'm²';
}

function setTwoLineSpec(el, line1, line2) {
  if (!el) return;
  el.textContent = '';
  el.append(document.createTextNode(line1), document.createElement('br'), document.createTextNode(line2));
}

export function renderInq() {
  const s = S.sel[0] || null;
  const qEl = $('#qty');
  const f = $('#form');
  if (!qEl || !f) return;
  const q = +qEl.value || 1;
  const m = f.elements.msg;
  if (!s) {
    $('#iThumb').className = 'thumb';
    $('#iName').textContent = 'No stone selected';
    $('#iSpec').textContent = 'Browse our catalogue to add a stone';
    $('#iQty').textContent = q + (q > 1 ? ' slabs' : ' slab');
    $('#iArea').textContent = '-';
    if (!m.dataset.edit) {
      m.value = 'I would like to inquire about natural stone slabs for my project. Please share available options and pricing.';
    }
    m.oninput = () => {
      m.dataset.edit = 1;
    };
    return;
  }
  $('#iThumb').className = 'thumb ' + stoneBgClass(s);
  $('#iName').textContent = s.n + (S.sel.length > 1 ? ` +${S.sel.length - 1} more` : '');
  setTwoLineSpec($('#iSpec'), `${s.c} · ${s.k}`, `${s.w} × ${s.h} cm · 20 mm`);
  $('#iQty').textContent = q + (q > 1 ? ' slabs' : ' slab');
  $('#iArea').textContent = area(s, q) + ' m²';
  if (!m.dataset.edit) {
    m.value = `I’m interested in ${s.n} for a kitchen countertop. Please share pricing and delivery.`;
  }
  m.oninput = () => {
    m.dataset.edit = 1;
  };
}

export function renderInqs() {
  const l = store.get();
  const head = $('#inqHead');
  const list = $('#inqList');
  if (head) head.textContent = `All inquiries (${l.length})`;
  if (!list) return;
  list.innerHTML = l.length
    ? l
        .map((r) => {
          const s = allProducts.find((x) => x.c === r.c) || slabs[0];
          const qtyNum = Number(r.qty) || 1;
          return `<div class="card mat" style="margin:0;align-items:flex-start"><div class="thumb ${stoneBgClass(s)}" style="width:clamp(80px,18vw,125px);height:clamp(80px,18vw,125px)"></div><div><p class="gold sm">${esc(r.id)}</p><h2 style="font-size:24px;margin:4px 0 12px">${esc(s.n)}</h2><p class="sm mu">${esc(r.type)} · ${esc(r.loc)}<br>${esc(r.date)} · ${esc(qtyNum)} slab${qtyNum > 1 ? 's' : ''} · ${esc(r.area)} m²</p><p class="sm mt2"><span class="gold">Sent, awaiting team review</span> · <a href="#" data-inq="${esc(r.id)}">View details →</a></p></div></div>`;
        })
        .join('')
    : '<div class="card"><p>No inquiries yet.</p><a class="btn mt2" href="/stone-slabs/">Browse inventory →</a></div>';
}

export function renderIdetail() {
  const r = S.last || store.get()[0];
  if (!r) return go('inquiries');
  const s = allProducts.find((x) => x.c === r.c) || slabs[0];
  const qtyNum = Number(r.qty) || 1;
  $('#xCrumb').textContent = 'MY INQUIRIES · ' + String(r.id ?? '');
  $('#xSub').textContent = `Submitted ${r.date ?? ''} · Sent, awaiting team review`;
  $('#xName').textContent = s.n;
  $('#xSpec').textContent = `${s.c} · ${s.k} · ${s.w} × ${s.h} cm · 20 mm`;
  $('#xProj').textContent = `${r.type ?? ''} · ${r.loc ?? ''}`;
  $('#xQty').textContent = `${qtyNum} slab${qtyNum > 1 ? 's' : ''} · ${r.area ?? ''} m² · ${r.time ?? ''}`;
  $('#xMsg').textContent = r.msg || 'None';
  const mt = [s, ...slabs.filter((x) => x !== s && x.n !== s.n)].slice(0, 3);
  $('#xMatch').innerHTML = mt
    .map(
      (m) =>
        `<div class="card"><div class="img ${stoneBgClass(m)}" style="aspect-ratio:2/1"></div><h3 class="mt2">${esc(m.n)}</h3><p class="sm mu">${esc(m.k)} · ${esc(m.w)} × ${esc(m.h)} cm</p><button type="button" class="lnk sm mt2" data-slab="${esc(m.c)}">View material →</button></div>`
    )
    .join('');
}

export function updateContactLinks(view, forceRecalcArea = false) {
  if (view !== 'inquiry' && view !== 'samples') return;
  const sample = view === 'samples';
  const selected = S.sel.slice();
  const section = document.getElementById(view);
  if (!section) return;
  const qtyEl = section.querySelector('[data-contact-qty]');
  const rawQty = parseInt(qtyEl ? qtyEl.value : '1', 10);
  const quantity = Number.isFinite(rawQty) && rawQty > 0 ? Math.min(9999, rawQty) : 1;
  const unitEl = section.querySelector('[data-qty-unit]');
  if (unitEl) unitEl.textContent = quantity === 1 ? 'slab' : 'slabs';
  const labelEl = section.querySelector('[data-contact-label]');
  if (labelEl) {
    labelEl.textContent = selected.length > 1 ? `Selected materials (${selected.length})` : 'Selected material';
  }
  const barActions = section.querySelector('[data-contact-bar-actions]');
  if (barActions) {
    if (selected.length === 0) {
      barActions.innerHTML = '<a class="lnk sm" href="/stone-slabs/">Browse stones →</a>';
    } else if (selected.length === 1) {
      barActions.innerHTML = '<a class="lnk sm" href="/stone-slabs/">Change stone →</a>';
    } else {
      barActions.innerHTML =
        '<button type="button" class="inq-clear-btn" data-clear-stones>Clear all</button><span class="inq-bar-sep" aria-hidden="true">·</span><a class="lnk sm" href="/stone-slabs/">+ Add stone</a>';
    }
  }
  const summary = section.querySelector('[data-contact-summary]');
  const selectionKey = selected.map((s) => s.c).join(',') || '__empty__';
  let selectionChanged = false;
  if (summary && summary.dataset.selection !== selectionKey) {
    selectionChanged = true;
    summary.dataset.selection = selectionKey;
    if (selected.length) {
      const removeLabel = selected.length === 1 ? '× Remove stone' : '× Remove';
      summary.innerHTML = selected
        .map((s) => {
          const perSlab = ((s.w * s.h) / 1e4).toFixed(2);
          return `<article class="inq-stone"><div class="inq-stone-photo ${stoneBgClass(s)}"${stoneBgStyle(s)} role="img" aria-label="${esc(s.n)}"></div><div class="inq-stone-meta"><div class="inq-stone-head"><h2>${esc(s.n)}</h2><button type="button" class="inq-remove-btn" data-remove-stone="${esc(s.c)}" aria-label="Remove ${esc(s.n)}">${esc(removeLabel)}</button></div><p class="inq-stone-code">${esc(s.c)} · ${esc(s.k)}</p><div class="inq-stone-specs"><span>${esc(s.w)} × ${esc(s.h)} cm · 20 mm</span><span>${esc(perSlab)} m² per slab</span></div></div></article>`;
        })
        .join('');
    } else {
      summary.innerHTML = `<div class="inq-empty"><svg class="inq-empty-ic" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="square" aria-hidden="true"><rect x="4" y="5" width="20" height="18"/><path d="M4 13c4-1.5 7 2 11 .5S21 10 24 11"/><path d="M4 18c5 1 8-2.5 13-1s5 1 7 .5"/></svg><h2>No stone selected</h2><p class="inq-empty-copy">Choose a slab from our catalogue or match from a photo, or send a general ${sample ? 'sample' : 'project'} inquiry directly.</p><div class="inq-empty-actions"><a class="btn s" href="/stone-slabs/">Browse stone slabs →</a><button type="button" class="btn o s" data-upload>Match a photo</button></div></div>`;
    }
  }
  const unit = getAreaUnit(section);
  const autoM2 = selected.reduce((sum, s) => sum + (s.w * s.h * quantity) / 1e4, 0);
  const autoDisplay = selected.length ? (unit === 'sq ft' ? autoM2 * SQFT_PER_M2 : autoM2).toFixed(2) : '';
  const areaEl = section.querySelector('[data-contact-area-input]');
  if (areaEl) {
    areaEl.placeholder = selected.length ? '' : 'Optional';
    if (forceRecalcArea || selectionChanged || (!areaEl.dataset.custom && selected.length)) {
      if (selected.length) {
        areaEl.dataset.custom = '';
        areaEl.value = autoDisplay;
      } else if (!areaEl.dataset.custom) {
        areaEl.value = '';
      }
    }
  }
  const typedArea = areaEl ? parseFloat(areaEl.value) : NaN;
  const hasArea = Number.isFinite(typedArea) && typedArea > 0;
  const areaText = hasArea ? `${areaEl.value.trim()} ${unit}` : autoDisplay ? `${autoDisplay} ${unit}` : '';
  const noteEl = section.querySelector('[data-contact-note]');
  const note = noteEl ? noteEl.value.trim() : '';
  const noteLine = note ? `\nProject note: ${note}` : '';
  const hintEl = section.querySelector('[data-contact-hint]');
  if (hintEl) {
    hintEl.textContent = selected.length
      ? sample
        ? 'Opens a prepared message with your selected stone and sample request.'
        : 'Opens a prepared message with your selected stone and slab quantity.'
      : sample
        ? 'No stone selected. Opens a general sample request so our team can recommend options.'
        : 'No stone selected. Opens a general inquiry so our team can recommend slabs.';
  }
  let message;
  if (selected.length) {
    const origin =
      typeof location !== 'undefined' && /^https?:/i.test(location.origin)
        ? location.origin
        : 'https://slabmatch.online';
    const photoUrlFor = (s) => {
      const raw = s?.img || (Array.isArray(s?.imgs) && s.imgs[0]) || '';
      if (!raw) return '';
      if (/^https?:\/\//i.test(raw)) return raw;
      return origin + (raw.startsWith('/') ? raw : '/' + raw);
    };
    const descriptions = selected.map((s) => {
      const line = `• ${s.n} (${s.c}), ${s.k}, ${s.w} × ${s.h} cm × 20 mm, ${quantity} slab${quantity > 1 ? 's' : ''}`;
      const pUrl = photoUrlFor(s);
      return pUrl ? `${line}\n  Photo: ${pUrl}` : line;
    });
    const areaLine = areaText ? `\nEstimated slab area: ${areaText}.` : '';
    message = `Hello SlabMatch, I would like to ${sample ? 'request a sample of' : 'inquire about'}:\n${descriptions.join('\n')}${areaLine}${noteLine}\nPlease share ${sample ? 'sample and courier options' : 'pricing and availability'}.`;
  } else {
    const areaLine = areaText ? `\nEstimated slab area: ${areaText}.` : '';
    message = `Hello SlabMatch, I would like to ${sample ? 'request stone samples' : 'inquire about natural stone slabs'} for my project.\nSelected material: Not yet selected (please recommend options)\nEstimated quantity: ${quantity} slab${quantity > 1 ? 's' : ''}${areaLine}${noteLine}\nPlease share ${sample ? 'sample and courier options' : 'available options, pricing, and lead time'}.`;
  }
  const waLink = section.querySelector('[data-contact-wa]');
  const emailLink = section.querySelector('[data-contact-email]');
  if (waLink) waLink.href = 'https://wa.me/8613660311316?text=' + encodeURIComponent(message);
  if (emailLink) {
    emailLink.href =
      'mailto:hello@slabmatch.com?subject=' +
      encodeURIComponent(sample ? 'Sample request' : 'Project inquiry') +
      '&body=' +
      encodeURIComponent(message);
  }
}

export function initInquiryListeners() {
  const qtyEl = $('#qty');
  if (qtyEl) qtyEl.onchange = renderInq;

  const sendBtn = $('#send');
  if (sendBtn) {
    sendBtn.onclick = () => {
      const f = $('#form');
      const bad = [];
      $$('[required]', f).forEach((i) => {
        const ok = i.type === 'email' ? /^\S+@\S+\.\S+$/.test(i.value) : i.value.trim();
        i.classList.toggle('err', !ok);
        i.closest('div').querySelector('.errm').style.display = ok ? 'none' : 'block';
        if (!ok) bad.push(i);
      });
      const ag = $('#agree').checked;
      $('#agreeErr').style.display = ag ? 'none' : 'block';
      if (bad.length || !ag) {
        (bad[0] || $('#agree')).focus();
        return;
      }
      if (!S.sel.length) {
        toast('Select a material first');
        return;
      }
      const d = Object.fromEntries(new FormData(f));
      const s = S.sel[0];
      const q = +d.qty;
      const now = new Date();
      const id = `SM-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${s.c.slice(-3)}`;
      const more = S.sel.filter((x) => x.c !== s.c).map((x) => x.n + ' (' + x.c + ')');
      if (more.length) d.msg = (d.msg ? d.msg + '\n' : '') + 'Also interested in: ' + more.join(', ');
      const rec = {
        id,
        c: s.c,
        qty: q,
        area: area(s, q),
        date: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
        ...d,
      };
      store.set([rec, ...store.get()]);
      S.last = rec;
      $('#sThanks').textContent = `Thank you, ${d.name.split(' ')[0]}. You’re one step closer to your dream space.`;
      $('#sNo').textContent = id;
      $('#sDate').textContent = rec.date + ' · ✓ Sent';
      $('#sThumb').className = 'thumb ' + stoneBgClass(s);
      $('#sName').textContent = s.n;
      $('#sMail').textContent = d.email;
      setTwoLineSpec(
        $('#sInfo'),
        `${s.c} · ${s.k} · ${s.w} × ${s.h} cm`,
        `${q} slab${q > 1 ? 's' : ''} · ${rec.area} m² · ${d.type}, ${d.loc}`
      );
      f.reset();
      delete f.elements.msg.dataset.edit;
      $('#agree').checked = false;
      go('sent');
    };
  }

  $('#inqList')?.addEventListener('click', (e) => {
    const a = e.target.closest('[data-inq]');
    if (!a) return;
    e.preventDefault();
    S.last = store.get().find((r) => r.id === a.dataset.inq);
    go('idetail');
  });

  const sform = $('#sform');
  if (sform) {
    sform.onsubmit = (e) => {
      e.preventDefault();
      const ok = $('#swa').value.trim() || $('#sem').value.trim();
      $('#sHint').style.color = ok ? '' : '#e07a70';
      if (!ok) return $('#swa').focus();
      e.target.reset();
      toast('Sample request sent');
      go('home');
    };
  }

  document.addEventListener('input', (event) => {
    if (event.target.matches('[data-contact-qty]')) {
      const view = event.target.closest('.view');
      if (view) updateContactLinks(view.id, true);
    } else if (event.target.matches('[data-contact-area-input]')) {
      event.target.dataset.custom = '1';
      const view = event.target.closest('.view');
      if (view) updateContactLinks(view.id, false);
    } else if (event.target.matches('[data-contact-note]')) {
      const view = event.target.closest('.view');
      if (view) updateContactLinks(view.id, false);
    }
  });

  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-contact-qty]')) {
      const view = event.target.closest('.view');
      if (view) updateContactLinks(view.id, true);
    } else if (event.target.matches('[data-contact-area-input],[data-contact-note]')) {
      const view = event.target.closest('.view');
      if (view) updateContactLinks(view.id, false);
    }
  });

  document.addEventListener(
    'blur',
    (event) => {
      if (event.target.matches('[data-contact-qty]')) {
        const n = parseInt(event.target.value, 10);
        event.target.value = Number.isFinite(n) && n > 0 ? Math.min(9999, n) : 1;
        const view = event.target.closest('.view');
        if (view) updateContactLinks(view.id, true);
      } else if (event.target.matches('[data-contact-area-input]')) {
        const n = parseFloat(event.target.value);
        const view = event.target.closest('.view');
        if (!Number.isFinite(n) || n <= 0) {
          event.target.dataset.custom = '';
          if (view) updateContactLinks(view.id, true);
        } else if (view) {
          updateContactLinks(view.id, false);
        }
      }
    },
    true
  );

  document.addEventListener('click', (event) => {
    const unitBtn = event.target.closest('[data-area-unit]');
    if (unitBtn) {
      const view = unitBtn.closest('.view');
      if (!view) return;
      const prevUnit = getAreaUnit(view);
      const nextUnit = unitBtn.dataset.areaUnit;
      if (prevUnit !== nextUnit) {
        const areaEl = view.querySelector('[data-contact-area-input]');
        const curVal = areaEl ? parseFloat(areaEl.value) : NaN;
        view.querySelectorAll('[data-area-unit]').forEach((b) => {
          const on = b === unitBtn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        if (areaEl && Number.isFinite(curVal) && curVal > 0) {
          const converted = nextUnit === 'sq ft' ? curVal * SQFT_PER_M2 : curVal / SQFT_PER_M2;
          areaEl.value = converted.toFixed(2);
        }
        updateContactLinks(view.id, false);
      }
      return;
    }
    const step = event.target.closest('[data-qty-dec],[data-qty-inc]');
    if (step) {
      const view = step.closest('.view');
      const qtyInput = view && view.querySelector('[data-contact-qty]');
      if (qtyInput) {
        const cur = parseInt(qtyInput.value, 10);
        const base = Number.isFinite(cur) && cur > 0 ? cur : 1;
        const next = step.hasAttribute('data-qty-inc') ? Math.min(9999, base + 1) : Math.max(1, base - 1);
        qtyInput.value = next;
        updateContactLinks(view.id, true);
      }
      return;
    }
    const remBtn = event.target.closest('[data-remove-stone]');
    if (remBtn) {
      event.preventDefault();
      const removed = removeStone(remBtn.dataset.removeStone);
      if (removed) toast(`Removed ${removed.n}`);
      return;
    }
    const clearBtn = event.target.closest('[data-clear-stones]');
    if (clearBtn) {
      event.preventDefault();
      clearStones();
      toast('Cleared selected stones');
      return;
    }
    const action = event.target.closest('[data-contact-wa],[data-contact-email]');
    if (!action) return;
    const consent = action.closest('.contact-request').querySelector('[data-contact-consent]');
    if (!consent.checked) {
      event.preventDefault();
      consent.reportValidity();
      consent.focus();
    }
  });

  document.addEventListener('click', (event) => {
    const sample = event.target.closest('[data-sample],[data-sample-current]');
    if (sample) {
      const material = allProducts.find((s) => s.c === sample.dataset.sample);
      if (material) addStone(material);
      go('samples');
      updateContactLinks('samples');
    }
  });

  addEventListener('storage', (event) => {
    if (event.key === 'sm_sel_codes') {
      S.sel = loadSelection();
      syncSelection({ recalcArea: true, skipSave: true });
    }
  });
}
