/* E01-only field aids; read-only scene projection and manual guidance. */
const ids=['MEAS_U0_LEFT','MEAS_U0_RIGHT','MEAS_U2_LEFT','MEAS_U2_RIGHT'];
const labels=['u=0 · левая стойка','u=0 · правая стойка','u=2 · выступ ограждения','u=2 · правая направляющая'];
const directions=['север','северо-восток','восток','юго-восток','юг','юго-запад','запад','северо-запад'];
export const modeAllowsCue=mode=>mode==='training';
export const modeAllowsLandmark=mode=>mode==='training'||mode==='practice'||mode==='pro';
export function currentTarget(state){
  const epoch=state?.e01?.epoch;
  if(state?.e01?.phase && !['before','after'].includes(state.e01.phase))return null;
  const rows=(state?.observations||[]).filter(o=>(!epoch||o.epoch===epoch)&&o.kind==='meas'&&o.focused&&o.edmMode==='NP');
  const id=ids.find(name=>!rows.some(o=>o.nodeName===name));
  return id?{id,label:labels[ids.indexOf(id)],epoch}:null;
}
const cssUrl=new URL('./e01-field.css', import.meta.url).href;
function css(doc){if(!doc.querySelector('link[data-e01-field]')){const link=doc.createElement('link');link.rel='stylesheet';link.href=cssUrl;link.dataset.e01Field='';doc.head.append(link);}}
export function enableInstrumentLayout(){document.documentElement.dataset.e01Native='';css(document);}
const text=(el,str)=>el.textContent=str;
const create=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
const deg=Math.PI/180;
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>v.map(x=>x/Math.max(1e-10,Math.hypot(...v)));
export function compass(d){return directions[(Math.round(Math.atan2(d[0],d[1])/deg/45)+8)%8];}
// Match the exact exterior renderer's adaptively clamped vertical FOV; ENU Z up.
export function exteriorProject(p,c,w,h){
  const fwd=norm(sub(c.target,c.position)),right=norm(cross(fwd,[0,0,1])),up=cross(right,fwd),d=sub(p,c.position),depth=dot(d,fwd),side=dot(d,right),rise=dot(d,up),a=w/h;
  const vfov=Math.min(105*deg,Math.max((c.fov||53)*deg,2*Math.atan(Math.tan((c.position[2]<4?49:62)*deg/2)/a)));
  return {x:side/(Math.tan(vfov/2)*a*Math.max(1e-9,depth)),y:rise/(Math.tan(vfov/2)*Math.max(1e-9,depth)),side,rise,depth};
}
export function cuePosition(project,w,h){
  const {x,y,side,rise,depth}=project;
  const front=depth>0,inside=front&&Math.abs(x)<.87&&Math.abs(y)<.82;
  if(inside)return {x:(x+1)*w/2,y:(1-y)*h/2,inside,direction:''};
  const dx=front?x:side,dy=front?-y:0;
  if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
  const fac=Math.max(Math.abs(dx)/.82,Math.abs(dy)/.72,1e-8),nx=dx/fac,ny=dy/fac;
  const direction=!front?(dx>=0?'сзади справа':'сзади слева'):Math.abs(dx)>Math.abs(dy)?(dx>=0?'справа →':'← слева'):(dy>=0?'ниже ↓':'↑ выше');
  return {x:(1+nx)*w/2,y:(1+ny)*h/2,inside:false,direction};
}
// The original GLB is baked ENU in glTF (E,Z,-N); pick broad upright existing member.
// Explicit GLB translation supported; unknown rotated/matrix hierarchy hides cue rather than guessing.
export function bakedCentres(glb,offset=[0,0,0]){
  const out={};
  for(const name of ids){
    const nodes=glb.nodes.filter(n=>n.name===name);
    if(nodes.length!==1)continue;
    const n=nodes[0],i=glb.nodes.indexOf(n);
    if(n.matrix||n.rotation||n.scale||glb.nodes.some(p=>p.children?.includes(i)))continue;
    const acc=glb.meshes[n.mesh]?.primitives.map(p=>glb.accessors[p.attributes.POSITION]).filter(a=>a?.min?.length===3&&a?.max?.length===3).sort((a,b)=>(b.max[1]-b.min[1])-(a.max[1]-a.min[1]))[0];
    if(!acc)continue;
    const m=acc.min.map((x,j)=>(x+acc.max[j])/2+(n.translation?.[j]||0));out[name]=[m[0]+offset[0],-m[2]+offset[1],m[1]+offset[2]];
  }
  return out;
}
async function loadCentres(spec,root,epoch){
  const asset=spec.assets.find(a=>a.id===(epoch==='after'?'e01-after-playable':'e01-playable'));if(!asset)return {};
  const r=await fetch(new URL(asset.file,root));if(!r.ok)return {};
  const ab=await r.arrayBuffer(),dv=new DataView(ab);if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(16,true)!==0x4e4f534a)return {};
  const data=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,20,dv.getUint32(12,true))));
  return bakedCentres(data,asset.positionENU);
}
export function mountE01Field({host,missionId,spec,state,viewer,hi,root,mode}){
  if(missionId!=='E01')return;
  const actualMode=mode||new URLSearchParams(location.search).get('mode')||'training';
  const eroot=host.querySelector('.ecm-root'),stage=host.querySelector('#ecmStage'),canvas=host.querySelector('#ecmWorldCanvas');
  eroot.dataset.e01Field='';css(document);
  // Read only presentation state; not a new game/observation API.
  const current=()=>modeAllowsCue(actualMode)?currentTarget(state):null;
  window.__e01Wayfinding={current, mode:actualMode};
  const showCue=modeAllowsCue(actualMode);
  if(!modeAllowsLandmark(actualMode))return;
  const landmark=()=>currentTarget(state);
  const sms=host.querySelector('.ecm-sms-text'),order=host.querySelector('#ecmOrderDlg'),bar=host.querySelector('.ecm-topbar>.ecm-group:last-child');
  const intro=create('p','e01-intro');text(intro,'Проверьте чистый проезд у двух поперечников. Откройте прибор; в широком визире найдите внутреннюю сторону стойки, в окуляре доведите перекрестие и резкость. MSR2 — без отражателя.');if(showCue)sms.append(intro);
  const list=order.querySelector('ol');const manual=create('li','e01-manual');text(manual,'Подсказка в широком визире ведёт к нужной стойке, но не отмечает точную кромку. Стрелка показывает сторону поворота: ведите изображение к середине; затем вручную выберите внутреннюю ограничивающую грань в окуляре, сфокусируйте и нажмите MSR2.');if(showCue)list.insertBefore(manual,list.children[1]);
  const extra=create('p','e01-order-extra');text(extra,'Схема: стоя на ST1, смотрите вдоль оси въезда. u=0 — сечение у ворот, u=2 — следующее внутри. Поперечные координаты v берите из журнала для соответствующей пары, а не косое расстояние. Не измеряйте болты и полотна. После первой сдачи следуйте новому SMS и снимите второй цикл, когда он доступен.');if(showCue)order.insertBefore(extra,list);
  const btn=create('button','ecm-btn e01-show');btn.type='button';text(btn,'Показать ориентир');bar.append(btn);
  const orient=create('div','e01-orient'); const status=create('div','e01-orient-status');const marker=create('div','e01-world-marker'); const ring=create('i','e01-world-ring');const title=create('b','e01-world-title');marker.append(ring,title);orient.append(status,marker);stage.append(orient);
  const centres={};let shown=true;
  for(const epoch of ['before','after'])loadCentres(spec,root,epoch).then(x=>{centres[epoch]=x;update();}).catch(()=>{});
  btn.addEventListener('click',()=>{host.querySelector('#ecmBtnOverview').click();host.querySelector('#ecmSms').hidden=true;shown=true;requestAnimationFrame(update);});
  function update(){
    if(!host.isConnected)return;
    const c=viewer.getCamera(),q=landmark(),w=canvas.clientWidth,h=canvas.clientHeight,looking=compass(sub(c.target,c.position));
    text(status,'Взгляд: '+looking+(q?' · ищем '+q.label:' · следуйте заданию'));
    btn.disabled=!q;
    const real=q&&centres[q.epoch||'before']?.[q.id];
    if(!q||!real||!shown||!w||!h||!stage.classList.contains('mode-overview')){marker.hidden=true;return;}
    const pos=cuePosition(exteriorProject(real,c,w,h),w,h);if(!pos){marker.hidden=true;return;}
    marker.hidden=false;marker.classList.toggle('outside',!pos.inside);marker.style.left=pos.x+'px';marker.style.top=pos.y+'px';ring.style.transform=pos.inside?'':`scale(.7) rotate(${Math.atan2(pos.y-h/2,pos.x-w/2)}rad)`;
    const bounds=marker.querySelector('b');text(title,q.label+(pos.direction?' · '+pos.direction:''));
    const width=Math.min(w-10,Math.max(95,bounds.offsetWidth));title.style.setProperty('--shift',Math.min(0,w-pos.x-width-34)+'px');
  }
  const pulse=setInterval(()=>{if(!host.isConnected){clearInterval(pulse);return;}update();},250);
  requestAnimationFrame(update);
}
const landmarks=new WeakMap();
function visible(n){for(let q=n;q;q=q.parent){if(q.visible===false)return false;}return true;}
function actualLandmark(world,id,epoch){
  let cache=landmarks.get(world);if(!cache){cache=new Map();landmarks.set(world,cache);}
  const key=(epoch||'before')+':'+id, old=cache.get(key);
  if(old&&visible(old.root))return old;
  const T=window.THREE;if(!T)return null;
  const assetId=epoch==='after'?'e01-after-playable':'e01-playable';
  let best=null,span=0,root=null;
  world.scene.updateMatrixWorld(true);
  world.scene.traverse(n=>{
    if(n.name!==id||!n.isMesh||n.userData.assetId!==assetId||!n.geometry||!visible(n))return;
    if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();
    const b=n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld),s=b.max.y-b.min.y;
    if(s>span){span=s;best=b.getCenter(new T.Vector3());root=n;}
  });
  if(best){const entry={point:best,root};cache.set(key,entry);return entry;}return null;
}
export function drawE01WideCue(g,w,h,world,cfg,fovDeg){
  if(cfg?.missionId!=='E01'||fovDeg!==46||g.canvas.id!=='nfEye')return;
  let guide;try{guide=parent.__e01Wayfinding;}catch{return;}
  if(!modeAllowsCue(guide?.mode))return;
  const cue=guide.current?.();if(!cue)return;
  const T=window.THREE, camera=world.camera;if(!T||!camera)return;
  const entry=actualLandmark(world,cue.id,cue.epoch);if(!entry)return;
  const p=entry.point.clone(),relative=p.clone().applyMatrix4(camera.matrixWorldInverse),screen=p.project(camera);
  const pos=cuePosition({x:screen.x,y:screen.y,side:relative.x,rise:relative.y,depth:-relative.z},w,h);if(!pos)return;
  g.save();g.strokeStyle='#ffdc78';g.fillStyle='#ffdc78';g.shadowColor='#18282c';g.shadowBlur=2;g.lineWidth=Math.max(2,w/300);
  if(pos.inside){
    const r=Math.max(12,Math.min(23,w*.046));g.setLineDash([4,3]);g.beginPath();g.arc(pos.x,pos.y,r,0,Math.PI*2);g.stroke();g.setLineDash([]);
  }else{
    const theta=Math.atan2(pos.y-h/2,pos.x-w/2);g.save();g.translate(pos.x,pos.y);g.rotate(theta);g.beginPath();g.moveTo(12,0);g.lineTo(-8,-8);g.lineTo(-8,8);g.closePath();g.fill();g.restore();
  }
  const size=Math.max(11,Math.min(16,w/27));g.font=`700 ${size}px system-ui`;g.shadowBlur=0;g.textAlign='left';g.textBaseline='top';
  const title=cue.label+(pos.direction?' · '+pos.direction:''),ww=Math.min(w-12,g.measureText(title).width+14);
  g.fillStyle='#172c37ed';g.fillRect(6,5,ww,size+10);g.strokeStyle='#ffdc78';g.lineWidth=1;g.strokeRect(6,5,ww,size+10);g.fillStyle='#fff5cf';g.fillText(title,12,10,ww-12);
  g.restore();
}
