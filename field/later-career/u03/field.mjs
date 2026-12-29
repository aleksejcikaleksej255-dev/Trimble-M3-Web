import {SPECS,createState,dispatch,restore,stationOrigin,movingTarget} from './missions.mjs';
import {capture} from './capture.mjs';
import {readSurveyState,nextSurveyPage,requireSurveyEntry,offerLocalRecovery} from '../u03/mission-entry.mjs';
const $=q=>document.querySelector(q), frame=$('iframe'), spec=SPECS.U03, points=Object.keys(spec.witnesses);
const career=window.GeoCareer;
const project=career?new URLSearchParams(location.search).get('careerProject'):'isolated-u03-field-v1';
const key=career?'geolab.ec0610.career.'+encodeURIComponent(project)+'.U03':'geoLab:'+project;
let deckH=spec.deckHReference, baseline;
if(career){
 await requireSurveyEntry(career,project,'U03','Откройте карьеру и завершите нивелирование (задание №15) в своём проекте.',$('#msg'),$('#work'));
 const p=career.snapshot(project);
 baseline=JSON.stringify(p.lateReceipts.U02);
 deckH=p.lateReceipts.U02.u02.grade.metrics.wallH;
 if(!Number.isFinite(deckH))throw Error('Неверная отметка РП-6');
 $('small').textContent='Карьера · 16 · FOCUS 6+';
 if(p.mode==='pro')$('details').open=false;
}
async function advance(){
 if(!career||!s.accepted)return;
 try{
  if(JSON.stringify(career.snapshot(project).lateReceipts?.U02)!==baseline)throw Error('Изменился исходный журнал');
  const r={projectId:project,missionId:'U03',storageScope:'career',journal:s};
  await career.acceptLate(project,'U03',r);
  if(JSON.stringify(career.snapshot(project).lateReceipts.U03)!==JSON.stringify(r))throw Error('Сохранение не подтверждено');
  $('#step').textContent='Оси закреплены · принято задание №16';
  const next=await career.nextLate(project,'U03');
  if(next){
    const u=nextSurveyPage(next,location.href,project,career.snapshot(project).mode);
    if(!window.__geolabNotifyAccepted?.('U03',next,project))location.replace(u);
  }
 }catch(err){say(err.message);button('Повторить отправку',advance)}
}
let raw=localStorage.getItem(key);
const acceptedJournal=career?.snapshot(project).lateReceipts?.U03?.journal;
let s=readSurveyState({raw,accepted:acceptedJournal,id:'U03',project,createState,restore});
function say(text){$('#msg').textContent=text}
if(!s){
 if(acceptedJournal)say('Принятый журнал не читается. Исходные данные оставлены без изменений.');
 else offerLocalRecovery(key,raw,$('#msg'),$('#work'));
 throw Error('Journal rejected');
}
const send=data=>frame.contentWindow.postMessage(data,location.origin);
function commit(...events){
  let next=s;
  for(const ev of events){
    const res=dispatch(next,ev);
    if(!res.ok)throw Error(res.error);
    next=res.state;
  }
  if(career&&JSON.stringify(career.snapshot(project).lateReceipts?.U02)!==baseline)throw Error('Исходный журнал изменился');
  if(localStorage.getItem(key)!==raw)throw Error('Журнал изменён в другой вкладке. Обновите страницу');
  const bytes=JSON.stringify(next);
  localStorage.setItem(key,bytes);
  if(localStorage.getItem(key)!==bytes)throw Error('Не удалось записать журнал');
  raw=bytes;s=next;say('');render();
}
function setup(station){return {type:'setup',station,instrument:spec.instrument}}
function init(){
  send({type:'ec:init',missionId:'U03',stationId:s.station,stationENU:stationOrigin(s),setupRevision:s.setupRevision,
    originENU:[45,47,20],datumH0:deckH-20,defaultAz:s.station==='S1'?310:230,defaultElev:-4,
    useDistrict:true,assets:[{id:'axes',file:'axes.glb',positionENU:[53,50,20]},
    {id:'marks',file:'g06-control-marks.glb'},{id:'pole',file:'native-prism-f04-v2.glb',visible:false}]});
  pole();
}
let pending=null;
function pole(){
  if(s.partner&&!s.partner.settled){place();return}
  const t=movingTarget(s);
  send({type:'ec:set-dynamic',id:'pole',visible:!!t,positionENU:t?.foot,rotationZ:t?.yaw});
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
 if(e.data?.type==='ec:ready')init();
 if(e.data?.type==='ec:pole-set' && pending && e.data.token===pending.token){
  try{commit(pending.arrival);pending=null}
  catch(err){say(err.message)}
 }
 if(e.data?.type==='ec:shot-rejected')say(e.data.reason);
});
window.recordSight=(source,cfg,look,hit,mode)=>{
 try{
  if(s.partner&&!s.partner.settled)throw Error('Дождитесь установки вехи');
  if(source!==frame.contentWindow)throw Error('Неизвестный прибор');
  const {event,point}=capture(s,cfg,look,hit,mode);
  if(s.firstReport&&s.epoch==='before')throw Error('Передайте поправку бригаде');
  if(mode==='PR' && s.painted[s.partner.id])throw Error('Риска закреплена');
  commit(event);
  say('Записано · '+s.observations.at(-1).target);
  return {ok:true,point};
 }catch(err){say(err.message);return {ok:false,error:err.message}}
};
function partner(target){
 commit({type:'partnerSelect',target});
 place();
}
function place(){
 const target=s.partner.id;
 const a=spec.witnesses[target].initial;
 const foot=[a[0]+s.shift[0],a[1]+s.shift[1],a[2]];
 const arrival={type:'partnerArrived',source:'scene-motion-complete',revision:s.partner.revision,foot};
 const trial=dispatch(s,arrival);
 if(!trial.ok)throw Error(trial.error);
 const t=movingTarget(trial.state);
 pending={token:crypto.randomUUID(),arrival};
 send({type:'ec:set-dynamic',id:'pole',visible:true,positionENU:t.foot,rotationZ:t.yaw,token:pending.token});
 say('Установка вехи · '+target);
}
function button(label,fn,primary=false){
 const el=document.createElement('button');el.textContent=label;
 if(primary)el.className='primary';
 el.onclick=()=>{try{fn()}catch(err){say(err.message)}};
 $('#work').append(el);return el;
}
function form(names,action,submit){
 const fields=names.map(name=>{
  const label=document.createElement('label');label.textContent=name;
  const input=document.createElement('input');input.inputMode='decimal';label.append(input);$('#work').append(label);return input;
 });
 button(action,()=>submit(fields.map(x=>{
  const v=x.value.trim().replace(',','.');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v))throw Error('Заполните все поля числами');
  return Number(v);
 })),true);
}
function plan(){
 const entries={...spec.controls,[s.station]:spec.stations[s.station].foot};
 for(const [k,p] of Object.entries(spec.design))entries[k]=[p[0]+45,p[1]+47];
 const xy=([x,y])=>[24+(x-50)*13,197-(y-47)*12];
 const [a,b]=xy(entries[s.station]);
 const st=spec.stations[s.station], goal=!s.orientation?st.back:!s.check?st.check:null;
 let shapes='';
 for(const k of ['K1','K2']){const [x,y]=xy(entries[k]);shapes+='<path d="M'+(x-26)+' '+y+'h52 M'+x+' '+(y-24)+'v48" stroke="#9aaead" stroke-dasharray="3 3"/>'}
 for(const [name,v] of Object.entries(entries)){
  const [x,y]=xy(v), c=name===s.station?'#ffc472':name===goal?'#85ffce':'#fff';
  if(name===goal)shapes+='<line x1="'+a+'" y1="'+b+'" x2="'+x+'" y2="'+y+'" stroke="'+c+'" stroke-dasharray="4 4"/>';
  shapes+='<circle cx="'+x+'" cy="'+y+'" r="4" fill="'+c+'"/><text x="'+(x+(x>250?-30:7))+'" y="'+(y+(name==='B2'?-9:name==='C2'?-11:15))+'" fill="'+c+'">'+name+'</text>';
 }
 $('#map').innerHTML='<svg viewBox="0 0 295 220" role="img" aria-label="Схема плиты и опор">'+shapes+'</svg>';
}
function render(){
 plan();
 const st=spec.stations[s.station], initial=s.epoch==='before', measured=new Set(s.observations.filter(o=>o.epoch===s.epoch).map(o=>o.target));
 $('#work').replaceChildren();
 $('#log').textContent=s.observations.map(o=>o.station+' '+o.target.padEnd(5)+' '+o.point.slice(0,2).map((v,i)=>(v-spec.localOrigin[i]).toFixed(4)).join('  ')).join('\n');
 $('#step').textContent=s.station+' · '+(!s.orientation?'Ориентирование на '+st.back+' · MSR2':!s.check?'Контроль '+st.check+' · MSR2':'Выноски '+points.filter(k=>measured.has(k)).length+'/8 · MSR1');
 if(s.accepted&&career){$('#restart').closest('details').hidden=true;$('#step').textContent='Проверяем журнал…';advance();return}
 if(s.accepted){$('#step').textContent='Оси закреплены · пробная смена завершена. Основная карьера не изменена';return}
 if(!s.check)return;
 if(s.partner&&!s.partner.settled){button('Повторить установку вехи',place);return}
 if(initial&&s.firstReport){
  form(['Δu, мм','Δv, мм'],'Передать поправку',deltaMm=>{
   commit({type:'crewShift',deltaMm,frame:'drawing-u-v'},setup('S2'));init();
  });return;
 }
 for(const k of points){
  const btn=button((s.painted[k]?'✓ ':measured.has(k)?'• ':'')+k,()=>partner(k));
  btn.setAttribute('aria-pressed',String(s.partner?.id===k));btn.disabled=!!s.painted[k];
 }
 const last=s.observations.at(-1);
 if(!initial&&last?.partnerRevision===s.partner?.revision&&last?.target===s.partner?.id&&!s.painted[last.target])
  button('Закрепить '+last.target+' на плите',()=>commit({type:'paint',target:last.target,observationId:last.id,surface:'persistent G06 slab'}),true);
 if(points.every(k=>initial?measured.has(k):s.painted[k]))
  form(['K1 u','K1 v','K2 u','K2 v','База, м','δu₁, мм','δv₁, мм'],initial?'Проверить оси':'Сдать выноски',([x,y,u,v,spacingM,du,dv])=>
    commit({type:initial?'reportInitial':'submit',centers:{K1:[x,y],K2:[u,v]},spacingM,offsetMm:[du,dv]}));
}
if(!s.station)commit(setup('S1'));else render();
frame.src='instruments/focus-6plus-ec.html?ecMission=U03';

$('#restart').onclick=()=>{
 try{
  if(!confirm('Повторить серию '+s.station+' с ориентирования?'))return;
  if(career&&JSON.stringify(career.snapshot(project).lateReceipts?.U02)!==baseline)throw Error('Исходный журнал изменился');
  if(localStorage.getItem(key)!==raw)throw Error('Журнал изменился. Обновите страницу');
  const first=s.events.findIndex(e=>e.type==='setup'&&e.station===s.station);
  if(first<0)throw Error('Нет записи об установке');
  let fresh=createState('U03',project);
  for(const event of s.events.slice(0,first+1)){
   const r=dispatch(fresh,event);
   if(!r.ok)throw Error(r.error);
   fresh=r.state;
  }
  const archive=key+':archive:'+crypto.randomUUID();
  localStorage.setItem(archive,raw);
  if(localStorage.getItem(archive)!==raw)throw Error('Архив не записан');
  localStorage.setItem(key,JSON.stringify(fresh));
  location.reload();
 }catch(err){say(err.message)}
};
