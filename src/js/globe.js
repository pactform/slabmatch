import { $, $$ } from './utils.js';
import { ensureGlobeData } from './state.js';

let aboutGlobeReady=false;
export function initAboutGlobe(){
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
