import {SPECS,createState,dispatch,restore,stationOrigin,movingTarget} from './missions.mjs';
import {capture} from './capture.mjs';
import {readSurveyState,nextSurveyPage,requireSurveyEntry,offerLocalRecovery} from '../u03/mission-entry.mjs';
const $=q=>document.querySelector(q), frame=$('iframe'), spec=SPECS.U04, points=Object.keys(spec.faces);
const career=window.GeoCareer;
const project=career?new URLSearchParams(location.search).get('careerProject'):'isolated-u04-field-v1';
const key=career?'geolab.ec0610.career.'+encodeURIComponent(project)+'.U04':'geoLab:'+project;
let deckH=null, baseline;
if(career){
 await requireSurveyEntry(career,project,'U04','Откройте карьеру и завершите разбивку осей (задание №16) в своём проекте.',$('#msg'),$('#work'));
 const p=career.snapshot(project);
 baseline=JSON.stringify([p.lateReceipts.U02,p.lateReceipts.U03]);
 deckH=p.lateReceipts.U02.u02.grade.metrics.wallH;
 if(!Number.isFinite(deckH))throw Error('Неверная отметка РП-6');
 $('small').textContent='Карьера · 17 · Nikon Nivo';
 if(p.mode==='pro')$('details').open=false;
}
async function advance(){
 if(!career||!s.accepted)return;
 try{
  if(signature()!==baseline)throw Error('Изменился исходный журнал');
  const r={projectId:project,missionId:'U04',storageScope:'career',journal:s};
  await career.acceptLate(project,'U04',r);
  if(JSON.stringify(career.snapshot(project).lateReceipts.U04)!==JSON.stringify(r))throw Error('Сохранение не подтверждено');
  $('#step').textContent='Щит принят · выполнено задание №17';
  const next=await career.nextLate(project,'U04');
  if(next){
    const u=nextSurveyPage(next,location.href,project,career.snapshot(project).mode);
    if(!window.__geolabNotifyAccepted?.('U04',next||null,project))location.replace(u);
  }
 }catch(err){say(err.message);button('Повторить отправку',advance)}
}
let raw=localStorage.getItem(key);
const acceptedJournal=career?.snapshot(project).lateReceipts?.U04?.journal;
let s=readSurveyState({raw,accepted:acceptedJournal,id:'U04',project,createState,restore});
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
  if(career&&signature()!==baseline)throw Error('Исходный журнал изменился');
  if(localStorage.getItem(key)!==raw)throw Error('Журнал изменён в другой вкладке. Обновите страницу');
  const bytes=JSON.stringify(next);
  localStorage.setItem(key,bytes);
  if(localStorage.getItem(key)!==bytes)throw Error('Не удалось записать журнал');
  raw=bytes;s=next;say('');render();
}
function setup(station){return {type:'setup',station,instrument:spec.instrument}}
function signature(){const r=career.snapshot(project).lateReceipts;return JSON.stringify([r?.U02,r?.U03])}
function init(){
 send({type:'ec:init',missionId:'U04',stationId:s.station,stationENU:stationOrigin(s),setupRevision:s.setupRevision,
  originENU:[45,47,20],datumH0:deckH-20,defaultAz:s.station==='S1'?35:220,defaultElev:0,useDistrict:true,
  assets:[{id:'marks',file:'g06-control-marks.glb'},{id:s.epoch,file:'u04-shield-'+s.epoch+'.glb'}]});
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
 if(e.data?.type==='ec:ready')init();
 if(e.data?.type==='ec:shot-rejected')say(e.data.reason);
});
window.recordSight=(source,cfg,look,hit,mode)=>{
 try{
  if(source!==frame.contentWindow||mode!=='NP')throw Error('Нужен безотражательный режим MSR2');
  if(s.firstReport&&s.epoch==='before')throw Error('Сначала передайте щит на исправление');
  const {event,point}=capture(s,cfg,look,hit,mode);
  const face=spec.faces[hit.nodeName];
  if(face&&!(s.station==='S1'?'WS':'EN').includes(face.side))throw Error('Выберите грань со стороны станции');
  commit(event);say('Записано · '+s.observations.at(-1).target);
  return {ok:true,point};
 }catch(err){say(err.message);return {ok:false,error:err.message}}
};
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
 for(const [k,p] of Object.entries({K1:[12,8]}))entries[k]=[p[0]+45,p[1]+47];
 const xy=([x,y])=>[24+(x-50)*13,197-(y-47)*12];
 const [a,b]=xy(entries[s.station]);
 const st=spec.stations[s.station], goal=!s.orientation?st.back:!s.check?st.check:null;
 let shapes='';
 for(const k of ['K1']){const [x,y]=xy(entries[k]);shapes+='<path d="M'+(x-26)+' '+y+'h52 M'+x+' '+(y-24)+'v48" stroke="#9aaead" stroke-dasharray="3 3"/>'}
 for(const [name,v] of Object.entries(entries)){
  const [x,y]=xy(v), c=name===s.station?'#ffc472':name===goal?'#85ffce':'#fff';
  if(name===goal)shapes+='<line x1="'+a+'" y1="'+b+'" x2="'+x+'" y2="'+y+'" stroke="'+c+'" stroke-dasharray="4 4"/>';
  shapes+='<circle cx="'+x+'" cy="'+y+'" r="4" fill="'+c+'"/><text x="'+(x+(x>250?-30:7))+'" y="'+(y+(name==='B2'?-9:name==='C2'?-11:15))+'" fill="'+c+'">'+name+'</text>';
 }
 $('#map').innerHTML='<svg viewBox="0 0 295 220" role="img" aria-label="Схема плиты и опор">'+shapes+'</svg>';
}
const sides={W:'Запад',E:'Восток',S:'Юг',N:'Север'};
$('#offsets').textContent=Object.entries(sides).map(([k,label])=>label+' '+spec.faces['MEAS_'+k+'_LOW'].offset+' м').join(' · ');
function render(){
 plan();
 const st=spec.stations[s.station], initial=s.epoch==='before';
 const obs=s.observations.filter(o=>o.epoch===s.epoch);
 const measured=new Set(obs.map(o=>o.target));
 $('#work').replaceChildren();
 $('#log').textContent=s.observations.map(o=>o.station+' '+o.target.padEnd(7)+' '+o.point.map(v=>v.toFixed(4)).join(' ')).join('\n');
 const stationFaces=points.filter(k=>(s.station==='S1'?'WS':'EN').includes(spec.faces[k].side));
 const next=stationFaces.find(k=>!measured.has(k.slice(5)));
 $('#step').textContent=(initial?'Исходная':'Повторная')+' серия · '+s.station+' · '+(!s.orientation?'Задняя '+st.back:!s.check?'Контроль '+st.check:next?sides[spec.faces[next].side]+(next.endsWith('LOW')?' · низ':' · верх'):'Грани сняты');
 if(s.accepted){$('#restart').closest('details').hidden=true;advance();return}
 if(initial&&s.firstReport){
  button('Переставить упор и повторить съёмку',()=>{
   commit({type:'crewAdjust',command:'RESET_BRACE_BEFORE_POUR'},setup('S1'));
   frame.src='instruments/nikon-nivo-ec.html?ecMission=U04&epoch=after';
  },true);return;
 }
 if(!s.check)return;
 if(s.station==='S1'&&!next)button('Перейти на S2',()=>{commit(setup('S2'));init()},true);
 if(s.station==='S2'&&!next){
  const decision=document.createElement('select');
  decision.setAttribute('aria-label','Решение по опалубке');
  decision.style.cssText='font:inherit;height:44px;width:100%';
  decision.append(new Option('Решение…',''),new Option('Принять','ACCEPT'),new Option('Исправить','CORRECT'));
  $('#work').append(decision);
  form(['ΔE, мм','ΔN, мм','Длина, мм','Наклон'],'Передать заключение',([e,n,radialMm,relative])=>
    commit({type:initial?'reportInitial':'submit',deltaMm:[e,n],radialMm,relative,heightM:4,decision:decision.value}));
 }
}
if(!s.station)commit(setup('S1'));else render();
frame.src='instruments/nikon-nivo-ec.html?ecMission=U04&epoch='+s.epoch;
$('#restart').onclick=()=>{
 try{
  if(!confirm('Повторить серию '+s.station+' с ориентирования?'))return;
  if(career&&signature()!==baseline)throw Error('Исходный журнал изменился');
  if(localStorage.getItem(key)!==raw)throw Error('Журнал изменился. Обновите страницу');
  const first=s.events.findLastIndex(e=>e.type==='setup'&&e.station===s.station);
  if(first<0)throw Error('Нет записи об установке');
  let fresh=createState('U04',project);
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
