/* E02 presentation only. Reuse E01 actual camera projection; no ray/grade/state writes. */
import {modeAllowsCue,modeAllowsLandmark,exteriorProject,cuePosition,compass} from './e01-field.mjs';
const order=['MEAS_LEFT_ROAD','MEAS_LEFT_BEAM','MEAS_RIGHT_ROAD','MEAS_RIGHT_BEAM','MEAS_RIGHT_ROAD','MEAS_RIGHT_BEAM'];
const labels=['Левая · покрытие','Левая · низ балки','Правая · покрытие','Правая · низ балки','Повтор · правая · покрытие','Повтор · правая · низ балки'];
const cssUrl=new URL('./e02-field.css', import.meta.url).href;
const create=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
function css(doc){if(!doc.querySelector('link[data-e02-field]')){const link=doc.createElement('link');link.rel='stylesheet';link.href=cssUrl;link.dataset.e02Field='';doc.head.append(link);}}
export function enableE02InstrumentLayout(){document.documentElement.dataset.e02Native='';css(document);}
const text=(el,str)=>el.textContent=str;
const valid=o=>Boolean(o&&o.focused&&o.edmMode==='NP'&&o.stationId==='ST1'&&o.kind==='meas'&&o.valid!==false&&o.accepted!==false&&(o.assetId===undefined||o.assetId==='e02-playable'));
// The educational order does not grade: only actual rows matching the requested six successive observations advance it.
// A future validated engine may expose a next step index, but never trust a separate synthetic target ID.
export function e02CurrentTarget(state){
  const phase=state?.e02?.phase;
  if(state?.passed||phase&&phase!=='observe')return null;
  const rows=Array.isArray(state?.e02?.validObservations)?state.e02.validObservations:state?.observations||[];
  let i=0;const seen=new Set();
  for(const o of rows){if(!valid(o)||typeof o.id!=='string'||seen.has(o.id))continue;seen.add(o.id);if(o.nodeName===order[i])i++;}
  if(i>=order.length)return null;
  return {id:order[i],label:labels[i],index:i,beam:order[i].endsWith('BEAM'),right:order[i].includes('RIGHT'),repeat:i>=4};
}
function stageText(q,blocked,phase){
  if(!q){
    if(phase==='accepted')return 'Задание принято. Следующее задание откроет карьерный маршрут.';
    if(phase==='await-transfer')return 'Проверка расчёта завершена. Оформите рабочий проект Nikon, выгрузите и проверьте восстановление по заданию. Без подтверждения передачи зачёта нет.';
    return 'Наблюдения по маршруту собраны. Проверьте пары, повтор и расчёт по журналу. Зачёт выдаёт только проверка миссии.';
  }
  if(blocked)return 'Фургон перекрывает правую полосу. Не записывайте показание — дождитесь свободной линии визирования.';
  if(q.beam)return (q.repeat?'Повтор: вновь проверьте нижнюю грань над той же меткой. ':'Ведите по визиру вертикально вниз, чтобы поднять трубу до нижней грани балки. Сохраните ГК замера покрытия. ')+'Не верхний фланец. В окуляре доведите перекрестие и резкость; MSR2.';
  return (q.repeat?'Независимый повтор: снова наведитесь на контрольную метку покрытия. ':'Найдите контрольную жёлтую метку прямо под балкой. ')+'Визир — грубо, окуляр — точно; фокус, MSR2.';
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
// GLB actual source, baked E,Z,-N with explicit translation if present. Road mark is small horizontal painted primitive.
// Beam cue uses physical underside directly above that real mark, not a guessed coordinate or a synthetic ray target.
export function e02BakedLandmarks(glb,offset=[0,0,0]){
  const raw={};for(const id of new Set(order)){
    const nodes=glb.nodes.filter(n=>n.name===id);if(nodes.length!==1)continue;const n=nodes[0],ni=glb.nodes.indexOf(n);
    if(n.matrix||n.rotation||n.scale||glb.nodes.some(x=>x.children?.includes(ni)))continue;
    const b=glb.meshes[n.mesh]?.primitives.map(p=>glb.accessors[p.attributes.POSITION]).filter(a=>a?.min?.length===3&&a?.max?.length===3).map(a=>({min:a.min.map((x,j)=>x+(n.translation?.[j]||0)),max:a.max.map((x,j)=>x+(n.translation?.[j]||0))}));
    if(b?.length)raw[id]=b;
  }
  const out={};for(const side of ['LEFT','RIGHT']){
    const road='MEAS_'+side+'_ROAD',beam='MEAS_'+side+'_BEAM',marks=raw[road],undersides=raw[beam];
    if(!marks)continue;
    const p=marks.filter(a=>Math.abs(a.max[1]-a.min[1])<.01&&a.max[0]-a.min[0]>.05&&a.max[2]-a.min[2]>.05).sort((a,b)=>(a.max[0]-a.min[0])*(a.max[2]-a.min[2])-(b.max[0]-b.min[0])*(b.max[2]-b.min[2]))[0];
    if(!p)continue;
    const x=(p.min[0]+p.max[0])/2,z=(p.min[2]+p.max[2])/2,y=p.max[1];
    out[road]=[x+offset[0],-z+offset[1],y+offset[2]];
    const low=undersides?.filter(a=>x>=a.min[0]&&x<=a.max[0]&&z>=a.min[2]&&z<=a.max[2]).sort((a,b)=>a.min[1]-b.min[1])[0];
    if(low)out[beam]=[x+offset[0],-z+offset[1],low.min[1]+offset[2]];
  }return out;
}
async function loadLandmarks(spec,root){
  const a=spec.assets.find(x=>x.id==='e02-playable');if(!a)return {};
  const r=await fetch(new URL(a.file,root));if(!r.ok)return {};
  const ab=await r.arrayBuffer(),dv=new DataView(ab);if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(16,true)!==0x4e4f534a)return {};
  const glb=JSON.parse(new TextDecoder().decode(new Uint8Array(ab,20,dv.getUint32(12,true))));return e02BakedLandmarks(glb,a.positionENU);
}
export function mountE02Field({host,missionId,spec,state,viewer,root,mode,isOccluded}){
  if(missionId!=='E02')return;
  const actualMode=mode||new URLSearchParams(location.search).get('mode')||'training',eroot=host.querySelector('.ecm-root');
  eroot.dataset.e02Field='';css(document);
  const current=()=>modeAllowsCue(actualMode)?e02CurrentTarget(state):null;
  const blocked=q=>Boolean(q?.right&&(state.e02?.occlusion?.on??isOccluded?.()));
  window.__e02Wayfinding={current,blocked,mode:actualMode};
  const showCue=modeAllowsCue(actualMode);
  if(!modeAllowsLandmark(actualMode))return;
  const landmark=()=>e02CurrentTarget(state);
  const stage=host.querySelector('#ecmStage'),canvas=host.querySelector('#ecmWorldCanvas'),sms=host.querySelector('.ecm-sms-text'),orderDlg=host.querySelector('#ecmOrderDlg'),bar=host.querySelector('.ecm-topbar>.ecm-group:last-child');
  const intro=create('p','e02-intro');text(intro,'Прибор → MSR2. Снимите покрытие и низ балки в одной вертикали слева, затем справа. Правую пару снимите независимо ещё раз. Если фургон перекрыл луч — дождитесь проезда.');if(showCue)sms.append(intro);
  const note=create('p','e02-order-note');text(note,'Почему нужны пары: просвет — разность высот нижней грани и покрытия строго под ней. Не вычитайте отметки разных полос. Пересъёмка справа проверяет, повторяется ли результат. Табличка и размер балки не заменяют измерение.');
  const ol=orderDlg.querySelector('ol');if(showCue)orderDlg.insertBefore(note,ol);
  const sketch=document.createElementNS('http://www.w3.org/2000/svg','svg');sketch.setAttribute('viewBox','0 0 360 180');sketch.setAttribute('role','img');sketch.setAttribute('aria-label','Две вертикальные пары: покрытие и нижняя грань балки строго над ним. Правую пару повторить.');sketch.innerHTML=`<rect width="360" height="180" fill="#0a141c"/><text x="12" y="17" fill="#b9c9d2" font-size="11">Вид поперёк проезда · условно, без размеров</text><rect x="34" y="34" width="292" height="24" rx="2" fill="#8b9b9d"/><path d="M34 58H326" stroke="#63e3cd" stroke-width="3"/><text x="180" y="52" text-anchor="middle" fill="#172b33" font-weight="700" font-size="11">НИЖНЯЯ грань · не верх балки</text><rect x="34" y="135" width="292" height="14" fill="#5b6260"/><path d="M105 63V133M255 63V133" stroke="#f1cd73" stroke-width="2" stroke-dasharray="5 4"/><g fill="#f1cd73"><circle cx="105" cy="58" r="4"/><circle cx="105" cy="135" r="4"/><circle cx="255" cy="58" r="4"/><circle cx="255" cy="135" r="4"/></g><text x="105" y="164" fill="#c6d6d9" font-size="11" text-anchor="middle">Левая полоса</text><text x="255" y="164" fill="#f1cd73" font-size="11" text-anchor="middle">Правая · повторить</text><text x="180" y="124" fill="#c6d6d9" font-size="10" text-anchor="middle">покрытие прямо под балкой</text>`;orderDlg.insertBefore(sketch,showCue?note:ol);
  const manual=create('li','e02-order-note');text(manual,'Подсказка в широком визире показывает область реальной метки или нижней грани, не точное место измерения. Перетяните изображение к центру, затем доведите точное наведение и резкость вручную в окуляре, нажмите MSR2.');if(showCue)ol.insertBefore(manual,ol.children[1]);
  const btn=create('button','ecm-btn e02-show');btn.type='button';text(btn,'Показать ориентир');bar.append(btn);
  const orient=create('div','e02-orient'),heading=create('div','e02-heading'),marker=create('div','e02-world-marker'),ring=create('i','e02-world-ring'),title=create('b','e02-world-title');marker.append(ring,title);orient.append(heading,marker);stage.append(orient);
  const card=create('div','ecm-card e02-step-card'),h=create('h4','e02-step-title'),body=create('p','e02-step-text');card.append(h,body);if(showCue)host.querySelector('#tab-journal').prepend(card);
  let points={};loadLandmarks(spec,root).then(x=>{points=x;update();}).catch(()=>{});
  btn.addEventListener('click',()=>{host.querySelector('#ecmBtnOverview').click();host.querySelector('#ecmSms').hidden=true;requestAnimationFrame(update);});
  function update(){if(!host.isConnected)return;
    const q=landmark(),occluded=blocked(q);text(h,q?`${q.index+1} / 6 · ${q.label}`:'Следующий шаг · журнал');text(body,stageText(q,occluded,state.e02?.phase));
    const c=viewer.getCamera(),w=canvas.clientWidth,v=canvas.clientHeight;const looking=compass(sub(c.target,c.position));text(heading,'Взгляд: '+looking+(q?' · '+(occluded?'фургон перекрывает луч':q.label):' · следуйте заданию'));
    btn.disabled=!q;
    if(!q||occluded||!points[q.id]||!w||!v||!stage.classList.contains('mode-overview')){marker.hidden=true;return;}
    const pos=cuePosition(exteriorProject(points[q.id],c,w,v),w,v);if(!pos){marker.hidden=true;return;}
    marker.hidden=false;marker.classList.toggle('outside',!pos.inside);marker.style.left=pos.x+'px';marker.style.top=pos.y+'px';ring.style.transform=pos.inside?'':`scale(.7) rotate(${Math.atan2(pos.y-v/2,pos.x-w/2)}rad)`;
    text(title,q.label+(q.beam?' · снизу':'')+(pos.direction?' · '+pos.direction:''));title.style.setProperty('--shift',Math.min(0,w-pos.x-title.offsetWidth-34)+'px');
  }
  const pulse=setInterval(()=>{if(!host.isConnected){clearInterval(pulse);return;}update();},250);requestAnimationFrame(update);
}
const cached=new WeakMap();
function visible(n){for(let q=n;q;q=q.parent)if(q.visible===false)return false;return true;}
function pointsFromWorld(world){
  if(cached.has(world))return cached.get(world);const T=window.THREE;if(!T)return {};const meshes={};world.scene.updateMatrixWorld(true);
  world.scene.traverse(n=>{if(n.isMesh&&n.userData.assetId==='e02-playable'&&order.includes(n.name)&&visible(n)){if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();const b=n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld);(meshes[n.name]??=[]).push(b);}});
  const result={};for(const side of ['LEFT','RIGHT']){
    const road='MEAS_'+side+'_ROAD',beam='MEAS_'+side+'_BEAM';const marks=(meshes[road]||[]).filter(a=>a.max.y-a.min.y<.01&&a.max.x-a.min.x>.05&&a.max.z-a.min.z>.05).sort((a,b)=>(a.max.x-a.min.x)*(a.max.z-a.min.z)-(b.max.x-b.min.x)*(b.max.z-b.min.z));if(!marks.length)continue;
    const mark=marks[0].getCenter(new T.Vector3());mark.y=marks[0].max.y;result[road]=mark;
    const low=(meshes[beam]||[]).filter(a=>mark.x>=a.min.x&&mark.x<=a.max.x&&mark.z>=a.min.z&&mark.z<=a.max.z).sort((a,b)=>a.min.y-b.min.y)[0];if(low)result[beam]=new T.Vector3(mark.x,low.min.y,mark.z);
  }
  if(Object.keys(result).length===4)cached.set(world,result);return result;
}
function titleBox(g,w,title,color='#ffdc78'){
  const size=Math.max(11,Math.min(16,w/27));g.font=`700 ${size}px system-ui`;g.shadowBlur=0;g.textAlign='left';g.textBaseline='top';const ww=Math.min(w-12,g.measureText(title).width+14);g.fillStyle='#172c37ed';g.fillRect(6,5,ww,size+10);g.strokeStyle=color;g.lineWidth=1;g.strokeRect(6,5,ww,size+10);g.fillStyle='#fff5cf';g.fillText(title,12,10,ww-12);
}
export function drawE02WideCue(g,w,h,world,cfg,fovDeg){
  if(cfg?.missionId!=='E02'||fovDeg!==46||g.canvas.id!=='nfEye')return;
  let guide;try{guide=parent.__e02Wayfinding;}catch{return;}if(!modeAllowsCue(guide?.mode))return;
  const q=guide.current?.();if(!q)return;
  if(guide.blocked?.(q)){g.save();titleBox(g,w,'Фургон · дождитесь свободного луча','#e9a47e');g.restore();return;}
  const point=pointsFromWorld(world)[q.id],cam=world.camera;if(!point||!cam)return;
  const d=point.clone().applyMatrix4(cam.matrixWorldInverse),p=point.clone().project(cam),pos=cuePosition({x:p.x,y:p.y,side:d.x,rise:d.y,depth:-d.z},w,h);if(!pos)return;
  g.save();g.strokeStyle=g.fillStyle='#ffdc78';g.shadowColor='#18282c';g.shadowBlur=2;g.lineWidth=Math.max(2,w/300);
  if(pos.inside){const r=Math.max(13,Math.min(26,w*.046));g.setLineDash([4,3]);g.beginPath();g.arc(pos.x,pos.y,r,0,Math.PI*2);g.stroke();g.setLineDash([]);}
  else{g.save();g.translate(pos.x,pos.y);g.rotate(Math.atan2(pos.y-h/2,pos.x-w/2));g.beginPath();g.moveTo(12,0);g.lineTo(-8,-8);g.lineTo(-8,8);g.closePath();g.fill();g.restore();}
  titleBox(g,w,q.label+(pos.direction?' · '+pos.direction:''));g.restore();
}
