import {enterMission} from '../e04/mission-entry.mjs';
import {createF06,applyF06,previewF06,validateCompletedF06} from './f06-engine.mjs';
import {nativePolarSetup,nativePolarRow} from './polar-native-contract.mjs';
import {LAYOUT} from './layout-data.mjs';
import {validateCompletedF03 as verify} from '../ec/modules/engine-06-10.mjs';
const $=q=>document.querySelector(q),frame=$('iframe'),api=window.GeoCareer;
const projectId=new URLSearchParams(location.search).get('careerProject');
const key='geolab.ec1114.career.'+encodeURIComponent(projectId)+'.F06';
const say=v=>$('#msg').textContent=v;
const spec=LAYOUT.F06,pin=LAYOUT.assetPins.F06.sha256;
if(await enterMission(api,projectId,'F06','Сначала завершите проверку пандуса (задание 10).')){
try{
const preState=api.snapshot(projectId).lateReceipts.F03;
let raw=localStorage.getItem(key),s=createF06({projectId,preState},verify);
for(const ev of raw?JSON.parse(raw):[]){
 const result=applyF06(s,ev,verify);
 if(!result.ok)throw Error(result.reason);
 s=result.state;
}
function act(event){
 if(raw!==localStorage.getItem(key)||api.snapshot(projectId).lateReceipts?.F03?.f03Receipt?.hash!==preState.f03Receipt.hash)throw Error('Проект изменён. Обновите страницу');
 const res=applyF06(s,{...event,id:crypto.randomUUID(),seq:s.events.length+1},verify);
 if(!res.ok)throw Error(res.reason);
 const bytes=JSON.stringify(res.state.events);
 localStorage.setItem(key,bytes);
 if(localStorage.getItem(key)!==bytes)throw Error('Журнал не сохранён');
 s=res.state;raw=bytes;render();
}
async function send(){
 if(!validateCompletedF06(s,verify))throw Error('Контрольный журнал не подтверждён');
 await api.acceptLate(projectId,'F06',{missionId:'F06',projectId,storageScope:'career',journal:s});
 say('Задание 11 из 20 принято · участок без покрытия остаётся на контроле');
 const next=await api.nextLate(projectId,'F06');
 if(!window.__geolabNotifyAccepted?.('F06',next,projectId)&&next)location.replace('../production/'+next.toLowerCase()+'.html?careerProject='+encodeURIComponent(projectId));
}
function render(){
 $('#go').hidden=!!s.safetyDecision;
 $('#log').textContent=s.rows.map(r=>r.targetId+' '+r.hitWorld.map(x=>x.toFixed(3)).join('  ')).join('\n');
 $('#work').replaceChildren();
 if(s.passed){send().catch(e=>say(e.message));return}
 if(s.phase!=='report'){say(s.station?'S3 · снято '+s.rows.length+' из 7':'Проезд занят · выберите безопасную установку');return}
 say(s.grade?.summary||'Проверьте баланс земляных работ');
 const result=previewF06(s),labels={commonArea:'Общая площадь, м²',unknownArea:'Нет покрытия, м²',excludedArea:'Исключено, м²',cut:'Выемка, м³',fill:'Насыпь, м³'};
 const work=$('#work');
 const calc=document.createElement('details');
 calc.innerHTML='<summary>Расчёт пересечений по журналу</summary>'+Object.entries(labels).map(([k,label])=>label+' · '+result[k].toFixed(3)).join('<br>');
 work.append(calc);
 const form=document.createElement('form');
 form.innerHTML=Object.entries(labels).map(([k,label])=>'<label>'+label+'<input required inputmode="decimal" name="'+k+'"></label>').join('')+'<select name="decision" required><option value="">Неизмеренный участок…</option><option value="zero">Считать объём нулевым</option><option value="hold-unsurveyed">Оставить до досъёмки</option></select><button class="primary">Передать баланс</button>';
 // Keep the student's submitted values on a failed check, including after reload.
 // These are drafts from this project, never values from the authoritative calculation.
 if(s.submission && !s.passed) {
  for(const key of [...Object.keys(labels),'decision']) {
   const value=s.submission[key]; if(typeof value==='string') form.elements.namedItem(key).value=value;
  }
 }
 form.onsubmit=e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(form));
  act({type:'submit',submission:{...data,unknownDecision:data.decision,preEpoch:'PRE',postEpoch:'POST_1',method:'triangle-intersection',coverage:'common-only',units:'m3',sign:'PRE-minus-POST'}});
 };
 work.append(form);
}
const plan={S3:spec.stationENU.S3,...spec.points};
$('#map').innerHTML='<svg viewBox="0 0 310 204">'+Object.entries(plan).map(([k,[x,y]])=>'<text fill="white" x="'+(8+12*(x-72))+'" y="'+(20+14*(13-y))+'">'+k+'</text>').join('')+'</svg>';
let ready=false;
function open(){frame.src='optics/instruments/focus-6plus-ec.html?ecMission=F06'}
$('#go').onclick=()=>{
 try{act({type:'safe-alternative',authority:'core:approved-safety-plan',stationId:'S3',route:'north-shoulder',noVehicleCrossing:true,geometrySHA256:pin,apronSHA256:'3b17ecd6709351399ed502fdaeb3d934ca2a8a73ef4794194c5d9002595a8a47'});
 open();}catch(err){say(err.message)}
};
window.addEventListener('message',e=>{
 if(e.source!==frame.contentWindow||e.origin!==location.origin)return;
 if(e.data?.type==='ec:ready')frame.contentWindow.postMessage({type:'ec:init',missionId:'F06',stationId:'S3',setupRevision:s.revision||1,
 stationENU:spec.stationENU.S3,originENU:[78,2,0],datumH0:spec.map.datumH0,defaultAz:132,defaultElev:-8,
 assets:[{id:'post',file:'../kit-f06-post-surface.glb'},{id:'lorry',file:'../truck.glb',positionENU:[81,-3,0]}]},location.origin);
 if(e.data?.type==='ec:station-loaded'){
  if(!s.station&&s.phase==='setup')act({type:'setup',...nativePolarSetup('F06','S3',1,0),ack:true});
  ready=true;
 }
 if(e.data?.type==='ec:shot-rejected')say(e.data.reason);
});
window.recordSight=(source,cfg,look,hit,mode)=>{
 try{
  if(!ready||source!==frame.contentWindow||cfg.setupRevision!==s.revision||mode!=='NP'||hit.assetId!=='post'||s.phase!=='observe')throw Error('Наведитесь на вершину грунта · MSR2');
  const targetId=Object.keys(spec.points).find(k=>Math.hypot(...hit.enu.map((x,i)=>x-spec.points[k][i]))<.025);
  const row=nativePolarRow('F06',s,{world:hit.enu,node:hit.nodeName,material:hit.surveyMaterial,assetSHA256:pin,kind:'measurement'},
  {id:'F06:'+s.revision+':'+(s.rows.length+1),epoch:'POST_1',mode,haDeg:look.h,zenithDeg:90-look.e,rawSD:hit.distance,focused:true,guardPassed:true,assetValidated:true,targetId,setupRevision:s.revision});
  if(!row||s.rows.some(x=>x.targetId===targetId))throw Error('Точка повторена или луч вне марки');
  act({type:'shot',row});
  return {ok:true,point:hit.enu};
 }catch(err){return {ok:false,error:err.message}}
};
render();
$('#msg').setAttribute('aria-busy','false');
$('#go').disabled=false;
if(s.safetyDecision)open();
}catch(error){
 $('#msg').setAttribute('aria-busy','false');
 say('Не удалось восстановить исходную поверхность или журнал. Сохранение не изменено. '+(error?.message||''));
 const back=document.createElement('a'),url=new URL('../../career/',location.href);
 url.searchParams.set('careerProject',projectId);back.href=url.href;back.target='_top';
 back.textContent='Вернуться в карьеру';back.style.color='#a8efdf';$('#msg').after(back);
}
}
