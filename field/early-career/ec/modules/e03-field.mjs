/* E03 educational presentation. Physical glass only. No aiming, movement or measurement writes. */
import {modeAllowsCue,modeAllowsLandmark,exteriorProject,cuePosition,compass} from './e01-field.mjs';
import {point} from '../../src/career-live-viewer/math.mjs';
const targets=Object.freeze({
 A:{id:'MEAS_BASE_A_PRISM',asset:'e03-playable',sourceNode:'MEAS_BASE_A_PRISM',label:'База A · призма',material:'PrismGlass'},
 B:{id:'MEAS_BASE_B_PRISM',asset:'e03-playable',sourceNode:'MEAS_BASE_B_PRISM',label:'База B · призма',material:'PrismGlass'},
 partner:{id:'MEAS_PARTNER_PRISM',asset:'e03-prism',sourceNode:'MEAS_PARTNER_PRISM',label:'Напарник · призма',material:'PGls'},
 W1:{id:'MEAS_STAKE_W1',asset:'e03-stake-w1',sourceNode:'MEAS_WITNESS_STAKE',label:'W1 · призма закреплённой риски',material:'StakeGlass'},
 W2:{id:'MEAS_STAKE_W2',asset:'e03-stake-w2',sourceNode:'MEAS_WITNESS_STAKE',label:'W2 · призма закреплённой риски',material:'StakeGlass'}
});
const cssUrl=new URL('./e03-field.css', import.meta.url).href;
const create=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
const text=(el,str)=>el.textContent=str;
function css(doc){if(!doc.querySelector('link[data-e03-field]')){const link=doc.createElement('link');link.rel='stylesheet';link.href=cssUrl;link.dataset.e03Field='';doc.head.append(link);}}
export function enableE03InstrumentLayout(){document.documentElement.dataset.e03Native='';css(document);}
// Authoritative E03 phase/outcome is read, never generated here. The optional choice only selects a teaching locator at ST2.
export function e03CurrentTarget(state,baseChoice='A'){
 const e=state?.e03;if(!e||state.passed)return null;
 if(e.phase==='st1-setup'&&state.stationId==='ST1'){const n=e.baseIds?.length;return n===0?targets.A:n===1?targets.B:null;}
 if(e.phase==='place-w1-w2'&&state.stationId==='ST1')return {...targets.partner,slot:state.stakes?.W1?'W2':'W1',fresh:Boolean(e.lastPartnerObsId)};
 if(e.phase==='st2-setup'&&state.stationId==='ST2')return targets[baseChoice==='B'?'B':'A'];
 if(e.phase==='st2-check'&&state.stationId==='ST2'){
  const slot=e.checkIds?.length===0?'W1':e.checkIds?.length===1?'W2':null;
  return slot&&state.stakes?.[slot]?targets[slot]:null;
 }
 return null;
}
export function e03Instruction(state,baseChoice='A'){
 const e=state?.e03,q=e03CurrentTarget(state,baseChoice),p=e?.phase;
 if(p==='st1-setup')return {title:'ST1 · исходное ориентирование',body:'Наведитесь в широком визире на стеклянную призму '+(q?.id==='MEAS_BASE_B_PRISM'?'B':'A')+'. В окуляре совместите перекрестие и резкость; измерьте в режиме MSR1 (призма). Не на стойку или опору.'};
 if(p==='place-w1-w2'&&q)return {title:'ST1 · выноска '+q.slot,partner:true,body:q.fresh?'Свежий отсчёт на призму в текущем положении есть. Сравните координаты с собственным расчётом. Если совпало — выберите слот '+q.slot+' и подпишите обратный перенос. Если нет — переместите веху и снимите заново.':'Рассчитайте выноску '+q.slot+' в блокноте, выберите её слот, вручную переместите напарника. Лево — от направления A→B, а не от прибора. Наведитесь на стекло призмы, настройте фокус и нажмите MSR1.'};
 if(p==='st2-setup'&&state.stationId!=='ST2')return {title:'Две риски закреплены · смена станции',body:'Выберите ST2 в шапке. Это независимая установка: исходное ориентирование ST1 не заменяет новый контроль.'};
 if(p==='st2-setup')return {title:'ST2 · новая привязка',body:'С новой станции самостоятельно измерьте одну исходную призму A или B. Кнопки A/B ниже меняют лишь учебный ориентир, не поворачивают прибор.',choose:true};
 if(p==='st2-check')return {title:'ST2 · независимый контроль '+(q?.id.endsWith('W2')?'W2':'W1'),body:'Найдите призму реально закреплённой риски. Уточните перекрестие и фокус, снимите MSR1. Старые отсчёты с ST1 не считаются независимой проверкой.'};
 if(p==='report-ready')return {title:'Отчёт · независимый контроль',body:'По новым наблюдениям ST2 вычислите длину между рисками, отстояние от A→B и подтвердите сторону. Заполните результаты сами; акт должен позволить другой бригаде восстановить линию.'};
 if(p==='accepted')return {title:'Задание принято',body:'Акт восстановления и независимый контроль сохранены. Следующее задание откроет карьерный маршрут.'};
 return {title:'Задание · выноски',body:'Следуйте порядку работ. Подсказка появляется только для подтверждённого этапа.'};
}
// True optical GLB mesh bounds in mesh-local space. Only explicit glass nodes with e03Reflector are eligible.
// Renderer provides exact model matrices (including partner movement, stake placement, node transforms and ENU basis).
export function e03OpticalLocal(glb,sourceNode){
 const n=glb?.nodes?.find(x=>x.name===sourceNode&&x.extras?.e03Reflector===true);
 if(!n||n.mesh===undefined)return null;
 const acc=glb.meshes?.[n.mesh]?.primitives?.map(p=>glb.accessors[p.attributes.POSITION]).filter(a=>a?.min?.length===3&&a?.max?.length===3);
 if(!acc?.length)return null;
 const min=[0,1,2].map(j=>Math.min(...acc.map(a=>a.min[j]))),max=[0,1,2].map(j=>Math.max(...acc.map(a=>a.max[j])));
 return min.map((v,j)=>(v+max[j])/2);
}
export function e03ProjectedCentre(renderer,target,meshLocal){
 if(!target||!meshLocal)return null;
 const transform=renderer?.getAssetTransform?.(target.asset),model=transform?.models?.find(x=>x.node===target.sourceNode)?.matrix;
 if(!Array.isArray(model)||model.length!==16||!model.every(Number.isFinite))return null;
 return point(model,meshLocal);
}
async function loadOpticalRegions(spec,root){
 const assets=spec.assets||[],cache=new Map(),out={};
 for(const t of Object.values(targets)){
  const asset=assets.find(a=>a.id===t.asset);if(!asset||!asset.file.includes('-optical.glb'))continue;
  if(!cache.has(asset.file))cache.set(asset.file,(async()=>{const r=await fetch(new URL(asset.file,root));if(!r.ok)return null;const ab=await r.arrayBuffer(),dv=new DataView(ab);if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(16,true)!==0x4e4f534a)return null;return JSON.parse(new TextDecoder().decode(new Uint8Array(ab,20,dv.getUint32(12,true))));})());
  const g=await cache.get(asset.file);const p=e03OpticalLocal(g,t.sourceNode);if(p)out[t.id]=p;
 }return out;
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export function mountE03Field({host,missionId,spec,state,viewer,root,mode}){
 if(missionId!=='E03')return;
 const actualMode=mode||new URLSearchParams(location.search).get('mode')||'training',eroot=host.querySelector('.ecm-root');
 eroot.dataset.e03Field='';css(document);
 // Eliminate the original sample answer placeholders in all modes; preserve actual fields and user's inputs.
 const mark=host.querySelector('#stkMark'),offset=host.querySelector('#calcOff'),pk=host.querySelector('#calcPk');
 if(mark)mark.placeholder='расстояние и сторону обратного переноса';if(offset)offset.placeholder='смещение от базы со знаком';if(pk)pk.placeholder='пикет из задания';
 // Keep design inputs (pickets, baseline, offsets) but do not display a calculated span as an answer.
 for(const li of host.querySelectorAll('#ecmOrderDlg ol li'))if(li.textContent.includes('проверьте длину 5,000 м и отстояние слева'))li.textContent=li.textContent.replace('проверьте длину 5,000 м и отстояние слева','вычислите длину между рисками и отстояние от базы');
 let choice='A';const current=()=>modeAllowsCue(actualMode)?e03CurrentTarget(state,choice):null;
 window.__e03Wayfinding={current,mode:actualMode};
 const showCue=modeAllowsCue(actualMode);
 if(!modeAllowsLandmark(actualMode))return;
 const landmark=()=>e03CurrentTarget(state,choice);
 const stage=host.querySelector('#ecmStage'),canvas=host.querySelector('#ecmWorldCanvas'),sms=host.querySelector('.ecm-sms-text'),order=host.querySelector('#ecmOrderDlg'),bar=host.querySelector('.ecm-topbar>.ecm-group:last-child');
 const intro=create('p','e03-intro');text(intro,'ST1 → измерьте A и B (MSR1). Самостоятельно рассчитайте выноски, вручную направьте напарника и закрепите W1, W2. Затем перейдите на ST2, привяжитесь к базе заново и проверьте обе риски.');if(showCue)sms.append(intro);
 const ol=order.querySelector('ol'),explain=create('p','e03-order-note');text(explain,'Лево и право определяются по ходу A→B: мысленно стойте в A и смотрите на B. Выберите пикет из задания, определите суммарное смещение от базы сами. Калькулятор лишь переводит введённые вами данные в u/v; положение напарника он не меняет.');
 const sketch=document.createElementNS('http://www.w3.org/2000/svg','svg');sketch.setAttribute('viewBox','0 0 360 180');sketch.setAttribute('role','img');sketch.setAttribute('aria-label','Условное направление A к B. Левое смещение от направления хода, отрицательное справа. Без вычисленных выносок.');sketch.innerHTML=`<rect width="360" height="180" fill="#0a141c"/><text x="12" y="17" fill="#b9c9d2" font-size="11">План · условно, без координат выносок</text><path d="M180 148V31" stroke="#63e3cd" stroke-width="3"/><path d="M180 24l-8 12h16z" fill="#63e3cd"/><circle cx="180" cy="148" r="6" fill="#63e3cd"/><circle cx="180" cy="29" r="6" fill="#63e3cd"/><g fill="#d5e9dd" font-weight="700" font-size="14"><text x="191" y="153">A</text><text x="191" y="33">B</text></g><path d="M178 83H74" stroke="#f1cd73" stroke-width="3"/><path d="M68 83l11-8v16z" fill="#f1cd73"/><path d="M182 83H286" stroke="#92a6ad" stroke-width="2"/><path d="M292 83l-11-8v16z" fill="#92a6ad"/><text x="78" y="66" fill="#f1cd73" font-weight="700" font-size="12" text-anchor="middle">ЛЕВО (+)</text><text x="278" y="66" fill="#c6d6d9" font-size="12" text-anchor="middle">ПРАВО (−)</text><text x="180" y="173" fill="#b9c9d2" font-size="10" text-anchor="middle">смотрите вдоль A → B, не от положения прибора</text>`;
 if(showCue){order.insertBefore(sketch,ol);order.insertBefore(explain,ol);}
 const manual=create('li','e03-order-note');text(manual,'При работе с напарником выберите слот W1 или W2. После каждого перемещения требуется новый MSR1 на его настоящую призму. Только после сверки с расчётом закрепляйте риску и подписывайте сторону обратного переноса. При ST2 вновь снимите одну базовую призму, затем обе закреплённые риски.');if(showCue)ol.insertBefore(manual,ol.children[2]||null);
 const btn=create('button','ecm-btn e03-show');btn.type='button';text(btn,'Показать ориентир');bar.append(btn);
 const orient=create('div','e03-orient'),heading=create('div','e03-heading'),marker=create('div','e03-world-marker'),ring=create('i','e03-world-ring'),title=create('b','e03-world-title');marker.append(ring,title);orient.append(heading,marker);stage.append(orient);
 const card=create('div','ecm-card e03-step-card'),h=create('h4','e03-step-title'),body=create('p','e03-step-text'),action=create('div','e03-action');card.append(h,body,action);
 if(showCue){const existing=host.querySelector('#ecmE03Status');if(existing)existing.insertAdjacentElement('beforebegin',card);else host.querySelector('#tab-journal').prepend(card);}
 const partnerBtn=create('button','ecm-btn e03-partner');partnerBtn.type='button';text(partnerBtn,'Команды и слот выноски');action.append(partnerBtn);partnerBtn.onclick=()=>host.querySelector('[data-tab="partner"]')?.click();
 const optA=create('button','ecm-btn e03-base-choice'),optB=create('button','ecm-btn e03-base-choice');for(const opt of [optA,optB])opt.type='button';text(optA,'Ориентир A');text(optB,'Ориентир B');action.append(optA,optB);function pick(which){choice=which;update();try{host.querySelector('#ecmInstFrame')?.contentWindow?.postMessage({type:'e03-guide-repaint'},location.origin);}catch{}}optA.onclick=()=>pick('A');optB.onclick=()=>pick('B');
 let meshLocals={};loadOpticalRegions(spec,root).then(x=>{meshLocals=x;update();}).catch(()=>{});
 btn.addEventListener('click',()=>{host.querySelector('#ecmBtnOverview').click();host.querySelector('#ecmSms').hidden=true;requestAnimationFrame(update);});
 function update(){if(!host.isConnected)return;
  const q=landmark(),ui=e03Instruction(state,choice);text(h,ui.title);text(body,ui.body);partnerBtn.hidden=!ui.partner;optA.hidden=optB.hidden=!ui.choose;optA.setAttribute('aria-pressed',String(choice==='A'));optB.setAttribute('aria-pressed',String(choice==='B'));optA.classList.toggle('active',choice==='A');optB.classList.toggle('active',choice==='B');
  const c=viewer.getCamera(),w=canvas.clientWidth,v=canvas.clientHeight,looking=compass(sub(c.target,c.position));text(heading,'Взгляд: '+looking+(q?' · '+q.label:' · следуйте заданию'));btn.disabled=!q;
  // Use native renderer's current physical matrix; not partnerLocal or canonical calculated W coordinates.
  const p=q&&e03ProjectedCentre(viewer.renderer,q,meshLocals[q.id]);
  if(!q||!p||p[2]<0||!w||!v||!stage.classList.contains('mode-overview')){marker.hidden=true;return;}
  const pos=cuePosition(exteriorProject(p,c,w,v),w,v);if(!pos){marker.hidden=true;return;}
  marker.hidden=false;marker.classList.toggle('outside',!pos.inside);marker.style.left=pos.x+'px';marker.style.top=pos.y+'px';ring.style.transform=pos.inside?'':`scale(.7) rotate(${Math.atan2(pos.y-v/2,pos.x-w/2)}rad)`;text(title,q.label+(pos.direction?' · '+pos.direction:''));title.style.setProperty('--shift',Math.min(0,w-pos.x-title.offsetWidth-34)+'px');
 }
 const pulse=setInterval(()=>{if(!host.isConnected){clearInterval(pulse);return;}update();},250);requestAnimationFrame(update);
}
const meshCache=new WeakMap();
function visible(n){for(let q=n;q;q=q.parent)if(q.visible===false)return false;return true;}
function dynamicGlassCentre(world,q){
 const T=window.THREE;if(!T)return null;let cache=meshCache.get(world);if(!cache){cache=new Map();meshCache.set(world,cache);}
 const key=q.asset+':'+q.id;let meshes=cache.get(key);
 if(!meshes){meshes=[];world.scene.traverse(n=>{
  const u=n.userData||{};
  if(!n.isMesh||u.assetId!==q.asset||u.kind!=='meas'||(n.name!==q.id&&u.nodeName!==q.id))return;
  if(u.e03ReflectorMaterial!==q.material)return;
  meshes.push(n);
 });if(meshes.length)cache.set(key,meshes);}
 const box=new T.Box3();let found=false;
 for(const n of meshes||[]){if(!visible(n)||!n.geometry)continue;if(!n.geometry.boundingBox)n.geometry.computeBoundingBox();box.union(n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld));found=true;}
 return found?box.getCenter(new T.Vector3()):null;
}
function titleBox(g,w,title){const size=Math.max(11,Math.min(16,w/27));g.font=`700 ${size}px system-ui`;g.shadowBlur=0;g.textAlign='left';g.textBaseline='top';const ww=Math.min(w-12,g.measureText(title).width+14);g.fillStyle='#172c37ed';g.fillRect(6,5,ww,size+10);g.strokeStyle='#ffdc78';g.lineWidth=1;g.strokeRect(6,5,ww,size+10);g.fillStyle='#fff5cf';g.fillText(title,12,10,ww-12);}
export function drawE03WideCue(g,w,h,world,cfg,fovDeg){
 if(cfg?.missionId!=='E03'||fovDeg!==46||g.canvas.id!=='nfEye')return;
 let guide;try{guide=parent.__e03Wayfinding;}catch{return;}if(!modeAllowsCue(guide?.mode))return;
 const q=guide.current?.();if(!q)return;
 const p=dynamicGlassCentre(world,q),cam=world.camera;if(!p||!cam)return;
 const d=p.clone().applyMatrix4(cam.matrixWorldInverse),project=p.project(cam),pos=cuePosition({x:project.x,y:project.y,side:d.x,rise:d.y,depth:-d.z},w,h);if(!pos)return;
 g.save();g.strokeStyle=g.fillStyle='#ffdc78';g.shadowColor='#17282c';g.shadowBlur=2;g.lineWidth=Math.max(2,w/300);
 if(pos.inside){const r=Math.max(12,Math.min(22,w*.043));g.setLineDash([4,3]);g.beginPath();g.arc(pos.x,pos.y,r,0,Math.PI*2);g.stroke();g.setLineDash([]);}
 else{g.save();g.translate(pos.x,pos.y);g.rotate(Math.atan2(pos.y-h/2,pos.x-w/2));g.beginPath();g.moveTo(12,0);g.lineTo(-8,-8);g.lineTo(-8,8);g.closePath();g.fill();g.restore();}
 titleBox(g,w,q.label+(pos.direction?' · '+pos.direction:''));g.restore();
}
