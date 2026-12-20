const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
/* many roads to Rome: logo & Home return to top of home even when already on home; [data-scroll-to] scrolls to a home section (registered early so later script errors can't block it) */
const assetUrl=u=>(!u||/^(https?:|data:|blob:|\/)/i.test(u))?u:'/'+String(u).replace(/^\.\//,'');
const ROUTES={
  home:'/',
  inventory:'/stone-slabs/',
  tabletops:'/stone-tabletops/',
  offers:'/slab-offers/',
  cases:'/projects/',
  production:'/production/',
  about:'/about/',
  inquiry:'/inquiry/',
  samples:'/samples/',
  review:'/match-photo/',
  results:'/match-results/',
  sent:'/inquiry-sent/',
  inquiries:'/inquiries/',
  idetail:'/inquiry-details/'
};
const ROUTE_TITLES={
  home:'SlabMatch – Match a Photo to Available Marble Slabs',
  inventory:'Stone Slabs Catalogue · SlabMatch',
  tabletops:'Stone Tabletops · SlabMatch',
  offers:'Limited Offer Slabs · SlabMatch',
  cases:'Client Projects · SlabMatch',
  production:'Stone Production & QC · SlabMatch',
  about:'About SlabMatch – Direct Quarry Stone Sourcing',
  inquiry:'Project Inquiry · SlabMatch',
  samples:'Request Free Stone Samples · SlabMatch',
  review:'Match Your Stone Photo · SlabMatch',
  results:'Matched Slab Options · SlabMatch',
  sent:'Inquiry Sent · SlabMatch',
  inquiries:'My Inquiries · SlabMatch',
  idetail:'Inquiry Details · SlabMatch'
};
const ROUTE_DESCRIPTIONS={
  home:'Upload a room or stone photo to match real, available marble slabs from our factory library. Direct sourcing, dry-lay QC, and worldwide export.',
  inventory:'Browse and filter 1,257 natural marble, quartzite, travertine, and jadeite slabs across 159 albums with live availability and direct inquiry selection.',
  tabletops:'Request custom-cut natural marble and travertine tabletops fabricated to your dimensions with steel or oak bases from our live slab library.',
  offers:'Request current discounted end-of-block and clearance marble lots directly from our partner factory floors before public listing.',
  cases:'Explore completed residential, hospitality, and commercial projects supplied with SlabMatch marble slabs, feature walls, and custom stonework.',
  production:'See our end-to-end stone fabrication process: digital block scanning, cut-to-size milling, physical dry-lay video QC, and export crating.',
  about:'Learn how SlabMatch sources, inspects, and exports natural marble directly from quarries and stone markets in Italy, Spain, Turkey, and China.',
  inquiry:'Submit your selected marble slabs, project dimensions, and delivery details to receive availability confirmation and a direct quote.',
  samples:'Request free natural stone samples from SlabMatch for genuine architectural, interior design, and builder projects. Courier paid by buyer.',
  review:'Isolate the natural stone surface in your reference photo before matching it against live SlabMatch slab inventory.',
  results:'Review visually matched natural marble slabs ranked by tone, veining, and live availability for your project inquiry.',
  sent:'Your SlabMatch stone inquiry has been recorded. Send it directly via WhatsApp or email for fast availability confirmation.',
  inquiries:'View your saved SlabMatch inquiry history stored privately in your browser.',
  idetail:'Inspect the specifications, dimensions, and status of your submitted SlabMatch project inquiry.'
};

/* Promise-cached dynamic script loader (prevents duplicate requests & race conditions) */
const _scriptPromises=new Map();
function loadScriptOnce(src){
  if(_scriptPromises.has(src))return _scriptPromises.get(src);
  const existing=document.querySelector(`script[data-lazy-src="${src}"]`);
  if(existing&&existing.dataset.loaded==='true')return Promise.resolve();
  const promise=new Promise((resolve,reject)=>{
    const s=existing||document.createElement('script');
    const onLoad=()=>{s.dataset.loaded='true';resolve();};
    const onError=()=>{_scriptPromises.delete(src);reject(new Error(`Failed to load ${src}`));};
    s.addEventListener('load',onLoad,{once:true});
    s.addEventListener('error',onError,{once:true});
    if(!existing){
      s.src=src;
      s.async=true;
      s.dataset.lazySrc=src;
      document.head.appendChild(s);
    }
  });
  _scriptPromises.set(src,promise);
  return promise;
}
const PATH_TO_VIEW=Object.fromEntries(Object.entries(ROUTES).map(([k,p])=>[p.replace(/\/+$/,'')||'/',k]));
function normPath(p){
  let s=String(p||'/').split('?')[0].split('#')[0];
  s=s.replace(/\/index\.html$/i,'/').replace(/\.html$/i,'');
  s=s.replace(/\/+$/,'')||'/';
  return s.toLowerCase();
}
function viewFromPath(p){return PATH_TO_VIEW[normPath(p)]||null;}
function currentView(){
  if(location.hash&&location.hash.length>1){
    const hv=location.hash.slice(1).split('?')[0].toLowerCase();
    if(ROUTES[hv]||hv==='detail')return hv;
  }
  return viewFromPath(location.pathname)||'home';
}
/* many roads to Rome: logo & Home return to top of home even when already on home; [data-scroll-to] scrolls to a home section */
document.addEventListener('click',e=>{
  const st=e.target.closest('[data-scroll-to]');
  if(st){
    const target=document.querySelector(st.dataset.scrollTo);
    if(target){
      e.preventDefault();
      const hd=document.querySelector('header');
      const off=hd?hd.getBoundingClientRect().height:56;
      window.scrollTo({top:Math.max(0,Math.round(target.getBoundingClientRect().top+window.scrollY-off)),behavior:'smooth'});
    }
    return;
  }
  const a=e.target.closest('a[href]');
  if(a&&!a.target&&!a.hasAttribute('download')&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){
    const href=a.getAttribute('href')||'';
    if(href==='/'||href==='#home'){
      if(currentView()==='home'){
        e.preventDefault();
        window.scrollTo({top:0,behavior:'smooth'});
        document.getElementById('drawer')?.classList.remove('on');
      }
    }
  }
},true);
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
const extraCatalogue=[];
const allProducts=[];
let catalogueLoaded=false;
let catalogueHydratePromise=null;
let liveCatalogueSynced=false;
let cloudCatalogueStarted=false;
let _resolveCloudReady=null;
const cloudCatalogueReady=new Promise(resolve=>{_resolveCloudReady=resolve;});

function hydrateCatalogueFromWindow(){
  if(catalogueLoaded)return;
  const raw=Array.isArray(window.CATALOGUE_SLABS)?window.CATALOGUE_SLABS:[];
  const mapped=raw.map(s=>({...s,img:assetUrl(s.img),imgs:Array.isArray(s.imgs)?s.imgs.map(assetUrl):s.imgs}));
  extraCatalogue.push(...mapped);
  allProducts.push(...mapped);
  catalogueLoaded=true;
  if(typeof hydratePendingSelection==='function')hydratePendingSelection();
  if(typeof renderHomeProdTrack==='function')renderHomeProdTrack();
  if(typeof updateInventoryCounts==='function')updateInventoryCounts();
}

function loadCloudCatalogue(){
  if(cloudCatalogueStarted)return cloudCatalogueReady;
  cloudCatalogueStarted=true;
  (async()=>{
    try{
      const res=await fetch('https://designvault.org/slabmatch-api/api.php',{cache:'no-store'});
      if(!res.ok){_resolveCloudReady(false);return;}
      const data=await res.json();
      if(!data||!data.ok||!Array.isArray(data.suppliers)){_resolveCloudReady(false);return;}
      let changed=0;
      data.suppliers.forEach(r=>{
        if(!r||r.category!=='__catalogue__')return;
        let meta={};
        if(typeof r.products==='string'&&r.products.trim().startsWith('{')){
          try{meta=JSON.parse(r.products);}catch{}
        }
        const code=String(r.code||'').trim();
        const matchedIdxs=[];
        if(code){
          allProducts.forEach((p,idx)=>{if(p.c===code||p.album===code)matchedIdxs.push(idx);});
        }
        if(r.hidden){
          if(matchedIdxs.length){
            for(let i=matchedIdxs.length-1;i>=0;i--)allProducts.splice(matchedIdxs[i],1);
            for(let i=extraCatalogue.length-1;i>=0;i--){if(extraCatalogue[i].c===code||extraCatalogue[i].album===code)extraCatalogue.splice(i,1);}
            changed++;
          }
          return;
        }
        const photos=Array.isArray(r.photos)?r.photos.filter(Boolean).map(assetUrl):[];
        if(!photos.length&&!matchedIdxs.length)return;
        const availFlag=meta.available!==false;
        if(matchedIdxs.length){
          matchedIdxs.forEach(idx=>{
            const cur=allProducts[idx];
            allProducts[idx]={
              ...cur,
              k:String(meta.k||cur.k||'Marble'),
              w:Number(meta.w)||cur.w||300,
              h:Number(meta.h)||cur.h||180,
              available:availFlag,
              supplier:String(meta.supplier||'').trim(),
              supplierVisible:Boolean(meta.supplierVisible===true)
            };
          });
          extraCatalogue.forEach((cur,idx)=>{
            if(cur.c===code||cur.album===code){
              extraCatalogue[idx]={...cur,k:String(meta.k||cur.k||'Marble'),w:Number(meta.w)||cur.w||300,h:Number(meta.h)||cur.h||180,available:availFlag};
            }
          });
          changed++;
        }else{
          const item={
            c:code||('SM-'+String(allProducts.length+1)),
            n:String(r.name||code).trim(),
            k:String(meta.k||'Marble'),
            tone:String(meta.tone||'White'),
            w:Number(meta.w)||300,
            h:Number(meta.h)||180,
            available:availFlag,
            supplier:String(meta.supplier||'').trim(),
            supplierVisible:Boolean(meta.supplierVisible===true),
            img:photos[0]||'',
            imgs:photos.length?[photos[0]]:[]
          };
          extraCatalogue.unshift(item);
          allProducts.unshift(item);
          changed++;
        }
      });
      liveCatalogueSynced=true;
      if(changed&&typeof renderInv==='function'&&document.querySelector('#invGrid')&&$('#inventory')?.classList.contains('on'))renderInv();
      if(changed&&typeof renderHomeProdTrack==='function')renderHomeProdTrack();
      if(typeof updateInventoryCounts==='function')updateInventoryCounts();
      _resolveCloudReady(true);
    }catch{
      _resolveCloudReady(false);
    }
  })();
  return cloudCatalogueReady;
}

function ensureCatalogueData(){
  if(catalogueLoaded)return Promise.resolve(allProducts);
  if(catalogueHydratePromise)return catalogueHydratePromise;
  catalogueHydratePromise=loadScriptOnce('/catalogue-data.js?v=7')
    .then(()=>{
      hydrateCatalogueFromWindow();
      loadCloudCatalogue();
      return allProducts;
    })
    .catch(err=>{
      catalogueHydratePromise=null;
      console.warn('[SlabMatch] catalogue-data lazy load failed:',err);
      return allProducts;
    });
  return catalogueHydratePromise;
}

function ensureSlabSigs(){
  if(window.SLAB_VISUAL_SIGS)return Promise.resolve(window.SLAB_VISUAL_SIGS);
  return loadScriptOnce('/slab-sigs.js?v=3')
    .then(()=>window.SLAB_VISUAL_SIGS||null)
    .catch(err=>{
      console.warn('[SlabMatch] slab-sigs lazy load failed:',err);
      return null;
    });
}

let globeLoadPromise=null;
function ensureGlobeData(){
  if(window.SM_GLOBE_DATA){
    if(typeof initAboutGlobe==='function')initAboutGlobe();
    return Promise.resolve(window.SM_GLOBE_DATA);
  }
  if(globeLoadPromise)return globeLoadPromise;
  globeLoadPromise=loadScriptOnce('/globe-data.js?v=1')
    .then(()=>{
      if(typeof initAboutGlobe==='function')initAboutGlobe();
      return window.SM_GLOBE_DATA||null;
    })
    .catch(err=>{
      globeLoadPromise=null;
      console.warn('[SlabMatch] globe-data lazy load failed:',err);
      return null;
    });
  return globeLoadPromise;
}
const stoneBgClass=x=>(x&&x.t)?x.t:'';
/* Cards use 640px thumbnails (catalogue-thumbs/) to keep grids light; full-size photos load only in the detail view. */
const thumbUrl=u=>String(u||'').replace(/(^|\/)catalogue\/(.+?)\.(jpe?g|png|webp)(?=$|\?)/i,'$1catalogue-thumbs/$2.jpg');
const stoneBgStyle=x=>(x&&x.img)?` style="background-image:url('${thumbUrl(x.img)}');background-size:cover;background-position:center"`:'';
function getSlabVariant(base,idx){
  if(!base||!base.imgs||base.imgs.length<=1)return base;
  const i=Math.max(0,Math.min(base.imgs.length-1,idx|0));
  const num=String(i+1).padStart(2,'0');
  return{...base,baseCode:base.c,c:`${base.c}-${num}`,n:`${base.n} · #${i+1}`,img:base.imgs[i],variantIdx:i+1,variantTotal:base.imgs.length};
}
function resolveProductByCode(code){
  const direct=allProducts.find(p=>p.c===code);
  if(direct)return direct;
  const m=/^(.+)-(\d{2})$/.exec(String(code||''));
  if(!m)return null;
  const base=allProducts.find(p=>p.c===m[1]);
  return base?getSlabVariant(base,parseInt(m[2],10)-1):null;
}
const homeFeaturedCodes=['SM-01','SM-02','SM-06','SM-07','SM-08','SM-10','SM-13','SM-16','SM-19','SM-32','SM-33','SM-34','SM-35','SM-50'];
let homeCatalogue=[];
let homeProducts=[];
function refreshHomeProducts(){
  homeCatalogue=homeFeaturedCodes.map(c=>extraCatalogue.find(x=>x.c===c||x.c===`${c}-01`)).filter(Boolean);
  homeProducts=homeCatalogue.map(s=>({...s,meta:`${s.c} · ${s.w} × ${s.h} cm`,foot:s.k}));
}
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
let pendingSavedCodes=[];
function loadSelection(){
  try{
    const raw=localStorage.getItem('sm_sel_codes');
    if(raw===null)return [];
    const codes=JSON.parse(raw);
    if(!Array.isArray(codes))return [];
    if(!catalogueLoaded){
      pendingSavedCodes=codes.filter(Boolean);
      return [];
    }
    const seen=new Set();
    return codes.map(c=>resolveProductByCode(c)).filter(p=>{
      if(!p||seen.has(p.c))return false;
      seen.add(p.c);
      return true;
    });
  }catch(e){return []}
}
function hydratePendingSelection(){
  if(!pendingSavedCodes.length)return;
  const codes=pendingSavedCodes;
  pendingSavedCodes=[];
  const seen=new Set(S.sel.map(x=>x.c));
  const resolved=codes.map(c=>resolveProductByCode(c)).filter(p=>{
    if(!p||seen.has(p.c))return false;
    seen.add(p.c);
    return true;
  });
  if(resolved.length){
    S.sel=[...S.sel,...resolved];
    if(!S.cur)S.cur=S.sel[0];
    syncSelection({skipSave:true,recalcArea:true});
  }
}
function saveSelection(){
  try{
    const codes=catalogueLoaded?S.sel.map(x=>x.c):[...new Set([...pendingSavedCodes,...S.sel.map(x=>x.c)])];
    localStorage.setItem('sm_sel_codes',JSON.stringify(codes));
  }catch(e){}
}
const initSel=loadSelection();
const S={cur:initSel[0]||slabs[0],sel:initSel,photo:null,photoName:'kitchen-inspiration.jpg',crop:null,userCropped:false,matches:null,matchMeta:null,matching:false,matchStage:0,matchAvailOnly:false,matchRunId:0};
const isSelected=s=>Boolean(s&&S.sel.some(x=>x.c===s.c));
function syncModalActions(){
  const modal=$('#materialModal');
  const addBtn=$('#mAdd'),remBtn=$('#mRemove');
  if(!modal||!addBtn||!remBtn||!S.cur)return;
  const picked=isSelected(S.cur);
  addBtn.textContent=picked?'View in inquiry →':'+ Add to inquiry';
  remBtn.hidden=!picked;
  const mGal=$('#mGallery');
  if(mGal&&!mGal.hidden&&S.cur&&S.cur.baseCode){
    mGal.querySelectorAll('.sm-modal-thumb').forEach((b,bi)=>{
      const vc=`${S.cur.baseCode}-${String(bi+1).padStart(2,'0')}`;
      b.classList.toggle('is-picked',S.sel.some(x=>x.c===vc));
    });
  }
}
function syncSelection(opts={}){
  if(!opts.skipSave)saveSelection();
  if(!S.cur)S.cur=S.sel[0]||allProducts[0];
  const recalc=opts.recalcArea!==false;
  if(typeof updateContactLinks==='function'){
    updateContactLinks('inquiry',recalc);
    updateContactLinks('samples',recalc);
  }
  if(typeof renderRes==='function'&&$('#resGrid'))renderRes();
  if(typeof renderInq==='function'&&$('#form'))renderInq();
  syncModalActions();
}
function addStone(s){
  if(!s)return;
  if(!isSelected(s))S.sel=[...S.sel,s];
  S.cur=s;
  syncSelection({recalcArea:true});
}
function removeStone(code){
  const target=S.sel.find(x=>x.c===code);
  if(!target)return null;
  S.sel=S.sel.filter(x=>x.c!==code);
  if(S.cur&&S.cur.c===code)S.cur=S.sel[0]||slabs[0];
  syncSelection({recalcArea:true});
  return target;
}
function toggleStone(s){
  if(!s)return false;
  if(isSelected(s)){
    removeStone(s.c);
    return false;
  }
  addStone(s);
  return true;
}
function clearStones(){
  S.sel=[];
  syncSelection({recalcArea:true});
}
const store={get:()=>{try{return JSON.parse(localStorage.getItem('sm_inq')||'[]')}catch(e){return[]}},set:v=>{try{localStorage.setItem('sm_inq',JSON.stringify(v))}catch(e){}}};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2200)};
const go=(v,opts={})=>{
  const key=ROUTES[v]?v:(viewFromPath(v)||'home');
  const targetPath=ROUTES[key]||'/';
  const search=opts.preserveSearch?location.search:(opts.search||'');
  const targetUrl=targetPath+search;
  const curUrl=location.pathname+location.search+location.hash;
  if(opts.replace||curUrl===targetUrl){
    history.replaceState({view:key},'',targetUrl);
  }else{
    history.pushState({view:key},'',targetUrl);
  }
  route();
};
const area=(s,q)=>s?(s.w*s.h*q/1e4).toFixed(2):'0.00';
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
function setMetaTag(selector,attrName,attrVal,content){
  let el=$(selector);
  if(!el){
    el=document.createElement('meta');
    el.setAttribute(attrName,attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute('content',content);
}
function syncSeoMeta(h){
  const title=ROUTE_TITLES[h]||'SlabMatch';
  const descText=ROUTE_DESCRIPTIONS[h]||ROUTE_DESCRIPTIONS.home;
  const url='https://slabmatch.online'+(ROUTES[h]||'/');
  document.title=title;
  const canon=$('link[rel="canonical"]');
  if(canon)canon.href=url;
  setMetaTag('meta[name="description"]','name','description',descText);
  setMetaTag('meta[property="og:title"]','property','og:title',title);
  setMetaTag('meta[property="og:description"]','property','og:description',descText);
  setMetaTag('meta[property="og:url"]','property','og:url',url);
  setMetaTag('meta[name="twitter:title"]','name','twitter:title',title);
  setMetaTag('meta[name="twitter:description"]','name','twitter:description',descText);
}
/* Ensure strictly ONE <h1> exists in the DOM for the active view while preserving visual classes */
function replaceHeadingTag(el,nextTag){
  if(!el||el.tagName===nextTag)return el;
  const next=document.createElement(nextTag);
  for(const attr of el.attributes)next.setAttribute(attr.name,attr.value);
  next.innerHTML=el.innerHTML;
  el.replaceWith(next);
  return next;
}
function syncViewHeadings(activeViewId){
  $$('.view h1[data-view-heading], .view h2[data-view-heading]').forEach(el=>{
    const view=el.closest('.view');
    const targetTag=view&&view.id===activeViewId?'H1':'H2';
    replaceHeadingTag(el,targetTag);
  });
}
function route(opts={}){
  let h=null;
  let needsReplace=false;
  let preservedSearch=location.search;
  if(location.hash&&location.hash.length>1){
    const parts=location.hash.slice(1).split('?');
    const hv=parts[0].toLowerCase();
    if(!preservedSearch&&parts[1])preservedSearch='?'+parts[1];
    if(hv==='detail'){
      openMaterialModal(S.sel[0]||S.cur||slabs[0]);
      h='inventory';
      needsReplace=true;
    }else if(ROUTES[hv]){
      h=hv;
      needsReplace=true;
    }
  }
  if(!h){
    const fromPath=viewFromPath(location.pathname);
    if(fromPath){
      h=fromPath;
      const expected=ROUTES[h]||'/';
      if(location.pathname!==expected||location.hash)needsReplace=true;
    }else{
      h='home';
      if(location.pathname!=='/'||location.hash)needsReplace=true;
    }
  }
  const el=document.getElementById(h);
  if(!el||!el.classList.contains('view')){h='home';needsReplace=true;}
  if(needsReplace){
    history.replaceState({view:h},'',(ROUTES[h]||'/')+preservedSearch);
  }
  $$('.view').forEach(v=>v.classList.toggle('on',v.id===h));
  const isCat=h==='inventory'||h==='tabletops'||h==='offers';
  const activePath=ROUTES[h]||'/';
  $$('.top-nav a,#drawer a').forEach(a=>{
    const hr=a.getAttribute('href')||'';
    a.classList.toggle('is-active',hr===activePath||normPath(hr)===normPath(activePath));
  });
  $('#navCatBtn')?.classList.toggle('is-active',isCat);
  $('#drawerCatBtn')?.classList.toggle('is-active',isCat);
  if(isCat)setDrawerCat(true);
  $('#reqBtn')?.classList.toggle('act',h==='samples');
  closeNavDd();
  $('#drawer').classList.remove('on');
  if(!opts.keepScroll)resetTop();
  syncViewHeadings(h);
  syncSeoMeta(h);
  updateContactLinks(h);
  if(h==='about')ensureGlobeData();
  if(h==='review'||h==='results'){ensureSlabSigs();ensureCatalogueData();}
  if(h==='inventory'||h==='inquiry'||h==='samples'||h==='inquiries'||h==='idetail'){
    if(!catalogueLoaded){
      ensureCatalogueData().then(()=>{
        ({inventory:renderInv,results:renderRes,inquiry:renderInq,samples:()=>updateContactLinks('samples',true),inquiries:renderInqs,idetail:renderIdetail})[currentView()]?.();
      });
    }
  }
  ({inventory:renderInv,tabletops:renderTabletops,offers:renderOffers,results:renderRes,inquiry:renderInq,inquiries:renderInqs,idetail:renderIdetail})[h]?.();
  requestAnimationFrame(updatePageCues);
  window.dispatchEvent(new CustomEvent('sm:route',{detail:{view:h,path:activePath}}));
}
addEventListener('popstate',()=>route());
addEventListener('hashchange',()=>route());
addEventListener('load',()=>{if(location.pathname!=='/')resetTop()});
document.addEventListener('click',e=>{
  const g=e.target.closest('[data-go]');if(g){e.preventDefault();go(g.dataset.go);return;}
  const navLink=e.target.closest('a[href]');
  if(navLink&&!navLink.hasAttribute('data-scroll-to')&&!navLink.hasAttribute('data-inq')&&!navLink.target&&!navLink.hasAttribute('download')&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){
    const rawHref=navLink.getAttribute('href')||'';
    if(rawHref.startsWith('#')&&rawHref.length>1){
      const hv=rawHref.slice(1).toLowerCase();
      if(ROUTES[hv]){e.preventDefault();go(hv);return;}
    }else if(rawHref.startsWith('/')&&!rawHref.startsWith('//')){
      const v=viewFromPath(rawHref);
      if(v){
        e.preventDefault();
        if(v===currentView()&&v==='home'){window.scrollTo({top:0,behavior:'smooth'});}
        else{go(v);}
        return;
      }
    }
  }
  if(e.target.closest('[data-demo]')){e.preventDefault();setPhoto(null,'kitchen-inspiration.jpg')}
  const d=e.target.closest('[data-slab]');if(d&&!e.target.closest('[data-pick]')){e.preventDefault();const found=resolveProductByCode(d.dataset.slab)||allProducts.find(s=>s.c===d.dataset.slab)||slabs[0];openMaterialModal(found)}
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
  if(e.target.closest('#menuBtn'))$('#drawer').classList.add('on');
  if(e.target.id==='drawer'||e.target.closest('#drawer a')||e.target.closest('#drawerClose'))$('#drawer').classList.remove('on');
  if(e.target.id==='materialModal'||e.target.id==='mClose')closeMaterialModal();
});
addEventListener('keydown',e=>{
  if(e.key==='Escape'){$('#drawer').classList.remove('on');closeNavDd();closeMaterialModal()}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('article[data-slab],article[data-top-idx],article[data-offer-code]')){
    e.preventDefault();
    e.target.click();
  }
});

/* upload & Stage 1 interactive stone focus */
function applyLensBox(){
  const lens=$('#revLens');
  if(!lens)return;
  const c=S.crop||{x0:0.14,y0:0.16,x1:0.86,y1:0.84};
  lens.style.left=(c.x0*100).toFixed(2)+'%';
  lens.style.top=(c.y0*100).toFixed(2)+'%';
  lens.style.width=((c.x1-c.x0)*100).toFixed(2)+'%';
  lens.style.height=((c.y1-c.y0)*100).toFixed(2)+'%';
  lens.hidden=false;
}

function updateCropHint(text){
  const el=$('#revCropStatus');
  if(el)el.textContent=text;
}

function autoFrameStone(img){
  try{
    if(img&&img.naturalWidth){
      const best=detectStoneCandidates(img)[0];
      if(best&&best.box){
        S.crop={x0:best.box[0],y0:best.box[1],x1:best.box[2],y1:best.box[3]};
        S.userCropped=false;
        applyLensBox();
        updateCropHint(`Auto-focused: ${best.label} · drag corners to refine`);
        return;
      }
    }
  }catch{}
  S.crop={x0:0.14,y0:0.16,x1:0.86,y1:0.84};
  S.userCropped=false;
  applyLensBox();
  updateCropHint('Stone focus frame · drag corners to isolate the stone');
}

function setPhoto(url,name){
  S.photo=url;S.photoName=name;S.userCropped=false;S.matches=null;S.matchMeta=null;S.matchAvailOnly=false;
  ensureSlabSigs();
  ensureCatalogueData();
  $$('#resBox,#xImg').forEach(b=>{b.style.background=url?`center/cover url("${url}")`:'';b.classList.toggle('kit',!url)});
  const revImg=$('#revImg');
  if(revImg){
    revImg.onload=()=>autoFrameStone(revImg);
    revImg.src=url||'/kitchen.jpg';
    if(revImg.complete&&revImg.naturalWidth)autoFrameStone(revImg);
  }
  if($('#revName'))$('#revName').textContent=name;go('review');
}

/* Interactive architectural drag & 4-corner resize on #revLens */
(()=>{
  const stage=$('#revCropStage'),lens=$('#revLens'),resetBtn=$('#revCropReset'),autoBtn=$('#revCropAuto');
  if(!stage||!lens)return;
  const MIN=0.14;
  let mode=null,startX=0,startY=0,startCrop=null,rect=null;

  function onDown(e){
    const h=e.target.closest('[data-handle]');
    mode=h?h.dataset.handle:'move';
    rect=stage.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    startX=e.clientX;startY=e.clientY;
    startCrop={...(S.crop||{x0:0.14,y0:0.16,x1:0.86,y1:0.84})};
    e.preventDefault();
    try{lens.setPointerCapture(e.pointerId)}catch{}
  }
  function onMove(e){
    if(!mode||!rect||!startCrop)return;
    const dx=(e.clientX-startX)/rect.width;
    const dy=(e.clientY-startY)/rect.height;
    let {x0,y0,x1,y1}=startCrop;
    if(mode==='move'){
      const w=x1-x0,h=y1-y0;
      x0=Math.max(0,Math.min(1-w,x0+dx));
      y0=Math.max(0,Math.min(1-h,y0+dy));
      x1=x0+w;y1=y0+h;
    }else{
      if(mode.includes('w'))x0=Math.max(0,Math.min(x1-MIN,x0+dx));
      if(mode.includes('e'))x1=Math.min(1,Math.max(x0+MIN,x1+dx));
      if(mode.includes('n'))y0=Math.max(0,Math.min(y1-MIN,y0+dy));
      if(mode.includes('s'))y1=Math.min(1,Math.max(y0+MIN,y1+dy));
    }
    S.crop={x0,y0,x1,y1};
    S.userCropped=true;
    S.matches=null;
    applyLensBox();
    updateCropHint('Custom stone focus locked · Stage 1 will study this area');
  }
  function onUp(e){
    if(!mode)return;
    mode=null;
    try{lens.releasePointerCapture(e.pointerId)}catch{}
  }
  lens.addEventListener('pointerdown',onDown);
  window.addEventListener('pointermove',onMove);
  window.addEventListener('pointerup',onUp);
  window.addEventListener('pointercancel',onUp);
  if(resetBtn){
    resetBtn.addEventListener('click',()=>{
      S.crop={x0:0.02,y0:0.02,x1:0.98,y1:0.98};
      S.userCropped=true;
      S.matches=null;
      applyLensBox();
      updateCropHint('Using full photo');
    });
  }
  if(autoBtn){
    autoBtn.addEventListener('click',()=>{
      S.matches=null;
      autoFrameStone($('#revImg'));
    });
  }
  const initImg=$('#revImg');
  if(initImg){
    if(initImg.complete&&initImg.naturalWidth)autoFrameStone(initImg);
    else initImg.addEventListener('load',()=>autoFrameStone(initImg),{once:true});
  }
  applyLensBox();
})();
function pick(f){
  if(!f)return;
  if(!/^image\/(jpeg|png|webp)$/.test(f.type))return toast('Use a JPG, PNG or WEBP file');
  if(f.size>20*1048576)return toast('File is over 20 MB');
  const r=new FileReader();r.onload=()=>setPhoto(r.result,f.name);r.readAsDataURL(f);
}
$('#pick').onclick=$('#replace').onclick=()=>$('#file').click();
$('#snap').onclick=()=>$('#cam').click();
$('#file').onchange=e=>{pick(e.target.files[0]);e.target.value=''};$('#cam').onchange=e=>{pick(e.target.files[0]);e.target.value=''};
const dz=$('#drop');
['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('hot')}));
['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('hot')}));
dz.addEventListener('drop',e=>pick(e.dataTransfer.files[0]));dz.onclick=()=>$('#file').click();

/* 4-Stage AI Natural Stone Recognizer (Locate -> Recognize -> Match Inventory -> Check Availability) */
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SLAB_IMG_MAP={
  trav:'/ivory-travertine.jpg',
  cal:'/calacatta-gold.jpg',
  grey:'/pietra-grey.jpg',
  verde:'/verde-alpi.jpg',
  white:'/calacatta-white.jpg',
  carr:'/carrara-white.jpg',
  emp:'/emperador-dark.jpg',
  nero:'/nero-marquina.jpg'
};
const slabSigCache=new Map();

function getMatchInventory(){
  const nonSlabDisplays=new Set(['SM-14','SM-97','SM-124']);
  const pool=allProducts.length?allProducts:(extraCatalogue.length?extraCatalogue:slabs);
  const seen=new Set();
  return pool.filter(s=>{
    if(!s)return false;
    const baseCode=s.album||String(s.c||'').replace(/-\d{2}$/,'');
    if(nonSlabDisplays.has(baseCode))return false;
    const key=s.c||`${s.t}:${(s.n||'').toLowerCase()}`;
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });
}

function getMatchLibrary(){
  return getMatchInventory().filter(s=>s.available!==false);
}

/* Inventory stats: always derived from live data (no hardcoded totals). Slabs = purchasable standalone entries; photos = image files behind them. */
function getInventoryStats(){
  const inv=getMatchInventory();
  const avail=inv.filter(s=>s.available!==false);
  const photos=inv.reduce((n,s)=>n+(Array.isArray(s.imgs)&&s.imgs.length?s.imgs.length:1),0);
  return{slabs:avail.length,total:inv.length,unavailable:inv.length-avail.length,photos};
}
function updateInventoryCounts(){
  const st=getInventoryStats();
  document.querySelectorAll('[data-inv-count]').forEach(el=>{
    const k=el.dataset.invCount;
    const v=st[k];
    if(typeof v==='number'&&v>0)el.textContent=v.toLocaleString('en-US');
  });
}
document.addEventListener('DOMContentLoaded',updateInventoryCounts);
if(document.readyState!=='loading')updateInventoryCounts();
try{cloudCatalogueReady.then(updateInventoryCounts)}catch(e){}

function inferClientSlabTaxonomy(slab){
  const enName=String(slab?.n||'').split('|')[0].trim();
  const lower=enName.toLowerCase();
  const familyKey=enName
    .replace(/\s*#\d+\s*$/,'')
    .replace(/\s*[-–]\s*(unfinished|rough|narrow|small|joined).*$/i,'')
    .replace(/\s*\((rough|unfinished|leathered|joined)[^)]*\)/gi,'')
    .replace(/\s+\d+\s*$/,'')
    .trim()
    .toLowerCase();
  const isRough=/\b(unfinished|rough)\b/i.test(lower);
  let tone=slab?.tone||getTone(slab)||'Warm';
  let subType='white-marble';
  let tradeGroup='Natural Marble';
  if(/\bpandora\b/.test(lower)){subType='pandora-crystalline';tradeGroup='Luxury Crystalline Stone';}
  else if(/\b(jade|jadeite|aquamarine|emerald|peacock|amazon|prada|avocado|mica|blue crystal|blue goldstone|snow mountain blue)\b/.test(lower)){subType='jadeite-emerald';tradeGroup='Jadeite & Emerald Stone';}
  else if(/\b(travertine)\b/.test(lower)||slab?.k==='Travertine'){subType='travertine';tradeGroup='Travertine';}
  else if(/\b(bulgari|fendi pink|rouge pink|monet|picasso|brescia|patek|venice brown)\b/.test(lower)){subType='accent-marble';tradeGroup='Exotic Accent Marble';}
  else if(/\b(versace black|black|nero|dark)\b/.test(lower)||tone==='Dark'){subType='dark-marble';tradeGroup='Dark Natural Marble';}
  return{enName,familyKey,tone,subType,tradeGroup,isRough};
}

function loadImgEl(src){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    if(!/^(data:|blob:)/i.test(String(src||'')))img.crossOrigin='anonymous';
    img.onload=()=>resolve(img);
    img.onerror=reject;
    img.src=src;
  });
}

function rgbToLab(r,g,b){
  let R=r/255,G=g/255,B=b/255;
  R=R>0.04045?Math.pow((R+0.055)/1.055,2.4):R/12.92;
  G=G>0.04045?Math.pow((G+0.055)/1.055,2.4):G/12.92;
  B=B>0.04045?Math.pow((B+0.055)/1.055,2.4):B/12.92;
  let X=(R*0.4124+G*0.3576+B*0.1805)/0.95047;
  let Y=(R*0.2126+G*0.7152+B*0.0722)/1.00000;
  let Z=(R*0.0193+G*0.1192+B*0.9505)/1.08883;
  const f=t=>t>0.008856?Math.cbrt(t):(7.787*t)+(16/116);
  const fx=f(X),fy=f(Y),fz=f(Z);
  return[116*fy-16,500*(fx-fy),200*(fy-fz)];
}

function classifyToneBucket(L,a,b){
  const chroma=Math.hypot(a,b);
  if(a<-6&&chroma>8)return L<42?'forest green':L<64?'emerald':'sage';
  if(chroma<6.5){
    if(L>84)return'alabaster';
    if(L>68)return'warm white';
    if(L>50)return'silver grey';
    if(L>30)return'charcoal';
    return'obsidian';
  }
  if(b>6){
    if(L>80)return'ivory';
    if(L>64)return b>16?'gold':'sand';
    if(L>42)return b>14?'bronze':'taupe';
    return'espresso';
  }
  return L>65?'pearl':'slate';
}

function binAB(v){
  if(v<-12)return 0;
  if(v<-4)return 1;
  if(v<3.5)return 2;
  if(v<10)return 3;
  return 4;
}

function extractRegionSig(img,rx0,ry0,rx1,ry1,maskDarkRack){
  const N=64;
  const cv=document.createElement('canvas');
  cv.width=N;cv.height=N;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const W=img.naturalWidth||img.width||N;
  const H=img.naturalHeight||img.height||N;
  const sx=Math.floor(W*rx0),sy=Math.floor(H*ry0);
  const sw=Math.max(1,Math.floor(W*(rx1-rx0))),sh=Math.max(1,Math.floor(H*(ry1-ry0)));
  ctx.drawImage(img,sx,sy,sw,sh,0,0,N,N);
  const data=ctx.getImageData(0,0,N,N).data;

  const total=N*N;
  const gray=new Float32Array(total);
  const Larr=new Float32Array(total);
  const Aarr=new Float32Array(total);
  const Barr=new Float32Array(total);
  let brightCount=0;

  for(let i=0;i<total;i++){
    const r=data[i*4],g=data[i*4+1],b=data[i*4+2];
    const [L,a,bb]=rgbToLab(r,g,b);
    Larr[i]=L;Aarr[i]=a;Barr[i]=bb;
    gray[i]=0.299*r+0.587*g+0.114*b;
    if(L>55)brightCount++;
  }

  const doMask=Boolean(maskDarkRack&&(brightCount/total>0.35));
  const hist=new Float32Array(125);
  const lVals=[];
  const toneCounts=new Map();
  let sumL=0,sumA=0,sumB=0,sumC=0;
  let neutralCnt=0,pinkCnt=0,warmCnt=0,greenCnt=0,darkCnt=0,brightWhiteCnt=0,highChromaCnt=0,skinCnt=0,used=0;

  for(let i=0;i<total;i++){
    const L=Larr[i],a=Aarr[i],bb=Barr[i];
    if(doMask&&L<20)continue;
    used++;
    const C=Math.hypot(a,bb);
    sumL+=L;sumA+=a;sumB+=bb;sumC+=C;
    lVals.push(L);

    const lb=Math.min(4,Math.max(0,Math.floor(L/20)));
    const ab=binAB(a);
    const bbBin=binAB(bb);
    hist[lb*25+ab*5+bbBin]+=1;

    if(C<6.0)neutralCnt++;
    if(a>5.0)pinkCnt++;
    if(bb>8.0)warmCnt++;
    if(a<-5.0)greenCnt++;
    if(L<35.0)darkCnt++;
    if(L>76.0&&C<7.5)brightWhiteCnt++;
    if(C>42&&a>-6)highChromaCnt++;
    if(L>42&&L<82&&a>9&&a<28&&bb>10&&bb<32)skinCnt++;

    const tn=classifyToneBucket(L,a,bb);
    toneCounts.set(tn,(toneCounts.get(tn)||0)+1);
  }
  if(!used)used=1;
  for(let k=0;k<hist.length;k++)hist[k]/=used;

  lVals.sort((x,y)=>x-y);
  const meanL=sumL/used,meanA=sumA/used,meanB=sumB/used,meanC=sumC/used;
  const p12=lVals[Math.floor(lVals.length*0.12)]||0;
  const p88=lVals[Math.floor(lVals.length*0.88)]||0;
  const lSpread=p88-p12;

  let edgeSum=0,strongEdges=0,gxSum=0,gySum=0,eCount=0;
  const quadEdge=[0,0,0,0],quadCnt=[0,0,0,0];
  const half=N>>1;
  for(let y=1;y<N-1;y++){
    for(let x=1;x<N-1;x++){
      const idx=y*N+x;
      const gx=-gray[idx-N-1]-2*gray[idx-1]-gray[idx+N-1]+gray[idx-N+1]+2*gray[idx+1]+gray[idx+N+1];
      const gy=-gray[idx-N-1]-2*gray[idx-N]-gray[idx-N+1]+gray[idx+N-1]+2*gray[idx+N]+gray[idx+N+1];
      const mag=Math.hypot(gx,gy)/1020;
      edgeSum+=mag;
      if(mag>0.12)strongEdges++;
      gxSum+=Math.abs(gx);
      gySum+=Math.abs(gy);
      const q=(y<half?0:2)+(x<half?0:1);
      quadEdge[q]+=mag;
      quadCnt[q]++;
      eCount++;
    }
  }
  const qMeans=quadEdge.map((v,i)=>v/Math.max(1,quadCnt[i]));
  const edgeUniformity=Math.min(...qMeans)/(Math.max(...qMeans)+1e-5);
  const tones=[...toneCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([t])=>t);

  return{
    hist,
    meanL,meanA,meanB,meanC,
    lSpread,
    neutralRatio:neutralCnt/used,
    pinkRatio:pinkCnt/used,
    warmRatio:warmCnt/used,
    greenRatio:greenCnt/used,
    darkRatio:darkCnt/used,
    brightWhiteRatio:brightWhiteCnt/used,
    highChromaRatio:highChromaCnt/used,
    skinRatio:skinCnt/used,
    edgeMean:edgeSum/eCount,
    strongRatio:strongEdges/eCount,
    horizRatio:gySum/(gxSum+gySum+1e-5),
    edgeUniformity,
    maskedRatio:(total-used)/total,
    tones
  };
}

function scoreStoneRegionQuality(sig,bonus){
  const edgeScore=Math.min(1,sig.edgeMean/0.13);
  const flatPen=(sig.edgeMean<0.014&&sig.lSpread<7)?0.45:0;
  const mixedPen=(sig.neutralRatio>0.15&&sig.neutralRatio<0.88&&sig.warmRatio>0.12&&sig.meanB>2.8)?0.18:0;
  const rackPen=sig.maskedRatio*0.60;
  const neonPen=sig.highChromaRatio*0.75;
  const skinPen=sig.skinRatio>0.28?(sig.skinRatio-0.20)*0.85:0;
  const raw=edgeScore*0.38+sig.edgeUniformity*0.42+Math.min(1,sig.lSpread/44)*0.20+bonus-flatPen-mixedPen-rackPen-neonPen-skinPen;
  return Math.max(0,Math.min(1,raw));
}

function detectStoneCandidates(img){
  const defs=[
    {id:'center-slab',label:'Center stone slab',box:[0.12,0.12,0.88,0.80],bonus:0.10},
    {id:'lower-island',label:'Countertop / island / tabletop',box:[0.14,0.50,0.88,0.94],bonus:0.08},
    {id:'upper-wall',label:'Upper wall / backsplash',box:[0.16,0.04,0.84,0.52],bonus:0.08},
    {id:'mid-band',label:'Horizontal countertop band',box:[0.06,0.38,0.94,0.72],bonus:0.05},
    {id:'center-tight',label:'Central slab close-up',box:[0.24,0.24,0.76,0.76],bonus:0.06},
    {id:'left-panel',label:'Left stone panel',box:[0.04,0.16,0.52,0.82],bonus:0.00},
    {id:'right-panel',label:'Right stone panel',box:[0.48,0.16,0.96,0.82],bonus:0.00},
    {id:'full',label:'Full frame',box:[0.02,0.02,0.98,0.98],bonus:-0.02}
  ];
  return defs.map(d=>{
    const sig=extractRegionSig(img,d.box[0],d.box[1],d.box[2],d.box[3],true);
    const textureScore=scoreStoneRegionQuality(sig,d.bonus);
    return{...d,sig,textureScore};
  }).sort((a,b)=>b.textureScore-a.textureScore);
}

function compactLabStats(sig){
  if(!sig)return null;
  const h=[];
  if(sig.hist&&sig.hist.length){
    for(let i=0;i<sig.hist.length;i++){
      if(sig.hist[i]>=0.004)h.push([i,Number(sig.hist[i].toFixed(3))]);
    }
  }
  return{
    meanL:Number(sig.meanL.toFixed(1)),
    meanA:Number(sig.meanA.toFixed(1)),
    meanB:Number(sig.meanB.toFixed(1)),
    neutralRatio:Number(sig.neutralRatio.toFixed(3)),
    warmRatio:Number(sig.warmRatio.toFixed(3)),
    greenRatio:Number(sig.greenRatio.toFixed(3)),
    pinkRatio:Number(sig.pinkRatio.toFixed(3)),
    darkRatio:Number(sig.darkRatio.toFixed(3)),
    brightWhiteRatio:Number(sig.brightWhiteRatio.toFixed(3)),
    edgeMean:Number(sig.edgeMean.toFixed(4)),
    strongRatio:Number(sig.strongRatio.toFixed(3)),
    horizRatio:Number(sig.horizRatio.toFixed(3)),
    lSpread:Number(sig.lSpread.toFixed(1)),
    tones:sig.tones||[],
    h
  };
}

function classifyStoneFromSig(sig){
  let toneFamily='Warm';
  if(sig.greenRatio>=0.14||(sig.meanA<=-4.2&&sig.greenRatio>=0.08))toneFamily='Green';
  else if(sig.darkRatio>=0.38||(sig.meanL<47&&sig.warmRatio<0.16&&sig.pinkRatio<0.12&&sig.meanB<5.5))toneFamily='Dark';
  else if((sig.brightWhiteRatio>=0.38||sig.meanL>=74)&&sig.warmRatio<0.18&&sig.pinkRatio<0.10&&sig.greenRatio<0.10)toneFamily='White';
  else if(sig.neutralRatio>=0.58&&sig.warmRatio<0.15&&sig.pinkRatio<0.08&&sig.greenRatio<0.10&&sig.meanB<5.2)toneFamily='Grey';
  else if(sig.warmRatio>=0.18||sig.pinkRatio>=0.10||sig.meanB>=6.0)toneFamily='Warm';
  else if(sig.meanL>=66&&Math.abs(sig.meanA)<5&&sig.meanB<5.5)toneFamily='White';
  else if(sig.meanL<55&&sig.meanB<5.5)toneFamily='Dark';
  else if(sig.neutralRatio>=0.50&&sig.meanB<5.5)toneFamily='Grey';

  let stoneType='Natural Marble';
  let stoneSubType='white-marble';
  let recognizedVariety='Natural Marble';
  let veiningStyle='Natural mineral veining';

  if(sig.horizRatio>0.58&&sig.strongRatio<0.14&&sig.meanC<18){
    veiningStyle='Linear layered banding';
  }else if(sig.lSpread>40&&sig.strongRatio>0.14){
    veiningStyle='Crystalline & bold veining';
  }else if(sig.strongRatio>0.11){
    veiningStyle='Bold dramatic veining';
  }else{
    veiningStyle='Fine delicate veining';
  }

  if(toneFamily==='Green'){
    stoneType='Jadeite & Emerald Stone';
    stoneSubType='jadeite-emerald';
    recognizedVariety=sig.meanL<42?'Prada Green / Emerald':'Blue Jade / Jadeite';
  }else if(toneFamily==='Dark'){
    if(sig.lSpread>42&&sig.strongRatio>0.14){
      stoneType='Luxury Crystalline Stone';
      stoneSubType='pandora-crystalline';
      recognizedVariety='Black Diamond Pandora';
    }else{
      stoneType='Dark Natural Marble';
      stoneSubType='dark-marble';
      recognizedVariety='Versace Black / Dark Marble';
    }
  }else if(toneFamily==='White'){
    stoneType='Natural Marble';
    stoneSubType='white-marble';
    if(sig.darkRatio>0.16&&sig.lSpread>50)recognizedVariety='Panda White';
    else if(sig.warmRatio>0.10&&sig.meanB>4)recognizedVariety='Calacatta Gold';
    else recognizedVariety='Arabescato / Fendi White';
  }else{
    if(sig.horizRatio>0.58&&sig.strongRatio<0.14&&sig.meanC<18){
      stoneType='Natural Travertine';
      stoneSubType='travertine';
      recognizedVariety='Ivory Travertine';
    }else if(sig.pinkRatio>0.22){
      stoneType='Exotic Accent Marble';
      stoneSubType='accent-marble';
      recognizedVariety='Fendi Pink / Bulgari Purple';
    }else if(sig.lSpread>36&&sig.strongRatio>0.12){
      stoneType='Luxury Crystalline Stone';
      stoneSubType='pandora-crystalline';
      recognizedVariety='Pandora / Patagonia';
    }else{
      stoneType='Exotic Accent Marble';
      stoneSubType='accent-marble';
      recognizedVariety='Warm Luxury Marble';
    }
  }

  return{
    stoneType,
    stoneSubType,
    recognizedVariety,
    toneFamily,
    veiningStyle,
    finish:'Polished',
    dominantTones:sig.tones&&sig.tones.length?sig.tones:[toneFamily.toLowerCase(),'natural stone'],
    summary:`${stoneType} (${recognizedVariety} style) · ${toneFamily} tone · ${veiningStyle.toLowerCase()}`
  };
}

function renderCroppedPreview(img,crop){
  try{
    const W=img.naturalWidth||img.width,H=img.naturalHeight||img.height;
    const sx=Math.floor(W*crop.x0),sy=Math.floor(H*crop.y0);
    const sw=Math.max(1,Math.floor(W*(crop.x1-crop.x0))),sh=Math.max(1,Math.floor(H*(crop.y1-crop.y0)));
    const maxDim=640,scale=Math.min(1,maxDim/Math.max(sw,sh));
    const cv=document.createElement('canvas');
    cv.width=Math.max(1,Math.round(sw*scale));
    cv.height=Math.max(1,Math.round(sh*scale));
    cv.getContext('2d').drawImage(img,sx,sy,sw,sh,0,0,cv.width,cv.height);
    return cv.toDataURL('image/jpeg',0.86);
  }catch{return null}
}

function compareVisualSigs(q,s){
  let histInter=0;
  for(let i=0;i<q.hist.length;i++)histInter+=Math.min(q.hist[i],s.hist[i]);
  const dE=Math.hypot((q.meanL-s.meanL)*0.85,(q.meanA-s.meanA)*2.6,(q.meanB-s.meanB)*2.0);
  const colorProx=Math.exp(-dE/24);

  const chromaDiff=(
    Math.abs(q.neutralRatio-s.neutralRatio)*0.35+
    Math.abs(q.pinkRatio-s.pinkRatio)*0.30+
    Math.abs(q.warmRatio-s.warmRatio)*0.20+
    Math.abs(q.greenRatio-s.greenRatio)*0.25+
    Math.abs(q.brightWhiteRatio-s.brightWhiteRatio)*0.25+
    Math.abs(q.darkRatio-s.darkRatio)*0.20
  );
  const chromaProx=Math.max(0,1-chromaDiff);
  const contrastProx=Math.max(0,1-Math.abs(q.lSpread-s.lSpread)/45);
  const veinProx=Math.max(0,1-Math.abs(q.edgeMean-s.edgeMean)/0.12);
  const strongProx=Math.max(0,1-Math.abs(q.strongRatio-s.strongRatio)/0.25);
  const unifProx=Math.max(0,1-Math.abs(q.edgeUniformity-s.edgeUniformity)/0.65);

  let raw=(
    histInter*0.25+
    colorProx*0.20+
    chromaProx*0.19+
    veinProx*0.13+
    strongProx*0.09+
    unifProx*0.09+
    contrastProx*0.05
  );

  if(q.neutralRatio>0.65&&q.pinkRatio<0.08&&s.pinkRatio>0.18)raw*=0.50;
  if(q.neutralRatio>0.65&&q.greenRatio<0.08&&s.greenRatio>0.18)raw*=0.50;
  if(q.brightWhiteRatio>0.30&&s.darkRatio>0.60)raw*=0.50;

  const score=Math.max(56,Math.min(98,Math.round(48+raw*52)));
  let reason='Balanced visual match';
  if(colorProx>0.72&&veinProx>0.72)reason='Closest tone & veining';
  else if(colorProx>0.72)reason='Matching base color tone';
  else if(unifProx>0.75&&veinProx>0.7)reason='Similar veining pattern';
  else if(histInter>0.45)reason='Similar color palette';
  return{score,reason,raw};
}

async function getSlabSig(slab,imgOverride){
  const key=imgOverride||slab.img||slab.t;
  if(!key)return null;
  if(slabSigCache.has(key))return slabSigCache.get(key);
  const normKey=String(key).replace(/^\/+/,'');
  const pre=window.SLAB_VISUAL_SIGS&&(window.SLAB_VISUAL_SIGS[key]||window.SLAB_VISUAL_SIGS[normKey]);
  if(pre&&Array.isArray(pre.h)){
    const hist=new Float32Array(125);
    for(const [idx,val] of pre.h)hist[idx]=val;
    const sig={...pre,hist};
    slabSigCache.set(key,sig);
    return sig;
  }
  const src=imgOverride||slab.img||SLAB_IMG_MAP[slab.t];
  if(!src)return null;
  try{
    const img=await loadImgEl(src);
    const sig=extractRegionSig(img,0.14,0.22,0.86,0.74,true);
    slabSigCache.set(key,sig);
    return sig;
  }catch{return null}
}

const CLOUD_MATCH_API='https://api.slabmatch.online/api/match';

function prepareQueryDataUrl(img,crop,maxPx=448,quality=0.80){
  try{
    const W=img.naturalWidth||img.width||maxPx;
    const H=img.naturalHeight||img.height||maxPx;
    const hasCrop=crop&&typeof crop.x0==='number'&&typeof crop.y0==='number'&&typeof crop.x1==='number'&&typeof crop.y1==='number';
    const sx=hasCrop?Math.max(0,Math.floor(W*crop.x0)):0;
    const sy=hasCrop?Math.max(0,Math.floor(H*crop.y0)):0;
    const sw=hasCrop?Math.max(1,Math.floor(W*(crop.x1-crop.x0))):W;
    const sh=hasCrop?Math.max(1,Math.floor(H*(crop.y1-crop.y0))):H;
    const scale=Math.min(1,maxPx/Math.max(sw,sh));
    const dw=Math.max(1,Math.round(sw*scale));
    const dh=Math.max(1,Math.round(sh*scale));
    const cv=document.createElement('canvas');
    cv.width=dw;cv.height=dh;
    const ctx=cv.getContext('2d');
    ctx.drawImage(img,sx,sy,sw,sh,0,0,dw,dh);
    return cv.toDataURL('image/jpeg',quality);
  }catch{return null}
}

function buildApiCandidates(img,candList){
  if(S.userCropped&&S.crop){
    const sig=extractRegionSig(img,S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1,true);
    const url=prepareQueryDataUrl(img,S.crop,480,0.82);
    return url?[{
      id:'user-crop',
      label:'Selected stone area',
      box:[S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1],
      imageDataUrl:url,
      textureScore:scoreStoneRegionQuality(sig,0.10),
      lab:compactLabStats(sig)
    }]:[];
  }
  // Ensure spatially diverse zones (center slab, lower island/tabletop, upper wall, tight center, full + top extra)
  const mustIds=['center-slab','lower-island','upper-wall','center-tight','full'];
  const picked=[];
  const seenIds=new Set();
  for(const id of mustIds){
    const found=candList.find(c=>c.id===id);
    if(found&&!seenIds.has(found.id)){picked.push(found);seenIds.add(found.id);}
  }
  for(const c of candList){
    if(picked.length>=6)break;
    if(!seenIds.has(c.id)){picked.push(c);seenIds.add(c.id);}
  }
  return picked.map(c=>{
    const cropObj={x0:c.box[0],y0:c.box[1],x1:c.box[2],y1:c.box[3]};
    const url=prepareQueryDataUrl(img,cropObj,320,0.78);
    if(!url)return null;
    return{
      id:c.id,
      label:c.label,
      box:c.box,
      imageDataUrl:url,
      textureScore:Number(c.textureScore.toFixed(3)),
      lab:compactLabStats(c.sig)
    };
  }).filter(Boolean);
}

async function waitForLiveInventory(){
  if(liveCatalogueSynced)return true;
  try{
    await Promise.race([
      cloudCatalogueReady,
      new Promise(resolve=>setTimeout(resolve,3200))
    ]);
  }catch{}
  return liveCatalogueSynced;
}

function applyIsolatedStonePreview(img,box){
  if(!img||!Array.isArray(box)||box.length!==4)return;
  const crop={x0:box[0],y0:box[1],x1:box[2],y1:box[3]};
  const croppedUrl=renderCroppedPreview(img,crop);
  if(croppedUrl){
    const rb=$('#resBox');
    if(rb){
      rb.style.background=`center/cover url("${croppedUrl}")`;
      rb.classList.remove('kit');
    }
  }
}

function finalizeStage4Availability(rawRanked,apiStage4,liveChecked){
  // Verify every matched slab against current live SlabMatch inventory (allProducts)
  const inventory=getMatchInventory();
  const invMap=new Map(inventory.map(p=>[p.c,p]));
  const verified=[];
  const seenCodes=new Set();

  for(const item of rawRanked){
    const baseCode=item.slab?.baseCode||item.slab?.c||item.code;
    const liveBase=invMap.get(baseCode);
    if(!liveBase)continue; // Excluded if hidden/removed in live inventory
    const totalPhotos=Array.isArray(liveBase.imgs)&&liveBase.imgs.length?liveBase.imgs.length:1;
    let resolvedIdx=0;
    if(item.matchedImg&&Array.isArray(liveBase.imgs)&&liveBase.imgs.length){
      const norm=String(item.matchedImg).replace(/^\/+/,'');
      const idx=liveBase.imgs.findIndex(u=>String(u).replace(/^\/+/,'')===norm);
      if(idx>=0){
        resolvedIdx=idx;
      }else if(Number.isFinite(Number(item.matchedIndex))&&Number(item.matchedIndex)>=1){
        resolvedIdx=Math.min(totalPhotos-1,Math.max(0,Math.floor(Number(item.matchedIndex))-1));
      }else{
        const nm=/(\d+)\.[a-z0-9]+$/i.exec(norm);
        if(nm)resolvedIdx=Math.min(totalPhotos-1,Math.max(0,parseInt(nm[1],10)-1));
      }
    }else if(Number.isFinite(Number(item.matchedIndex))&&Number(item.matchedIndex)>=1){
      resolvedIdx=Math.min(totalPhotos-1,Math.max(0,Math.floor(Number(item.matchedIndex))-1));
    }else if(item.slab&&item.slab.variantIdx&&totalPhotos>=item.slab.variantIdx){
      resolvedIdx=item.slab.variantIdx-1;
    }
    const slab=totalPhotos>1?getSlabVariant(liveBase,resolvedIdx):{...liveBase,baseCode:liveBase.c,variantIdx:1,variantTotal:1};
    if(seenCodes.has(slab.c))continue;
    seenCodes.add(slab.c);
    const available=liveBase.available!==false&&(item.apiAvailable!==false);
    const matchedIndex=slab.variantIdx||(resolvedIdx+1);
    const matchedTotal=slab.variantTotal||totalPhotos;
    const albumCode=liveBase.c;
    const albumName=String(liveBase.n||'').split('|')[0].trim()||liveBase.n;
    verified.push({
      slab:{...slab,available},
      albumCode,
      albumName,
      slabCode:slab.c,
      matchedIndex,
      matchedTotal,
      albumLocation:`Album ${albumCode} · Slab #${matchedIndex} of ${matchedTotal}`,
      score:item.score||0,
      reason:item.reason||'Matching stone & veining',
      available,
      availabilityLabel:available?'Available in stock':'Currently unavailable',
      slabPhotos:matchedTotal
    });
  }

  // Sort Available (In Stock) lots first, keeping any top-3 closest unavailable match visible after available options
  const topUnavail=verified.slice(0,3).filter(x=>!x.available);
  const availList=verified.filter(x=>x.available);
  const reserveUnavail=Math.min(2,topUnavail.length);
  const pickedAvail=availList.slice(0,Math.max(0,8-reserveUnavail));
  const remSlots=8-pickedAvail.length;
  const pickedUnavail=topUnavail.length?topUnavail.slice(0,remSlots):verified.filter(x=>!x.available).slice(0,remSlots);
  const ordered=[...pickedAvail,...pickedUnavail];
  const availCount=ordered.filter(x=>x.available).length;
  const unavailCount=ordered.length-availCount;
  const isLive=Boolean(liveChecked||apiStage4?.checkedLive);

  return{
    matches:ordered,
    stage4:{
      checkedLive:isLive,
      totalMatched:ordered.length,
      availableCount:availCount,
      unavailableCount:unavailCount,
      summary:availCount>0
        ?(unavailCount>0
            ?`${availCount} available in stock · ${unavailCount} currently unavailable`
            :`${availCount} of ${ordered.length} matched lots available in stock`)
        :'Closest visual matches are currently out of stock — sourcing on request'
    }
  };
}

async function runAutoMatch(){
  const runId=++S.matchRunId;
  S.matching=true;
  S.matchStage=1;
  S.matchAvailOnly=false;
  renderRes();
  await Promise.all([ensureCatalogueData(),ensureSlabSigs()]);
  if(runId!==S.matchRunId)return;

  const refSrc=S.photo||'/kitchen.jpg';
  const cleanName=(S.photoName||'Reference photo').replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ').trim();
  const title=cleanName?cleanName.charAt(0).toUpperCase()+cleanName.slice(1):'Reference photo';

  let refImg=null;
  let candList=[];
  let primarySig=null;
  let primaryBox=[0.14,0.16,0.86,0.84];

  // STAGE 1 (Client preparation): Study photo & extract natural stone candidate regions
  try{
    refImg=await loadImgEl(refSrc);
    candList=detectStoneCandidates(refImg);
    if(S.userCropped&&S.crop){
      primaryBox=[S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1];
      primarySig=extractRegionSig(refImg,S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1,true);
    }else if(candList.length){
      primaryBox=candList[0].box;
      primarySig=candList[0].sig;
    }
    applyIsolatedStonePreview(refImg,primaryBox);
  }catch{}

  if(runId!==S.matchRunId)return;
  S.matchStage=2;
  renderRes();

  // Call Cloud 4-Stage AI API (Vercel hkg1 -> Jina CLIP v2 Multimodal / Vision LLM + Live Availability)
  if(refImg&&S.photo){
    const apiCandidates=buildApiCandidates(refImg,candList);
    const fullQueryUrl=prepareQueryDataUrl(refImg,S.userCropped?S.crop:null,512,0.82);
    const endpoints=[CLOUD_MATCH_API];
    if(location.hostname==='localhost'||location.hostname==='127.0.0.1'){
      endpoints.push('/api/match');
    }

    if(fullQueryUrl||apiCandidates.length){
      const inventoryForApi=getMatchInventory().map(s=>({
        c:s.c,n:s.n,k:s.k,tone:s.tone||getTone(s),available:s.available!==false
      }));
      const payloadStr=JSON.stringify({
        imageDataUrl:fullQueryUrl||(apiCandidates[0]?.imageDataUrl||''),
        candidates:apiCandidates,
        userCropped:Boolean(S.userCropped),
        cropBox:primaryBox,
        clientLab:compactLabStats(primarySig),
        catalog:inventoryForApi
      });

      for(const ep of endpoints){
        const ctrl=typeof AbortController!=='undefined'?new AbortController():null;
        const timer=ctrl?setTimeout(()=>ctrl.abort(),16000):null;
        try{
          const resp=await fetch(ep,{
            method:'POST',
            headers:{'Content-Type':'text/plain;charset=UTF-8'},
            signal:ctrl?ctrl.signal:undefined,
            body:payloadStr
          });
          if(!resp.ok)continue;
          const data=await resp.json();
          if(runId!==S.matchRunId)return;

          const is4Stage=typeof data.engine==='string'&&data.engine.startsWith('slabmatch-4stage');
          const isLegacyClip=data.engine==='jina-clip-v2';

          // Stage 1 rejected non-stone photo cleanly
          if(is4Stage&&data.stage1&&data.stage1.hasStone===false){
            S.matches=[];
            S.matchMeta={
              engine:'4-Stage Stone AI',
              hasStone:false,
              surface:title,
              tones:[],
              stage1:data.stage1,
              stage2:null,
              stage3:data.stage3||{scannedPhotos:0,scannedAlbums:0,candidateCount:0},
              stage4:data.stage4||{checkedLive:false,totalMatched:0,availableCount:0,unavailableCount:0,summary:'No natural stone detected'}
            };
            S.matching=false;
            S.matchStage=4;
            renderRes();
            return;
          }

          if((is4Stage||isLegacyClip)&&Array.isArray(data.matches)&&data.matches.length){
            if(data.stage1?.box)applyIsolatedStonePreview(refImg,data.stage1.box);

            S.matchStage=4;
            renderRes();
            const liveChecked=await waitForLiveInventory();
            if(runId!==S.matchRunId)return;

            const rawRanked=data.matches.map(m=>({
              code:m.code,
              matchedImg:m.matchedImg||null,
              matchedIndex:m.matchedIndex||null,
              matchedTotal:m.matchedTotal||null,
              score:m.score||0,
              reason:m.reason||'Matching stone & veining',
              apiAvailable:m.available
            }));

            const {matches:finalMatches,stage4}=finalizeStage4Availability(rawRanked,data.stage4,liveChecked);
            if(finalMatches.length){
              const s2=data.stage2||classifyStoneFromSig(primarySig||{tones:['natural','stone'],meanL:65,meanA:0,meanB:4,meanC:5,lSpread:25,neutralRatio:0.5,warmRatio:0.2,greenRatio:0,pinkRatio:0,darkRatio:0.1,brightWhiteRatio:0.2,strongRatio:0.08,horizRatio:0.5});
              const topM=finalMatches[0];
              S.matches=finalMatches;
              S.matchMeta={
                engine:'4-Stage Stone AI',
                hasStone:true,
                surface:data.stage1?.surfaceContext||title,
                tones:(s2.dominantTones&&s2.dominantTones.length)?s2.dominantTones:((primarySig?.tones?.length)?primarySig.tones:['natural','stone']),
                stage1:data.stage1||{
                  hasStone:true,
                  regionLabel:S.userCropped?'Selected stone area':'Detected stone surface',
                  surfaceContext:title,
                  box:primaryBox,
                  reason:'Natural stone surface isolated'
                },
                stage2:s2,
                stage3:{
                  ...(data.stage3||{}),
                  scannedPhotos:data.stage3?.scannedPhotos||getInventoryStats().photos,
                  scannedAlbums:data.stage3?.scannedAlbums||getMatchInventory().length,
                  candidateCount:finalMatches.length,
                  topMatch:topM?{
                    code:topM.albumCode,
                    slabCode:topM.slabCode,
                    albumName:topM.albumName,
                    matchedIndex:topM.matchedIndex,
                    matchedTotal:topM.matchedTotal,
                    albumLocation:topM.albumLocation,
                    score:topM.score,
                    available:topM.available
                  }:null,
                  summary:data.stage3?.summary||`Top match: ${topM?.albumLocation||''} (${topM?.albumName||''})`
                },
                stage4
              };
              S.matching=false;
              S.matchStage=4;
              renderRes();
              return;
            }
          }
        }catch{/* Try next endpoint or fall through to 4-stage client engine */}
        finally{if(timer)clearTimeout(timer);}
      }
    }
  }

  /* Offline / Fallback 4-Stage Client-Side Recognizer */
  try{
    if(!refImg)refImg=await loadImgEl(refSrc);
    if(!candList.length)candList=detectStoneCandidates(refImg);
    const bestCand=candList[0];
    const activeBox=(S.userCropped&&S.crop)?[S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1]:(bestCand?bestCand.box:[0.14,0.16,0.86,0.84]);
    const qSig=primarySig||extractRegionSig(refImg,activeBox[0],activeBox[1],activeBox[2],activeBox[3],true);
    const stoneLikelihood=scoreStoneRegionQuality(qSig,0.08);
    applyIsolatedStonePreview(refImg,activeBox);

    const stage1={
      hasStone:Boolean(S.userCropped||stoneLikelihood>=0.20),
      confidence:Number(Math.min(0.95,Math.max(0.2,stoneLikelihood)).toFixed(2)),
      box:activeBox,
      regionLabel:S.userCropped?'User-focused stone area':(bestCand?.label||'Center stone surface'),
      surfaceContext:S.userCropped?'Selected stone area':(bestCand?.label||title),
      candidatesEvaluated:candList.length||1,
      reason:stoneLikelihood>=0.20||S.userCropped
        ?`Isolated natural stone in ${(S.userCropped?'your selected frame':(bestCand?.label||'center region')).toLowerCase()}`
        :'No clear natural stone texture detected in this photo. Drag the frame onto the stone surface or upload a closer photo.'
    };

    if(!stage1.hasStone){
      if(runId!==S.matchRunId)return;
      S.matches=[];
      S.matchMeta={
        engine:'4-Stage Visual AI',
        hasStone:false,
        surface:title,
        tones:[],
        stage1,
        stage2:null,
        stage3:{scannedPhotos:0,scannedAlbums:0,candidateCount:0},
        stage4:{checkedLive:false,totalMatched:0,availableCount:0,unavailableCount:0,summary:'No natural stone detected'}
      };
      S.matching=false;
      S.matchStage=4;
      renderRes();
      return;
    }

    // Stage 2: Recognize stone type, variety, tone & veining from isolated crop
    const stage2=classifyStoneFromSig(qSig);
    S.matchStage=3;
    renderRes();

    // Stage 3: Match against every photo in the full SlabMatch inventory with stone-type + tone guardrails
    const inventory=getMatchInventory();
    let scannedPhotos=0;
    const results=await Promise.all(inventory.map(async slab=>{
      const photos=(Array.isArray(slab.imgs)&&slab.imgs.length)?slab.imgs:(slab.img?[slab.img]:[]);
      let cmp=null,bestImg=slab.img||'',bestSig=null;
      if(photos.length){
        for(const p of photos){
          const norm=String(p).replace(/^\/+/,'');
          const hasPre=window.SLAB_VISUAL_SIGS&&(window.SLAB_VISUAL_SIGS[p]||window.SLAB_VISUAL_SIGS[norm]);
          if(!hasPre&&p!==photos[0])continue;
          const sSig=await getSlabSig(slab,p);
          if(!sSig)continue;
          scannedPhotos++;
          const candCmp=compareVisualSigs(qSig,sSig);
          if(!cmp||candCmp.raw>cmp.raw){cmp=candCmp;bestImg=p;bestSig=sSig;}
        }
      }
      if(!cmp){
        const sSig=await getSlabSig(slab);
        if(!sSig)return null;
        scannedPhotos++;
        cmp=compareVisualSigs(qSig,sSig);
        bestSig=sSig;
      }
      const tax=inferClientSlabTaxonomy(slab);
      let adj=cmp.raw;

      // Keep tone/subtype adjustments gentle so near-exact visual matches are never overridden
      if(cmp.raw<0.86){
        if(tax.tone===stage2.toneFamily)adj+=0.05;
        else if((stage2.toneFamily==='White'&&tax.tone==='Warm')||(stage2.toneFamily==='Warm'&&tax.tone==='White'))adj+=0.01;
        else adj-=0.10;
        if(tax.subType===stage2.stoneSubType)adj+=0.03;
      }

      const toneL=tax.tone.toLowerCase(),grpL=tax.tradeGroup.toLowerCase();
      const grpPhrase=grpL.includes(toneL)?grpL:`${toneL} ${grpL}`;
      const reason=(tax.subType===stage2.stoneSubType&&tax.tone===stage2.toneFamily)
        ?`Matching ${grpPhrase} · ${cmp.reason.toLowerCase()}`
        :cmp.reason;
      const slabTone=bestSig?classifyStoneFromSig(bestSig).toneFamily:tax.tone;
      return{slab,code:slab.c,score:cmp.score,reason,raw:adj,matchedImg:bestImg,slabTone,slabSig:bestSig};
    }));
    if(runId!==S.matchRunId)return;

    const allScored=results.filter(Boolean).sort((a,b)=>b.raw-a.raw);
    const qt=stage2.toneFamily;
    const locked=allScored.filter(it=>{
      const st=it.slabTone,ss=it.slabSig||{};
      if(qt==='Green')return st==='Green'||(ss.greenRatio||0)>=0.14;
      if(qt==='Grey')return (st==='Grey'||st==='White'||st==='Dark')&&(ss.greenRatio||0)<0.10&&(ss.pinkRatio||0)<0.08&&(ss.warmRatio||0)<0.16&&(ss.meanB||0)<5.8;
      if(qt==='White')return (st==='White'||st==='Grey')&&(ss.greenRatio||0)<0.10&&(ss.pinkRatio||0)<0.09&&(ss.warmRatio||0)<0.18&&(ss.darkRatio||0)<0.35&&(ss.meanB||0)<6.0;
      if(qt==='Dark')return (st==='Dark'||st==='Grey')&&(ss.greenRatio||0)<0.14&&(ss.brightWhiteRatio||0)<0.35&&(ss.pinkRatio||0)<0.10&&(ss.warmRatio||0)<0.20;
      if(qt==='Warm')return (st==='Warm'||(st==='White'&&(ss.warmRatio||0)>=0.08))&&(ss.greenRatio||0)<0.12&&(ss.darkRatio||0)<0.45;
      return true;
    });
    const scored=locked.length>=2?locked:allScored;
    const topRaw=scored[0]?.raw||0;
    const minRaw=Math.max(0.45,topRaw-0.14);
    const shortlisted=[];
    for(const item of scored){
      if(shortlisted.length>=2&&item.raw<minRaw)continue;
      shortlisted.push(item);
      if(shortlisted.length>=12)break;
    }

    // Stage 4: Wait for live inventory availability and prioritize available slabs
    S.matchStage=4;
    renderRes();
    const liveChecked=await waitForLiveInventory();
    if(runId!==S.matchRunId)return;

    const {matches:finalMatches,stage4}=finalizeStage4Availability(shortlisted,null,liveChecked);
    const fallbackMatches=finalMatches.length
      ?finalMatches
      :getMatchLibrary().slice(0,4).map(slab=>({slab,score:0,reason:'Matching stone tone',available:slab.available!==false,availabilityLabel:slab.available!==false?'Available in stock':'Currently unavailable',slabPhotos:Array.isArray(slab.imgs)?slab.imgs.length:1}));

    S.matches=fallbackMatches;
    S.matchMeta={
      engine:'4-Stage Visual AI',
      hasStone:true,
      surface:stage1.surfaceContext||title,
      tones:stage2.dominantTones,
      stage1,
      stage2,
      stage3:{
        scannedPhotos:inventory.reduce((acc,p)=>acc+(Array.isArray(p.imgs)?p.imgs.length:1),0),
        scannedAlbums:inventory.length,
        candidateCount:fallbackMatches.length,
        summary:`Matched ${fallbackMatches.length} closest lots across ${inventory.length} albums`
      },
      stage4
    };
  }catch{
    if(runId!==S.matchRunId)return;
    const avail=getMatchLibrary().slice(0,4);
    S.matches=avail.map(slab=>({slab,score:0,reason:'Visual match',available:true,availabilityLabel:'Available in stock',slabPhotos:Array.isArray(slab.imgs)?slab.imgs.length:1}));
    S.matchMeta={
      engine:'4-Stage Visual AI',
      hasStone:true,
      surface:'Reference photo',
      tones:['ivory','sand','taupe'],
      stage1:{hasStone:true,regionLabel:'Reference surface',surfaceContext:'Reference photo',reason:'Photo analyzed'},
      stage2:{stoneType:'Natural Marble',recognizedVariety:'Natural Marble',toneFamily:'Warm',veiningStyle:'Natural veining',dominantTones:['ivory','sand','taupe']},
      stage3:{scannedPhotos:avail.length,scannedAlbums:avail.length,candidateCount:avail.length},
      stage4:{checkedLive:liveCatalogueSynced,totalMatched:avail.length,availableCount:avail.length,unavailableCount:0,summary:`${avail.length} available in stock`}
    };
  }
  S.matching=false;
  S.matchStage=4;
  renderRes();
}

function renderPipelineStrip(meta,isLoading,activeStage){
  const el=$('#resPipeline');
  if(!el)return;
  if(isLoading){
    const steps=[
      {n:'01',k:'Focus',v:'Locating natural stone…'},
      {n:'02',k:'Stone',v:'Identifying type & tone…'},
      {n:'03',k:'Match',v:'Comparing catalogue…'},
      {n:'04',k:'Stock',v:'Checking availability…'}
    ];
    el.classList.add('is-loading');
    el.innerHTML=steps.map((st,i)=>{
      const idx=i+1;
      const cls=idx<activeStage?'is-done':(idx===activeStage?'is-active':'');
      return`<div class="res-pipe-step ${cls}"><div class="res-pipe-head"><span class="res-pipe-num">${st.n}</span><b>${st.k}</b></div><p class="res-pipe-main">${st.v}</p></div>`;
    }).join('');
    return;
  }
  el.classList.remove('is-loading');
  if(!meta)return;
  const s1=meta.stage1||{};
  const s3=meta.stage3||{};
  const s4=meta.stage4||{};

  const st1Main=s1.hasStone===false?'No stone detected':(s1.surfaceContext||s1.regionLabel||'Stone isolated');
  const topM=s3.topMatch||(S.matches&&S.matches[0]?{code:S.matches[0].albumCode,slabCode:S.matches[0].slabCode,albumName:S.matches[0].albumName,matchedIndex:S.matches[0].matchedIndex,matchedTotal:S.matches[0].matchedTotal}:null);
  const st3Main=s1.hasStone===false
    ?'0 matches'
    :(topM&&(topM.slabCode||topM.code)
        ?((topM.matchedTotal||1)>1?`${topM.code} · #${topM.matchedIndex||1}/${topM.matchedTotal}`:`${topM.slabCode||topM.code}`)
        :`${s3.candidateCount||0} match${(s3.candidateCount||0)===1?'':'es'}`);
  const st4Main=s1.hasStone===false?'Not checked':(s4.availableCount>0?`${s4.availableCount} in stock`:'On request');

  const items=[
    {k:'Focus',m:st1Main,warn:s1.hasStone===false},
    {k:'Top match',m:st3Main,warn:false},
    {k:'Availability',m:st4Main,warn:s1.hasStone!==false&&s4.availableCount===0}
  ];
  el.innerHTML=items.map(it=>`<div class="res-pipe-step is-done${it.warn?' is-warn':''}"><span class="res-pipe-label">${it.k}</span><p class="res-pipe-main">${esc(it.m)}</p></div>`).join('');
}

/* results: minimalist architectural readout + sharp unobstructed gallery cards with live availability + selection toggle */
function renderRes(){
  const grid=$('#resGrid');
  if(!grid)return;
  const kEl=$('#resRefK'),titleEl=$('#resRefTitle'),tonesEl=$('#resRefTones'),availBar=$('#resAvailBar');

  if(!S.matches&&!S.matching){
    runAutoMatch();
    return;
  }

  if(S.matching){
    const stageLabels=[
      'Studying photo to isolate natural stone…',
      'Recognizing stone type, tone & veining…',
      'Matching against available inventory…',
      'Verifying live slab availability…'
    ];
    const active=Math.max(1,Math.min(4,S.matchStage||1));
    if(kEl)kEl.textContent=`Step ${active} of 4`;
    if(titleEl)titleEl.textContent='Analyzing reference photo';
    if(tonesEl)tonesEl.textContent=stageLabels[active-1];
    if(availBar){availBar.hidden=true;availBar.innerHTML='';}
    renderPipelineStrip(null,true,active);
    grid.innerHTML=`<div class="res-loading" role="status" aria-live="polite"><span class="res-bar-loader" aria-hidden="true"></span><span>${esc(stageLabels[active-1])}</span></div>`;
    return;
  }

  const allItems=S.matches||[];
  const meta=S.matchMeta||{engine:'Visual Stone Match',hasStone:true,surface:'Reference photo',tones:['ivory','sand','taupe']};
  renderPipelineStrip(meta,false,4);

  // Non-stone photo handled cleanly instead of returning random images
  if(meta.hasStone===false){
    if(kEl)kEl.textContent='Stone check';
    if(titleEl)titleEl.textContent='No natural stone detected';
    if(tonesEl)tonesEl.textContent=meta.stage1?.reason||'Frame the marble or stone surface closer so we can recognize it accurately.';
    if(availBar){availBar.hidden=true;availBar.innerHTML='';}
    grid.innerHTML=`<div class="res-empty"><p class="res-empty-k">Stone check</p><h3>No natural stone surface detected</h3><p>${esc(meta.stage1?.reason||'We studied your photo and could not find a clear natural stone surface. Drag the focus frame directly onto the stone area or upload a closer photo of the marble/stone.')}</p><div class="res-empty-actions"><button type="button" class="btn s" data-go="review">Adjust stone crop →</button><button type="button" class="btn o s" id="resUploadNew">Upload another photo</button></div></div>`;
    const upBtn=$('#resUploadNew');
    if(upBtn)upBtn.onclick=()=>$('#file').click();
    const selEl=$('#resSel');
    if(selEl){
      const n=S.sel.length;
      selEl.innerHTML=n
        ?`<strong>${n} material${n===1?'':'s'} selected</strong> <span class="mu">· ${S.sel.map(s=>s.n).join(', ')}</span>`
        :`<strong>No materials selected</strong> <span class="mu">· Adjust your photo to view matching slabs</span>`;
    }
    return;
  }

  const availCount=allItems.filter(x=>x.available!==false).length;
  const unavailCount=allItems.length-availCount;
  const visibleItems=(S.matchAvailOnly&&availCount>0)?allItems.filter(x=>x.available!==false):allItems;

  const s2=meta.stage2;
  if(kEl)kEl.textContent=s2?.stoneType||'Natural Stone';
  if(titleEl){
    const recLabel=s2?.recognizedVariety||meta.surface||'Reference stone';
    titleEl.textContent=recLabel;
  }
  if(tonesEl){
    const parts=[];
    if(s2?.toneFamily)parts.push(`${s2.toneFamily} tone`);
    if(s2?.veiningStyle)parts.push(s2.veiningStyle);
    if(meta.tones?.length)parts.push(meta.tones.join(', '));
    tonesEl.textContent=parts.join(' · ')||`Tones: ${(meta.tones||[]).join(', ')}`;
  }

  if(availBar){
    if(unavailCount>0){
      availBar.hidden=false;
      availBar.innerHTML=`<span class="res-avail-summary">${esc(meta.stage4?.summary||`${availCount} available · ${unavailCount} unavailable`)}</span><div class="res-avail-tabs" role="group" aria-label="Filter by stock availability"><button type="button" class="res-avail-tab${!S.matchAvailOnly?' is-on':''}" data-avail-filter="all">All (${allItems.length})</button><button type="button" class="res-avail-tab${S.matchAvailOnly?' is-on':''}" data-avail-filter="avail">In stock (${availCount})</button></div>`;
    }else{
      availBar.hidden=true;
      availBar.innerHTML='';
    }
  }

  grid.innerHTML=visibleItems.map((item)=>{
    const {slab:s,available}=item;
    const on=isSelected(s);
    const isAvail=available!==false&&s.available!==false;
    const st=isAvail?'In stock':'On request';
    const albumCode=item.albumCode||s.baseCode||s.c;
    const childIdx=item.matchedIndex||s.variantIdx||1;
    const childTotal=item.matchedTotal||s.variantTotal||(Array.isArray(s.imgs)?s.imgs.length:1);
    const codeMeta=childTotal>1?`${albumCode} #${childIdx}/${childTotal}`:s.c;
    const detailLine=`${codeMeta} · ${s.w} × ${s.h} cm · <span class="res-st${isAvail?' is-ok':' is-out'}">${st}</span>`;
    return`<article class="cat-card res-card${on?' is-picked':''}${isAvail?'':' is-unavail'}" data-slab="${s.c}" role="button" tabindex="0" aria-label="View ${s.n} (${s.c})"><div class="res-card-media"><div class="cat-card-bg ${stoneBgClass(s)}"${stoneBgStyle(s)} role="img" aria-label="${s.n}"></div></div><div class="res-card-info"><div class="res-card-top"><h3>${s.n}</h3><button type="button" class="res-pick-btn${on?' is-on':''}" data-pick="${s.c}" aria-pressed="${on}">${on?'✓ Selected':(isAvail?'+ Select':'+ Request')}</button></div><p class="res-card-meta">${detailLine}</p></div></article>`;
  }).join('');

  const n=S.sel.length;
  const selEl=$('#resSel');
  if(selEl){
    selEl.innerHTML=n
      ?`<strong>${n} material${n===1?'':'s'} selected</strong> <span class="mu">· ${S.sel.map(s=>s.n).join(', ')}</span>`
      :`<strong>No materials selected</strong> <span class="mu">· Select any matched slab to inquire</span>`;
  }
}
$('#resAvailBar')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-avail-filter]');
  if(!btn)return;
  S.matchAvailOnly=btn.dataset.availFilter==='avail';
  renderRes();
});
$('#resGrid').addEventListener('click',e=>{
  const b=e.target.closest('[data-pick]');
  if(!b)return;
  e.preventDefault();
  e.stopPropagation();
  const s=resolveProductByCode(b.dataset.pick)||allProducts.find(x=>x.c===b.dataset.pick);
  if(!s)return;
  toggleStone(s);
});
$('#resNext').onclick=()=>{if(!S.sel.length)return toast('Select a material first');S.cur=S.sel[0];go('inquiry')};

/* inventory: vertical scroll-down product card grid + responsive filter panel (progressive chunking for 1,300+ standalone slabs) */
const invFilter={avail:'all',type:'all',tone:'all',origin:'all',size:'all'};
const INV_PAGE_SIZE=60;
let invVisibleCount=INV_PAGE_SIZE;
let invLastFilterKey='';
function getTone(s){
  if(s&&s.tone)return s.tone;
  if(s.t==='cal'||s.t==='white'||s.t==='carr')return'White';
  if(s.t==='trav'||s.t==='emp')return'Warm';
  if(s.t==='grey'||s.t==='nero')return'Dark';
  if(s.t==='verde')return'Green';
  return'Warm';
}
function renderInv(keepCount){
  const grid=$('#invGrid');
  if(!catalogueLoaded){
    if(grid)grid.innerHTML='<div style="padding:36px 0;grid-column:1/-1"><p class="mu">Loading slab library…</p></div>';
    const rCount=$('#catResultCount');
    if(rCount)rCount.textContent='Loading slabs…';
    ensureCatalogueData().then(()=>{if(currentView()==='inventory')renderInv(keepCount);});
    return;
  }
  const q=$('#q').value.trim().toLowerCase();
  const filterKey=`${q}|${invFilter.avail}|${invFilter.type}|${invFilter.tone}|${invFilter.origin}|${invFilter.size}`;
  if(!keepCount&&filterKey!==invLastFilterKey){
    invVisibleCount=INV_PAGE_SIZE;
    invLastFilterKey=filterKey;
  }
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
  const shown=l.slice(0,invVisibleCount);
  if(rCount)rCount.textContent=l.length>shown.length?`Showing ${shown.length} of ${l.length} slabs`:`Showing ${l.length} of ${allProducts.length} slabs`;
  if(rBtn)rBtn.hidden=activeCount===0&&!q;
  if(!l.length){
    grid.innerHTML='<div style="padding:28px 0;grid-column:1/-1"><p class="mu">No stones match your filters.</p><button type="button" class="lnk sm mt2" id="catEmptyReset">Reset filters →</button></div>';
    return;
  }
  const cardsHtml=shown.map(s=>{
    const topMeta=s.origin?`${s.k} · ${s.origin}`:`${s.k} · ${s.c}`;
    const photoMeta=(s.imgs&&s.imgs.length>1)?` · ${s.imgs.length} photos`:'';
    const subMeta=`${s.w} × ${s.h} cm · 20 mm${s.price?` · ${s.price}`:''}${photoMeta}`;
    return`<article class="cat-card" data-slab="${s.c}" role="button" tabindex="0" aria-label="View ${s.n}"><div class="cat-card-bg ${stoneBgClass(s)}"${stoneBgStyle(s)} role="img" aria-label="${s.n}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${topMeta}</p><h3>${s.n}</h3><p class="cat-card-meta">${subMeta}</p></div></div></div></article>`;
  }).join('');
  const rem=l.length-shown.length;
  const moreHtml=rem>0?`<div style="grid-column:1/-1;display:flex;justify-content:center;padding:24px 0 8px"><button type="button" class="btn o" id="invLoadMore">Load more slabs (${rem} remaining)</button></div>`:'';
  grid.innerHTML=cardsHtml+moreHtml;
  const moreBtn=$('#invLoadMore');
  if(moreBtn)moreBtn.onclick=()=>{invVisibleCount+=INV_PAGE_SIZE;renderInv(true);};
  requestAnimationFrame(updatePageCues);
}
function getHomeSectionTops(){
  return ['#home .hero-banner','#home .hero','.sm-prod-band','.sm-about-brief','.sm-home-faq']
    .map(sel=>document.querySelector(sel))
    .filter(Boolean)
    .map((el,i)=>i===0?0:Math.max(0,Math.round(el.getBoundingClientRect().top+window.scrollY-68)));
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
addEventListener('sm:route',()=>requestAnimationFrame(updatePageCues));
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
let modalStepHandler=null;
function openMaterialModal(s){
  if(!s)return;
  const base=s.baseCode?(allProducts.find(p=>p.c===s.baseCode)||s):s;
  const modal=$('#materialModal');
  const mImg=$('#mImg'),mGal=$('#mGallery'),mPrev=$('#mPrev'),mNext=$('#mNext'),mCnt=$('#mCounter'),mStage=$('#mStage');
  const isAvail=base.available!==false;
  const stEl=$('#mStatus');
  stEl.innerHTML=isAvail
    ?'<span class="st-on">Available</span><span class="st-sep">·</span><span class="st-off">Unavailable</span>'
    :'<span class="st-off">Available</span><span class="st-sep">·</span><span class="st-on is-unavail">Unavailable</span>';
  const hasMulti=Boolean(base.imgs&&base.imgs.length>1);
  const total=hasMulti?base.imgs.length:1;
  let activeIdx=s.variantIdx?(s.variantIdx-1):0;
  function applyVariant(idx){
    activeIdx=((idx%total)+total)%total;
    const v=hasMulti?getSlabVariant(base,activeIdx):base;
    S.cur=v;
    mImg.className='img sm-modal-img '+stoneBgClass(v);
    mImg.style.backgroundImage=v.img?`url('${v.img}')`: '';
    mImg.style.backgroundSize=v.img?'cover':'';
    mImg.style.backgroundPosition=v.img?'center':'';
    $('#mName').textContent=base.n;
    $('#mCode').textContent=hasMulti?`${v.c} · Slab #${v.variantIdx} of ${v.variantTotal} · Natural stone`:`${v.c} · Natural stone`;
    if(mCnt){mCnt.hidden=!hasMulti;if(hasMulti)mCnt.textContent=`${v.variantIdx} / ${v.variantTotal}`;}
    const rows=[['Stone Type',base.k],['Slab dimensions',`${base.w} × ${base.h} cm`],['Thickness','20 mm']];
    if(hasMulti)rows.unshift(['Selected piece',`#${v.variantIdx} of ${v.variantTotal} (${v.c})`]);
    if(base.price)rows.push(['Price',base.price]);
    $('#mSpec').innerHTML=rows.map(r=>`<div class="kv"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
    if(mGal&&hasMulti){
      const thumbs=mGal.querySelectorAll('.sm-modal-thumb');
      thumbs.forEach((b,bi)=>{
        const vc=`${base.c}-${String(bi+1).padStart(2,'0')}`;
        const on=bi===activeIdx;
        b.classList.toggle('is-active',on);
        b.classList.toggle('is-picked',S.sel.some(x=>x.c===vc));
        if(on)b.scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'});
      });
    }
    syncModalActions();
  }
  if(mPrev){mPrev.hidden=!hasMulti;mPrev.onclick=hasMulti?()=>applyVariant(activeIdx-1):null;}
  if(mNext){mNext.hidden=!hasMulti;mNext.onclick=hasMulti?()=>applyVariant(activeIdx+1):null;}
  if(mStage){
    let tx=0,ty=0;
    mStage.ontouchstart=hasMulti?ev=>{const t=ev.changedTouches[0];tx=t.clientX;ty=t.clientY;}:null;
    mStage.ontouchend=hasMulti?ev=>{const t=ev.changedTouches[0],dx=t.clientX-tx,dy=t.clientY-ty;if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.2){applyVariant(dx<0?activeIdx+1:activeIdx-1);}}:null;
  }
  modalStepHandler=hasMulti?dir=>applyVariant(activeIdx+dir):null;
  if(mGal){
    if(hasMulti){
      mGal.hidden=false;
      mGal.innerHTML=base.imgs.map((u,i)=>`<button type="button" class="sm-modal-thumb" data-modal-idx="${i}" style="background-image:url('${u}')" aria-label="Slab #${i+1} of ${base.imgs.length}"><span>#${i+1}</span></button>`).join('');
      mGal.onclick=ev=>{const b=ev.target.closest('[data-modal-idx]');if(!b)return;applyVariant(Number(b.dataset.modalIdx));};
    }else{mGal.hidden=true;mGal.innerHTML='';}
  }
  applyVariant(activeIdx);
  modal.hidden=false;
  document.body.style.overflow='hidden';
  $('#mClose').focus();
}
document.addEventListener('keydown',e=>{
  const modal=$('#materialModal');
  if(!modal||modal.hidden||!modalStepHandler)return;
  if(e.key==='ArrowLeft'){e.preventDefault();modalStepHandler(-1);}
  else if(e.key==='ArrowRight'){e.preventDefault();modalStepHandler(1);}
});
function openTopModal(idx){
  const t=tops[idx];if(!t)return;
  const match=allProducts.find(s=>s.t===t[1])||slabs[0];
  S.cur=match;
  const modal=$('#materialModal');
  $('#mImg').className='img sm-modal-img '+t[1];$('#mImg').style.backgroundImage='';if($('#mGallery'))$('#mGallery').hidden=true;if($('#mPrev'))$('#mPrev').hidden=true;if($('#mNext'))$('#mNext').hidden=true;if($('#mCounter'))$('#mCounter').hidden=true;modalStepHandler=null;if($('#mPrev'))$('#mPrev').hidden=true;if($('#mNext'))$('#mNext').hidden=true;if($('#mCounter'))$('#mCounter').hidden=true;modalStepHandler=null;
  $('#mStatus').innerHTML='<span class="st-on">Available</span><span class="st-sep">·</span><span class="st-off">Unavailable</span>';
  $('#mName').textContent=t[0]+' Tabletop';
  $('#mCode').textContent=`${t[2]} · Natural stone tabletop`;
  const rows=[['Stone Type',match.k],['Shape',t[2]],['Dimensions',`${t[3]} mm`],['Thickness','20 mm'],['Top price',`USD ${t[4]}`]];
  $('#mSpec').innerHTML=rows.map(r=>`<div class="kv"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  syncModalActions();
  modal.hidden=false;
  document.body.style.overflow='hidden';
  $('#mClose').focus();
}
function openOfferModal(o){
  const match=allProducts.find(s=>s.c===o.c)||slabs[0];
  S.cur=match;
  const modal=$('#materialModal');
  $('#mImg').className='img sm-modal-img '+o.t;$('#mImg').style.backgroundImage='';if($('#mGallery'))$('#mGallery').hidden=true;
  $('#mStatus').innerHTML='<span class="st-on">Available</span><span class="st-sep">·</span><span class="st-off">Unavailable</span>';
  $('#mName').textContent=o.n;
  $('#mCode').textContent=`${o.c} · ${o.lot}`;
  const rows=[['Stone Type',o.k],['Origin',o.origin],['Slab dimensions',`${o.w} × ${o.h} cm`],['Thickness','20 mm'],['Offer price',o.price]];
  $('#mSpec').innerHTML=rows.map(r=>`<div class="kv"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');
  syncModalActions();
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
$('#mAdd').onclick=()=>{
  const already=isSelected(S.cur);
  if(!already)addStone(S.cur);
  closeMaterialModal();
  if(!already)toast('Added to inquiry');
  go('inquiry');
};
$('#mRemove')?.addEventListener('click',()=>{
  if(!S.cur)return;
  const removed=removeStone(S.cur.c);
  if(removed)toast(`Removed ${removed.n}`);
});
$('#mSample').onclick=()=>{
  if(S.cur&&!isSelected(S.cur))addStone(S.cur);
  closeMaterialModal();
  go('samples');
  updateContactLinks('samples');
};

/* inquiry */
function renderInq(){
  const s=S.sel[0]||null;
  const qEl=$('#qty'),f=$('#form');
  if(!qEl||!f)return;
  const q=+qEl.value||1,m=f.elements.msg;
  if(!s){
    $('#iThumb').className='thumb';
    $('#iName').textContent='No stone selected';
    $('#iSpec').textContent='Browse our catalogue to add a stone';
    $('#iQty').textContent=q+(q>1?' slabs':' slab');
    $('#iArea').textContent='-';
    if(!m.dataset.edit)m.value='I would like to inquire about natural stone slabs for my project. Please share available options and pricing.';
    m.oninput=()=>{m.dataset.edit=1};
    return;
  }
  $('#iThumb').className='thumb '+s.t;$('#iName').textContent=s.n+(S.sel.length>1?` +${S.sel.length-1} more`:'');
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
  if(!S.sel.length){toast('Select a material first');return}
  const d=Object.fromEntries(new FormData(f)),s=S.sel[0],q=+d.qty,now=new Date();
  const id=`SM-${String(now.getFullYear()).slice(2)}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${s.c.slice(-3)}`;
  const more=S.sel.filter(x=>x.c!==s.c).map(x=>x.n+' ('+x.c+')');if(more.length)d.msg=(d.msg?d.msg+'\n':'')+'Also interested in: '+more.join(', ');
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
  $('#inqList').innerHTML=l.length?l.map(r=>{const s=allProducts.find(x=>x.c===r.c)||slabs[0];return`<div class="card mat" style="margin:0;gap:24px;align-items:flex-start"><div class="thumb ${s.t}" style="width:clamp(80px,18vw,125px);height:clamp(80px,18vw,125px)"></div><div><p class="gold sm">${r.id}</p><h2 style="font-size:24px;margin:4px 0 12px">${s.n}</h2><p class="sm mu">${r.type} · ${r.loc}<br>${r.date} · ${r.qty} slab${r.qty>1?'s':''} · ${r.area} m²</p><p class="sm mt2"><span class="gold">Sent, awaiting team review</span> · <a href="#" data-inq="${r.id}">View details →</a></p></div></div>`}).join(''):'<div class="card"><p>No inquiries yet.</p><a class="btn mt2" href="/stone-slabs/">Browse inventory →</a></div>';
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

/* home seamless continuous product carousel (lazy-hydrated when scrolling near .sm-prod-band) */
function renderHomeProdTrack(){
  const prodTrack=$('#homeProdTrack');
  if(!prodTrack||!catalogueLoaded)return;
  refreshHomeProducts();
  if(!homeProducts.length)return;
  const cardMarkup=homeProducts.map(p=>{
    const topMeta=p.origin?`${p.k} · ${p.origin}`:`${p.k} · ${p.c}`;
    const photoMeta=(p.imgs&&p.imgs.length>1)?` · ${p.imgs.length} photos`:'';
    const subMeta=`${p.w} × ${p.h} cm · 20 mm${p.price?` · ${p.price}`:''}${photoMeta}`;
    return`<article class="cat-card sm-marquee-card" data-slab="${p.c}" role="button" tabindex="0" aria-label="View ${p.n}"><div class="cat-card-bg ${stoneBgClass(p)}"${stoneBgStyle(p)} role="img" aria-label="${p.n}"></div><div class="cat-card-overlay"><div class="cat-card-inner"><div class="cat-card-text"><p class="cat-meta">${topMeta}</p><h3>${p.n}</h3><p class="cat-card-meta">${subMeta}</p></div></div></div></article>`;
  }).join('');
  prodTrack.innerHTML=`<div class="sm-marquee-group">${cardMarkup}</div><div class="sm-marquee-group" aria-hidden="true">${cardMarkup}</div>`;
}
(()=>{
  const band=document.querySelector('.sm-prod-band');
  if(!band)return;
  if('IntersectionObserver' in window){
    const io=new IntersectionObserver(entries=>{
      if(entries.some(en=>en.isIntersecting)){
        io.disconnect();
        ensureCatalogueData();
      }
    },{rootMargin:'320px 0px'});
    io.observe(band);
  }else{
    ensureCatalogueData();
  }
})();
if(window.CATALOGUE_SLABS)hydrateCatalogueFromWindow();

const clientCases=[
  {img:'/case-villa-living.jpg',cat:'Residential',title:'Private Villa Living',stone:'Calacatta Gold',desc:'Feature wall & flooring'},
  {img:'/case-bath.jpg',cat:'Residential',title:'Master Bathroom',stone:'Ivory Travertine',desc:'Wall cladding & vanity'},
  {img:'/case-island.jpg',cat:'Residential',title:'Kitchen Island',stone:'Pietra Grey',desc:'Waterfall island & backsplash'},
  {img:'/case-lobby.jpg',cat:'Hospitality',title:'Hotel Reception',stone:'Verde Alpi',desc:'Reception desk'},
  {img:'/case-bar.jpg',cat:'Commercial',title:'Lounge Bar',stone:'Nero Marquina',desc:'Mitred bar counter'},
  {img:'/case-stair.jpg',cat:'Residential',title:'Villa Staircase',stone:'Carrara White',desc:'Floating stair treads'},
  {img:'/case-powder.jpg',cat:'Residential',title:'Powder Room',stone:'Emperador Dark',desc:'Carved sink & backlit wall'},
  {img:'/ref-dining.jpg',cat:'Residential',title:'Private Dining',stone:'Calacatta White',desc:'Dining tabletop & walls'},
  {img:'/ref-lounge.jpg',cat:'Commercial',title:'Showroom Lounge',stone:'Calacatta Gold',desc:'Wall cladding & tables'},
  {img:'/case-dining-suite.jpg',cat:'Hospitality',title:'Dining Suite',stone:'Ivory Travertine',desc:'Custom marble tabletops'},
  {img:'/hero-wall.jpg',cat:'Residential',title:'Feature Wall',stone:'Calacatta Gold',desc:'Bookmatched wall slabs'},
  {img:'/case-kitchen.jpg',cat:'Residential',title:'Residence Kitchen',stone:'Ivory Travertine',desc:'Countertop & splashback'},
  {img:'/case-stone-lot.jpg',cat:'Sourcing',title:'Villa Stone Lot',stone:'Calacatta · Travertine',desc:'Multi-slab project selection'},
  {img:'/case-drylay.jpg',cat:'Fabrication',title:'Dry-Lay Package',stone:'Calacatta Gold',desc:'Cut-to-size & video QC'},
  {img:'/case-spec.jpg',cat:'Commercial',title:'Material Specification',stone:'5-Stone Palette',desc:'Commercial interior fit-out'}
];
const casesGrid=$('#casesGrid');
if(casesGrid){
  casesGrid.innerHTML=clientCases.map(c=>`<article class="case-card"><div class="case-card-bg" style="background-image:url('${c.img}?v=hd2')" role="img" aria-label="${c.title}"></div></article>`).join('');
}

route();


document.addEventListener('click',e=>{
  if(e.target.closest('[data-upload]'))$('#file').click();
  if(e.target.closest('[data-compare-link]'))openMaterialModal(S.sel[0]||S.cur||slabs[0]);
});

/* One reversible scroll controller for every routed page and dynamic grid.
   No layout changes; out-of-view content stays in the accessibility tree.
   Special infographics replay their own sequence on each re-entry. */
(()=>{
  if(!('IntersectionObserver' in window))return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const targets=new Set();
  const selector=[
    '.view:not(#inquiries) > :not(.hero):not(.hero-banner):not(.sm-about-brief):not(.sm-flow-section):not(.sm-prod-band):not(.sm-aud-section):not(.sm-home-faq):not(.sm-scroll-row):not(.cases-head):not(.case-grid):not(.rev-head):not(.rev-steps):not(.rev-grid):not(.res-ref):not(.res-grid):not(.res-foot):not(.about-head):not(.about-photo):not(.about-icons):not(.about-why):not(.about-trace):not(.about-why-infographic):not(.about-clients):not(.about-foot):not(.prod-head):not(.prod-list):not(.prod-foot):not(.inq-head):not(.inq-grid):not(.cat-topbar):not(.cat-filter-panel):not(.cat-grid-v):not(.cat-edge-cue):not(.tt-grid):not(.tt-bases-section):not(.offer-grid):not(.split):not(.g2):not(.g3):not(.g4):not(.ig-stages):not(#faqList)',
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
  addEventListener('sm:route',()=>{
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
  const selected=S.sel.slice();
  const section=document.getElementById(view);
  if(!section)return;
  const qtyEl=section.querySelector('[data-contact-qty]');
  const rawQty=parseInt(qtyEl?qtyEl.value:'1',10);
  const quantity=Number.isFinite(rawQty)&&rawQty>0?Math.min(9999,rawQty):1;
  const unitEl=section.querySelector('[data-qty-unit]');
  if(unitEl)unitEl.textContent=quantity===1?'slab':'slabs';
  const labelEl=section.querySelector('[data-contact-label]');
  if(labelEl){
    labelEl.textContent=selected.length>1?`Selected materials (${selected.length})`:'Selected material';
  }
  const barActions=section.querySelector('[data-contact-bar-actions]');
  if(barActions){
    if(selected.length===0){
      barActions.innerHTML='<a class="lnk sm" href="/stone-slabs/">Browse stones →</a>';
    }else if(selected.length===1){
      barActions.innerHTML='<a class="lnk sm" href="/stone-slabs/">Change stone →</a>';
    }else{
      barActions.innerHTML='<button type="button" class="inq-clear-btn" data-clear-stones>Clear all</button><span class="inq-bar-sep" aria-hidden="true">·</span><a class="lnk sm" href="/stone-slabs/">+ Add stone</a>';
    }
  }
  const summary=section.querySelector('[data-contact-summary]');
  const selectionKey=selected.map(s=>s.c).join(',')||'__empty__';
  let selectionChanged=false;
  if(summary.dataset.selection!==selectionKey){
    selectionChanged=true;
    summary.dataset.selection=selectionKey;
    if(selected.length){
      const removeLabel=selected.length===1?'× Remove stone':'× Remove';
      summary.innerHTML=selected.map(s=>{
        const perSlab=(s.w*s.h/1e4).toFixed(2);
        return`<article class="inq-stone"><div class="inq-stone-photo ${stoneBgClass(s)}"${stoneBgStyle(s)} role="img" aria-label="${s.n}"></div><div class="inq-stone-meta"><div class="inq-stone-head"><h2>${s.n}</h2><button type="button" class="inq-remove-btn" data-remove-stone="${s.c}" aria-label="Remove ${s.n}">${removeLabel}</button></div><p class="inq-stone-code">${s.c} · ${s.k}</p><div class="inq-stone-specs"><span>${s.w} × ${s.h} cm · 20 mm</span><span>${perSlab} m² per slab</span></div></div></article>`;
      }).join('');
    }else{
      summary.innerHTML=`<div class="inq-empty"><svg class="inq-empty-ic" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="square" aria-hidden="true"><rect x="4" y="5" width="20" height="18"/><path d="M4 13c4-1.5 7 2 11 .5S21 10 24 11"/><path d="M4 18c5 1 8-2.5 13-1s5 1 7 .5"/></svg><h2>No stone selected</h2><p class="inq-empty-copy">Choose a slab from our catalogue or match from a photo, or send a general ${sample?'sample':'project'} inquiry directly.</p><div class="inq-empty-actions"><a class="btn s" href="/stone-slabs/">Browse stone slabs →</a><button type="button" class="btn o s" data-upload>Match a photo</button></div></div>`;
    }
  }
  const unit=getAreaUnit(section);
  const autoM2=selected.reduce((sum,s)=>sum+s.w*s.h*quantity/1e4,0);
  const autoDisplay=selected.length?(unit==='sq ft'?autoM2*SQFT_PER_M2:autoM2).toFixed(2):'';
  const areaEl=section.querySelector('[data-contact-area-input]');
  if(areaEl){
    areaEl.placeholder=selected.length?'':'Optional';
    if(forceRecalcArea||selectionChanged||(!areaEl.dataset.custom&&selected.length)){
      if(selected.length){
        areaEl.dataset.custom='';
        areaEl.value=autoDisplay;
      }else if(!areaEl.dataset.custom){
        areaEl.value='';
      }
    }
  }
  const typedArea=areaEl?parseFloat(areaEl.value):NaN;
  const hasArea=Number.isFinite(typedArea)&&typedArea>0;
  const areaText=hasArea?`${areaEl.value.trim()} ${unit}`:(autoDisplay?`${autoDisplay} ${unit}`:'');
  const noteEl=section.querySelector('[data-contact-note]');
  const note=noteEl?noteEl.value.trim():'';
  const noteLine=note?`\nProject note: ${note}`:'';
  const hintEl=section.querySelector('[data-contact-hint]');
  if(hintEl){
    hintEl.textContent=selected.length
      ?(sample?'Opens a prepared message with your selected stone and sample request.':'Opens a prepared message with your selected stone and slab quantity.')
      :(sample?'No stone selected. Opens a general sample request so our team can recommend options.':'No stone selected. Opens a general inquiry so our team can recommend slabs.');
  }
  let message;
  if(selected.length){
    const descriptions=selected.map(s=>`${s.n} (${s.c}), ${s.k}, ${s.w} × ${s.h} cm × 20 mm, ${quantity} slab${quantity>1?'s':''}`);
    const areaLine=areaText?`\nEstimated slab area: ${areaText}.`:'';
    message=`Hello SlabMatch, I would like to ${sample?'request a sample of':'inquire about'}:\n${descriptions.join('\n')}${areaLine}${noteLine}\nPlease share ${sample?'sample and courier options':'pricing and availability'}.`;
  }else{
    const areaLine=areaText?`\nEstimated slab area: ${areaText}.`:'';
    message=`Hello SlabMatch, I would like to ${sample?'request stone samples':'inquire about natural stone slabs'} for my project.\nSelected material: Not yet selected (please recommend options)\nEstimated quantity: ${quantity} slab${quantity>1?'s':''}${areaLine}${noteLine}\nPlease share ${sample?'sample and courier options':'available options, pricing, and lead time'}.`;
  }
  section.querySelector('[data-contact-wa]').href='https://wa.me/8613660311316?text='+encodeURIComponent(message);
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
  const remBtn=event.target.closest('[data-remove-stone]');
  if(remBtn){
    event.preventDefault();
    const removed=removeStone(remBtn.dataset.removeStone);
    if(removed)toast(`Removed ${removed.n}`);
    return;
  }
  const clearBtn=event.target.closest('[data-clear-stones]');
  if(clearBtn){
    event.preventDefault();
    clearStones();
    toast('Cleared selected stones');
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
    if(material)addStone(material);
    go('samples');
    updateContactLinks('samples');
  }
});
addEventListener('storage',event=>{
  if(event.key==='sm_sel_codes'){
    S.sel=loadSelection();
    syncSelection({recalcArea:true,skipSave:true});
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
  const videos=slides.map(slide=>slide.querySelector('.hc-video'));
  if(!slides.length)return;
  let current=0;
  let timer;
  let paused=false;
  let visible=true;

  const portraitMQ=matchMedia('(max-width: 767px), (orientation: portrait)');
  function syncVideoSources(){
    const isPortrait=portraitMQ.matches;
    videos.forEach((video,idx)=>{
      if(!video)return;
      if(video.dataset.srcDesktop===undefined&&video.dataset.srcMobile===undefined)return;
      const target=(isPortrait?video.dataset.srcMobile:video.dataset.srcDesktop)||'';
      const srcEl=video.querySelector('source');
      if(!target){
        video.pause();
        video.classList.remove('is-ready');
        if(srcEl&&srcEl.getAttribute('src')){srcEl.setAttribute('src','');video.load();}
        return;
      }
      if(srcEl&&srcEl.getAttribute('src')!==target){
        srcEl.setAttribute('src',target);
        video.load();
        if(idx===current)video.play().catch(()=>{});
      }
    });
  }
  syncVideoSources();
  if(portraitMQ.addEventListener)portraitMQ.addEventListener('change',syncVideoSources);
  videos.forEach((video,idx)=>{
    if(!video)return;
    const enforceMute=()=>{video.muted=true;video.defaultMuted=true;video.volume=0};
    const markReady=()=>{enforceMute();video.classList.add('is-ready');if(current===idx)video.play().catch(()=>{})};
    enforceMute();
    video.addEventListener('volumechange',enforceMute);
    video.addEventListener('loadeddata',markReady);
    video.addEventListener('canplay',markReady);
    video.addEventListener('error',()=>video.classList.remove('is-ready'));
    if(video.readyState>=2)markReady();
  });

  function schedule(){
    clearTimeout(timer);
    const home=currentView()==='home';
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
    videos.forEach((video,i)=>{
      if(!video)return;
      video.muted=true;
      video.volume=0;
      const srcEl=video.querySelector('source');
      const hasSrc=Boolean(srcEl&&srcEl.getAttribute('src'));
      if(i===current&&hasSrc){
        video.classList.add('is-ready');
        video.play().catch(()=>{});
      }else{
        video.pause();
      }
    });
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
  addEventListener('sm:route',schedule);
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
 addEventListener('sm:route',()=>requestAnimationFrame(sync));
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
 const protectedGraphics='.hero-banner,.hero-copy,.sm-marquee-viewport,.sm-flow-list,.sm-aud-section,.sm-aud-embedded,.sm-scroll-row,.sm-scroll-down,.case-grid,.cat-grid,.cat-grid-v,.cat-topbar,.cat-filter-panel,.cat-edge-cue,.tt-grid,.tt-bases-section,.offer-grid,.sm-modal,.sm-atlas,.sm-road,.sm-process,.hero-opening,.hero-navigation,.rev-head,.rev-steps,.rev-grid,.res-ref,.res-grid,.res-foot,.inq-head,.inq-grid,.about-head,.about-photo,.about-icons,.about-why,.about-trace,.about-why-infographic,.about-clients,.about-foot,#inquiries';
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
 addEventListener('sm:route',queue);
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

/* About page interactive 360-degree gold Earth globe (lazy-loaded on demand) */
let aboutGlobeReady=false;
function initAboutGlobe(){
  if(aboutGlobeReady)return;
  const root=$('#aboutTraceSection');
  const canvas=$('#aboutGlobeCanvas');
  if(!root||!canvas)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;

  const data=window.SM_GLOBE_DATA;
  if(!data)return;
  aboutGlobeReady=true;

  const stageBtns=$$('[data-map-stage]',root);
  const elSummary=$('#aboutMapSummary');
  const elReset=$('#aboutMapReset');
  const elCue=$('#aboutGlobeCue');
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

  const DEG=Math.PI/180;
  const TWO_PI=Math.PI*2;

  const routeSummary={
    all:'Italy, Spain & Turkey → China Hub → Worldwide',
    inbound:'Raw blocks from Italy, Spain & Turkey → China Hub',
    outbound:'Finished slabs from Xiamen Port → SE Asia, Middle East, Australia, Europe & Americas',
    italy:'Italy → China Hub · Calacatta, Carrara & Verde Alpi',
    spain:'Spain → China Hub · Emperador Dark & Nero Marquina',
    turkey:'Turkey → China Hub · Ivory Travertine',
    china:'China Hub · Cutting, polishing & dry-lay QC',
    sea:'China Hub → Southeast Asia · Direct crated sea freight',
    mea:'China Hub → Middle East · Direct crated sea freight',
    au:'China Hub → Australia · Direct crated sea freight',
    eu:'China Hub → Europe · Direct crated sea freight',
    us:'China Hub → North America · Direct crated sea freight'
  };

  /* Precompute 3D unit vectors once for silky 60fps 360-degree rotation */
  function toVec(lonDeg,latDeg){
    const lon=lonDeg*DEG,lat=latDeg*DEG;
    const cl=Math.cos(lat);
    return [cl*Math.sin(lon),Math.sin(lat),cl*Math.cos(lon)];
  }
  const convertRings=rings=>rings.map(r=>r.map(([lon,lat])=>toVec(lon,lat)));
  const landVecs=convertRings(data.land||[]);
  const borderVecs=convertRings(data.borders||[]);
  const chinaVecs=convertRings(data.china||[]);

  /* Precompute subtle architectural graticule lines */
  const graticule=[];
  for(let lat=-60;lat<=60;lat+=30){
    const pts=[];
    for(let lon=-180;lon<=180;lon+=6)pts.push(toVec(lon,lat));
    graticule.push({pts,equator:lat===0});
  }
  for(let lon=-180;lon<180;lon+=30){
    const pts=[];
    for(let lat=-84;lat<=84;lat+=6)pts.push(toVec(lon,lat));
    graticule.push({pts,equator:false});
  }

  /* Supply-chain nodes & 3D great-circle arcs */
  const hub={id:'china',name:'CHINA',sub:'China Hub',lon:116.5,lat:26.0,type:'hub'};
  const nodes=[
    {id:'spain',name:'Spain',lon:-3.7,lat:40.4,type:'quarry'},
    {id:'italy',name:'Italy',lon:12.5,lat:43.2,type:'quarry'},
    {id:'turkey',name:'Turkey',lon:29.1,lat:38.2,type:'quarry'},
    hub,
    {id:'sea',name:'SE Asia',lon:106.8,lat:-6.2,type:'dest'},
    {id:'mea',name:'Middle East',lon:55.3,lat:25.2,type:'dest'},
    {id:'au',name:'Australia',lon:151.2,lat:-33.9,type:'dest'},
    {id:'eu',name:'Europe',lon:2.3,lat:48.9,type:'dest'},
    {id:'us',name:'Americas',lon:-118.2,lat:34.0,type:'dest'}
  ].map(n=>({...n,vec:toVec(n.lon,n.lat)}));

  function buildArc(fromVec,toVecEnd,steps=44){
    const dot=Math.max(-1,Math.min(1,fromVec[0]*toVecEnd[0]+fromVec[1]*toVecEnd[1]+fromVec[2]*toVecEnd[2]));
    const omega=Math.acos(dot);
    const sinO=Math.sin(omega)||1;
    const lift=Math.min(0.22,0.06+omega*0.085);
    const pts=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps;
      const a=Math.sin((1-t)*omega)/sinO;
      const b=Math.sin(t*omega)/sinO;
      const x=a*fromVec[0]+b*toVecEnd[0];
      const y=a*fromVec[1]+b*toVecEnd[1];
      const z=a*fromVec[2]+b*toVecEnd[2];
      const len=Math.hypot(x,y,z)||1;
      const alt=1+lift*Math.sin(Math.PI*t);
      pts.push([(x/len)*alt,(y/len)*alt,(z/len)*alt]);
    }
    return pts;
  }

  const nodeMap=Object.fromEntries(nodes.map(n=>[n.id,n]));
  const hubVec=nodeMap.china.vec;
  const arcs=[
    {id:'spain',stage:'inbound',pts:buildArc(nodeMap.spain.vec,hubVec)},
    {id:'italy',stage:'inbound',pts:buildArc(nodeMap.italy.vec,hubVec)},
    {id:'turkey',stage:'inbound',pts:buildArc(nodeMap.turkey.vec,hubVec)},
    {id:'sea',stage:'outbound',pts:buildArc(hubVec,nodeMap.sea.vec)},
    {id:'mea',stage:'outbound',pts:buildArc(hubVec,nodeMap.mea.vec)},
    {id:'au',stage:'outbound',pts:buildArc(hubVec,nodeMap.au.vec)},
    {id:'eu',stage:'outbound',pts:buildArc(hubVec,nodeMap.eu.vec)},
    {id:'us',stage:'outbound',pts:buildArc(hubVec,nodeMap.us.vec)}
  ];

  /* Globe rotation state */
  let rotLon=76*DEG;
  let rotLat=24*DEG;
  let velLon=0;
  let velLat=0;
  let targetLon=null;
  let targetLat=null;
  let dragging=false;
  let downX=0,downY=0,lastX=0,lastY=0,movedDist=0;
  let hoveredNode=null;
  let activeStage='all';
  let activeNode=null;
  let width=0,height=0,cx=0,cy=0,radius=140,dpr=1;
  let pulsePhase=0;
  let lastFrame=0;
  let inViewport=true;
  let rafId=0;
  let projectedNodes=[];

  function setSummary(key){
    if(elSummary)elSummary.textContent=routeSummary[key]||routeSummary.all;
  }

  function updateUI(){
    if(elReset)elReset.hidden=activeNode===null;
    stageBtns.forEach(btn=>{
      const on=!activeNode&&btn.dataset.mapStage===activeStage;
      btn.classList.toggle('is-active',on);
      btn.setAttribute('aria-pressed',String(on));
    });
    setSummary(activeNode||hoveredNode||activeStage);
  }

  function focusAngles(lonDeg,latDeg){
    /* Shortest angular distance to target longitude */
    const dest=lonDeg*DEG;
    const diff=Math.atan2(Math.sin(dest-rotLon),Math.cos(dest-rotLon));
    targetLon=rotLon+diff;
    targetLat=latDeg*DEG;
    velLon=0;
    velLat=0;
  }

  function resize(){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    dpr=Math.min(window.devicePixelRatio||1,2);
    width=rect.width;
    height=rect.height;
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    cx=width*0.5;
    cy=height*0.5;
    radius=Math.min(width,height)*(width<480?0.42:0.415);
    render();
  }

  /* Project 3D unit/lifted vector into camera space */
  let cosLon=1,sinLon=0,cosLat=1,sinLat=0;
  function syncTrig(){
    cosLon=Math.cos(rotLon);
    sinLon=Math.sin(rotLon);
    cosLat=Math.cos(rotLat);
    sinLat=Math.sin(rotLat);
  }

  function projectVec(v){
    const x1=v[0]*cosLon-v[2]*sinLon;
    const z1=v[0]*sinLon+v[2]*cosLon;
    const y2=v[1]*cosLat-z1*sinLat;
    const z2=v[1]*sinLat+z1*cosLat;
    return [x1,y2,z2];
  }

  /* Stroke a polyline cleanly clipped to the front hemisphere (z >= 0) */
  function strokePolyline(vecs){
    if(vecs.length<2)return;
    let p=projectVec(vecs[0]);
    for(let i=1;i<vecs.length;i++){
      const q=projectVec(vecs[i]);
      if(p[2]>=0&&q[2]>=0){
        ctx.moveTo(cx+p[0]*radius,cy-p[1]*radius);
        ctx.lineTo(cx+q[0]*radius,cy-q[1]*radius);
      }else if(p[2]>=0&&q[2]<0){
        const t=p[2]/(p[2]-q[2]);
        let hx=p[0]+(q[0]-p[0])*t;
        let hy=p[1]+(q[1]-p[1])*t;
        const l=Math.hypot(hx,hy)||1;
        hx/=l;hy/=l;
        ctx.moveTo(cx+p[0]*radius,cy-p[1]*radius);
        ctx.lineTo(cx+hx*radius,cy-hy*radius);
      }else if(p[2]<0&&q[2]>=0){
        const t=p[2]/(p[2]-q[2]);
        let hx=p[0]+(q[0]-p[0])*t;
        let hy=p[1]+(q[1]-p[1])*t;
        const l=Math.hypot(hx,hy)||1;
        hx/=l;hy/=l;
        ctx.moveTo(cx+hx*radius,cy-hy*radius);
        ctx.lineTo(cx+q[0]*radius,cy-q[1]*radius);
      }
      p=q;
    }
  }

  /* Trace a closed polygon cleanly clipped along the curved spherical limb */
  function traceFilledRing(vecs){
    const n=vecs.length;
    if(n<3)return false;
    const proj=new Array(n);
    let visCount=0;
    let firstVis=-1;
    for(let i=0;i<n;i++){
      proj[i]=projectVec(vecs[i]);
      if(proj[i][2]>=0){
        visCount++;
        if(firstVis===-1)firstVis=i;
      }
    }
    if(visCount===0)return false;

    if(visCount===n){
      ctx.moveTo(cx+proj[0][0]*radius,cy-proj[0][1]*radius);
      for(let i=1;i<n;i++)ctx.lineTo(cx+proj[i][0]*radius,cy-proj[i][1]*radius);
      ctx.closePath();
      return true;
    }

    /* Walk from first visible vertex and stitch horizon exits/entries along Earth's rim */
    const out=[];
    let exitAng=null;
    for(let step=0;step<n;step++){
      const i=(firstVis+step)%n;
      const j=(i+1)%n;
      const a=proj[i],b=proj[j];
      if(a[2]>=0){
        out.push([cx+a[0]*radius,cy-a[1]*radius]);
        if(b[2]<0){
          const t=a[2]/(a[2]-b[2]);
          let hx=a[0]+(b[0]-a[0])*t;
          let hy=a[1]+(b[1]-a[1])*t;
          const l=Math.hypot(hx,hy)||1;
          hx/=l;hy/=l;
          out.push([cx+hx*radius,cy-hy*radius]);
          exitAng=Math.atan2(-hy,hx);
        }
      }else if(b[2]>=0){
        const t=a[2]/(a[2]-b[2]);
        let hx=a[0]+(b[0]-a[0])*t;
        let hy=a[1]+(b[1]-a[1])*t;
        const l=Math.hypot(hx,hy)||1;
        hx/=l;hy/=l;
        const enterAng=Math.atan2(-hy,hx);
        if(exitAng!==null){
          const diff=Math.atan2(Math.sin(enterAng-exitAng),Math.cos(enterAng-exitAng));
          const arcSteps=12;
          for(let s=1;s<arcSteps;s++){
            const ang=exitAng+diff*(s/arcSteps);
            out.push([cx+Math.cos(ang)*radius,cy+Math.sin(ang)*radius]);
          }
          exitAng=null;
        }
        out.push([cx+hx*radius,cy-hy*radius]);
      }
    }
    if(out.length<3)return false;
    ctx.moveTo(out[0][0],out[0][1]);
    for(let i=1;i<out.length;i++)ctx.lineTo(out[i][0],out[i][1]);
    ctx.closePath();
    return true;
  }

  function routeMatch(arc){
    if(activeNode)return activeNode==='china'||arc.id===activeNode;
    return activeStage==='all'||arc.stage===activeStage;
  }

  function nodeMatch(node){
    if(activeNode)return node.id===activeNode||node.id==='china'||activeNode==='china';
    if(activeStage==='all')return true;
    if(node.type==='hub')return true;
    return (activeStage==='inbound'&&node.type==='quarry')||(activeStage==='outbound'&&node.type==='dest');
  }

  function render(){
    if(!width||!height)return;
    syncTrig();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);

    /* 1. Outer architectural gold compass ring & ticks */
    const outerR=radius+11;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx,cy,outerR,0,TWO_PI);
    ctx.strokeStyle='rgba(191,160,102,0.18)';
    ctx.lineWidth=1;
    ctx.stroke();

    ctx.beginPath();
    for(let i=0;i<36;i++){
      const ang=(i*10)*DEG;
      const major=i%9===0;
      const r0=outerR-(major?4:2);
      const r1=outerR+(major?4:2);
      ctx.moveTo(cx+Math.cos(ang)*r0,cy+Math.sin(ang)*r0);
      ctx.lineTo(cx+Math.cos(ang)*r1,cy+Math.sin(ang)*r1);
    }
    ctx.strokeStyle='rgba(191,160,102,0.28)';
    ctx.lineWidth=1;
    ctx.stroke();
    ctx.restore();

    /* 2. Obsidian 3D sphere base with subtle lighting */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx,cy,radius,0,TWO_PI);
    const sphereGrad=ctx.createRadialGradient(
      cx-radius*0.32,cy-radius*0.32,radius*0.08,
      cx,cy,radius
    );
    sphereGrad.addColorStop(0,'#171511');
    sphereGrad.addColorStop(0.58,'#0b0a08');
    sphereGrad.addColorStop(1,'#050505');
    ctx.fillStyle=sphereGrad;
    ctx.fill();

    /* Clip interior to the circular Earth */
    ctx.clip();

    /* 3. Delicate gold graticule */
    ctx.beginPath();
    for(const line of graticule){
      if(!line.equator)strokePolyline(line.pts);
    }
    ctx.strokeStyle='rgba(191,160,102,0.11)';
    ctx.lineWidth=0.75;
    ctx.stroke();

    ctx.beginPath();
    for(const line of graticule){
      if(line.equator)strokePolyline(line.pts);
    }
    ctx.strokeStyle='rgba(191,160,102,0.22)';
    ctx.lineWidth=0.9;
    ctx.setLineDash([3,5]);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 4. Interior gold country outlines */
    ctx.beginPath();
    for(const line of borderVecs)strokePolyline(line);
    ctx.strokeStyle='rgba(191,160,102,0.34)';
    ctx.lineWidth=0.75;
    ctx.stroke();

    /* 5. Crisp gold coastline outlines across the full 360-degree Earth */
    ctx.beginPath();
    for(const ring of landVecs)strokePolyline(ring);
    ctx.strokeStyle='#bfa066';
    ctx.lineWidth=1.3;
    ctx.lineJoin='round';
    ctx.stroke();

    /* 6. CHINA highlighted with rich solid metallic gold fill */
    ctx.save();
    ctx.beginPath();
    let chinaVisible=false;
    for(const ring of chinaVecs){
      if(traceFilledRing(ring))chinaVisible=true;
    }
    if(chinaVisible){
      const goldGrad=ctx.createLinearGradient(cx-radius*0.4,cy-radius*0.4,cx+radius*0.4,cy+radius*0.4);
      goldGrad.addColorStop(0,'#f3dda4');
      goldGrad.addColorStop(0.5,'#c9a969');
      goldGrad.addColorStop(1,'#9f7f42');
      ctx.shadowColor='rgba(216,184,114,0.52)';
      ctx.shadowBlur=14;
      ctx.fillStyle=goldGrad;
      ctx.fill();
      ctx.shadowBlur=0;
      ctx.strokeStyle='#fae6b8';
      ctx.lineWidth=1.4;
      ctx.stroke();
    }
    ctx.restore();

    /* Subtle spherical inner rim vignette for 3D depth */
    const rimShade=ctx.createRadialGradient(cx,cy,radius*0.72,cx,cy,radius);
    rimShade.addColorStop(0,'rgba(0,0,0,0)');
    rimShade.addColorStop(1,'rgba(0,0,0,0.45)');
    ctx.fillStyle=rimShade;
    ctx.fillRect(cx-radius,cy-radius,radius*2,radius*2);
    ctx.restore();

    /* 8. Outer gold Earth outline rim */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx,cy,radius,0,TWO_PI);
    ctx.strokeStyle='#bfa066';
    ctx.lineWidth=1.7;
    ctx.stroke();
    ctx.restore();

    /* 9. 3D Elevated Great-Circle Tracing Arcs (can arch over the gold horizon!) */
    for(const arc of arcs){
      const focused=routeMatch(arc);
      const isIn=arc.stage==='inbound';
      const alpha=focused?(activeNode||activeStage!=='all'?0.98:0.86):0.14;
      const projPts=arc.pts.map(p=>{
        const r=projectVec(p);
        const vis=r[2]>=0||(r[0]*r[0]+r[1]*r[1]>1.0);
        return {x:cx+r[0]*radius,y:cy-r[1]*radius,z:r[2],vis};
      });

      ctx.save();
      ctx.beginPath();
      let penDown=false;
      for(let i=0;i<projPts.length;i++){
        const pt=projPts[i];
        if(pt.vis){
          if(!penDown){ctx.moveTo(pt.x,pt.y);penDown=true}
          else ctx.lineTo(pt.x,pt.y);
        }else{
          penDown=false;
        }
      }
      ctx.lineCap='round';
      if(isIn){
        ctx.strokeStyle=`rgba(232,202,138,${alpha})`;
        ctx.lineWidth=focused?2.1:1.2;
      }else{
        ctx.strokeStyle=`rgba(232,224,209,${alpha*0.78})`;
        ctx.lineWidth=focused?1.5:1;
        ctx.setLineDash([3,5]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      /* Animated glowing tracer traveling along active routes */
      if(focused&&!reducedMotion.matches){
        const speed=isIn?1:0.75;
        const t=(pulsePhase*speed+(isIn?0:0.35))%1;
        const idx=Math.floor(t*(projPts.length-1));
        const pt=projPts[idx];
        if(pt&&pt.vis){
          ctx.beginPath();
          ctx.arc(pt.x,pt.y,isIn?3.1:2.4,0,TWO_PI);
          ctx.fillStyle=isIn?'#fff0c8':'#f5efe2';
          ctx.shadowColor=isIn?'rgba(243,218,155,0.95)':'rgba(245,239,226,0.8)';
          ctx.shadowBlur=9;
          ctx.fill();
        }
      }
      ctx.restore();
    }

    /* 10. Location Nodes & Clean Labels */
    projectedNodes=[];
    for(const node of nodes){
      const p=projectVec(node.vec);
      if(p[2]<0.03)continue;
      const sx=cx+p[0]*radius;
      const sy=cy-p[1]*radius;
      const fade=Math.min(1,Math.max(0,(p[2]-0.03)/0.28));
      const matched=nodeMatch(node);
      const isSelected=activeNode===node.id||hoveredNode===node.id;
      const op=fade*(matched?1:0.28);
      projectedNodes.push({node,x:sx,y:sy,z:p[2]});

      ctx.save();
      ctx.globalAlpha=op;

      if(node.type==='hub'){
        const pulse=reducedMotion.matches?0:(Math.sin(pulsePhase*TWO_PI)*0.5+0.5);
        ctx.beginPath();
        ctx.arc(sx,sy,11+pulse*5,0,TWO_PI);
        ctx.strokeStyle='rgba(245,222,166,0.45)';
        ctx.lineWidth=1.1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx,sy,5.5,0,TWO_PI);
        ctx.fillStyle='#0a0907';
        ctx.strokeStyle='#fae6b8';
        ctx.lineWidth=1.8;
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx,sy,2.4,0,TWO_PI);
        ctx.fillStyle='#fae6b8';
        ctx.fill();
      }else if(node.type==='quarry'){
        ctx.save();
        ctx.translate(sx,sy);
        ctx.rotate(Math.PI/4);
        const s=isSelected?4.4:3.6;
        ctx.fillStyle=isSelected?'#fff0c8':'#e0be77';
        ctx.strokeStyle='#070707';
        ctx.lineWidth=1.2;
        ctx.fillRect(-s,-s,s*2,s*2);
        ctx.strokeRect(-s,-s,s*2,s*2);
        ctx.restore();
      }else{
        ctx.beginPath();
        ctx.arc(sx,sy,isSelected?4.5:3.5,0,TWO_PI);
        ctx.fillStyle=isSelected?'#f5e4be':'#090909';
        ctx.strokeStyle=isSelected?'#bfa066':'#e5ddce';
        ctx.lineWidth=1.6;
        ctx.fill();
        ctx.stroke();
      }

      /* Keep CHINA hub label only; hide all other country/region names */
      if(node.type==='hub'){
        const isMobile=width<460;
        ctx.font=`600 ${isMobile?11:12}px Montserrat,sans-serif`;
        ctx.textAlign='center';
        ctx.textBaseline='bottom';
        const labelY=sy-13;
        ctx.lineWidth=3.2;
        ctx.strokeStyle='rgba(7,7,7,0.88)';
        ctx.strokeText(node.name,sx,labelY);
        ctx.fillStyle='#fae6b8';
        ctx.fillText(node.name,sx,labelY);
      }

      ctx.restore();
    }
  }

  function tick(now){
    rafId=0;
    const aboutView=$('#about');
    const isAboutOpen=!aboutView||aboutView.classList.contains('on');
    if(!isAboutOpen||!inViewport)return;

    const dt=lastFrame?Math.min((now-lastFrame)/1000,0.05):0.016;
    lastFrame=now;

    if(!reducedMotion.matches){
      pulsePhase=(pulsePhase+dt*0.36)%1;
    }

    if(!dragging){
      if(targetLon!==null){
        rotLon+=(targetLon-rotLon)*Math.min(1,dt*6.5);
        rotLat+=(targetLat-rotLat)*Math.min(1,dt*6.5);
        if(Math.abs(targetLon-rotLon)<0.002&&Math.abs(targetLat-rotLat)<0.002){
          rotLon=targetLon;
          rotLat=targetLat;
          targetLon=null;
          targetLat=null;
        }
      }else if(Math.abs(velLon)>0.0001||Math.abs(velLat)>0.0001){
        rotLon+=velLon;
        rotLat=Math.max(-48*DEG,Math.min(52*DEG,rotLat+velLat));
        velLon*=0.93;
        velLat*=0.90;
      }else if(!reducedMotion.matches&&!activeNode&&!hoveredNode){
        /* Gentle continuous 360-degree Earth spin */
        rotLon+=dt*0.14;
      }
    }

    render();
    rafId=requestAnimationFrame(tick);
  }

  function startLoop(){
    if(!rafId){
      lastFrame=0;
      rafId=requestAnimationFrame(tick);
    }
  }

  function hitNode(clientX,clientY){
    const rect=canvas.getBoundingClientRect();
    const x=clientX-rect.left;
    const y=clientY-rect.top;
    let best=null,bestDist=24;
    for(const item of projectedNodes){
      const d=Math.hypot(item.x-x,item.y-y);
      if(d<bestDist){best=item.node;bestDist=d}
    }
    return best;
  }

  /* Pointer drag for smooth 360-degree spin on mouse & touch */
  canvas.addEventListener('pointerdown',e=>{
    dragging=true;
    targetLon=null;
    targetLat=null;
    velLon=0;
    velLat=0;
    downX=lastX=e.clientX;
    downY=lastY=e.clientY;
    movedDist=0;
    canvas.classList.add('is-dragging');
    try{canvas.setPointerCapture(e.pointerId)}catch{}
    startLoop();
  });

  canvas.addEventListener('pointermove',e=>{
    if(dragging){
      const dx=e.clientX-lastX;
      const dy=e.clientY-lastY;
      movedDist+=Math.hypot(dx,dy);
      lastX=e.clientX;
      lastY=e.clientY;
      const sens=0.0068*(width<460?1.25:1);
      rotLon-=dx*sens;
      rotLat=Math.max(-48*DEG,Math.min(52*DEG,rotLat+dy*sens*0.75));
      velLon=-dx*sens*0.65;
      velLat=dy*sens*0.45;
      if(movedDist>14&&elCue)elCue.classList.add('is-hidden');
      render();
      return;
    }
    if(e.pointerType==='mouse'){
      const hit=hitNode(e.clientX,e.clientY);
      const next=hit?hit.id:null;
      if(next!==hoveredNode){
        hoveredNode=next;
        canvas.style.cursor=next?'pointer':'grab';
        updateUI();
        render();
      }
    }
  });

  function endDrag(e){
    if(!dragging)return;
    dragging=false;
    canvas.classList.remove('is-dragging');
    try{canvas.releasePointerCapture(e.pointerId)}catch{}
    if(movedDist<8){
      const hit=hitNode(e.clientX,e.clientY);
      if(hit){
        activeNode=activeNode===hit.id?null:hit.id;
        if(activeNode)focusAngles(hit.lon,Math.max(-28,Math.min(34,hit.lat)));
        updateUI();
        render();
      }
    }
  }
  canvas.addEventListener('pointerup',endDrag);
  canvas.addEventListener('pointercancel',endDrag);
  canvas.addEventListener('pointerleave',()=>{
    if(!dragging&&hoveredNode){
      hoveredNode=null;
      canvas.style.cursor='grab';
      updateUI();
      render();
    }
  });

  /* Stage filter buttons smoothly rotate globe to best framing */
  stageBtns.forEach(btn=>{
    btn.addEventListener('click',()=>{
      activeNode=null;
      activeStage=btn.dataset.mapStage;
      if(activeStage==='inbound')focusAngles(62,32);
      else if(activeStage==='outbound')focusAngles(116,14);
      else focusAngles(76,24);
      updateUI();
      startLoop();
    });
  });

  elReset?.addEventListener('click',()=>{
    activeNode=null;
    activeStage='all';
    focusAngles(76,24);
    updateUI();
    startLoop();
  });

  /* Observe visibility & route switches so canvas always sizes cleanly when opening #about */
  if('ResizeObserver' in window){
    new ResizeObserver(()=>resize()).observe(canvas);
  }else{
    window.addEventListener('resize',resize);
  }
  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{
      inViewport=entries.some(en=>en.isIntersecting);
      if(inViewport){resize();startLoop()}
    },{threshold:0.05}).observe(root);
  }
  window.addEventListener('sm:route',()=>{
    setTimeout(()=>{resize();startLoop()},40);
  });

  updateUI();
  resize();
  startLoop();
}
(()=>{
  const globeRoot=$('#aboutTraceSection');
  if(!globeRoot)return;
  if(window.SM_GLOBE_DATA){initAboutGlobe();return;}
  if('IntersectionObserver' in window){
    const io=new IntersectionObserver(entries=>{
      if(entries.some(en=>en.isIntersecting)){
        io.disconnect();
        ensureGlobeData();
      }
    },{rootMargin:'280px 0px'});
    io.observe(globeRoot);
  }
})();

/* Why China finishing infographic: scroll-triggered reveal, 10,000+ counter, and ambient craft spotlight */
(()=>{
  const root=document.getElementById('aboutWhyInfographic');
  if(!root)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const counterEl=root.querySelector('[data-count-to]');
  const craftGrid=root.querySelector('[data-craft-grid]');
  const craftItems=craftGrid?[...craftGrid.querySelectorAll('[data-craft-item]')]:[];
  let countRaf=0;
  let craftTimer=0;
  let craftIdx=0;
  let craftHovering=false;
  let active=false;

  const craftImg=root.querySelector('#aboutCraftImg');
  const craftLabel=root.querySelector('#aboutCraftLabel');
  const craftDesc=root.querySelector('#aboutCraftDesc');
  let craftSwapTimer=0;
  let craftLocked=false;

  function setCraft(idx){
    const target=craftItems[idx];
    if(!target)return;
    craftItems.forEach((el,i)=>{
      const on=i===idx;
      el.classList.toggle('is-lit',on);
      el.setAttribute('aria-selected',String(on));
    });
    const nextSrc=target.dataset.craftImg;
    const labelText=target.textContent.trim();
    const descText=target.dataset.craftDesc||'';
    if(craftLabel)craftLabel.textContent=labelText;
    if(craftDesc)craftDesc.textContent=descText;
    if(craftImg&&nextSrc&&craftImg.getAttribute('src')!==nextSrc){
      clearTimeout(craftSwapTimer);
      craftImg.classList.add('is-swapping');
      craftSwapTimer=setTimeout(()=>{
        craftImg.setAttribute('src',nextSrc);
        craftImg.setAttribute('alt',`${labelText} stone fabrication`);
        requestAnimationFrame(()=>craftImg.classList.remove('is-swapping'));
      },120);
    }
  }
  function stopCraft(){
    clearInterval(craftTimer);
    craftTimer=0;
  }
  function startCraft(){
    stopCraft();
    if(!craftItems.length)return;
    setCraft(craftIdx);
    if(reduced.matches)return;
    craftTimer=setInterval(()=>{
      if(craftHovering||craftLocked||document.hidden)return;
      craftIdx=(craftIdx+1)%craftItems.length;
      setCraft(craftIdx);
    },3400);
  }
  if(craftGrid){
    craftItems.forEach((el,i)=>{
      el.addEventListener('pointerenter',()=>{craftHovering=true;craftIdx=i;setCraft(i)});
      el.addEventListener('click',()=>{craftLocked=true;craftIdx=i;setCraft(i)});
    });
    craftGrid.addEventListener('pointerleave',()=>{craftHovering=false});
  }

  function animateCounter(){
    if(!counterEl)return;
    const target=Number(counterEl.dataset.countTo)||10000;
    const suffix=counterEl.dataset.countSuffix||'';
    cancelAnimationFrame(countRaf);
    if(reduced.matches){
      counterEl.textContent=target.toLocaleString('en-US')+suffix;
      return;
    }
    const startVal=Math.round(target*0.18);
    const duration=2400;
    const startTs=performance.now();
    function tick(now){
      const t=Math.min(1,(now-startTs)/duration);
      const eased=1-Math.pow(1-t,3);
      const val=Math.round(startVal+(target-startVal)*eased);
      counterEl.textContent=val.toLocaleString('en-US')+suffix;
      if(t<1){
        countRaf=requestAnimationFrame(tick);
      }else{
        counterEl.textContent=target.toLocaleString('en-US')+suffix;
      }
    }
    countRaf=requestAnimationFrame(tick);
  }

  function enter(){
    if(active)return;
    active=true;
    root.classList.add('is-in');
    animateCounter();
    startCraft();
  }
  function reset(){
    active=false;
    root.classList.remove('is-in');
    cancelAnimationFrame(countRaf);
    stopCraft();
  }

  if(!reduced.matches)root.classList.add('is-anim-ready');
  else{
    root.classList.add('is-in');
    setCraft(0);
  }

  if('IntersectionObserver' in window){
    new IntersectionObserver(entries=>{
      const visible=entries.some(e=>e.isIntersecting);
      if(visible){
        enter();
      }else{
        const aboutView=document.getElementById('about');
        if(!aboutView||!aboutView.classList.contains('on'))reset();
      }
    },{threshold:0.15}).observe(root);
  }else{
    enter();
  }

  window.addEventListener('sm:route',()=>{
    const aboutView=document.getElementById('about');
    if(!aboutView||!aboutView.classList.contains('on')){
      reset();
    }else{
      requestAnimationFrame(()=>{
        const r=root.getBoundingClientRect();
        if(r.height>0&&r.top<window.innerHeight&&r.bottom>0)enter();
      });
    }
  });
})();

/* Unified slow-luxury architectural animation controller for every page */
(()=>{
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  if(reduced.matches||!('IntersectionObserver' in window))return;
  document.body.classList.add('sm-page-anim');

  const CARD_SEL=[
    '#invGrid .cat-card',
    '#ttGrid .cat-card',
    '#offerGrid .cat-card',
    '#resGrid .cat-card',
    '#casesGrid .case-card',
    '#ttBasesGrid .tt-base-item',
    '#inqList > *',
    '#xMatch > *'
  ].join(',');

  const MEDIA_SEL=[
    '.sm-about-img',
    '.about-photo',
    '.rev-stage',
    '.about-globe-stage'
  ].join(',');

  const ITEM_SEL=[
    /* Home */
    '.sm-about-body',
    '.sm-flow-intro',
    '.sm-flow-list > li',
    '.sm-prod-head',
    '.sm-marquee-viewport',
    '.sm-aud-head',
    '.sm-aud-grid > li',
    '.sm-home-faq .sm-sec-head',
    '#homeFaqList .faq-open',
    /* Catalogue / Tabletops / Offers / Projects */
    '.cat-topbar',
    '.tt-sub-head',
    '.cases-head',
    /* Production */
    '.prod-head',
    '.prod-row',
    '.prod-foot',
    /* About (excluding #aboutWhyInfographic which has its own bespoke controller) */
    '.about-head',
    '.about-icons > li',
    '.about-trace-top',
    '.about-map-footer',
    '.about-chain > li',
    '.about-clients',
    '.about-foot',
    /* Review & Results */
    '.rev-head',
    '.rev-steps',
    '.rev-panel-bar',
    '.rev-checks > li',
    '.rev-actions',
    '.rev-note',
    '.res-ref',
    '.res-foot',
    /* Inquiry & Samples */
    '.inq-head',
    '.inq-material',
    '.inq-panel .inq-section-bar',
    '.inq-panel .inq-row',
    '.inq-panel .inq-consent',
    '.inq-panel .inq-actions',
    '.inq-panel .inq-note',
    /* Sent / My Inquiries / Detail */
    '#sent .ok > [data-view-heading]',
    '#sent .ok > .lead',
    '#sent .ok > .card',
    '#sent .ok > .cta',
    '#inquiries > .bar',
    '#inquiries > .card',
    '#inquiries > h3',
    '#inquiries > h2',
    '#inquiries .ig-st',
    '#idetail > [data-view-heading]',
    '#idetail > .lead',
    '#idetail > .split > *',
    '#idetail > .card'
  ].join(',');

  const ALL_SEL=`${CARD_SEL},${MEDIA_SEL},${ITEM_SEL}`;
  const observed=new WeakSet();

  const io=new IntersectionObserver(entries=>{
    const entering=entries.filter(e=>e.isIntersecting&&!e.target.classList.contains('sm-anim-in'));
    if(!entering.length)return;
    entering.sort((a,b)=>{
      const ra=a.boundingClientRect,rb=b.boundingClientRect;
      return Math.abs(ra.top-rb.top)>18?ra.top-rb.top:ra.left-rb.left;
    });
    entering.forEach((entry,idx)=>{
      const el=entry.target;
      const delay=Math.min(idx,4)*140;
      el.style.setProperty('--sm-d',delay+'ms');
      el.classList.add('sm-anim-in');
      io.unobserve(el);
    });
  },{threshold:0.06,rootMargin:'0px 0px -36px 0px'});

  function registerIn(view){
    if(!view)return;
    const nodes=[...view.querySelectorAll(ALL_SEL)].filter(el=>!el.closest('[hidden],.legacy-form,#aboutWhyInfographic'));
    const immediate=[];
    nodes.forEach(el=>{
      if(!el.classList.contains('sm-anim')){
        el.classList.add('sm-anim');
        if(el.matches(CARD_SEL))el.classList.add('sm-anim-card');
        else if(el.matches(MEDIA_SEL))el.classList.add('sm-anim-media');
      }
      if(!el.classList.contains('sm-anim-in')){
        const r=el.getBoundingClientRect();
        if(r.height>0&&r.top<window.innerHeight-16&&r.bottom>20){
          immediate.push(el);
        }else if(!observed.has(el)){
          observed.add(el);
          io.observe(el);
        }
      }
    });
    if(immediate.length){
      immediate.sort((a,b)=>{
        const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();
        return Math.abs(ra.top-rb.top)>18?ra.top-rb.top:ra.left-rb.left;
      });
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        immediate.forEach((el,idx)=>{
          const delay=Math.min(idx,5)*135;
          el.style.setProperty('--sm-d',delay+'ms');
          el.classList.add('sm-anim-in');
        });
      }));
    }
  }

  function resetInactiveViews(){
    $$('.view:not(.on) .sm-anim.sm-anim-in').forEach(el=>{
      el.classList.remove('sm-anim-in');
      el.style.removeProperty('--sm-d');
      observed.delete(el);
    });
  }

  let scanQueued=false;
  function queueScan(){
    if(scanQueued)return;
    scanQueued=true;
    requestAnimationFrame(()=>{
      scanQueued=false;
      const activeView=document.querySelector('.view.on');
      if(activeView)registerIn(activeView);
    });
  }

  new MutationObserver(queueScan).observe($('main'),{childList:true,subtree:true});

  window.addEventListener('sm:route',()=>{
    resetInactiveViews();
    requestAnimationFrame(()=>requestAnimationFrame(queueScan));
  });

  reduced.addEventListener('change',()=>{
    if(reduced.matches){
      document.body.classList.remove('sm-page-anim');
    }
  });

  requestAnimationFrame(queueScan);
})();