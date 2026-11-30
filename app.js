const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const slabs=[
{c:'IV-028',n:'Ivory Travertine',t:'trav',w:280,h:140,k:'Travertine',m:96},
{c:'CG-014',n:'Calacatta Gold',t:'cal',w:320,h:160,k:'Marble',m:84},
{c:'PG-012',n:'Pietra Grey',t:'grey',w:300,h:170,k:'Marble',m:68},
{c:'VA-006',n:'Verde Alpi',t:'verde',w:290,h:180,k:'Marble',m:61},
{c:'CG-015',n:'Calacatta Gold',t:'cal',w:310,h:160,k:'Marble',available:false},
{c:'IV-029',n:'Ivory Travertine',t:'trav',w:285,h:145,k:'Travertine',available:false}];
const src=[
{c:'CW-101',n:'Calacatta White',t:'white',origin:'Italy',w:300,h:180,k:'Marble',price:'USD 180 per m²'},
{c:'CR-102',n:'Carrara White',t:'carr',origin:'Italy',w:280,h:160,k:'Marble',price:'USD 108 per m²'},
{c:'CG-103',n:'Calacatta Gold',t:'cal',origin:'Italy',w:300,h:190,k:'Marble',price:'USD 260 per m²'},
{c:'ED-104',n:'Emperador Dark',t:'emp',origin:'Spain',w:270,h:160,k:'Marble',price:'USD 83.60 per m²'},
{c:'NM-105',n:'Nero Marquina',t:'nero',origin:'Spain',w:280,h:170,k:'Marble',price:'USD 110 per m²'},
{c:'TR-106',n:'Travertine',t:'trav',origin:'Turkey',w:300,h:180,k:'Travertine',price:'USD 72.25 per m²'}];
const allProducts=[
  slabs[0],slabs[1],slabs[2],slabs[3],
  src[0],src[4],src[1],src[3],
  slabs[4],slabs[5],src[2],src[5]
];
const homeProducts=[
  ...slabs.map(s=>({...s,meta:`${s.c} · ${s.w} × ${s.h} cm`,foot:s.k})),
  ...src.filter(s=>['CW-101','CR-102','ED-104','NM-105'].includes(s.c)).map(s=>({...s,meta:`${s.origin} · ${s.w} × ${s.h} cm`,foot:s.price}))
];
const tops=[['Calacatta White','white','Rectangle','1400 × 800','260'],['Carrara White','carr','Rectangle','1200 × 600','150'],['Calacatta Gold','cal','Round','Ø900','320'],['Nero Marquina','nero','Rectangle','1600 × 900','180'],['Travertine','trav','Square','1200 × 1200','140']];
const bases=[['Black Double Pedestal','Powder-coated steel · Up to 1600 × 900 mm','140','b1'],['Black X-Frame','Powder-coated steel · Up to 1800 × 950 mm','160','b2'],['Brass Twin Pedestal','Brushed brass steel · Rectangle or Ø900 tops','220','b3'],['Oak Trestle','Solid oak, matte finish · Up to 1600 × 900 mm','190','b4']];
const slabOffers=[
  {c:'TR-106',n:'Travertine',t:'trav',origin:'Turkey',w:300,h:180,k:'Travertine',oldPrice:'USD 85 per m²',price:'USD 72.25 per m²',lot:'6 slabs left'},
  {c:'ED-104',n:'Emperador Dark',t:'emp',origin:'Spain',w:270,h:160,k:'Marble',oldPrice:'USD 95 per m²',price:'USD 83.60 per m²',lot:'4 slabs left'},
  {c:'CR-102',n:'Carrara White',t:'carr',origin:'Italy',w:280,h:160,k:'Marble',oldPrice:'USD 120 per m²',price:'USD 108 per m²',lot:'8 slabs left'},
  {c:'CG-103',n:'Calacatta Gold',t:'cal',origin:'Italy',w:300,h:190,k:'Marble',oldPrice:'USD 290 per m²',price:'USD 260 per m²',lot:'5 slabs left'},
  {c:'NM-105',n:'Nero Marquina',t:'nero',origin:'Spain',w:280,h:170,k:'Marble',oldPrice:'USD 125 per m²',price:'USD 110 per m²',lot:'7 slabs left'},
  {c:'PG-012',n:'Pietra Grey',t:'grey',origin:'Direct stock',w:300,h:170,k:'Marble',oldPrice:'USD 115 per m²',price:'USD 98 per m²',lot:'5 slabs left'}
];
const ttShapes=['all'];
let ttShapeFilter='all',offerTypeFilter='all';
const faq=[
['How do you source and match slabs?','We source across quarries and stone markets. Send a name or photo; we inspect candidates and source alternatives if needed.'],
['Is matching done automatically by AI?','Matching is visual and preliminary. Our team reviews every shortlist.'],
['What are the payment terms?','Paid in full before shipping. Terms are on the proforma invoice.'],
['Can I get samples before ordering?','Yes. Free for genuine buyers; you pay courier.'],
['What QC do you do before shipment?','Digital and physical dry-lay, with video before packing.'],
['Can I visit the factory?','Yes. Factory visits are welcome.'],
['Do you offer standalone QC for stone sourcing?','Yes. Standalone on-site QC is available before packing and shipping.'],
['Do you handle export and shipping?','Yes. Production, inspection, packing, documents, and shipping.'],
['Can I order one slab or a small quantity?','Yes. Tell us your quantity in the inquiry form.'],
['What shipping methods and lead times are available?','Confirmed per project.'],
['How is export packing handled?','Packing and inspection are done before shipping.'],
['What export documents are provided?','Prepared with your shipment and listed on the proforma invoice.'],
['How do I maintain the marble?','pH-neutral cleaner, soft cloth. Avoid acid and abrasives.']];
const S={cur:slabs[0],sel:[slabs[0]],photo:null,photoName:'kitchen-inspiration.jpg'};
const store={get:()=>{try{return JSON.parse(localStorage.getItem('sm_inq')||'[]')}catch(e){return[]}},set:v=>{try{localStorage.setItem('sm_inq',JSON.stringify(v))}catch(e){}}};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2200)};
const go=v=>{location.hash=v};
const area=(s,q)=>(s.w*s.h*q/1e4).toFixed(2);
const desc=s=>s.k==='Travertine'?'Warm tones, layered pattern. Honed finish.':`Natural veining. ${s.f} finish.`;

/* routing */
if('scrollRestoration' in history)history.scrollRestoration='manual';
function resetTop(){window.scrollTo(0,0);requestAnimationFrame(()=>window.scrollTo(0,0))}
function closeNavDd(){
  const dd=$('#navCatDd'),btn=$('#navCatBtn');
  if(dd){
    dd.classList.remove('is-open');
    if(document.activeElement&&dd.contains(document.activeElement))document.activeElement.blur();
  }
  if(btn)btn.setAttribute('aria-expanded','false');
}
function setDrawerCat(open){
  const btn=$('#drawerCatBtn'),sub=$('#drawerCatSub');
  if(!btn||!sub)return;
  sub.hidden=!open;
  btn.setAttribute('aria-expanded',String(open));
}
function route(){
  let h=location.hash.slice(1)||'home';
  if(h==='detail'){openMaterialModal(S.cur);h='inventory'}
  const el=document.getElementById(h);if(!el||!el.classList.contains('view'))h='home';
  $$('.view').forEach(v=>v.classList.toggle('on',v.id===h));
  const isCat=h==='inventory'||h==='tabletops'||h==='offers';
  $$('.top-nav a,#drawer a').forEach(a=>a.classList.toggle('is-active',a.getAttribute('href')==='#'+h));
  $('#navCatBtn')?.classList.toggle('is-active',isCat);
  $('#drawerCatBtn')?.classList.toggle('is-active',isCat);
  if(isCat)setDrawerCat(true);
  $('#reqBtn')?.classList.toggle('act',h==='samples');
  closeNavDd();
  $('#drawer').classList.remove('on');resetTop();
  updateContactLinks(h);
  ({inventory:renderInv,tabletops:renderTabletops,offers:renderOffers,results:renderRes,inquiry:renderInq,inquiries:renderInqs,idetail:renderIdetail})[h]?.();
  requestAnimationFrame(updatePageCues);
}
addEventListener('hashchange',route);
addEventListener('load',()=>{if(location.hash)resetTop()});
document.addEventListener('click',e=>{
  const g=e.target.closest('[data-go]');if(g){e.preventDefault();go(g.dataset.go)}
  if(e.target.closest('[data-demo]')){e.preventDefault();setPhoto(null,'kitchen-inspiration.jpg')}
  const d=e.target.closest('[data-slab]');if(d){e.preventDefault();const found=allProducts.find(s=>s.c===d.dataset.slab)||slabs[0];openMaterialModal(found)}
  const topCard=e.target.closest('[data-top-idx]');if(topCard){e.preventDefault();openTopModal(Number(topCard.dataset.topIdx))}
  const offerCard=e.target.closest('[data-offer-code]');if(offerCard){e.preventDefault();const off=slabOffers.find(o=>o.c===offerCard.dataset.offerCode);if(off)openOfferModal(off)}
  if(e.target.closest('#navCatBtn')){
    const dd=$('#navCatDd'),btn=$('#navCatBtn');
    const open=!dd.classList.contains('is-open');
    dd.classList.toggle('is-open',open);
    btn.setAttribute('aria-expanded',String(open));
    return;
  }
  if(!e.target.closest('#navCatDd'))closeNavDd();
  if(e.target.closest('#drawerCatBtn')){
    const sub=$('#drawerCatSub');
    setDrawerCat(sub.hidden);
    return;
  }
  if(e.target.id==='promoClose'){$('#promoBar').hidden=true;requestAnimationFrame(updatePageCues)}
  if(e.target.id==='menuBtn')$('#drawer').classList.add('on');
  if(e.target.id==='drawer'||e.target.closest('#drawer a'))$('#drawer').classList.remove('on');
  if(e.target.id==='materialModal'||e.target.id==='mClose')closeMaterialModal();
});
addEventListener('keydown',e=>{
  if(e.key==='Escape'){$('#drawer').classList.remove('on');closeNavDd();closeMaterialModal()}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('article[data-slab],article[data-top-idx],article[data-offer-code]')){
    e.preventDefault();
    e.target.click();
  }
});

/* upload */
function setPhoto(url,name){
  S.photo=url;S.photoName=name;
  $$('#revBox,#resBox,#xImg').forEach(b=>{b.style.background=url?`center/cover url("${url}")`:'';b.classList.toggle('kit',!url)});
  $('#revName').textContent=name;go('review');
}
function pick(f){
  if(!f)return;
  if(!/^image\/(jpeg|png|webp)$/.test(f.type))return toast('Use a JPG, PNG or WEBP file');
  if(f.size>20*1048576)return toast('File is over 20 MB');
  const r=new FileReader();r.onload=()=>setPhoto(r.result,f.name);r.readAsDataURL(f);
}
$('#pick').onclick=$('#replace').onclick=()=>$('#file').click();
$('#snap').onclick=()=>$('#cam').click();
$('#file').onchange=e=>pick(e.target.files[0]);$('#cam').onchange=e=>pick(e.target.files[0]);
const dz=$('#drop');
['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('hot')}));
['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('hot')}));
dz.addEventListener('drop',e=>pick(e.dataTransfer.files[0]));dz.onclick=()=>$('#file').click();

/* results */
function renderRes(){
  $('#resGrid').innerHTML=slabs.slice(0,4).map(s=>{const on=S.sel.includes(s);const st=s.available===false?'Unavailable':'Available';return`<div class="card res"><div class="img ${s.t}"></div><h3 class="mt2">${s.n}</h3><p class="m">${s.k} · ${st}</p><div class="row"><button class="btn o s" data-slab="${s.c}">View material →</button><button class="btn s ${on?'sel':''}" data-pick="${s.c}">${on?'✓ Selected':'+ Add to inquiry'}</button></div></div>`}).join('');
  const n=S.sel.length;$('#resSel').innerHTML=`${n} material${n==1?'':'s'} selected <span class="mu">· ${S.sel.map(s=>s.n).join(', ')}</span>`;
}
$('#resGrid').addEventListener('click',e=>{const b=e.target.closest('[data-pick]');if(!b)return;const s=slabs.find(x=>x.c===b.dataset.pick);S.sel=S.sel.includes(s)?S.sel.filter(x=>x!==s):[...S.sel,s];renderRes()});
$('#resNext').onclick=()=>{if(!S.sel.length)return toast('Select a material first');S.cur=S.sel[0];go('inquiry')};

/* inventory: vertical scroll-down product card grid + responsive filter panel */
const invFilter={avail:'all',type:'all',tone:'all',origin:'all',size:'all'};
function getTone(s){
  if(s.t==='cal'||s.t==='white'||s.t==='carr')return'White';
  if(s.t==='trav'||s.t==='emp')return'Warm';
  if(s.t==='grey'||s.t==='nero')return'Dark';
  if(s.t==='verde')return'Green';
  return'Warm';
}
function renderInv(){
  const q=$('#q').value.trim().toLowerCase();
  const l=allProducts.filter(s=>{
    if(q&&!(s.n+s.c+s.k+(s.origin||'')).toLowerCase().includes(q))return false;
    if(invFilter.avail==='available'&&s.available===false)return false;
    if(invFilter.avail==='unavailable'&&s.available!==false)return false;
    if(invFilter.type!=='all'&&s.k!==invFilter.type)return false;
    if(invFilter.tone!=='all'&&getTone(s)!==invFilter.tone)return false;
    if(invFilter.origin!=='all'){
      if(invFilter.origin==='Direct'){if(s.origin)return false}
      else if(s.origin!==invFilter.origin)return false;
    }
    if(invFilter.size==='standard'&&s.w>=300)return false;
    if(invFilter.size==='large'&&s.w<300)return false;
    return true;
  });
  const activeCount=Object.values(invFilter).filter(v=>v!=='all').length;
  const fBtn=$('#catFilterBtn'),fCount=$('#catFilterCount'),rCount=$('#catResultCount'),rBtn=$('#catFilterReset');
  if(fBtn)fBtn.classList.toggle('has-active',activeCount>0);
  if(fCount){fCount.hidden=activeCount===0;fCount.textContent=`(${activeCount})`}
  if(rCount)rCount.textContent=`Showing ${l.length} of ${allProducts.length} slabs`;
  if(rBtn)rBtn.hidden=activeCount===0&&!q;
  const grid=$('#invGrid');
  if(!l.length){
    grid.innerHTML='<div style="padding:28px 0;grid-column:1/-1"><p class="mu">No stones match your filters.</p><button type="button" class="lnk sm mt2" id="catEmptyReset">Reset filters →</button></div>';
    return;
  }
  grid.innerHTML=l.map(s=>{
    const topMeta=s.origin?`${s.k} · ${s.origin}`:`${s.k} · ${s.c}`;
    const subMeta=`${s.w} × ${s.h} cm · 20 mm${s.price?` · ${s.price}`:''}`;
    return`<article class="cat-card" data-slab="${s.c}" role="button" tabindex="0" aria-label="View ${s.n}"><div class="cat-card-bg ${s.t}" role="img" aria-label="${s.n}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${topMeta}</p><h3>${s.n}</h3><p class="cat-card-meta">${subMeta}</p></div></div></div></article>`;
  }).join('');
  requestAnimationFrame(updatePageCues);
}
function getHomeSectionTops(){
  return ['#home .hero-banner','#home .hero','.sm-about-brief','.sm-flow-section','.sm-prod-band','.sm-aud-section','.sm-home-faq']
    .map(sel=>document.querySelector(sel))
    .filter(Boolean)
    .map((el,i)=>i===0?0:Math.max(0,Math.round(el.getBoundingClientRect().top+window.scrollY-64)));
}
function updatePageCues(){
  const up=$('#catCueUp'),dn=$('#catCueDown');
  if(!up||!dn)return;
  if(window.innerWidth<=1023){
    up.classList.remove('is-visible');dn.classList.remove('is-visible');
    up.setAttribute('aria-hidden','true');dn.setAttribute('aria-hidden','true');
    return;
  }
  const maxScroll=document.documentElement.scrollHeight-window.innerHeight;
  const footer=document.querySelector('footer');
  const footerH=footer?footer.offsetHeight:64;
  const showUp=window.scrollY>160;
  const showDown=maxScroll>100&&window.scrollY<maxScroll-footerH-24;
  up.classList.toggle('is-visible',showUp);
  dn.classList.toggle('is-visible',showDown);
  up.setAttribute('aria-hidden',String(!showUp));
  dn.setAttribute('aria-hidden',String(!showDown));
}
$('#catBtnDown')?.addEventListener('click',()=>{
  if($('#home')?.classList.contains('on')){
    const tops=getHomeSectionTops();
    const next=tops.find(y=>y>window.scrollY+40);
    if(next!==undefined){window.scrollTo({top:next,behavior:'smooth'});return}
  }
  window.scrollTo({top:window.scrollY+Math.round(window.innerHeight*0.76),behavior:'smooth'});
});
$('#catBtnUp')?.addEventListener('click',()=>{
  if($('#home')?.classList.contains('on')){
    const tops=getHomeSectionTops();
    const prev=[...tops].reverse().find(y=>y<window.scrollY-40);
    if(prev!==undefined){window.scrollTo({top:prev,behavior:'smooth'});return}
  }
  const next=window.scrollY-Math.round(window.innerHeight*0.76);
  window.scrollTo({top:next<140?0:next,behavior:'smooth'});
});
addEventListener('scroll',updatePageCues,{passive:true});
addEventListener('resize',updatePageCues,{passive:true});
addEventListener('hashchange',()=>requestAnimationFrame(updatePageCues));
addEventListener('load',updatePageCues);
function resetInvFilters(){
  invFilter.avail='all';invFilter.type='all';invFilter.tone='all';invFilter.origin='all';invFilter.size='all';
  $('#q').value='';
  $$('.cat-chip').forEach(b=>b.classList.toggle('is-active',b.dataset.filterVal==='all'));
  renderInv();
}
$('#q').oninput=renderInv;
const catFilterBtn=$('#catFilterBtn'),catFilterPanel=$('#catFilterPanel');
if(catFilterBtn&&catFilterPanel){
  catFilterBtn.addEventListener('click',()=>{
    const open=catFilterPanel.hidden;
    catFilterPanel.hidden=!open;
    catFilterBtn.classList.toggle('is-open',open);
    catFilterBtn.setAttribute('aria-expanded',String(open));
  });
  catFilterPanel.addEventListener('click',e=>{
    const chip=e.target.closest('.cat-chip');
    if(chip){
      const g=chip.dataset.filterGroup,v=chip.dataset.filterVal;
      invFilter[g]=v;
      catFilterPanel.querySelectorAll(`.cat-chip[data-filter-group="${g}"]`).forEach(b=>b.classList.toggle('is-active',b===chip));
      renderInv();
      return;
    }
    if(e.target.closest('#catFilterReset'))resetInvFilters();
  });
}
document.addEventListener('click',e=>{if(e.target.closest('#catEmptyReset'))resetInvFilters()});

/* view material pop-up modal (Stone Type, dimensions, thickness) */
function openMaterialModal(s){
  if(!s)return;
  S.cur=s;
  const modal=$('#materialModal');
  $('#mImg').className='img sm-modal-img '+s.t;
  const isAvail=s.available!==false;
  const stEl=$('#mStatus');
  stEl.innerHTML=isAvail
    ?'<span class="st-on">Available</span><span class="st-sep">·</span><span class="st-off">Unavailable</span>'
    :'<span class="st-off">Available</span><span class="st-sep">·</span><span class="st-on is-unavail">Unavailable</span>';
  $('#mName').textContent=s.n;
  $('#mCode').textContent=`${s.c} · Natural stone`;
  const rows=[['Stone Type',s.k],['Slab dimensions',`${s.w} × ${s.h} cm`],['Thickness','20 mm']];
  if(s.price)rows.push(['Price',s.price]);
  $('#mSpec').innerHTML=rows.map(r=>`<div class="kv"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  modal.hidden=false;
  document.body.style.overflow='hidden';
  $('#mClose').focus();
}
function openTopModal(idx){
  const t=tops[idx];if(!t)return;
  const match=allProducts.find(s=>s.t===t[1])||slabs[0];
  S.cur=match;
  const modal=$('#materialModal');
  $('#mImg').className='img sm-modal-img '+t[1];
  $('#mStatus').innerHTML='<span class="st-on">Available</span><span class="st-sep">·</span><span class="st-off">Unavailable</span>';
  $('#mName').textContent=t[0]+' Tabletop';
  $('#mCode').textContent=`${t[2]} · Natural stone tabletop`;
  const rows=[['Stone Type',match.k],['Shape',t[2]],['Dimensions',`${t[3]} mm`],['Thickness','20 mm'],['Top price',`USD ${t[4]}`]];
  $('#mSpec').innerHTML=rows.map(r=>`<div class="kv"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  modal.hidden=false;
  document.body.style.overflow='hidden';
  $('#mClose').focus();
}
function openOfferModal(o){
  const match=allProducts.find(s=>s.c===o.c)||slabs[0];
  S.cur=match;
  const modal=$('#materialModal');
  $('#mImg').className='img sm-modal-img '+o.t;
  $('#mStatus').innerHTML='<span class="st-on">Available</span><span class="st-sep">·</span><span class="st-off">Unavailable</span>';
  $('#mName').textContent=o.n;
  $('#mCode').textContent=`${o.c} · ${o.lot}`;
  const rows=[['Stone Type',o.k],['Origin',o.origin],['Slab dimensions',`${o.w} × ${o.h} cm`],['Thickness','20 mm'],['Offer price',o.price]];
  $('#mSpec').innerHTML=rows.map(r=>`<div class="kv"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  modal.hidden=false;
  document.body.style.overflow='hidden';
  $('#mClose').focus();
}
function renderTabletops(){
  const grid=$('#ttGrid');if(!grid)return;
  const items=tops.map((t,i)=>({t,i})).filter(x=>ttShapeFilter==='all'||x.t[2]===ttShapeFilter);
  grid.innerHTML=items.map(({t,i})=>`<article class="cat-card" data-top-idx="${i}" role="button" tabindex="0" aria-label="View ${t[0]} Tabletop"><div class="cat-card-bg ${t[1]}" role="img" aria-label="${t[0]} tabletop"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${t[2]} · ${t[3]} mm</p><h3>${t[0]}</h3><p class="cat-card-meta">USD ${t[4]} · 20 mm stone top</p></div></div></div></article>`).join('');
  const bGrid=$('#ttBasesGrid');
  if(bGrid&&!bGrid.children.length){
    bGrid.innerHTML=bases.map(b=>`<article class="tt-base-item"><div class="tt-base-thumb ${b[3]}" role="img" aria-label="${b[0]}"></div><h3>${b[0]}</h3><p>${b[1]}</p><span class="tt-base-price">USD ${b[2]}</span></article>`).join('');
  }
  requestAnimationFrame(updatePageCues);
}
function renderOffers(){
  const grid=$('#offerGrid');if(!grid)return;
  const items=slabOffers.filter(o=>offerTypeFilter==='all'||o.k===offerTypeFilter);
  grid.innerHTML=items.map(o=>`<article class="cat-card offer-card" data-offer-code="${o.c}" role="button" tabindex="0" aria-label="View ${o.n} offer"><div class="cat-card-bg ${o.t}" role="img" aria-label="${o.n}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${o.k} · ${o.origin} · ${o.lot}</p><h3>${o.n}</h3><p class="cat-card-meta">${o.w} × ${o.h} cm · 20 mm</p><div class="offer-price-row"><span class="offer-price-old">${o.oldPrice}</span><span class="offer-price-new">${o.price}</span></div></div></div></div></article>`).join('');
  requestAnimationFrame(updatePageCues);
}
document.addEventListener('click',e=>{
  const ttBtn=e.target.closest('[data-tt-shape]');
  if(ttBtn){
    ttShapeFilter=ttBtn.dataset.ttShape;
    $$('[data-tt-shape]').forEach(b=>b.classList.toggle('is-active',b===ttBtn));
    renderTabletops();
  }
  const offBtn=e.target.closest('[data-offer-type]');
  if(offBtn){
    offerTypeFilter=offBtn.dataset.offerType;
    $$('[data-offer-type]').forEach(b=>b.classList.toggle('is-active',b===offBtn));
    renderOffers();
  }
});
function closeMaterialModal(){
  const modal=$('#materialModal');
  if(!modal||modal.hidden)return;
  modal.hidden=true;
  document.body.style.overflow='';
}
$('#mAdd').onclick=()=>{if(!S.sel.includes(S.cur))S.sel=[...S.sel,S.cur];closeMaterialModal();toast('Added to inquiry');go('inquiry')};
$('#mSample').onclick=()=>{closeMaterialModal();go('samples');updateContactLinks('samples')};

/* inquiry */
function renderInq(){
  const s=S.cur,q=+$('#qty').value,m=$('#form').elements.msg;
  $('#iThumb').className='thumb '+s.t;$('#iName').textContent=s.n+(S.sel.length>1&&S.sel.includes(s)?` +${S.sel.length-1} more`:'');
  $('#iSpec').innerHTML=`${s.c} · ${s.k}<br>${s.w} × ${s.h} cm · 20 mm`;
  $('#iQty').textContent=q+(q>1?' slabs':' slab');$('#iArea').textContent=area(s,q)+' m²';
  if(!m.dataset.edit)m.value=`I’m interested in ${s.n} for a kitchen countertop. Please share pricing and delivery.`;
  m.oninput=()=>{m.dataset.edit=1};
}
$('#qty').onchange=renderInq;
$('#send').onclick=()=>{
  const f=$('#form'),bad=[];
  $$('[required]',f).forEach(i=>{const ok=i.type==='email'?/^\S+@\S+\.\S+$/.test(i.value):i.value.trim();i.classList.toggle('err',!ok);i.closest('div').querySelector('.errm').style.display=ok?'none':'block';if(!ok)bad.push(i)});
  const ag=$('#agree').checked;$('#agreeErr').style.display=ag?'none':'block';
  if(bad.length||!ag){(bad[0]||$('#agree')).focus();return}
  const d=Object.fromEntries(new FormData(f)),s=S.cur,q=+d.qty,now=new Date();
  const id=`SM-${String(now.getFullYear()).slice(2)}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${s.c.slice(-3)}`;
  const more=S.sel.filter(x=>x!==s).map(x=>x.n+' ('+x.c+')');if(more.length)d.msg=(d.msg?d.msg+'\n':'')+'Also interested in: '+more.join(', ');
  const rec={id,c:s.c,qty:q,area:area(s,q),date:now.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}),...d};
  store.set([rec,...store.get()]);S.last=rec;
  $('#sThanks').textContent=`Thank you, ${d.name.split(' ')[0]}. You’re one step closer to your dream space.`;
  $('#sNo').textContent=id;$('#sDate').textContent=rec.date+' · ✓ Sent';
  $('#sThumb').className='thumb '+s.t;$('#sName').textContent=s.n;$('#sMail').textContent=d.email;
  $('#sInfo').innerHTML=`${s.c} · ${s.k} · ${s.w} × ${s.h} cm<br>${q} slab${q>1?'s':''} · ${rec.area} m² · ${d.type}, ${d.loc}`;
  f.reset();delete f.elements.msg.dataset.edit;$('#agree').checked=false;go('sent');
};

/* my inquiries */
function renderInqs(){
  const l=store.get();
  $('#inqHead').textContent=`All inquiries (${l.length})`;
  $('#inqList').innerHTML=l.length?l.map(r=>{const s=slabs.find(x=>x.c===r.c);return`<div class="card mat" style="margin:0;gap:24px;align-items:flex-start"><div class="thumb ${s.t}" style="width:clamp(80px,18vw,125px);height:clamp(80px,18vw,125px)"></div><div><p class="gold sm">${r.id}</p><h2 style="font-size:24px;margin:4px 0 12px">${s.n}</h2><p class="sm mu">${r.type} · ${r.loc}<br>${r.date} · ${r.qty} slab${r.qty>1?'s':''} · ${r.area} m²</p><p class="sm mt2"><span class="gold">Sent, awaiting team review</span> · <a href="#" data-inq="${r.id}">View details →</a></p></div></div>`}).join(''):'<div class="card"><p>No inquiries yet.</p><a class="btn mt2" href="#inventory">Browse inventory →</a></div>';
}
$('#inqList').addEventListener('click',e=>{const a=e.target.closest('[data-inq]');if(!a)return;e.preventDefault();S.last=store.get().find(r=>r.id===a.dataset.inq);go('idetail')});
function renderIdetail(){
  const r=S.last||store.get()[0];if(!r)return go('inquiries');
  const s=allProducts.find(x=>x.c===r.c)||slabs[0];
  $('#xCrumb').textContent='MY INQUIRIES · '+r.id;$('#xSub').textContent=`Submitted ${r.date} · Sent, awaiting team review`;
  $('#xName').textContent=s.n;$('#xSpec').textContent=`${s.c} · ${s.k} · ${s.w} × ${s.h} cm · 20 mm`;
  $('#xProj').textContent=`${r.type} · ${r.loc}`;$('#xQty').textContent=`${r.qty} slab${r.qty>1?'s':''} · ${r.area} m² · ${r.time}`;
  $('#xMsg').textContent=r.msg||'None';
  const mt=[s,...slabs.filter(x=>x!==s&&x.n!==s.n)].slice(0,3);
  $('#xMatch').innerHTML=mt.map(m=>`<div class="card"><div class="img ${m.t}" style="aspect-ratio:2/1"></div><h3 class="mt2">${m.n}</h3><p class="sm mu">${m.k} · ${m.w} × ${m.h} cm</p><button type="button" class="lnk sm mt2" data-slab="${m.c}">View material →</button></div>`).join('');
}

/* samples */
$('#sform').onsubmit=e=>{e.preventDefault();const ok=$('#swa').value.trim()||$('#sem').value.trim();$('#sHint').style.color=ok?'':'#e07a70';if(!ok)return $('#swa').focus();e.target.reset();toast('Sample request sent');go('home')};

/* home top 4 essential FAQs (always open, no accordion buttons) */
const homeFaqItems=[faq[0],faq[3],faq[4],faq[7]];
const homeFaqEl=$('#homeFaqList');
if(homeFaqEl){
  homeFaqEl.innerHTML=homeFaqItems.map(f=>`<article class="faq-open"><h3>${f[0]}</h3><p>${f[1]}</p></article>`).join('');
}

/* home 10-card seamless continuous product carousel (matching inventory full-image card design) */
const prodTrack=$('#homeProdTrack');
if(prodTrack){
  const cardMarkup=homeProducts.map(p=>{
    const topMeta=p.origin?`${p.k} · ${p.origin}`:`${p.k} · ${p.c}`;
    const subMeta=`${p.w} × ${p.h} cm · 20 mm${p.price?` · ${p.price}`:''}`;
    return`<article class="cat-card sm-marquee-card" data-slab="${p.c}" role="button" tabindex="0" aria-label="View ${p.n}"><div class="cat-card-bg ${p.t}" role="img" aria-label="${p.n}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${topMeta}</p><h3>${p.n}</h3><p class="cat-card-meta">${subMeta}</p></div></div></div></article>`;
  }).join('');
  prodTrack.innerHTML=`<div class="sm-marquee-group">${cardMarkup}</div><div class="sm-marquee-group" aria-hidden="true">${cardMarkup}</div>`;
}

const clientCases=[
  {img:'hero-cases.jpg',cat:'Residential',title:'Private Villa Living',stone:'Calacatta Gold',desc:'Feature wall & flooring'},
  {img:'case-bath.jpg',cat:'Residential',title:'Master Bathroom',stone:'Ivory Travertine',desc:'Wall cladding & vanity'},
  {img:'case-island.jpg',cat:'Residential',title:'Kitchen Island',stone:'Pietra Grey',desc:'Waterfall island & backsplash'},
  {img:'case-lobby.jpg',cat:'Hospitality',title:'Hotel Reception',stone:'Verde Alpi',desc:'Reception desk'},
  {img:'case-bar.jpg',cat:'Commercial',title:'Lounge Bar',stone:'Nero Marquina',desc:'Mitred bar counter'},
  {img:'case-stair.jpg',cat:'Residential',title:'Villa Staircase',stone:'Carrara White',desc:'Floating stair treads'},
  {img:'case-powder.jpg',cat:'Residential',title:'Powder Room',stone:'Emperador Dark',desc:'Carved sink & backlit wall'},
  {img:'ref-dining.jpg',cat:'Residential',title:'Private Dining',stone:'Calacatta White',desc:'Dining tabletop & walls'},
  {img:'ref-lounge.jpg',cat:'Commercial',title:'Showroom Lounge',stone:'Calacatta Gold',desc:'Wall cladding & tables'},
  {img:'dining-hero.jpg',cat:'Hospitality',title:'Dining Suite',stone:'Ivory Travertine',desc:'Custom marble tabletops'},
  {img:'hero-wall.jpg',cat:'Residential',title:'Feature Wall',stone:'Calacatta Gold',desc:'Bookmatched wall slabs'},
  {img:'kitchen.jpg',cat:'Residential',title:'Residence Kitchen',stone:'Ivory Travertine',desc:'Countertop & splashback'},
  {img:'hero-intro.jpg',cat:'Sourcing',title:'Villa Stone Lot',stone:'Calacatta · Travertine',desc:'Multi-slab project selection'},
  {img:'hero-fabrication.jpg',cat:'Fabrication',title:'Dry-Lay Package',stone:'Calacatta Gold',desc:'Cut-to-size & video QC'},
  {img:'hero-catalog.jpg',cat:'Commercial',title:'Material Specification',stone:'5-Stone Palette',desc:'Commercial interior fit-out'}
];
const casesGrid=$('#casesGrid');
if(casesGrid){
  casesGrid.innerHTML=clientCases.map((c,i)=>`<article class="case-card" tabindex="0"><div class="case-card-bg" style="background-image:url('${c.img}')" role="img" aria-label="${c.title}"></div><div class="case-card-overlay"><div class="case-card-inner"><div class="case-card-title"><span class="case-card-num">${String(i+1).padStart(2,'0')}</span><h3>${c.title}</h3></div><p class="case-card-sub">${c.stone} · ${c.desc}</p></div></div></article>`).join('');
}

route();


document.addEventListener('click',e=>{
  if(e.target.closest('[data-upload]'))$('#file').click();
  if(e.target.closest('[data-compare-link]'))openMaterialModal(S.cur);
});

/* One reversible scroll controller for every routed page and dynamic grid.
   No layout changes; out-of-view content stays in the accessibility tree.
   Special infographics replay their own sequence on each re-entry. */
(()=>{
  if(!('IntersectionObserver' in window))return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const targets=new Set();
  const selector=[
    '.view:not(#inquiries) > :not(.hero):not(.hero-banner):not(.sm-about-brief):not(.sm-flow-section):not(.sm-prod-band):not(.sm-aud-section):not(.sm-home-faq):not(.sm-scroll-row):not(.cases-head):not(.case-grid):not(.about-head):not(.about-photo):not(.about-icons):not(.about-why):not(.about-clients):not(.about-foot):not(.prod-head):not(.prod-list):not(.prod-foot):not(.inq-head):not(.inq-grid):not(.cat-topbar):not(.cat-filter-panel):not(.cat-grid-v):not(.cat-edge-cue):not(.tt-grid):not(.tt-bases-section):not(.offer-grid):not(.split):not(.g2):not(.g3):not(.g4):not(.ig-stages):not(#faqList)',
    '.view > .split > *',
    '.view > .g2 > *','.view > .g3 > *','.view > .g4 > *',
    '.view > .ig-stages > *','.view > #faqList > *'
  ].join(',');
  function state(el,visible){
    el.classList.toggle('sm-scroll-visible',visible);
    if(el.matches('.sm-atlas'))el.classList.toggle('sm-atlas-play',visible);
    if(el.matches('.sm-road'))el.classList.toggle('sm-road-play',visible);
  }
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      state(target,motion.matches||isIntersecting||target.contains(document.activeElement));
    }
  },{rootMargin:'-56px 0px -20px 0px',threshold:0});
  function scan(){
    for(const el of targets)if(!el.isConnected){observer.unobserve(el);targets.delete(el)}
    document.querySelectorAll(selector).forEach(el=>{
      if(targets.has(el))return;
      targets.add(el);
      el.classList.add('sm-scroll-item');
      if(el.matches('.sm-atlas'))el.classList.add('sm-atlas-ready');
      if(el.matches('.sm-road'))el.classList.add('sm-road-ready');
      const r=el.getBoundingClientRect();
      state(el,motion.matches||(r.height>0&&r.bottom>56&&r.top<innerHeight-20));
      observer.observe(el);
    });
  }
  let pending=false;
  new MutationObserver(()=>{
    if(pending)return;
    pending=true;requestAnimationFrame(()=>{pending=false;scan()});
  }).observe($('main'),{childList:true,subtree:true});
  document.addEventListener('focusin',event=>{
    const el=event.target.closest('.sm-scroll-item');
    if(el){el.classList.add('sm-focus-reveal');state(el,true)}
  });
  document.addEventListener('focusout',event=>{
    const el=event.target.closest('.sm-scroll-item');
    if(el&&!el.contains(event.relatedTarget))el.classList.remove('sm-focus-reveal');
  });
  motion.addEventListener('change',()=>{
    for(const el of targets){
      const r=el.getBoundingClientRect();
      state(el,motion.matches||(r.height>0&&r.bottom>56&&r.top<innerHeight-20));
    }
  });
  addEventListener('hashchange',()=>{
    requestAnimationFrame(()=>{
      for(const el of targets){
        const r=el.getBoundingClientRect();
        state(el,motion.matches||(r.height>0&&r.bottom>56&&r.top<innerHeight-20));
      }
    });
  });
  scan();
})();

/* Direct contact keeps the selected material, slab quantity, and custom/auto area (m² or sq ft) in the prepared message. */
const SQFT_PER_M2=10.7639;
function getAreaUnit(section){
  const active=section.querySelector('[data-area-unit].is-active');
  return active?active.dataset.areaUnit:'m²';
}
function updateContactLinks(view,forceRecalcArea=false){
  if(view!=='inquiry'&&view!=='samples')return;
  const sample=view==='samples';
  const selected=sample?[S.cur]:(S.sel.includes(S.cur)?S.sel:[S.cur]);
  const section=document.getElementById(view);
  const qtyEl=section.querySelector('[data-contact-qty]');
  const rawQty=parseInt(qtyEl?qtyEl.value:'1',10);
  const quantity=Number.isFinite(rawQty)&&rawQty>0?Math.min(9999,rawQty):1;
  const unitEl=section.querySelector('[data-qty-unit]');
  if(unitEl)unitEl.textContent=quantity===1?'slab':'slabs';
  const summary=section.querySelector('[data-contact-summary]');
  const selectionKey=selected.map(s=>s.c).join(',');
  let selectionChanged=false;
  if(summary.dataset.selection!==selectionKey){
    selectionChanged=true;
    summary.dataset.selection=selectionKey;
    summary.innerHTML=selected.map(s=>{
      const perSlab=(s.w*s.h/1e4).toFixed(2);
      return`<article class="inq-stone"><div class="inq-stone-photo ${s.t}" role="img" aria-label="${s.n}"></div><div class="inq-stone-meta"><h2>${s.n}</h2><p class="inq-stone-code">${s.c} · ${s.k}</p><div class="inq-stone-specs"><span>${s.w} × ${s.h} cm · 20 mm</span><span>${perSlab} m² per slab</span></div></div></article>`;
    }).join('');
  }
  const unit=getAreaUnit(section);
  const autoM2=selected.reduce((sum,s)=>sum+s.w*s.h*quantity/1e4,0);
  const autoDisplay=(unit==='sq ft'?autoM2*SQFT_PER_M2:autoM2).toFixed(2);
  const areaEl=section.querySelector('[data-contact-area-input]');
  if(areaEl){
    if(forceRecalcArea||selectionChanged||!areaEl.dataset.custom){
      areaEl.dataset.custom='';
      areaEl.value=autoDisplay;
    }
  }
  const typedArea=areaEl?parseFloat(areaEl.value):NaN;
  const areaText=(Number.isFinite(typedArea)&&typedArea>0?areaEl.value.trim():autoDisplay)+' '+unit;
  const noteEl=section.querySelector('[data-contact-note]');
  const note=noteEl?noteEl.value.trim():'';
  const descriptions=selected.map(s=>`${s.n} (${s.c}), ${s.k}, ${s.w} × ${s.h} cm × 20 mm, ${quantity} slab${quantity>1?'s':''}`);
  const noteLine=note?`\nProject note: ${note}`:'';
  const message=`Hello SlabMatch, I would like to ${sample?'request a sample of':'inquire about'}:\n${descriptions.join('\n')}\nEstimated slab area: ${areaText}.${noteLine}\nPlease share ${sample?'sample and courier options':'pricing and availability'}.`;
  section.querySelector('[data-contact-wa]').href='https://wa.me/?text='+encodeURIComponent(message);
  section.querySelector('[data-contact-email]').href='mailto:hello@slabmatch.com?subject='+encodeURIComponent(sample?'Sample request':'Project inquiry')+'&body='+encodeURIComponent(message);
}
document.addEventListener('input',event=>{
  if(event.target.matches('[data-contact-qty]')){
    const view=event.target.closest('.view');
    if(view)updateContactLinks(view.id,true);
  }else if(event.target.matches('[data-contact-area-input]')){
    event.target.dataset.custom='1';
    const view=event.target.closest('.view');
    if(view)updateContactLinks(view.id,false);
  }else if(event.target.matches('[data-contact-note]')){
    const view=event.target.closest('.view');
    if(view)updateContactLinks(view.id,false);
  }
});
document.addEventListener('change',event=>{
  if(event.target.matches('[data-contact-qty]')){
    const view=event.target.closest('.view');
    if(view)updateContactLinks(view.id,true);
  }else if(event.target.matches('[data-contact-area-input],[data-contact-note]')){
    const view=event.target.closest('.view');
    if(view)updateContactLinks(view.id,false);
  }
});
document.addEventListener('blur',event=>{
  if(event.target.matches('[data-contact-qty]')){
    const n=parseInt(event.target.value,10);
    event.target.value=Number.isFinite(n)&&n>0?Math.min(9999,n):1;
    const view=event.target.closest('.view');
    if(view)updateContactLinks(view.id,true);
  }else if(event.target.matches('[data-contact-area-input]')){
    const n=parseFloat(event.target.value);
    const view=event.target.closest('.view');
    if(!Number.isFinite(n)||n<=0){
      event.target.dataset.custom='';
      if(view)updateContactLinks(view.id,true);
    }else if(view){
      updateContactLinks(view.id,false);
    }
  }
},true);
document.addEventListener('click',event=>{
  const unitBtn=event.target.closest('[data-area-unit]');
  if(unitBtn){
    const view=unitBtn.closest('.view');
    if(!view)return;
    const prevUnit=getAreaUnit(view);
    const nextUnit=unitBtn.dataset.areaUnit;
    if(prevUnit!==nextUnit){
      const areaEl=view.querySelector('[data-contact-area-input]');
      const curVal=areaEl?parseFloat(areaEl.value):NaN;
      view.querySelectorAll('[data-area-unit]').forEach(b=>{
        const on=b===unitBtn;
        b.classList.toggle('is-active',on);
        b.setAttribute('aria-pressed',String(on));
      });
      if(areaEl&&Number.isFinite(curVal)&&curVal>0){
        const converted=nextUnit==='sq ft'?curVal*SQFT_PER_M2:curVal/SQFT_PER_M2;
        areaEl.value=converted.toFixed(2);
      }
      updateContactLinks(view.id,false);
    }
    return;
  }
  const step=event.target.closest('[data-qty-dec],[data-qty-inc]');
  if(step){
    const view=step.closest('.view');
    const qtyEl=view&&view.querySelector('[data-contact-qty]');
    if(qtyEl){
      const cur=parseInt(qtyEl.value,10);
      const base=Number.isFinite(cur)&&cur>0?cur:1;
      const next=step.hasAttribute('data-qty-inc')?Math.min(9999,base+1):Math.max(1,base-1);
      qtyEl.value=next;
      updateContactLinks(view.id,true);
    }
    return;
  }
  const action=event.target.closest('[data-contact-wa],[data-contact-email]');
  if(!action)return;
  const consent=action.closest('.contact-request').querySelector('[data-contact-consent]');
  if(!consent.checked){event.preventDefault();consent.reportValidity();consent.focus()}
});
document.addEventListener('click',event=>{
  const sample=event.target.closest('[data-sample],[data-sample-current]');
  if(sample){
    const material=allProducts.find(s=>s.c===sample.dataset.sample);
    if(material)S.cur=material;
    go('samples');
    updateContactLinks('samples');
  }
});

/* Section 1 Hero Carousel: 4 slides, auto-advances every 5 seconds. */
(()=>{
  const banner=document.querySelector('.hero-banner');
  if(!banner)return;
  const slides=[...banner.querySelectorAll('.hc-slide')];
  const dots=[...banner.querySelectorAll('[data-hc-dot]')];
  const pause=banner.querySelector('[data-hc-pause]');
  const count=banner.querySelector('[data-hc-count]');
  const video=banner.querySelector('.hc-video');
  if(!slides.length)return;
  let current=0;
  let timer;
  let paused=false;
  let visible=true;

  if(video){
    const enforceMute=()=>{video.muted=true;video.defaultMuted=true;video.volume=0};
    const markReady=()=>{enforceMute();video.classList.add('is-ready');if(current===1)video.play().catch(()=>{})};
    enforceMute();
    video.addEventListener('volumechange',enforceMute);
    video.addEventListener('loadeddata',markReady);
    video.addEventListener('canplay',markReady);
    video.addEventListener('error',()=>video.classList.remove('is-ready'));
    if(video.readyState>=2)markReady();
  }

  function schedule(){
    clearTimeout(timer);
    const home=!location.hash||location.hash==='#home';
    banner.classList.toggle('is-paused',paused||!visible||!home||document.hidden);
    if(!paused&&visible&&home&&!document.hidden&&slides.length>1){
      timer=setTimeout(()=>show(current+1),5000);
    }
  }

  function show(index){
    current=(index+slides.length)%slides.length;
    slides.forEach((slide,i)=>{
      const active=i===current;
      slide.classList.toggle('is-active',active);
      slide.setAttribute('aria-hidden',String(!active));
    });
    dots.forEach((dot,i)=>{
      const active=i===current;
      dot.classList.remove('is-active');
      dot.setAttribute('aria-selected',String(active));
      if(active){
        void dot.offsetWidth;
        dot.classList.add('is-active');
      }
    });
    if(video){
      video.muted=true;
      video.volume=0;
      if(current===1){
        video.classList.add('is-ready');
        video.play().catch(()=>{});
      }else{
        video.pause();
      }
    }
    count.textContent=String(current+1).padStart(2,'0')+' of '+String(slides.length).padStart(2,'0');
    schedule();
  }

  banner.querySelector('[data-hc-prev]').addEventListener('click',()=>show(current-1));
  banner.querySelector('[data-hc-next]').addEventListener('click',()=>show(current+1));
  dots.forEach(dot=>dot.addEventListener('click',()=>show(Number(dot.dataset.hcDot))));
  pause.addEventListener('click',()=>{
    paused=!paused;
    pause.textContent=paused?'Play':'Pause';
    pause.setAttribute('aria-label',paused?'Play slideshow':'Pause slideshow');
    pause.setAttribute('aria-pressed',String(paused));
    schedule();
  });
  document.addEventListener('visibilitychange',schedule);
  addEventListener('hashchange',schedule);
  addEventListener('pageshow',schedule);
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{
      const nextVisible=entries[0].isIntersecting;
      if(visible!==nextVisible){visible=nextVisible;schedule()}
    },{threshold:.15}).observe(banner);
  }
  show(0);
})();

/* Section 2 auto-reveal: white card rises when scrolled onto Section 2, hides back to left/right texts when scrolled to any other section. */
(()=>{
 const hero=document.querySelector('#home .hero');
 if(!hero)return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let revealed=false;
 function sync(){
  if(motion.matches){
   revealed=true;
   hero.classList.add('is-revealed');
   return;
  }
  const home=document.getElementById('home');
  if(!home||!home.classList.contains('on')){
   revealed=false;
   hero.classList.remove('is-revealed');
   return;
  }
  const r=hero.getBoundingClientRect();
  const vh=window.innerHeight||800;
  const visiblePx=Math.max(0,Math.min(r.bottom,vh)-Math.max(r.top,56));
  const ratio=visiblePx/Math.max(1,Math.min(r.height,vh-56));
  const next=revealed?ratio>=0.38:ratio>=0.52;
  if(next!==revealed){
   revealed=next;
   hero.classList.toggle('is-revealed',revealed);
  }
 }
 addEventListener('scroll',sync,{passive:true});
 addEventListener('resize',sync,{passive:true});
 addEventListener('hashchange',()=>requestAnimationFrame(sync));
 motion.addEventListener('change',sync);
 sync();
})();

/* Additive motion layer. Existing routes, graphics and scroll controllers stay intact.
   Text is animated as readable blocks; no splitting or rewriting of copy or controls. */
(()=>{
 if(!('IntersectionObserver' in window))return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const registered=new Set();
 const selectors='h1,h2,h3,h4,p,.img,label,button,a,ul,ol,table,.tag,.steps,.sm-area';
 const protectedGraphics='.hero-banner,.hero-copy,.sm-marquee-viewport,.sm-flow-list,.sm-aud-section,.sm-scroll-row,.sm-scroll-down,.case-grid,.cat-grid,.cat-grid-v,.cat-topbar,.cat-filter-panel,.cat-edge-cue,.tt-grid,.tt-bases-section,.offer-grid,.sm-modal,.sm-atlas,.sm-road,.sm-process,.hero-opening,.hero-navigation,.inq-head,.inq-grid,.about-head,.about-photo,.about-icons,.about-why,.about-clients,.about-foot,#inquiries';
 let pending=false;
 function visible(el,r=el.getBoundingClientRect()){
  return r.width>0&&r.height>0&&r.bottom>58&&r.top<innerHeight-12;
 }
 function update(el,on,rect){
  const focused=el===document.activeElement||el.contains(document.activeElement);
  el.classList.toggle('sm-motion-in',motion.matches||on||focused);
  el.style.setProperty('--sm-motion-offset',rect.bottom<58?'-12px':'12px');
 }
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries)update(entry.target,entry.isIntersecting,entry.boundingClientRect);
 },{rootMargin:'-58px 0px -12px 0px',threshold:0});
 function scan(){
  pending=false;
  for(const el of registered){
   if(!el.isConnected){observer.unobserve(el);registered.delete(el)}
  }
  const view=document.querySelector('.view.on');
  if(!view)return;
  let order=0;
  const elements=[...view.querySelectorAll(selectors),...document.querySelectorAll('footer > span,footer a')];
  for(const el of elements){
   if(el.closest(protectedGraphics)||el.closest('[hidden],.legacy-form'))continue;
   // A paragraph, list, or label reveals as a unit, including its inline children.
   if(el.parentElement.closest(selectors)&&el.parentElement.closest(selectors)!==view)continue;
   const rect=el.getBoundingClientRect();
   if(!rect.width||!rect.height)continue;
   if(!registered.has(el)){
    registered.add(el);
    el.classList.add('sm-motion-target');
    el.style.setProperty('--sm-motion-delay',Math.min(order%4,3)*35+'ms');
    observer.observe(el);
   }
   update(el,visible(el,rect),rect);
   order++;
  }
 }
 function queue(){if(!pending){pending=true;requestAnimationFrame(scan)}}
 new MutationObserver(queue).observe(document.querySelector('main'),{childList:true,subtree:true});
 addEventListener('hashchange',queue);
 addEventListener('pageshow',queue);
 document.addEventListener('click',queue);
 document.addEventListener('toggle',queue,true);
 motion.addEventListener('change',()=>{
  for(const el of registered){const r=el.getBoundingClientRect();update(el,visible(el,r),r)}
 });
 document.addEventListener('focusin',event=>{
  const el=event.target.closest('.sm-motion-target');
  if(el)el.classList.add('sm-motion-in');
 });
 document.addEventListener('focusout',event=>{
  const el=event.target.closest('.sm-motion-target');
  if(el)requestAnimationFrame(()=>{const r=el.getBoundingClientRect();update(el,visible(el,r),r)});
 });
 scan();
})();
