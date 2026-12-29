import {
  $,
  $$,
  SLAB_IMG_MAP,
  esc,
  safeUrl,
  slabs,
  stoneBgClass,
  stoneBgStyle,
  toast,
} from './utils.js';
import {
  S,
  allProducts,
  cloudCatalogueReady,
  ensureCatalogueData,
  ensureSlabSigs,
  getInventoryStats,
  getMatchInventory,
  getMatchLibrary,
  getSlabVariant,
  getTone,
  isSelected,
  liveCatalogueSynced,
  resolveProductByCode,
  toggleStone,
} from './state.js';
import { go } from './router.js';

const slabSigCache=new Map();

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

function pointInPoly(px,py,poly){
  if(!Array.isArray(poly)||poly.length<3)return true;
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const xi=poly[i][0],yi=poly[i][1],xj=poly[j][0],yj=poly[j][1];
    if(((yi>py)!==(yj>py))&&(px<(xj-xi)*(py-yi)/((yj-yi)||1e-9)+xi))inside=!inside;
  }
  return inside;
}

let pendingLocateJob=null;
let locateReqSeq=0;

async function aiLocateStone(img){
  if(!img||!img.naturalWidth)return null;
  const seq=++locateReqSeq;
  try{
    const previewUrl=prepareQueryDataUrl(img,null,512,0.78);
    if(!previewUrl)return null;
    const endpoints=[CLOUD_MATCH_API];
    if(location.hostname==='localhost'||location.hostname==='127.0.0.1')endpoints.push('/api/match');
    for(const ep of endpoints){
      const ctrl=typeof AbortController!=='undefined'?new AbortController():null;
      const timer=ctrl?setTimeout(()=>ctrl.abort(),9500):null;
      try{
        const resp=await fetch(ep,{
          method:'POST',
          headers:{'Content-Type':'text/plain;charset=UTF-8'},
          body:JSON.stringify({mode:'locate',imageDataUrl:previewUrl}),
          signal:ctrl?ctrl.signal:undefined
        });
        if(!resp.ok)continue;
        const data=await resp.json();
        if(seq!==locateReqSeq)return null;
        if(data&&data.ok&&Array.isArray(data.stoneBox)&&data.stoneBox.length===4){
          S.aiLocate=data;
          S.excludeBoxes=Array.isArray(data.excludeBoxes)?data.excludeBoxes:[];
          S.stonePolygon=Array.isArray(data.stonePolygon)&&data.stonePolygon.length>=3?data.stonePolygon:null;
          S.cleanStoneBox=Array.isArray(data.cleanStoneBox)&&data.cleanStoneBox.length===4?data.cleanStoneBox:data.stoneBox;
          if(!S.userCropped&&data.hasStone!==false){
            S.crop={x0:data.stoneBox[0],y0:data.stoneBox[1],x1:data.stoneBox[2],y1:data.stoneBox[3]};
            applyLensBox();
            const exNote=S.excludeBoxes.length?` · ${S.excludeBoxes.length} non-stone object${S.excludeBoxes.length>1?'s':''} excluded`:'';
            updateCropHint(`Auto-isolated: ${data.surfaceLabel||'Natural stone'}${exNote}`);
          }
          return data;
        }
      }catch{}
      finally{if(timer)clearTimeout(timer);}
    }
  }catch{}
  return null;
}

function autoFrameStone(img){
  S.aiLocate=null;
  S.excludeBoxes=[];
  S.stonePolygon=null;
  S.cleanStoneBox=null;
  try{
    if(img&&img.naturalWidth){
      const best=detectStoneCandidates(img)[0];
      if(best&&best.box){
        S.crop={x0:best.box[0],y0:best.box[1],x1:best.box[2],y1:best.box[3]};
        S.userCropped=false;
        applyLensBox();
        updateCropHint('AI isolating stone slab & excluding non-stone objects…');
        pendingLocateJob=aiLocateStone(img);
        return;
      }
    }
  }catch{}
  S.crop={x0:0.14,y0:0.16,x1:0.86,y1:0.84};
  S.userCropped=false;
  applyLensBox();
  updateCropHint('AI isolating stone slab & excluding non-stone objects…');
  if(img&&img.naturalWidth)pendingLocateJob=aiLocateStone(img);
}

export function setPhoto(url,name){
  S.photo=url;S.photoName=name;S.userCropped=false;S.matches=null;S.matchMeta=null;S.eyedroppedPalette=null;S.aiLocate=null;S.excludeBoxes=[];S.stonePolygon=null;S.cleanStoneBox=null;S.matchAvailOnly=false;
  ensureSlabSigs();
  ensureCatalogueData();
  $$('#resBox,#xImg').forEach(b=>{const su=url?safeUrl(url):'';b.style.background=su?`center/cover url("${su.replace(/"/g,'\\"')}")`:'';b.classList.toggle('kit',!url)});
  const revImg=$('#revImg');
  if(revImg){
    revImg.onload=()=>autoFrameStone(revImg);
    revImg.src=url||'/kitchen.jpg';
    if(revImg.complete&&revImg.naturalWidth)autoFrameStone(revImg);
  }
  if($('#revName'))$('#revName').textContent=name;go('review');
}

function pick(f){
  if(!f)return;
  if(!/^image\/(jpeg|png|webp)$/.test(f.type))return toast('Use a JPG, PNG or WEBP file');
  if(f.size>20*1048576)return toast('File is over 20 MB');
  const r=new FileReader();r.onload=()=>setPhoto(r.result,f.name);r.readAsDataURL(f);
}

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

function computeSobelStats(gray,N){
  let edgeSum=0,strongEdges=0,gxSum=0,gySum=0,eCount=0;
  const ori=[0,0,0,0],quadEdge=[0,0,0,0],quadCnt=[0,0,0,0];
  const half=N>>1,pi4=Math.PI/4;
  for(let y=1;y<N-1;y++){
    for(let x=1;x<N-1;x++){
      const idx=y*N+x;
      const gx=-gray[idx-N-1]-2*gray[idx-1]-gray[idx+N-1]+gray[idx-N+1]+2*gray[idx+1]+gray[idx+N+1];
      const gy=-gray[idx-N-1]-2*gray[idx-N]-gray[idx-N+1]+gray[idx+N-1]+2*gray[idx+N]+gray[idx+N+1];
      const mag=Math.hypot(gx,gy)/1020;
      edgeSum+=mag;
      if(mag>0.10){
        strongEdges++;
        let ang=Math.atan2(gy,gx);
        if(ang<0)ang+=Math.PI;
        ori[Math.floor((ang+pi4/2)/pi4)%4]+=mag;
      }
      gxSum+=Math.abs(gx);
      gySum+=Math.abs(gy);
      const q=(y<half?0:2)+(x<half?0:1);
      quadEdge[q]+=mag;
      quadCnt[q]++;
      eCount++;
    }
  }
  const edgeMean=edgeSum/Math.max(1,eCount);
  const strongRatio=strongEdges/Math.max(1,eCount);
  const horizRatio=gySum/(gxSum+gySum+1e-5);
  const oriTot=ori[0]+ori[1]+ori[2]+ori[3]+1e-6;
  const ori4=ori.map(v=>Number((v/oriTot).toFixed(3)));
  const maxO=Math.max(...ori4),minO=Math.min(...ori4);
  const aniso=oriTot>0.05?Number(((maxO-minO)/(maxO+1e-5)).toFixed(3)):0;
  const qMeans=quadEdge.map((v,i)=>v/Math.max(1,quadCnt[i]));
  const edgeUniformity=Math.min(...qMeans)/(Math.max(...qMeans)+1e-5);
  return{edgeMean,strongRatio,horizRatio,ori4,aniso,edgeUniformity};
}

function estimateGentleWbGains(data){
  const samples=[];
  for(let i=0;i<data.length;i+=16){
    const r=data[i],g=data[i+1],b=data[i+2];
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b);
    const lum=0.299*r+0.587*g+0.114*b;
    if(lum>45&&mx<252)samples.push([lum,r,g,b,(mx-mn)/Math.max(1,mx)]);
  }
  if(samples.length<32)return null;
  samples.sort((a,b)=>b[0]-a[0]);
  const topN=Math.max(12,Math.floor(samples.length*0.12));
  let sr=0,sg=0,sb=0,satSum=0;
  for(let i=0;i<topN;i++){sr+=samples[i][1];sg+=samples[i][2];sb+=samples[i][3];satSum+=samples[i][4];}
  const r95=sr/topN,g95=sg/topN,b95=sb/topN,hiSat=satSum/topN;
  // Never wash out genuinely saturated stones (green jadeite, blue marble, rose/amber stones)
  if(hiSat>0.24)return null;
  if(g95>r95*1.07&&g95>b95*1.05)return null;
  const avg=(r95+g95+b95)/3;
  const drift=Math.max(Math.abs(r95-avg),Math.abs(g95-avg),Math.abs(b95-avg))/Math.max(1,avg);
  if(drift<0.035)return null;
  const blend=0.65;
  const cl=(v)=>Math.max(0.84,Math.min(1.18,v));
  return[
    cl(1+((avg/Math.max(1,r95))-1)*blend),
    cl(1+((avg/Math.max(1,g95))-1)*blend),
    cl(1+((avg/Math.max(1,b95))-1)*blend)
  ];
}

function extractRegionSig(img,rx0,ry0,rx1,ry1,maskDarkRack,excludeBoxes){
  const N=128;
  const cv=document.createElement('canvas');
  cv.width=N;cv.height=N;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const W=img.naturalWidth||img.width||N;
  const H=img.naturalHeight||img.height||N;
  const sx=Math.floor(W*rx0),sy=Math.floor(H*ry0);
  const sw=Math.max(1,Math.floor(W*(rx1-rx0))),sh=Math.max(1,Math.floor(H*(ry1-ry0)));
  ctx.drawImage(img,sx,sy,sw,sh,0,0,N,N);
  const data=ctx.getImageData(0,0,N,N).data;
  const wb=estimateGentleWbGains(data);

  // Convert full-image exclusion boxes (e.g. wall-mounted TV, furniture) into crop-local [0..1] boxes
  const localEx=[];
  const cwSpan=Math.max(1e-4,rx1-rx0),chSpan=Math.max(1e-4,ry1-ry0);
  if(Array.isArray(excludeBoxes)){
    for(const eb of excludeBoxes){
      if(!Array.isArray(eb)||eb.length!==4)continue;
      const ex0=(eb[0]-rx0)/cwSpan-0.02,ey0=(eb[1]-ry0)/chSpan-0.02;
      const ex1=(eb[2]-rx0)/cwSpan+0.02,ey1=(eb[3]-ry0)/chSpan+0.02;
      if(ex1>0&&ey1>0&&ex0<1&&ey0<1)localEx.push([ex0,ey0,ex1,ey1]);
    }
  }
  const inLocalEx=(nx,ny)=>{
    for(let k=0;k<localEx.length;k++){
      const b=localEx[k];
      if(nx>=b[0]&&nx<=b[2]&&ny>=b[1]&&ny<=b[3])return true;
    }
    return false;
  };

  const gray128=new Float32Array(N*N);
  for(let i=0;i<N*N;i++)gray128[i]=0.299*data[i*4]+0.587*data[i*4+1]+0.114*data[i*4+2];
  const s128=computeSobelStats(gray128,N);

  const cv32=document.createElement('canvas');
  cv32.width=32;cv32.height=32;
  const ctx32=cv32.getContext('2d',{willReadFrequently:true});
  ctx32.drawImage(cv,0,0,32,32);
  const d32=ctx32.getImageData(0,0,32,32).data;
  const gray32=new Float32Array(1024);
  for(let i=0;i<1024;i++)gray32[i]=0.299*d32[i*4]+0.587*d32[i*4+1]+0.114*d32[i*4+2];
  const s32=computeSobelStats(gray32,32);
  const fineRatio=Number((s128.edgeMean/(s32.edgeMean+0.008)).toFixed(3));

  const labs=[];
  let brightCount=0;
  for(let y=0;y<N;y+=2){
    const row=y*N;
    const ny=y/N;
    for(let x=0;x<N;x+=2){
      if(localEx.length&&inLocalEx(x/N,ny))continue;
      const p=(row+x)*4;
      const r=wb?Math.min(255,data[p]*wb[0]):data[p];
      const g=wb?Math.min(255,data[p+1]*wb[1]):data[p+1];
      const b=wb?Math.min(255,data[p+2]*wb[2]):data[p+2];
      const [L,a,bb]=rgbToLab(r,g,b);
      labs.push([L,a,bb]);
      if(L>55)brightCount++;
    }
  }
  const total=labs.length;
  const doMask=Boolean(maskDarkRack&&(brightCount/total>0.35));
  const valid=doMask?labs.filter(t=>t[0]>=20):labs;
  const useList=valid.length?valid:labs;
  const used=useList.length;

  const hist=new Float32Array(125);
  const toneCounts=new Map();
  let sumL=0,sumA=0,sumB=0,sumC=0;
  let neutralCnt=0,pinkCnt=0,warmCnt=0,greenCnt=0,darkCnt=0,brightWhiteCnt=0,highChromaCnt=0,skinCnt=0;

  for(let i=0;i<used;i++){
    const [L,a,bb]=useList[i];
    const C=Math.hypot(a,bb);
    sumL+=L;sumA+=a;sumB+=bb;sumC+=C;
    const lb=Math.min(4,Math.max(0,Math.floor(L/20)));
    hist[lb*25+binAB(a)*5+binAB(bb)]+=1;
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
  for(let k=0;k<hist.length;k++)hist[k]/=used;

  const sorted=useList.slice().sort((x,y)=>x[0]-y[0]);
  const medL=sorted[used>>1][0];
  const baseSlice=medL>=48?sorted.slice(Math.floor(used*0.35)):sorted.slice(0,Math.max(1,Math.floor(used*0.65)));
  const veinSlice=medL>=48?sorted.slice(0,Math.max(1,Math.floor(used*0.20))):sorted.slice(Math.floor(used*0.80));
  const avg3=sl=>{
    let sL=0,sA=0,sB=0;
    for(let i=0;i<sl.length;i++){sL+=sl[i][0];sA+=sl[i][1];sB+=sl[i][2];}
    const n=Math.max(1,sl.length);
    return[sL/n,sA/n,sB/n];
  };
  const [baseL,baseA,baseB]=avg3(baseSlice);
  const [veinL,veinA,veinB]=avg3(veinSlice);
  const extractLabPalette=(sl,minDeltaE)=>{
    if(!sl||!sl.length)return[];
    const bins=new Map();
    for(let i=0;i<sl.length;i++){
      const [L,a,bb]=sl[i];
      const key=`${Math.round(L/9)}_${Math.round(a/9)}_${Math.round(bb/9)}`;
      let b=bins.get(key);
      if(!b){b={n:0,L:0,a:0,b:0};bins.set(key,b);}
      b.n++;b.L+=L;b.a+=a;b.b+=bb;
    }
    const ranked=[...bins.values()]
      .filter(b=>b.n>=Math.max(4,sl.length*0.018))
      .sort((x,y)=>y.n-x.n)
      .map(b=>[b.L/b.n,b.a/b.n,b.b/b.n]);
    const picked=[];
    for(const c of ranked){
      if(picked.every(p=>Math.hypot(c[0]-p[0],c[1]-p[1],c[2]-p[2])>=minDeltaE)){
        picked.push(c);
      }
    }
    if(picked.length<2&&ranked.length>=2){
      for(const c of ranked){
        if(picked.every(p=>Math.hypot(c[0]-p[0],c[1]-p[1],c[2]-p[2])>=Math.max(5.5,minDeltaE*0.55))){
          picked.push(c);
          if(picked.length>=2)break;
        }
      }
    }
    if(!picked.length)picked.push(avg3(sl));
    return picked.map(([L,a,bb])=>labToHex(L,a,bb));
  };
  const basePalette=extractLabPalette(baseSlice,11);
  const veinPalette=extractLabPalette(veinSlice,11);
  const meanL=sumL/used,meanA=sumA/used,meanB=sumB/used,meanC=sumC/used;
  const p12=sorted[Math.floor(used*0.12)][0]||0;
  const p88=sorted[Math.floor(used*0.88)][0]||0;
  const lSpread=p88-p12;
  const tones=[...toneCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([t])=>t);

  return{
    hist,
    meanL,meanA,meanB,meanC,
    baseL,baseA,baseB,
    veinL,veinA,veinB,
    basePalette,veinPalette,
    lSpread,
    neutralRatio:neutralCnt/used,
    pinkRatio:pinkCnt/used,
    warmRatio:warmCnt/used,
    greenRatio:greenCnt/used,
    darkRatio:darkCnt/used,
    brightWhiteRatio:brightWhiteCnt/used,
    highChromaRatio:highChromaCnt/used,
    skinRatio:skinCnt/used,
    edgeMean:s128.edgeMean,
    edgeCoarse:s32.edgeMean,
    fineRatio,
    strongRatio:s128.strongRatio,
    horizRatio:s128.horizRatio,
    ori4:s128.ori4,
    aniso:s128.aniso,
    edgeUniformity:s128.edgeUniformity,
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
    baseL:Number((sig.baseL??sig.meanL).toFixed(1)),
    baseA:Number((sig.baseA??sig.meanA).toFixed(1)),
    baseB:Number((sig.baseB??sig.meanB).toFixed(1)),
    veinL:Number((sig.veinL??sig.meanL).toFixed(1)),
    veinA:Number((sig.veinA??sig.meanA).toFixed(1)),
    veinB:Number((sig.veinB??sig.meanB).toFixed(1)),
    neutralRatio:Number(sig.neutralRatio.toFixed(3)),
    warmRatio:Number(sig.warmRatio.toFixed(3)),
    greenRatio:Number(sig.greenRatio.toFixed(3)),
    pinkRatio:Number(sig.pinkRatio.toFixed(3)),
    darkRatio:Number(sig.darkRatio.toFixed(3)),
    brightWhiteRatio:Number(sig.brightWhiteRatio.toFixed(3)),
    edgeMean:Number(sig.edgeMean.toFixed(4)),
    edgeCoarse:Number((sig.edgeCoarse??sig.edgeMean).toFixed(4)),
    fineRatio:Number((sig.fineRatio??1).toFixed(3)),
    strongRatio:Number(sig.strongRatio.toFixed(3)),
    horizRatio:Number(sig.horizRatio.toFixed(3)),
    ori4:sig.ori4||null,
    aniso:Number((sig.aniso??0).toFixed(3)),
    edgeUniformity:Number((sig.edgeUniformity??0.7).toFixed(3)),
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
    stoneType='Natural Jadeite';
    stoneSubType='jadeite-emerald';
    recognizedVariety='Natural Jadeite';
  }else if(toneFamily==='Dark'){
    if(sig.lSpread>42&&sig.strongRatio>0.14){
      stoneType='Natural Quartzite';
      stoneSubType='pandora-crystalline';
      recognizedVariety='Natural Quartzite';
    }else{
      stoneType='Natural Marble';
      stoneSubType='dark-marble';
      recognizedVariety='Natural Marble';
    }
  }else if(toneFamily==='White'){
    stoneType='Natural Marble';
    stoneSubType='white-marble';
    recognizedVariety='Natural Marble';
  }else{
    if(sig.horizRatio>0.58&&sig.strongRatio<0.14&&sig.meanC<18){
      stoneType='Natural Travertine';
      stoneSubType='travertine';
      recognizedVariety='Natural Travertine';
    }else if(sig.lSpread>36&&sig.strongRatio>0.12){
      stoneType='Natural Quartzite';
      stoneSubType='pandora-crystalline';
      recognizedVariety='Natural Quartzite';
    }else{
      stoneType='Natural Marble';
      stoneSubType='accent-marble';
      recognizedVariety='Natural Marble';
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
const CLOUD_NOTIFY_API='https://api.slabmatch.online/api/notify-sourcing';
const notifiedPhotoCache=new Map();
let pendingPhotoUpload=null;
let lastRefDataUrl='';

function buildSourcingWaUrl(stoneTitle,stoneType,details,invStatus,refPhotoUrl,custName,custPhone){
  const statusTag=invStatus==='out_of_stock'?'Out of Stock':'Not in Inventory';
  const lines=[
    `Hello SlabMatch, I searched for a stone on SlabMatch (${statusTag}) and would like help sourcing it.`
  ];
  if(custName)lines.push(`Name: ${custName}`);
  if(custPhone)lines.push(`WhatsApp / Phone: ${custPhone}`);
  lines.push(`Stone: ${stoneTitle}${stoneType&&stoneType.toLowerCase()!==stoneTitle.toLowerCase()?` (${stoneType})`:''}`);
  if(details)lines.push(`Details: ${details}`);
  if(refPhotoUrl)lines.push(`Searched stone photo: ${refPhotoUrl}`);
  return`https://wa.me/8613660311316?text=${encodeURIComponent(lines.join('\n'))}`;
}

async function notifySourcingNoMatch(refImg,meta,matches){
  if(!S.photo||!refImg||!meta||meta.hasStone===false)return null;
  const invStatus=meta.stage4?.inventoryStatus||'not_in_inventory';
  if(invStatus==='in_stock')return null;
  const key=String(S.photo).slice(0,96)+'::'+String(S.photo).length;
  if(notifiedPhotoCache.has(key)){
    const cached=notifiedPhotoCache.get(key);
    if(typeof cached==='string'&&cached.startsWith('http')){
      if(meta.stage4)meta.stage4.refPhotoUrl=cached;
      return cached;
    }
    return pendingPhotoUpload;
  }
  const job=(async()=>{
    try{
      const imgUrl=prepareQueryDataUrl(refImg,S.userCropped?S.crop:null,800,0.82);
      if(!imgUrl)return null;
      lastRefDataUrl=imgUrl;
      const resp=await fetch(CLOUD_NOTIFY_API,{
        method:'POST',
        headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify({
          mode:'upload_only',
          imageDataUrl:imgUrl
        })
      });
      if(!resp.ok)return null;
      const data=await resp.json().catch(()=>null);
      if(data&&data.photoUrl){
        notifiedPhotoCache.set(key,data.photoUrl);
        if(S.matchMeta&&S.matchMeta.stage4){
          S.matchMeta.stage4.refPhotoUrl=data.photoUrl;
          const chatEl=$('#resSourcingChat');
          if(chatEl&&chatEl.dataset.stoneTitle){
            chatEl.href=buildSourcingWaUrl(
              chatEl.dataset.stoneTitle,
              chatEl.dataset.stoneType||'',
              chatEl.dataset.details||'',
              chatEl.dataset.invStatus||invStatus,
              data.photoUrl
            );
          }
        }
        return data.photoUrl;
      }
      return null;
    }catch{
      return null;
    }
  })();
  notifiedPhotoCache.set(key,'pending');
  pendingPhotoUpload=job;
  return job;
}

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
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,sx,sy,sw,sh,0,0,dw,dh);
    try{
      const imgData=ctx.getImageData(0,0,dw,dh);
      const wb=estimateGentleWbGains(imgData.data);
      if(wb){
        const d=imgData.data;
        const gr=wb[0],gg=wb[1],gb=wb[2];
        for(let i=0;i<d.length;i+=4){
          d[i]=Math.min(255,d[i]*gr);
          d[i+1]=Math.min(255,d[i+1]*gg);
          d[i+2]=Math.min(255,d[i+2]*gb);
        }
        ctx.putImageData(imgData,0,0);
      }
    }catch{}
    return cv.toDataURL('image/jpeg',quality);
  }catch{return null}
}

function buildApiCandidates(img,candList){
  const exBoxes=Array.isArray(S.excludeBoxes)?S.excludeBoxes:[];
  // If AI found a 100% unobstructed pure stone sub-region (e.g. marble above a wall-mounted TV) and user didn't drag away from it, send THAT pure stone crop!
  if(!S.userCropped&&Array.isArray(S.cleanStoneBox)&&S.cleanStoneBox.length===4){
    const cb={x0:S.cleanStoneBox[0],y0:S.cleanStoneBox[1],x1:S.cleanStoneBox[2],y1:S.cleanStoneBox[3]};
    const sig=extractRegionSig(img,cb.x0,cb.y0,cb.x1,cb.y1,true,exBoxes);
    const url=prepareQueryDataUrl(img,cb,480,0.84);
    if(url){
      return [{
        id:'ai-clean-stone',
        label:S.aiLocate?.surfaceLabel||'Isolated unobstructed stone',
        box:[cb.x0,cb.y0,cb.x1,cb.y1],
        imageDataUrl:url,
        textureScore:scoreStoneRegionQuality(sig,0.12),
        lab:compactLabStats(sig)
      }];
    }
  }
  if(S.userCropped&&S.crop){
    const sig=extractRegionSig(img,S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1,true,exBoxes);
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
  // Ensure spatially diverse zones (center slab, left/right waterfall panels, lower island, upper wall, full)
  const mustIds=['center-slab','left-panel','right-panel','lower-island','upper-wall','full'];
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
    const url=prepareQueryDataUrl(img,cropObj,448,0.84);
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

  const topRaw=rawRanked[0]?.raw||0;
  let inventoryStatus=apiStage4?.inventoryStatus;
  if(!inventoryStatus){
    // Client-side fallback cannot prove exact quarry match unless near-identical pixel match (>= 0.94)
    if(topRaw>=0.94&&ordered[0]?.available&&availCount>0)inventoryStatus='in_stock';
    else if(topRaw>=0.94&&ordered[0]&&!ordered[0].available)inventoryStatus='out_of_stock';
    else inventoryStatus='not_in_inventory';
  }
  const inInventory=inventoryStatus==='in_stock';
  const inventoryLabel=apiStage4?.inventoryLabel||(
    inventoryStatus==='in_stock'
      ?'Available in our inventory'
      :inventoryStatus==='out_of_stock'
        ?(availCount>0?'Currently out of stock — showing closest matching slabs in stock':'Currently out of stock — sourcing on request available')
        :(availCount>0?'Not available in our inventory — showing closest matching slabs in stock':'Not available in our inventory — sourcing on request available')
  );

  return{
    matches:ordered,
    stage4:{
      checkedLive:isLive,
      inInventory,
      inventoryStatus,
      inventoryLabel,
      totalMatched:ordered.length,
      availableCount:availCount,
      unavailableCount:unavailCount,
      summary:inventoryLabel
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
    const exBoxes=Array.isArray(S.excludeBoxes)?S.excludeBoxes:[];
    const hasAiClean=!S.userCropped&&Array.isArray(S.cleanStoneBox)&&S.cleanStoneBox.length===4;
    if(hasAiClean){
      primaryBox=S.cleanStoneBox;
      primarySig=extractRegionSig(refImg,primaryBox[0],primaryBox[1],primaryBox[2],primaryBox[3],true,exBoxes);
    }else if(S.userCropped&&S.crop){
      primaryBox=[S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1];
      primarySig=extractRegionSig(refImg,S.crop.x0,S.crop.y0,S.crop.x1,S.crop.y1,true,exBoxes);
    }else if(candList.length){
      primaryBox=candList[0].box;
      primarySig=candList[0].sig;
    }
    applyIsolatedStonePreview(refImg,primaryBox);
  }catch{}

  if(runId!==S.matchRunId)return;
  S.matchStage=2;
  renderRes();

  // Call Cloud 4-Stage AI API (Vercel sin1 -> Gemini Multimodal + Vision LLM + Live Availability)
  if(refImg&&S.photo){
    const apiCandidates=buildApiCandidates(refImg,candList);
    const hasAiClean=!S.userCropped&&Array.isArray(S.cleanStoneBox)&&S.cleanStoneBox.length===4;
    const cleanCropObj=hasAiClean?{x0:S.cleanStoneBox[0],y0:S.cleanStoneBox[1],x1:S.cleanStoneBox[2],y1:S.cleanStoneBox[3]}:(S.userCropped?S.crop:null);
    const fullQueryUrl=prepareQueryDataUrl(refImg,cleanCropObj,512,0.84);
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
        userCropped:Boolean(S.userCropped||hasAiClean),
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
            const resolvedModes={overall:finalMatches};
            if(data.matchModes&&typeof data.matchModes==='object'){
              for(const mk of ['base_color','vein_color','vein_pattern','texture']){
                const arr=Array.isArray(data.matchModes[mk])?data.matchModes[mk]:[];
                if(arr.length){
                  const mapped=arr.map(m=>({
                    code:m.code,matchedImg:m.matchedImg||null,matchedIndex:m.matchedIndex||null,
                    matchedTotal:m.matchedTotal||null,score:m.score||0,reason:m.reason||'Matching stone',apiAvailable:m.available
                  }));
                  resolvedModes[mk]=finalizeStage4Availability(mapped,data.stage4,liveChecked).matches;
                }
              }
            }
            if(finalMatches.length){
              const s2=data.stage2||classifyStoneFromSig(primarySig||{tones:['natural','stone'],meanL:65,meanA:0,meanB:4,meanC:5,lSpread:25,neutralRatio:0.5,warmRatio:0.2,greenRatio:0,pinkRatio:0,darkRatio:0.1,brightWhiteRatio:0.2,strongRatio:0.08,horizRatio:0.5});
              if(!s2.tags&&primarySig)s2.tags=inferClientTagsFromSig(primarySig,s2);
              const topM=finalMatches[0];
              S.matches=finalMatches;
              S.matchMode='overall';
              S.matchModes=resolvedModes;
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
                swatches:(S.eyedroppedPalette&&(S.eyedroppedPalette.baseColors?.length||S.eyedroppedPalette.veinColors?.length))
                  ?{
                    baseColors:S.eyedroppedPalette.baseColors.slice(),
                    veinColors:S.eyedroppedPalette.veinColors.slice()
                  }
                  :(primarySig?{
                    baseColors:(Array.isArray(primarySig.basePalette)&&primarySig.basePalette.length)?primarySig.basePalette:[labToHex(primarySig.baseL??primarySig.meanL,primarySig.baseA??primarySig.meanA,primarySig.baseB??primarySig.meanB)],
                    veinColors:(Array.isArray(primarySig.veinPalette)&&primarySig.veinPalette.length)?primarySig.veinPalette:[labToHex(primarySig.veinL??primarySig.meanL,primarySig.veinA??primarySig.meanA,primarySig.veinB??primarySig.meanB)]
                  }:null),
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
              notifySourcingNoMatch(refImg,S.matchMeta,finalMatches);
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
    stage2.tags=inferClientTagsFromSig(qSig,stage2);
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
      swatches:(S.eyedroppedPalette&&(S.eyedroppedPalette.baseColors?.length||S.eyedroppedPalette.veinColors?.length))
        ?{
          baseColors:S.eyedroppedPalette.baseColors.slice(),
          veinColors:S.eyedroppedPalette.veinColors.slice()
        }
        :(qSig?{
          baseColors:(Array.isArray(qSig.basePalette)&&qSig.basePalette.length)?qSig.basePalette:[labToHex(qSig.baseL??qSig.meanL,qSig.baseA??qSig.meanA,qSig.baseB??qSig.meanB)],
          veinColors:(Array.isArray(qSig.veinPalette)&&qSig.veinPalette.length)?qSig.veinPalette:[labToHex(qSig.veinL??qSig.meanL,qSig.veinA??qSig.meanA,qSig.veinB??qSig.meanB)]
        }:null),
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
  notifySourcingNoMatch(refImg,S.matchMeta,S.matches);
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
    el.hidden=false;
    el.classList.add('is-loading');
    el.innerHTML=steps.map((st,i)=>{
      const idx=i+1;
      const cls=idx<activeStage?'is-done':(idx===activeStage?'is-active':'');
      return`<div class="res-pipe-step ${cls}"><div class="res-pipe-head"><span class="res-pipe-num">${esc(st.n)}</span><b>${esc(st.k)}</b></div><p class="res-pipe-main">${esc(st.v)}</p></div>`;
    }).join('');
    return;
  }
  el.classList.remove('is-loading');
  el.hidden=true;
  el.innerHTML='';
}

const TAG_LABELS={
  pure_white:'Pure White',warm_white_cream:'Warm White / Cream',light_grey:'Light Grey',
  charcoal_black:'Charcoal Black',beige_sand:'Beige / Sand',emerald_green:'Emerald Green',
  jade_aqua:'Jade / Aqua',blue_grey:'Blue Grey',rose_pink:'Rose Pink',
  violet_purple:'Violet / Purple',brown_bronze:'Brown / Bronze',
  none:'Minimal / None',black_charcoal:'Black / Charcoal',cool_grey:'Cool Grey',
  gold_amber:'Gold & Amber',brown_rust:'Brown / Rust',white:'White',
  green_jade:'Green / Jade',violet_burgundy:'Violet / Burgundy',pink_rose:'Pink / Rose',
  multi_color:'Multi-Tone',
  linear_veined:'Linear Veined',webbed_net:'Webbed Net',brecciated_chunky:'Brecciated Crystal',
  cloudy_watercolor:'Cloudy / Watercolor',banded_layered:'Banded / Layered',speckled_granular:'Speckled Granular',
  minimal:'Minimal',moderate:'Moderate',heavy_dramatic:'Heavy Dramatic',
  diagonal:'Diagonal',horizontal:'Horizontal',vertical:'Vertical',
  flowing_organic:'Flowing Organic',chaotic_random:'Organic / Random',
  uniform_base:'Uniform Base',soft_gradient:'Soft Gradient',
  zoned_patches:'Zoned Color Patches',high_contrast_islands:'High-Contrast Islands',
  opaque:'Opaque',semi_translucent_quartz:'Semi-Translucent Quartz',translucent_backlit:'Translucent Backlit',
  low_subtle:'Subtle Contrast',medium:'Medium Contrast',high_bold:'Bold Contrast'
};
function fmtTag(v){return TAG_LABELS[v]||(v?String(v).replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase()):'');}

function labToHex(L,a,b){
  const fy=(L+16)/116,fx=a/500+fy,fz=fy-b/200;
  const inv=(t)=>t>0.20689655?t*t*t:(t-16/116)/7.787;
  const x=0.95047*inv(fx),y=inv(fy),z=1.08883*inv(fz);
  const toS=(v)=>v<=0.0031308?12.92*v:1.055*Math.pow(Math.max(0,v),1/2.4)-0.055;
  const r=Math.round(Math.max(0,Math.min(1,toS(3.2406*x-1.5372*y-0.4986*z)))*255);
  const g=Math.round(Math.max(0,Math.min(1,toS(-0.9689*x+1.8758*y+0.0415*z)))*255);
  const bl=Math.round(Math.max(0,Math.min(1,toS(0.0557*x-0.2040*y+1.0570*z)))*255);
  return '#'+[r,g,bl].map(c=>c.toString(16).padStart(2,'0')).join('');
}

function startVeinLaserScan(img,crop,canvas,excludeBoxes,stonePolygon){
  if(!img||!canvas)return ()=>{};
  const W=img.naturalWidth||img.width||300;
  const H=img.naturalHeight||img.height||300;
  const cx0=crop?.x0??0.14,cy0=crop?.y0??0.16,cx1=crop?.x1??0.86,cy1=crop?.y1??0.84;
  const sx=Math.max(0,Math.floor(W*cx0));
  const sy=Math.max(0,Math.floor(H*cy0));
  const sw=Math.max(1,Math.floor(W*(cx1-cx0)));
  const sh=Math.max(1,Math.floor(H*(cy1-cy0)));

  // High-DPI display canvas for razor-sharp eyedropper reticles & HEX tags
  const cssW=Math.max(220,Math.round(canvas.clientWidth||320));
  const cssH=Math.max(140,Math.round(canvas.clientHeight||Math.round(cssW*(sh/Math.max(1,sw)))));
  const dpr=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(cssW*dpr);
  canvas.height=Math.round(cssH*dpr);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return ()=>{};

  // Sample framed stone pixels at fast analysis resolution & trace real vein edges via Sobel
  const aw=220,ah=Math.max(110,Math.min(220,Math.round(aw*(sh/Math.max(1,sw)))));
  const tmp=document.createElement('canvas');
  tmp.width=aw;tmp.height=ah;
  const tctx=tmp.getContext('2d',{willReadFrequently:true});
  tctx.drawImage(img,sx,sy,sw,sh,0,0,aw,ah);
  const src=tctx.getImageData(0,0,aw,ah).data;
  const gray=new Float32Array(aw*ah);
  for(let i=0;i<aw*ah;i++)gray[i]=0.299*src[i*4]+0.587*src[i*4+1]+0.114*src[i*4+2];

  // Map full-image AI excludeBoxes & perspective stonePolygon into crop-local normalized [0..1] coords
  const localEx=[];
  const cropW=Math.max(1e-4,cx1-cx0),cropH=Math.max(1e-4,cy1-cy0);
  if(Array.isArray(excludeBoxes)){
    for(const eb of excludeBoxes){
      if(!Array.isArray(eb)||eb.length!==4)continue;
      const ex0=Math.max(0,(eb[0]-cx0)/cropW-0.015);
      const ey0=Math.max(0,(eb[1]-cy0)/cropH-0.015);
      const ex1=Math.min(1,(eb[2]-cx0)/cropW+0.015);
      const ey1=Math.min(1,(eb[3]-cy0)/cropH+0.015);
      if(ex1-ex0>0.02&&ey1-ey0>0.02)localEx.push([ex0,ey0,ex1,ey1]);
    }
  }
  const localPoly=(Array.isArray(stonePolygon)&&stonePolygon.length>=3)
    ?stonePolygon.map(([px,py])=>[(px-cx0)/cropW,(py-cy0)/cropH])
    :null;

  // Compute Sobel edge magnitudes
  const mags=new Float32Array(aw*ah);
  let maxMag=1;
  for(let y=1;y<ah-1;y++){
    for(let x=1;x<aw-1;x++){
      const idx=y*aw+x;
      const gx=-gray[idx-aw-1]-2*gray[idx-1]-gray[idx+aw-1]+gray[idx-aw+1]+2*gray[idx+1]+gray[idx+aw+1];
      const gy=-gray[idx-aw-1]-2*gray[idx-aw]-gray[idx-aw+1]+gray[idx+aw-1]+2*gray[idx+aw]+gray[idx+aw+1];
      const m=Math.hypot(gx,gy);
      mags[idx]=m;
      if(m>maxMag)maxMag=m;
    }
  }

  // Fallback local flat-black screen detector (e.g. TV / monitor inside a light/grey stone wall if AI locate missed it)
  if(!localEx.length){
    let brightPx=0,flatDarkPx=0;
    let minDX=aw,minDY=ah,maxDX=0,maxDY=0;
    for(let y=2;y<ah-2;y++){
      for(let x=2;x<aw-2;x++){
        const idx=y*aw+x;
        const gVal=gray[idx];
        if(gVal>75)brightPx++;
        else if(gVal<30&&mags[idx]<26){
          flatDarkPx++;
          if(x<minDX)minDX=x;if(x>maxDX)maxDX=x;
          if(y<minDY)minDY=y;if(y>maxDY)maxDY=y;
        }
      }
    }
    const totalPx=aw*ah;
    const darkFrac=flatDarkPx/totalPx,brightFrac=brightPx/totalPx;
    if(brightFrac>0.38&&darkFrac>0.04&&darkFrac<0.45&&maxDX>minDX&&maxDY>minDY){
      const boxArea=((maxDX-minDX)*(maxDY-minDY))/totalPx;
      // Contiguous rectangular screen fills > 50% of its bounding box
      if(boxArea>0.04&&boxArea<0.55&&(darkFrac/boxArea)>0.48){
        localEx.push([
          Math.max(0,minDX/aw-0.02),
          Math.max(0,minDY/ah-0.02),
          Math.min(1,maxDX/aw+0.02),
          Math.min(1,maxDY/ah+0.02)
        ]);
      }
    }
  }

  const isExcludedNorm=(nx,ny,pad=0)=>{
    if(localPoly&&!pointInPoly(nx,ny,localPoly))return true;
    for(let k=0;k<localEx.length;k++){
      const b=localEx[k];
      if(nx>=b[0]-pad&&nx<=b[2]+pad&&ny>=b[1]-pad&&ny<=b[3]+pad)return true;
    }
    return false;
  };
  const hasMask=Boolean(localEx.length||localPoly);

  // Build transparent gold vein-map layer ONLY on unobstructed stone pixels (strictly skip TV/excluded objects & outside polygon!)
  const veinLayer=document.createElement('canvas');
  veinLayer.width=aw;veinLayer.height=ah;
  const vctx=veinLayer.getContext('2d');
  const vImg=vctx.createImageData(aw,ah);
  const vd=vImg.data;
  const thresh=Math.max(26,maxMag*0.14);
  for(let y=0;y<ah;y++){
    const ny=y/ah;
    for(let x=0;x<aw;x++){
      if(hasMask&&isExcludedNorm(x/aw,ny,0.008))continue;
      const i=y*aw+x;
      const m=mags[i];
      if(m>thresh){
        const strength=Math.min(1,(m-thresh)/(maxMag*0.42+1));
        const p=i*4;
        vd[p]=232;vd[p+1]=198;vd[p+2]=128;
        vd[p+3]=Math.round(60+strength*175);
      }
    }
  }
  vctx.putImageData(vImg,0,0);

  // Automatic pixel-accurate eyedropper sampling strictly on unobstructed stone pixels inside polygon
  const samplePatchRgb=(cx,cy)=>{
    let sr=0,sg=0,sb=0,cnt=0;
    for(let dy=-2;dy<=2;dy++){
      const yy=Math.max(0,Math.min(ah-1,cy+dy));
      for(let dx=-2;dx<=2;dx++){
        const xx=Math.max(0,Math.min(aw-1,cx+dx));
        if(hasMask&&isExcludedNorm(xx/aw,yy/ah,0.015))continue;
        const p=(yy*aw+xx)*4;
        sr+=src[p];sg+=src[p+1];sb+=src[p+2];cnt++;
      }
    }
    if(!cnt)return null;
    const r=Math.round(sr/cnt),g=Math.round(sg/cnt),b=Math.round(sb/cnt);
    const hex='#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
    return{r,g,b,hex,lab:rgbToLab(r,g,b)};
  };

  const baseCands=[],veinCands=[],allSamples=[];
  const padX=Math.max(6,Math.floor(aw*0.05)),padY=Math.max(6,Math.floor(ah*0.05));
  const step=Math.max(4,Math.floor(Math.min(aw,ah)/30));
  for(let y=padY;y<ah-padY;y+=step){
    const ny=y/ah;
    for(let x=padX;x<aw-padX;x+=step){
      const nx=x/aw;
      if(hasMask&&isExcludedNorm(nx,ny,0.022))continue;
      const idx=y*aw+x;
      const m=mags[idx];
      const sp=samplePatchRgb(x,y);
      if(!sp)continue;
      allSamples.push({nx,ny,m,...sp});
    }
  }
  // Separate true BASE ground vs VEIN pixels using luminance distribution + Lab contrast + Sobel edges
  const byLum=allSamples.slice().sort((a,b)=>a.lab[0]-b.lab[0]);
  const nS=Math.max(1,byLum.length);
  const medL=byLum[nS>>1]?.lab[0]??60;
  const isLightStone=medL>=46;
  const groundSlice=isLightStone
    ?byLum.slice(Math.floor(nS*0.42),Math.max(Math.floor(nS*0.42)+1,Math.floor(nS*0.92)))
    :byLum.slice(Math.floor(nS*0.08),Math.max(Math.floor(nS*0.08)+1,Math.floor(nS*0.58)));
  let gL=0,gA=0,gB=0;
  for(const s of groundSlice){gL+=s.lab[0];gA+=s.lab[1];gB+=s.lab[2];}
  gL/=Math.max(1,groundSlice.length);gA/=Math.max(1,groundSlice.length);gB/=Math.max(1,groundSlice.length);
  const cutLowL=byLum[Math.floor(nS*0.28)]?.lab[0]??35;
  const cutHighL=byLum[Math.floor(nS*0.72)]?.lab[0]??72;

  for(const s of allSamples){
    const deFromGround=Math.hypot(s.lab[0]-gL,s.lab[1]-gA,s.lab[2]-gB);
    const isVeinLum=isLightStone?(s.lab[0]<=cutLowL):(s.lab[0]>=cutHighL);
    const isVein=isVeinLum||deFromGround>=18||(s.m>=thresh*1.12&&deFromGround>=10);
    if(isVein){
      veinCands.push({...s,veinScore:deFromGround+s.m*0.22});
    }else if(s.m<thresh*0.85){
      baseCands.push({...s,baseScore:deFromGround+s.m*0.25});
    }
  }
  // Strongest contrast veins first; cleanest ground pixels first
  veinCands.sort((a,b)=>b.veinScore-a.veinScore);
  baseCands.sort((a,b)=>a.baseScore-b.baseScore);

  const pins=[];
  const pickDistinct=(pool,kind,minDe,minDist)=>{
    for(const c of pool){
      const farEnough=pins.every(p=>Math.hypot(c.nx-p.nx,c.ny-p.ny)>=minDist);
      const diffInKind=pins.filter(p=>p.kind===kind).every(p=>Math.hypot(c.lab[0]-p.lab[0],c.lab[1]-p.lab[1],c.lab[2]-p.lab[2])>=minDe);
      if(farEnough&&diffInKind){
        pins.push({kind,nx:c.nx,ny:c.ny,hex:c.hex,lab:c.lab});
      }
    }
  };
  // Pick distinct VEIN colors first so veins are never crowded out by BASE pins, then all distinct BASE colors
  pickDistinct(veinCands,'VEIN',12,0.11);
  pickDistinct(baseCands,'BASE',12,0.11);
  if(!pins.some(p=>p.kind==='VEIN')&&veinCands.length){
    pickDistinct(veinCands,'VEIN',7,0.09);
  }
  if(!pins.some(p=>p.kind==='BASE')&&baseCands.length){
    pickDistinct(baseCands,'BASE',7,0.09);
  }
  // Save the EXACT eyedropped BASE & VEIN hex lists so Material Dossier matches 1-to-1
  S.eyedroppedPalette={
    baseColors:pins.filter(p=>p.kind==='BASE').map(p=>p.hex),
    veinColors:pins.filter(p=>p.kind==='VEIN').map(p=>p.hex)
  };
  pins.sort((a,b)=>a.ny-b.ny);
  const stepMs=Math.max(120,Math.min(280,Math.round(1600/Math.max(1,pins.length))));
  pins.forEach((p,idx)=>{
    p.lockMs=220+idx*stepMs;
  });

  const easeOut=(t)=>1-Math.pow(1-Math.max(0,Math.min(1,t)),3);
  const easeInOut=(t)=>t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;

  let rafId=0,stopped=false;
  const startTs=performance.now();
  const cycleMs=1750;
  const draw=(now)=>{
    if(stopped)return;
    const totalElapsed=now-startTs;
    const elapsed=totalElapsed%(cycleMs*2);
    const prog=elapsed<=cycleMs?(elapsed/cycleMs):(2-elapsed/cycleMs);
    const beamY=prog*cssH;

    ctx.save();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,cssW,cssH);

    // 1. Subtle architectural scan wash + glowing traced real Sobel veins
    const revealH=Math.max(0,Math.min(cssH,beamY));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,0,cssW,revealH);
    ctx.clip();
    ctx.fillStyle='rgba(8,8,7,0.20)';
    ctx.fillRect(0,0,cssW,revealH);
    ctx.drawImage(veinLayer,0,0,cssW,cssH);
    ctx.restore();

    // Bright vein highlight band right behind the laser sweep
    const bandTop=Math.max(0,beamY-26);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,bandTop,cssW,Math.min(cssH-bandTop,32));
    ctx.clip();
    ctx.globalAlpha=0.92;
    ctx.drawImage(veinLayer,0,0,cssW,cssH);
    ctx.restore();

    // Crisp gold laser sweep line
    const grad=ctx.createLinearGradient(0,Math.max(0,beamY-20),0,beamY+3);
    grad.addColorStop(0,'rgba(212,182,122,0)');
    grad.addColorStop(0.85,'rgba(212,182,122,0.34)');
    grad.addColorStop(1,'rgba(240,214,159,0.95)');
    ctx.fillStyle=grad;
    ctx.fillRect(0,Math.max(0,beamY-20),cssW,22);

    // 1b. Architectural exclusion mask outside perspective stone polygon & over non-stone objects (TV, watch, jewelry, furniture)
    if(localPoly&&localPoly.length>=3){
      ctx.save();
      ctx.beginPath();
      ctx.rect(0,0,cssW,cssH);
      ctx.moveTo(localPoly[0][0]*cssW,localPoly[0][1]*cssH);
      for(let k=1;k<localPoly.length;k++)ctx.lineTo(localPoly[k][0]*cssW,localPoly[k][1]*cssH);
      ctx.closePath();
      ctx.fillStyle='rgba(8,8,7,0.68)';
      ctx.fill('evenodd');

      // Crisp champagne-gold outline tracing the real angled stone slab silhouette
      ctx.beginPath();
      ctx.moveTo(localPoly[0][0]*cssW,localPoly[0][1]*cssH);
      for(let k=1;k<localPoly.length;k++)ctx.lineTo(localPoly[k][0]*cssW,localPoly[k][1]*cssH);
      ctx.closePath();
      ctx.strokeStyle='rgba(232,198,128,0.82)';
      ctx.lineWidth=1.2;
      ctx.stroke();
      ctx.restore();
    }
    if(localEx.length){
      ctx.save();
      for(const eb of localEx){
        const ex=eb[0]*cssW,ey=eb[1]*cssH,ew=(eb[2]-eb[0])*cssW,eh=(eb[3]-eb[1])*cssH;
        ctx.fillStyle='rgba(8,8,7,0.72)';
        ctx.fillRect(ex,ey,ew,eh);
        ctx.strokeStyle='rgba(255,255,255,0.24)';
        ctx.lineWidth=1;
        ctx.strokeRect(ex+0.5,ey+0.5,Math.max(0,ew-1),Math.max(0,eh-1));
        if(ew>=52&&eh>=16){
          ctx.font='600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle='rgba(255,255,255,0.58)';
          ctx.textBaseline='middle';
          ctx.fillText('EXCLUDED',ex+5,ey+9);
        }
      }
      ctx.restore();
    }

    // 2. Animated automatic eyedropper pins + floating loupe cursor
    if(pins.length){
      // Draw locked pins & sonar lock-in ripples
      for(let i=0;i<pins.length;i++){
        const pin=pins[i];
        if(totalElapsed<pin.lockMs)continue;
        const dt=totalElapsed-pin.lockMs;
        const pop=easeOut(dt/240);
        const px=pin.nx*cssW;
        const py=pin.ny*cssH;

        // Expanding gold lock-in sonar ripple
        if(dt<560){
          const rip=dt/560;
          ctx.beginPath();
          ctx.arc(px,py,6+rip*22,0,Math.PI*2);
          ctx.strokeStyle=`rgba(232,198,128,${(1-rip)*0.85})`;
          ctx.lineWidth=1.2;
          ctx.stroke();
        }

        // Precision outer gold ring + inner sampled color dot
        const r=5.5*pop;
        ctx.beginPath();
        ctx.arc(px,py,r+3,0,Math.PI*2);
        ctx.fillStyle='rgba(10,10,9,0.72)';
        ctx.fill();
        ctx.strokeStyle=pin.kind==='VEIN'?'rgba(232,198,128,0.95)':'rgba(255,255,255,0.92)';
        ctx.lineWidth=1.25;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px,py,r,0,Math.PI*2);
        ctx.fillStyle=pin.hex;
        ctx.fill();

        // Sharp 90° architectural micro-badge (BASE COLOR #HEX or VEIN COLOR #HEX)
        const label=`${pin.kind==='VEIN'?'VEIN COLOR':'BASE COLOR'} ${pin.hex}`;
        ctx.font='600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw=ctx.measureText(label).width;
        const bw=tw+22,bh=18;
        const placeLeft=px>cssW*0.54;
        const bx=placeLeft?Math.max(6,px-14-bw):Math.min(cssW-bw-6,px+14);
        const by=Math.max(6,Math.min(cssH-bh-6,py-bh/2));

        ctx.save();
        ctx.globalAlpha=pop;
        // Thin architectural leader line
        ctx.beginPath();
        ctx.moveTo(px+(placeLeft?-8:8),py);
        ctx.lineTo(placeLeft?bx+bw:bx,by+bh/2);
        ctx.strokeStyle=pin.kind==='VEIN'?'rgba(232,198,128,0.85)':'rgba(255,255,255,0.55)';
        ctx.lineWidth=1;
        ctx.stroke();

        // Sharp 90° dark tag box
        ctx.fillStyle='rgba(10,10,9,0.86)';
        ctx.fillRect(bx,by,bw,bh);
        ctx.strokeStyle=pin.kind==='VEIN'?'rgba(232,198,128,0.55)':'rgba(255,255,255,0.22)';
        ctx.lineWidth=0.8;
        ctx.strokeRect(bx+0.4,by+0.4,bw-0.8,bh-0.8);

        // Live color swatch square inside badge
        ctx.fillStyle=pin.hex;
        ctx.fillRect(bx+4,by+4,10,10);
        ctx.strokeStyle='rgba(255,255,255,0.35)';
        ctx.strokeRect(bx+4,by+4,10,10);

        // Crisp label (gold accent for VEIN COLOR, warm white for BASE COLOR)
        ctx.fillStyle=pin.kind==='VEIN'?'#ebd29b':'#f3f0ea';
        ctx.textBaseline='middle';
        ctx.fillText(label,bx+18,by+bh/2+0.5);
        ctx.restore();
      }

      // Gliding precision eyedropper loupe moving sequentially from pin to pin
      const lastPin=pins[pins.length-1];
      if(totalElapsed<lastPin.lockMs+320){
        let curX=pins[0].nx*cssW,curY=pins[0].ny*cssH;
        let activeIdx=0;
        for(let i=0;i<pins.length;i++){
          if(totalElapsed>=pins[i].lockMs)activeIdx=i;
        }
        const nextIdx=Math.min(pins.length-1,activeIdx+1);
        if(totalElapsed<pins[0].lockMs){
          const t0=easeInOut(totalElapsed/Math.max(1,pins[0].lockMs));
          curX=cssW*0.5+(pins[0].nx*cssW-cssW*0.5)*t0;
          curY=12+(pins[0].ny*cssH-12)*t0;
        }else if(nextIdx>activeIdx){
          const span=Math.max(1,pins[nextIdx].lockMs-pins[activeIdx].lockMs);
          const local=(totalElapsed-pins[activeIdx].lockMs)/span;
          // Pause briefly at locked pin, then glide smoothly to next sample point
          const moveT=local<0.32?0:easeInOut((local-0.32)/0.68);
          curX=pins[activeIdx].nx*cssW+(pins[nextIdx].nx*cssW-pins[activeIdx].nx*cssW)*moveT;
          curY=pins[activeIdx].ny*cssH+(pins[nextIdx].ny*cssH-pins[activeIdx].ny*cssH)*moveT;
        }else{
          curX=lastPin.nx*cssW;curY=lastPin.ny*cssH;
        }
        // Sample the live pixel color directly under the gliding eyedropper loupe
        const ax=Math.max(0,Math.min(aw-1,Math.round((curX/cssW)*aw)));
        const ay=Math.max(0,Math.min(ah-1,Math.round((curY/cssH)*ah)));
        const lp=(ay*aw+ax)*4;
        const liveRgb=`rgb(${src[lp]},${src[lp+1]},${src[lp+2]})`;

        // Eyedropper loupe ring with live sampled color rim + precision crosshair
        ctx.save();
        ctx.beginPath();
        ctx.arc(curX,curY,15,0,Math.PI*2);
        ctx.strokeStyle=liveRgb;
        ctx.lineWidth=4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(curX,curY,17.5,0,Math.PI*2);
        ctx.strokeStyle='rgba(240,214,159,0.95)';
        ctx.lineWidth=1.1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(curX,curY,12.5,0,Math.PI*2);
        ctx.strokeStyle='rgba(10,10,9,0.75)';
        ctx.lineWidth=1;
        ctx.stroke();

        // Center hairline crosshair
        ctx.beginPath();
        ctx.moveTo(curX-5,curY);ctx.lineTo(curX+5,curY);
        ctx.moveTo(curX,curY-5);ctx.lineTo(curX,curY+5);
        ctx.strokeStyle='rgba(255,255,255,0.92)';
        ctx.lineWidth=1;
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
    rafId=requestAnimationFrame(draw);
  };
  rafId=requestAnimationFrame(draw);
  return ()=>{
    stopped=true;
    if(rafId)cancelAnimationFrame(rafId);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
  };
}

function nameHexShade(hex){
  const m=/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex||''));
  if(!m)return '';
  const r=parseInt(m[1],16),g=parseInt(m[2],16),b=parseInt(m[3],16);
  const [L,a,bb]=rgbToLab(r,g,b);
  const C=Math.hypot(a,bb);
  if(L>=86&&C<6)return 'Pure White';
  if(L>=78&&bb>=4&&bb<13)return 'Warm Ivory';
  if(L>=76&&C<7)return 'Cool White';
  if(a<=-6&&L<48)return 'Deep Emerald';
  if(a<=-4&&L>=48)return 'Jade Green';
  if(a<=-3&&bb>=5)return 'Olive Sage';
  if(a>=6&&bb<8&&L>=54)return 'Blush Rose';
  if(a>=6&&bb<5&&L<54)return 'Plum Violet';
  if(bb<=-4&&L>=42)return 'Slate Blue';
  if(L<28&&C<9)return 'Obsidian Black';
  if(L<42&&C<8)return 'Charcoal Grey';
  if(L<44&&bb>=8)return 'Dark Umber';
  if(L<52&&a>=10&&bb>=16)return 'Rust Amber';
  if(L>=56&&bb>=16)return 'Warm Gold';
  if(L>=66&&bb>=7&&bb<16)return 'Sand Beige';
  if(L>=54&&bb>=11&&bb<18)return 'Warm Tan';
  if(L>=50&&bb>=5&&bb<11)return 'Greige Taupe';
  if(L>=42&&bb>=4)return 'Warm Taupe';
  if(L>=66&&C<7)return 'Silver Grey';
  if(L>=52&&C<7)return 'Medium Grey';
  return 'Stone Grey';
}

function summarizeHexPalette(hexList){
  const names=[];
  for(const h of (hexList||[])){
    const n=nameHexShade(h);
    if(n&&!names.includes(n))names.push(n);
  }
  return names.join(' · ');
}

function inferClientTagsFromSig(sig,s2){
  const out={};
  if(!sig)return out;
  const bL=sig.baseL??sig.meanL??62,bA=sig.baseA??sig.meanA??0,bB=sig.baseB??sig.meanB??4;
  const vL=sig.veinL??sig.meanL??45,vA=sig.veinA??sig.meanA??0,vB=sig.veinB??sig.meanB??4;
  const lSpread=sig.lSpread??24,edgeMean=sig.edgeMean??0.06,strongRatio=sig.strongRatio??0.08;
  const horiz=sig.horizRatio??0.5,aniso=sig.aniso??0.1,edgeUniformity=sig.edgeUniformity??0.6;
  const ori4=Array.isArray(sig.ori4)&&sig.ori4.length===4?sig.ori4:null;
  const sub=s2?.stoneSubType||'';

  if(bA<=-5.5&&bL<54)out.base_color='emerald_green';
  else if(bA<=-4.0)out.base_color='jade_aqua';
  else if(bL<36&&Math.abs(bB)<8)out.base_color='charcoal_black';
  else if(bL<52&&bB>=8)out.base_color='brown_bronze';
  else if(bL>=80&&Math.abs(bA)<3.5&&bB<5.5)out.base_color='pure_white';
  else if(bL>=72&&bB>=5.5&&bB<14)out.base_color='warm_white_cream';
  else if(bL>=55&&bB>=9)out.base_color='beige_sand';
  else if(bL>=52&&Math.abs(bB)<6)out.base_color='light_grey';
  else out.base_color='beige_sand';

  if(lSpread<12&&edgeMean<0.03)out.vein_color='none';
  else if(vA<=-4.8)out.vein_color='green_jade';
  else if(vB>=11&&vL>=40)out.vein_color='gold_amber';
  else if(vB>=6.5&&vL<54)out.vein_color='brown_rust';
  else if(vL>=74&&bL<48)out.vein_color='white';
  else if(vL<36&&Math.abs(vB)<7)out.vein_color='black_charcoal';
  else out.vein_color='cool_grey';

  if(sub==='travertine'||(horiz>0.62&&aniso>=0.16&&lSpread<34))out.pattern_type='banded_layered';
  else if(sub==='pandora-crystalline'||(lSpread>=44&&strongRatio>=0.14))out.pattern_type='brecciated_chunky';
  else if(edgeMean>0.095&&aniso<0.10)out.pattern_type='webbed_net';
  else if(aniso>=0.14)out.pattern_type='linear_veined';
  else if(edgeMean<0.045)out.pattern_type='cloudy_watercolor';
  else out.pattern_type='linear_veined';

  if(strongRatio>=0.13||edgeMean>=0.095)out.vein_density='heavy_dramatic';
  else if(strongRatio<=0.04&&edgeMean<=0.045)out.vein_density='minimal';
  else out.vein_density='moderate';

  const diagE=ori4?(ori4[1]+ori4[3]):0,horizE=ori4?ori4[0]:horiz,vertE=ori4?ori4[2]:(1-horiz);
  if(diagE>=0.54&&aniso>=0.10)out.vein_direction='diagonal';
  else if(horizE>=0.36&&aniso>=0.12)out.vein_direction='horizontal';
  else if(vertE>=0.36&&aniso>=0.12)out.vein_direction='vertical';
  else if(lSpread>=40&&aniso<0.09)out.vein_direction='chaotic_random';
  else out.vein_direction='flowing_organic';

  if(lSpread>=44&&edgeUniformity<0.55)out.color_distribution='high_contrast_islands';
  else if(edgeUniformity<0.62)out.color_distribution='zoned_patches';
  else if(lSpread>=24)out.color_distribution='soft_gradient';
  else out.color_distribution='uniform_base';

  out.translucency=(sub==='pandora-crystalline'||sub==='jadeite-emerald')?'semi_translucent_quartz':'opaque';
  out.contrast_level=(lSpread>=38||strongRatio>=0.12)?'high_bold':((lSpread<=18&&strongRatio<=0.05)?'low_subtle':'medium');
  return out;
}

function renderStoneDna(el,s2,swatches){
  if(!el)return;
  const t=s2?.tags||{};
  const p=s2?.profile||{};
  const baseColors=Array.isArray(swatches?.baseColors)?swatches.baseColors.filter(Boolean):(swatches?.baseHex?[swatches.baseHex]:[]);
  const veinColors=Array.isArray(swatches?.veinColors)?swatches.veinColors.filter(Boolean):(swatches?.veinHex?[swatches.veinHex]:[]);
  const hasAny=Boolean(t.base_color||baseColors.length||veinColors.length||s2?.stoneType);
  if(!hasAny){el.hidden=true;el.innerHTML='';return;}

  const stoneType=s2?.stoneType||'Natural Stone';
  const finish=s2?.finish||'Polished';

  const slotLabel=(idx)=>idx===0?'Primary':idx===1?'Secondary':idx===2?'Tertiary':`Color ${idx+1}`;
  const buildColorEntries=(cols,fallbackName)=>{
    if(cols.length){
      return cols.map((hex,idx)=>({
        k:slotLabel(idx),
        name:nameHexShade(hex)||fallbackName,
        hex:String(hex).toUpperCase(),
        v:`${nameHexShade(hex)||fallbackName} (${String(hex).toUpperCase()})`
      }));
    }
    return [{k:'Primary',name:fallbackName,hex:'',v:fallbackName}];
  };

  const baseEntries=buildColorEntries(baseColors,p.baseColors?.primary||(t.base_color?fmtTag(t.base_color):'Natural Stone'));
  const veinEntries=buildColorEntries(veinColors,p.veinColors?.primary||(t.vein_color?fmtTag(t.vein_color):'Mineral Vein'));
  const baseIrreg=p.baseColors?.irregularity||(t.color_distribution==='uniform_base'?'Minimal / uniform ground':t.color_distribution?fmtTag(t.color_distribution):'Subtle natural tone shift');
  const veinIrreg=p.veinColors?.irregularity||(t.contrast_level==='high_bold'?'Sharp mineral edges with tonal halos':'Soft blended transitions');

  const renderColorColumn=(label,entries,irr)=>{
    const tiles=entries.map(e=>`<div class="res-swatch-tile"><span class="res-swatch-bar" style="background:${esc(e.hex||'#262624')}"></span><div class="res-swatch-info"><span class="res-swatch-role">${esc(e.k)}</span><b class="res-swatch-name">${esc(e.name)}</b>${e.hex?`<small class="res-swatch-hex">${esc(e.hex)}</small>`:''}</div></div>`).join('');
    return `<div class="res-pal-col"><div class="res-pal-col-head"><span class="res-pal-group-label">${esc(label)}</span><span class="res-pal-count">${entries.length} detected</span></div><div class="res-swatch-grid">${tiles}</div><div class="res-pal-irreg"><span>Irregularity</span><p>${esc(irr)}</p></div></div>`;
  };

  const paletteBand=`<div class="res-dossier-top"><div class="res-dossier-head"><span class="res-dna-eyebrow">Material Dossier</span><span class="res-dna-class">${esc(stoneType)} · ${esc(finish)}</span></div><div class="res-pal-split">${renderColorColumn('Base Colors',baseEntries,baseIrreg)}${renderColorColumn('Vein Colors',veinEntries,veinIrreg)}</div></div>`;

  const veinThickness=p.veinCharacteristics?.thickness||(t.pattern_type==='brecciated_chunky'?'Broad chunky bands & fragments':t.vein_density==='heavy_dramatic'?'Mixed medium to bold ribbons':'Fine to medium natural veins');
  const veinDensity=p.veinCharacteristics?.density||(t.vein_density?fmtTag(t.vein_density):'Moderate');
  const veinBranching=p.veinCharacteristics?.branching||(t.pattern_type==='webbed_net'?'Reticulated / webbed network':t.pattern_type==='brecciated_chunky'?'Fractured brecciated clusters':t.pattern_type==='banded_layered'?'Parallel layered non-branching':'Organic forking branches');
  const veinDirection=p.veinCharacteristics?.directionality||(t.vein_direction?fmtTag(t.vein_direction):'Flowing Organic');
  const veinSharpness=p.veinCharacteristics?.edgeSharpness||(t.contrast_level==='high_bold'?'Crisp-defined mineral edges':t.contrast_level==='low_subtle'?'Soft-feathered transitions':'Defined with subtle tonal halos');

  const grainObj=typeof p.grainCharacteristics==='object'&&p.grainCharacteristics?p.grainCharacteristics:{structure:typeof p.grainCharacteristics==='string'?p.grainCharacteristics:'',crystalPockets:''};
  const grainStructure=grainObj.structure||(s2?.stoneSubType==='pandora-crystalline'?'Coarse crystalline quartz structure':s2?.stoneSubType==='travertine'?'Porous linear sedimentary grain':'Fine micro-crystalline natural grain');
  const crystalPockets=grainObj.crystalPockets||(s2?.stoneSubType==='pandora-crystalline'?'Yes — translucent quartz clusters & mineral pockets':'No — tight uniform stone matrix');

  const translucencyText=t.translucency?fmtTag(t.translucency):'Opaque';
  const contrastText=t.contrast_level?fmtTag(t.contrast_level):'Medium Contrast';

  const cz=p.colorZones||{};
  const hasZones=typeof cz.hasZones==='boolean'?cz.hasZones:(t.color_distribution==='zoned_patches'||t.color_distribution==='high_contrast_islands');
  const syncedBaseSummary=baseEntries.map(e=>`${e.k}: ${e.v}`).join(' · ');
  const syncedVeinSummary=veinEntries.map(e=>`${e.k}: ${e.v}`).join(' · ');
  const zoneRows=hasZones
    ?[
      {k:'Detected',v:'Yes'},
      {k:'Area Coverage',v:cz.areaCoverage||'Distinct localized patches across slab'},
      {k:'Base Color',v:syncedBaseSummary},
      {k:'Vein Color',v:syncedVeinSummary},
      {k:'Grain Characteristics',v:cz.grain||grainStructure}
    ]
    :[
      {k:'Detected',v:'No — uniform distribution across slab'}
    ];

  const specialNotes=p.specialNotes||(t.pattern_type==='brecciated_chunky'?'Brecciated mineral islands & crystalline pockets; inspect full slab layout before cutting':'Continuous natural mineral movement; suitable for bookmatch & waterfall edges');

  const mkBlock=(num,title,items)=>`<div class="res-spec-col"><div class="res-spec-col-head"><span class="res-spec-num">${esc(num)}</span><h4 class="res-spec-block-title">${esc(title)}</h4></div><dl class="res-spec-rows">${items.map(r=>`<div class="res-spec-item"><dt>${esc(r.k)}</dt><dd>${esc(r.v)}</dd></div>`).join('')}</dl></div>`;

  const specBand=`<div class="res-spec-grid">${mkBlock('01','Vein Characteristics',[
    {k:'Thickness',v:veinThickness},
    {k:'Density',v:veinDensity},
    {k:'Branching',v:veinBranching},
    {k:'Directionality',v:veinDirection},
    {k:'Edge Sharpness',v:veinSharpness}
  ])}${mkBlock('02','Structure & Optical',[
    {k:'Geological Class',v:`${stoneType} · ${finish}`},
    {k:'Grain Structure',v:grainStructure},
    {k:'Crystal Pockets',v:crystalPockets},
    {k:'Translucency',v:translucencyText},
    {k:'Overall Contrast',v:contrastText}
  ])}${mkBlock('03','Color Zones & Notes',[
    ...zoneRows,
    {k:'Special Notes',v:specialNotes}
  ])}</div>`;

  el.hidden=false;
  el.innerHTML=`${paletteBand}${specBand}`;
}

/* results: minimalist architectural readout + sharp unobstructed gallery cards with live availability + selection toggle */
export function renderRes(){
  const grid=$('#resGrid');
  if(!grid)return;
  const kEl=$('#resRefK'),titleEl=$('#resRefTitle'),tonesEl=$('#resRefTones'),dnaEl=$('#resStoneDna'),invNoticeEl=$('#resInvNotice'),sugHeadEl=$('#resSugHeading'),modeBarEl=$('#resMatchModeBar'),availBar=$('#resAvailBar');

  if(!S.matches&&!S.matching){
    runAutoMatch();
    return;
  }

  if(S.matching){
    const stageLabels=[
      'Scanning framed stone surface…',
      'Reading veins, base color, gradient & texture…',
      'Matching against 1,257 slabs in inventory…',
      'Verifying live slab availability…'
    ];
    const active=Math.max(1,Math.min(4,S.matchStage||1));
    if(kEl)kEl.textContent=`Step ${active} of 4`;
    if(titleEl){titleEl.hidden=false;titleEl.textContent='Scanning stone surface';}
    if(tonesEl){tonesEl.hidden=false;tonesEl.textContent=stageLabels[active-1];}
    if(dnaEl){dnaEl.hidden=true;dnaEl.innerHTML='';}
    if(invNoticeEl){invNoticeEl.hidden=true;invNoticeEl.innerHTML='';invNoticeEl.className='res-inv-notice';}
    if(sugHeadEl){sugHeadEl.hidden=true;sugHeadEl.textContent='';}
    if(modeBarEl){modeBarEl.hidden=true;modeBarEl.innerHTML='';}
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
    if(titleEl){titleEl.hidden=false;titleEl.textContent='No natural stone detected';}
    if(dnaEl){dnaEl.hidden=true;dnaEl.innerHTML='';}
    if(modeBarEl){modeBarEl.hidden=true;modeBarEl.innerHTML='';}
    if(invNoticeEl){invNoticeEl.hidden=true;invNoticeEl.innerHTML='';invNoticeEl.className='res-inv-notice';}
    if(sugHeadEl){sugHeadEl.hidden=true;sugHeadEl.textContent='';}
    if(tonesEl){tonesEl.hidden=false;tonesEl.textContent=meta.stage1?.reason||'Frame the marble or stone surface closer so we can recognize it accurately.';}
    if(availBar){availBar.hidden=true;availBar.innerHTML='';}
    grid.innerHTML=`<div class="res-empty"><p class="res-empty-k">Stone check</p><h3>No natural stone surface detected</h3><p>${esc(meta.stage1?.reason||'We studied your photo and could not find a clear natural stone surface. Drag the focus frame directly onto the stone area or upload a closer photo of the marble/stone.')}</p><div class="res-empty-actions"><button type="button" class="btn s" data-go="review">Adjust stone crop →</button><button type="button" class="btn o s" id="resUploadNew">Upload another photo</button></div></div>`;
    const upBtn=$('#resUploadNew');
    if(upBtn)upBtn.onclick=()=>$('#file').click();
    const selEl=$('#resSel');
    if(selEl){
      const n=S.sel.length;
      selEl.innerHTML=n
        ?`<strong>${n} material${n===1?'':'s'} selected</strong> <span class="mu">· ${esc(S.sel.map(s=>s.n).join(', '))}</span>`
        :`<strong>No materials selected</strong> <span class="mu">· Adjust your photo to view matching slabs</span>`;
    }
    return;
  }

  const availCount=allItems.filter(x=>x.available!==false).length;
  const unavailCount=allItems.length-availCount;
  const visibleItems=(S.matchAvailOnly&&availCount>0)?allItems.filter(x=>x.available!==false):allItems;

  const s2=meta.stage2;
  const s4=meta.stage4||{};
  const stoneType=s2?.stoneType||'Natural Stone';
  const variety=s2?.recognizedVariety||'';
  const hasDistinctVariety=Boolean(variety&&variety.toLowerCase()!==stoneType.toLowerCase());
  const displayStoneTitle=hasDistinctVariety?variety:stoneType;
  if(kEl)kEl.textContent='Scanned stone reference';
  if(titleEl){titleEl.hidden=true;titleEl.textContent='';}
  if(tonesEl){tonesEl.hidden=true;tonesEl.textContent='';}
  renderStoneDna(dnaEl,s2,meta.swatches||null);

  const invStatus=s4.inventoryStatus||'not_in_inventory';
  const chatSvg='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
  if(invNoticeEl){
    invNoticeEl.hidden=false;
    if(invStatus==='in_stock'){
      invNoticeEl.className='res-inv-notice is-in';
      invNoticeEl.innerHTML=`<div class="res-inv-copy"><h3 class="res-inv-title">Available in our inventory.</h3><p class="res-inv-sub">Matching slabs are ready in stock below. Select any slab to inspect or request samples.</p></div>`;
    }else{
      const heading=invStatus==='out_of_stock'
        ?'Currently out of stock in our inventory.'
        :'Not available in our inventory.';
      const subtext=invStatus==='out_of_stock'
        ?'Our sourcing team can check upcoming quarry lots or help you select from the closest matching slabs in stock below.'
        :'Our sourcing team can help you source this stone, or explore the closest matching slabs in stock below.';
      const refPhotoUrl=s4.refPhotoUrl||'';
      const waDetails=[s2?.toneFamily?`${s2.toneFamily} tone`:'',s2?.veiningStyle||''].filter(Boolean).join(' · ');
      const waHref=buildSourcingWaUrl(displayStoneTitle,stoneType,waDetails,invStatus,refPhotoUrl);
      const leadSent=Boolean(s4.leadSubmitted);
      invNoticeEl.className='res-inv-notice is-out';
      if(leadSent){
        invNoticeEl.className='res-inv-notice is-out is-sent';
        const doneHref=buildSourcingWaUrl(displayStoneTitle,stoneType,waDetails,invStatus,refPhotoUrl,s4.leadName||'',s4.leadPhone||'');
        invNoticeEl.innerHTML=`<div class="res-inv-copy"><span class="res-inv-k">Direct sourcing</span><h3 class="res-inv-title">Sourcing request sent.</h3><p class="res-inv-sub">Our team received your details and stone photo and will message you on WhatsApp shortly.</p></div><div class="res-inv-form-col"><div class="res-inv-action-row"><a class="res-inv-chat" href="${doneHref}" target="_blank" rel="noopener">${chatSvg}<span>Open WhatsApp chat →</span></a></div></div>`;
      }else{
        const shortSub=invStatus==='out_of_stock'
          ?'Leave your contact to check upcoming quarry lots, or explore closest slabs in stock below.'
          :'Leave your contact for direct quarry sourcing, or explore closest slabs in stock below.';
        invNoticeEl.innerHTML=`<div class="res-inv-copy"><span class="res-inv-k">Direct sourcing</span><h3 class="res-inv-title">${esc(heading)}</h3><p class="res-inv-sub">${esc(shortSub)}</p></div><div class="res-inv-form-col"><form class="res-lead-form" id="resLeadForm" novalidate><div class="res-lead-fields"><input type="text" id="resLeadName" name="name" placeholder="Your name" autocomplete="name" required><input type="tel" id="resLeadPhone" name="phone" placeholder="WhatsApp / phone" autocomplete="tel" required></div><div class="res-inv-action-row"><button type="submit" class="res-inv-chat" id="resLeadSubmit"><span>Notify our agent →</span></button><a class="res-inv-inq" id="resSourcingChat" data-stone-title="${esc(displayStoneTitle)}" data-stone-type="${esc(stoneType)}" data-details="${esc(waDetails)}" data-inv-status="${esc(invStatus)}" href="${waHref}" target="_blank" rel="noopener">Chat on WhatsApp →</a></div></form><p class="res-lead-err" id="resLeadErr" hidden></p></div>`;
        const formEl=$('#resLeadForm');
        const errEl=$('#resLeadErr');
        const submitBtn=$('#resLeadSubmit');
        if(formEl){
          formEl.addEventListener('submit',async(ev)=>{
            ev.preventDefault();
            const custName=String($('#resLeadName')?.value||'').trim();
            const custPhone=String($('#resLeadPhone')?.value||'').trim();
            if(!custName||custPhone.replace(/[^\d]/g,'').length<7){
              if(errEl){errEl.textContent='Please enter your name and a valid WhatsApp / phone number.';errEl.hidden=false;}
              return;
            }
            if(errEl){errEl.hidden=true;errEl.textContent='';}
            if(submitBtn){submitBtn.disabled=true;submitBtn.innerHTML='<span>Sending to sourcing team…</span>';}
            let uploadedUrl=S.matchMeta?.stage4?.refPhotoUrl||'';
            if(!uploadedUrl&&pendingPhotoUpload){
              uploadedUrl=(await Promise.race([pendingPhotoUpload,new Promise(r=>setTimeout(()=>r(null),3000))]))||'';
            }
            const alternatives=(allItems||[]).slice(0,3).map(m=>`${m.albumCode||m.slab?.c||''} (${m.albumName||m.slab?.n||''})`).filter(Boolean);
            let notified=false;
            try{
              const resp=await fetch(CLOUD_NOTIFY_API,{
                method:'POST',
                headers:{'Content-Type':'text/plain;charset=UTF-8'},
                body:JSON.stringify({
                  mode:'submit_lead',
                  existingPhotoUrl:uploadedUrl||undefined,
                  imageDataUrl:uploadedUrl?undefined:(lastRefDataUrl||undefined),
                  customerName:custName,
                  customerPhone:custPhone,
                  stoneName:displayStoneTitle,
                  stoneType,
                  details:waDetails,
                  inventoryStatus:invStatus,
                  alternatives
                })
              });
              const data=resp.ok?await resp.json().catch(()=>null):null;
              if(data?.photoUrl)uploadedUrl=data.photoUrl;
              notified=Boolean(data?.notified);
            }catch{}
            if(S.matchMeta&&S.matchMeta.stage4){
              S.matchMeta.stage4.refPhotoUrl=uploadedUrl;
              S.matchMeta.stage4.leadSubmitted=true;
              S.matchMeta.stage4.leadName=custName;
              S.matchMeta.stage4.leadPhone=custPhone;
              S.matchMeta.stage4.autoNotified=notified;
            }
            renderRes();
            if(!notified){
              const fallbackWa=buildSourcingWaUrl(displayStoneTitle,stoneType,waDetails,invStatus,uploadedUrl,custName,custPhone);
              window.open(fallbackWa,'_blank','noopener');
            }
          });
        }
        const chatBtn=$('#resSourcingChat');
        if(chatBtn&&!refPhotoUrl&&pendingPhotoUpload){
          chatBtn.addEventListener('click',async(ev)=>{
            if(S.matchMeta?.stage4?.refPhotoUrl)return;
            ev.preventDefault();
            chatBtn.textContent='Attaching stone photo…';
            const uploaded=await Promise.race([
              pendingPhotoUpload,
              new Promise(r=>setTimeout(()=>r(null),3000))
            ]);
            const finalUrl=buildSourcingWaUrl(displayStoneTitle,stoneType,waDetails,invStatus,uploaded||S.matchMeta?.stage4?.refPhotoUrl||'');
            chatBtn.href=finalUrl;
            chatBtn.textContent='Or chat directly on WhatsApp →';
            window.open(finalUrl,'_blank','noopener');
          },{once:true});
        }
      }
    }
  }
  if(sugHeadEl){
    sugHeadEl.hidden=false;
    const sub=invStatus==='in_stock'
      ?'Select slabs for your inquiry, or open any slab to inspect.'
      :'Closest available alternatives balanced across color, veining, and structure.';
    sugHeadEl.innerHTML=`<h3>Matching slabs in stock.</h3><p>${esc(sub)}</p>`;
  }
  if(modeBarEl){
    modeBarEl.hidden=true;
    modeBarEl.innerHTML='';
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
    const detailLine=`${esc(codeMeta)} · ${esc(s.w)} × ${esc(s.h)} cm · <span class="res-st${isAvail?' is-ok':' is-out'}">${esc(st)}</span>`;
    return`<article class="cat-card res-card${on?' is-picked':''}${isAvail?'':' is-unavail'}" data-slab="${esc(s.c)}" role="button" tabindex="0" aria-label="View ${esc(s.n)} (${esc(s.c)})"><div class="res-card-media"><div class="cat-card-bg ${stoneBgClass(s)}"${stoneBgStyle(s)} role="img" aria-label="${esc(s.n)}"></div></div><div class="res-card-info"><div class="res-card-top"><h3>${esc(s.n)}</h3><button type="button" class="res-pick-btn${on?' is-on':''}" data-pick="${esc(s.c)}" aria-pressed="${on}">${on?'✓ Selected':(isAvail?'+ Select':'+ Request')}</button></div><p class="res-card-meta">${detailLine}</p></div></article>`;
  }).join('');

  const n=S.sel.length;
  const selEl=$('#resSel');
  if(selEl){
    selEl.innerHTML=n
      ?`<strong>${n} material${n===1?'':'s'} selected</strong> <span class="mu">· ${esc(S.sel.map(s=>s.n).join(', '))}</span>`
      :`<strong>No materials selected</strong> <span class="mu">· Select any matched slab to inquire</span>`;
  }
}

export function initMatcherListeners() {
(()=>{
  const stage=$('#revCropStage'),lens=$('#revLens'),resetBtn=$('#revCropReset'),autoBtn=$('#revCropAuto'),scanBtn=$('#revScanNowBtn'),timerEl=$('#revScanTimer');
  if(!stage||!lens)return;
  const MIN=0.14;
  let mode=null,startX=0,startY=0,startCrop=null,rect=null,didDrag=false;
  let autoScanInterval=null,autoScanSecs=0,isScanningInReview=false;

  function cancelAutoScan(){
    if(autoScanInterval){clearInterval(autoScanInterval);autoScanInterval=null;}
    autoScanSecs=0;
    if(timerEl){timerEl.hidden=true;timerEl.innerHTML='';}
  }

  function scheduleAutoScan(){
    cancelAutoScan();
    if(isScanningInReview)return;
    const revView=$('#review');
    if(!revView||!revView.classList.contains('on'))return;
    autoScanSecs=5;
    const renderTimer=()=>{
      if(!timerEl)return;
      timerEl.hidden=false;
      timerEl.innerHTML=`Auto-scanning in <b>${autoScanSecs}s</b> · <button type="button" class="rev-timer-cancel" id="revCancelAutoBtn">Cancel</button>`;
      const cBtn=$('#revCancelAutoBtn');
      if(cBtn)cBtn.onclick=(ev)=>{ev.stopPropagation();cancelAutoScan();updateCropHint('Frame locked · click Scan stone now when ready');};
    };
    renderTimer();
    autoScanInterval=setInterval(()=>{
      autoScanSecs--;
      if(autoScanSecs<=0){
        cancelAutoScan();
        triggerStoneScan();
      }else{
        renderTimer();
      }
    },1000);
  }

  async function triggerStoneScan(){
    if(isScanningInReview)return;
    cancelAutoScan();
    isScanningInReview=true;
    S.matches=null;
    lens.classList.add('is-scanning');
    if(scanBtn){scanBtn.disabled=true;scanBtn.textContent='Isolating stone surface…';}
    // Wait briefly for AI stone auto-locator + TV/obstacle exclusion mask if still running
    if(pendingLocateJob&&!S.aiLocate){
      updateCropHint('Isolating natural stone & excluding non-stone objects…');
      await Promise.race([pendingLocateJob,new Promise(r=>setTimeout(r,3800))]);
    }
    const stopLaser=startVeinLaserScan($('#revImg'),S.crop,$('#revScanCanvas'),S.excludeBoxes||[],S.userCropped?null:(S.stonePolygon||null));
    if(scanBtn){scanBtn.textContent='Sampling veins & eyedropping colors…';}
    updateCropHint((S.excludeBoxes&&S.excludeBoxes.length)?'Excluding non-stone objects · eyedropping slab base & vein colors…':'Tracing stone veins & automatically eyedropping slab base & vein colors…');
    try{
      const scanPromise=runAutoMatch();
      // Keep the vein-tracing laser + auto-eyedropper sequence visible for at least 2.1s
      await Promise.all([scanPromise,new Promise(r=>setTimeout(r,2100))]);
    }finally{
      stopLaser();
      isScanningInReview=false;
      lens.classList.remove('is-scanning');
      if(scanBtn){scanBtn.disabled=false;scanBtn.textContent='Scan stone now →';}
    }
    go('results');
  }

  function onDown(e){
    if(isScanningInReview)return;
    cancelAutoScan();
    const h=e.target.closest('[data-handle]');
    mode=h?h.dataset.handle:'move';
    didDrag=false;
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
    if(Math.abs(dx)>0.004||Math.abs(dy)>0.004)didDrag=true;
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
    updateCropHint('Positioning stone focus frame…');
  }
  function onUp(e){
    if(!mode)return;
    mode=null;
    try{lens.releasePointerCapture(e.pointerId)}catch{}
    if(didDrag){
      updateCropHint('Stone surface framed — scanning veins, color & gradient');
      scheduleAutoScan();
    }
  }
  lens.addEventListener('pointerdown',onDown);
  window.addEventListener('pointermove',onMove);
  window.addEventListener('pointerup',onUp);
  window.addEventListener('pointercancel',onUp);
  if(scanBtn){
    scanBtn.addEventListener('click',()=>triggerStoneScan());
  }
  $('#replace')?.addEventListener('click',cancelAutoScan);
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
$('#pick').onclick=$('#replace').onclick=()=>$('#file').click();
$('#snap').onclick=()=>$('#cam').click();
$('#file').onchange=e=>{pick(e.target.files[0]);e.target.value=''};$('#cam').onchange=e=>{pick(e.target.files[0]);e.target.value=''};
const dz=$('#drop');
['dragover','dragenter'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('hot')}));
['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('hot')}));
dz.addEventListener('drop',e=>pick(e.dataTransfer.files[0]));dz.onclick=()=>$('#file').click();
$('#resAvailBar')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-avail-filter]');
  if(!btn)return;
  S.matchAvailOnly=btn.dataset.availFilter==='avail';
  renderRes();
});
$('#resMatchModeBar')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-match-mode]');
  if(!btn)return;
  S.matchMode=btn.dataset.matchMode||'overall';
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
}
