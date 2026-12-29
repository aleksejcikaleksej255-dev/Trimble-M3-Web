/* Display-only cue for current F01 work; native geometry and cameras stay authoritative. */
(() => {
 const prior=window.fieldOrder;
 if(!prior?.update)throw Error('F01 field order must load before wayfinding');
 const ids=['K2','K3','K4'],stations=['K1','K4'];
 const getContext=()=>window.__shell?.getWorldContext?.();
 const enabled=c=>c?.mission==='F01'&&c.mode!=='pro'&&c.started&&!c.accepted&&stations.includes(c.stationId)&&ids.includes(c.guided?.targetId);
 const same=(a,b)=>a?.projectId===b?.projectId&&a?.stationId===b?.stationId&&a?.guided?.targetId===b?.guided?.targetId;
 let serial=0,frame=0,active=null;
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const unit=v=>{const d=Math.hypot(...v);return d>1e-9?v.map(x=>x/d):[0,0,0]};
 function project(camera,target,aspect) {
  if(!camera||!Array.isArray(target)||!(aspect>0))return null;
  // Same lookAt basis + min horizontal / max vertical FOV as renderer-final.mjs.
  const back=unit(sub(camera.position,camera.target)),delta=sub(target,camera.position);
  let right=unit(cross([0,0,1],back));if(Math.hypot(...right)<.1)right=unit(cross([0,1,0],back));
  const up=cross(back,right),depth=-dot(back,delta),side=dot(right,delta),rise=dot(up,delta);
  const half=Math.min(105*Math.PI/360,Math.max((camera.fov||53)*Math.PI/360,Math.atan(Math.tan((camera.position[2]<4?49:62)*Math.PI/360)/aspect)));
  return {x:depth>0?side/(depth*Math.tan(half)*aspect):null,y:depth>0?-rise/(depth*Math.tan(half)):null,depth,side,rise};
 }
 function screen(p,w,h) {
  const x=p.x===null?null:p.x*w/2,y=p.y===null?null:p.y*h/2;
  if(p.depth>0&&Math.abs(x)<w/2-12&&Math.abs(y)<h/2-12)return {x:x+w/2,y:y+h/2,label:'',inView:true};
  const behind=p.depth<=0;
  let dx=behind?p.side:x,dy=behind?0:y;
  if(Math.abs(dx)+Math.abs(dy)<1e-8)return {x:w/2,y:44,label:'цель позади',inView:false};
  const f=Math.max(Math.abs(dx)/Math.max(1,w/2-42),Math.abs(dy)/Math.max(1,h/2-42),1e-8);
  dx/=f;dy/=f;
  const horizontal=Math.abs(dx)/Math.max(1,w)>Math.abs(dy)/Math.max(1,h);
  const dir=behind?(dx>0?'сзади справа':'сзади слева'):horizontal?(dx>0?'справа':'слева'):(dy>0?'ниже':'выше');
  return {x:dx+w/2,y:dy+h/2,label:dir,inView:false};
 }
 function clear(){
  ++serial;cancelAnimationFrame(frame);frame=0;
  if(active){active.marker.remove();active=null;}
 }
 async function showCurrent(context,button) {
  clear();const token=serial,site=window.GeoCareerSite3D;
  if(!enabled(context)||!site?.ready||!site.openOverview())return;
  try {
   // Actual pinned physical placement (not a fabricated map point or catalog-only marker).
   const mod=await import('./src/career-optical-live-reference/target-placement.mjs');
   if(serial!==token||!same(context,getContext())||!site.isOverviewOpen())return;
   const physical=mod.fromPinnedCore(window.CareerF01,context.stationId,{mission:'F01',coreCommit:mod.CORE});
   const target=physical.find(p=>p.node.targetId===context.guided.targetId);
   if(!target||!Array.isArray(target.center))throw Error('Нет физической призмы для текущей задачи');
   const canvas=document.querySelector('.cs-site3d.is-overview .cs-site3d-canvas');
   if(!canvas)throw Error('Обзор ещё не открылся');
   const marker=document.createElement('div');marker.className='f01-waypoint';
   marker.setAttribute('role','status');marker.setAttribute('aria-live','polite');
   const ring=document.createElement('span');ring.className='f01-waypoint-ring';ring.setAttribute('aria-hidden','true');
   const text=document.createElement('b');marker.append(ring,text);canvas.parentElement.append(marker);
   active={marker,canvas,text,context,center:target.center,id:target.node.targetId};
   let last=0;
   function tick(t){
    if(!active)return;
    const c=getContext();
    if(!enabled(c)||!same(context,c)||!site.isOverviewOpen()||!canvas.isConnected){clear();return;}
    if(t-last>70){
     last=t;const camera=site.getObserverCamera?.(),w=canvas.clientWidth,h=canvas.clientHeight;
     if(w&&h&&camera){
      const p=project(camera,active.center,canvas.width/canvas.height);
      if(p){
       const s=screen(p,w,h),label=active.id+' · '+(s.inView?'призма':s.label);
       marker.style.left=s.x+'px';marker.style.top=s.y+'px';marker.classList.toggle('outside',!s.inView);
       marker.classList.toggle('near-top',s.y<58);marker.classList.toggle('near-right',s.x>w-120);marker.classList.toggle('near-left',s.x<120);
       if(text.textContent!==label)text.textContent=label;
       marker.hidden=false;
      }
     }
    }
    frame=requestAnimationFrame(tick);
   }
   frame=requestAnimationFrame(tick);
  } catch(e) {
   if(serial===token){clear();if(site.isOverviewOpen())site.closeOverview();if(button?.isConnected)button.focus();}
   console.warn('F01 point guide: '+e.message);
  }
 }
 function update(context,head,footer) {
  prior.update(context,head,footer);
  if(active&&(!enabled(context)||!same(context,active.context)))clear();
  const old=footer?.querySelector('.f01-find-point');
  if(!enabled(context)){old?.remove();return;}
  const row=footer?.querySelector('.cs-guided-row');
  if(!row)return;
  let b=old;
  if(!b){b=document.createElement('button');b.type='button';b.className='f01-find-point';row.insertBefore(b,row.querySelector('.cs-guided-action')||null);}
  const id=context.guided.targetId;
  b.textContent='Показать '+id;b.setAttribute('aria-label','Показать физическую призму '+id+' на площадке');
  b.onclick=()=>showCurrent(context,b);
 }
 window.fieldOrder=Object.freeze({...prior,update});
 window.f01Wayfinding=Object.freeze({project,screen,enabled});
})();
