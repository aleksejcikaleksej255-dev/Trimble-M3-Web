import {createF08,applyF08,validateCompletedF08} from './f08-engine.mjs';
import {levelSight,actualDecoderRow,nativeLevelSetup,F08_GEOMETRY} from './level-native-contract.mjs';
import {LAYOUT} from './layout-data.mjs';
import {verifiedService} from './link.mjs';
import {rejectedGridReport,restoreReportInputs} from '../common/report-inputs.mjs';
import {levelEntryStatus,showBlockedLevel} from '../common/level-entry.mjs';
const $=q=>document.querySelector(q),frame=$('iframe'),api=window.GeoCareer,work=$('#work');
const projectId=new URLSearchParams(location.search).get('careerProject');
const key='geolab.ec1114.career.'+encodeURIComponent(projectId)+'.F08';
const say=v=>$('#msg').textContent=v;
const access=await levelEntryStatus(api,projectId,'F08','Сначала завершите обслуживание M3.');
if(!access.ok)showBlockedLevel(access,work,say);
else {
try {
const project=api.snapshot(projectId),f07=project.lateReceipts.F07.journal,g=LAYOUT.F08;
$('#datum').textContent='RB-L = '+f07.trace.H.toFixed(3)+' м · из принятого хода A';
let raw=localStorage.getItem(key),s=createF08({projectId,f07,...verifiedService(project)}),dl,token;
for(const ev of raw?JSON.parse(raw):[]){
 const r=applyF08(s,ev);if(!r.ok)throw Error(r.reason);s=r.state;
}
function act(event){
 if(raw!==localStorage.getItem(key))throw Error('Журнал изменён');
 const r=applyF08(s,{...event,id:crypto.randomUUID(),seq:s.events.length+1});
 if(!r.ok)throw Error(r.reason);
 const text=JSON.stringify(r.state.events);localStorage.setItem(key,text);
 if(localStorage.getItem(key)!==text)throw Error('Ошибка сохранения');
 s=r.state;raw=text;render();
}
function btn(label,fn){
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>{try{fn()}catch(e){say(e.message)}};work.append(b);
}
function position(pointId,role,revision){
 const cfg=nativeLevelSetup('F08','L-F08',pointId,role,revision,s.epoch,project.mode==='pro'?'control':'training');
 token=cfg.token=crypto.randomUUID();
 const ack=dl.setSetup(cfg),q=levelSight('F08','L-F08',role,pointId,revision,s.epoch);
 const foot=ack.feet[role==='BS'?0:1];
 if(!foot.every((v,i)=>Math.abs(v-q.footENU[i])<.001)||!ack.axis.every((v,i)=>Math.abs(v-q.axisENU[i])<.001))throw Error('Ошибка положения рейки');
 return ack;
}
function open(){
 dl=null;token=null;render();frame.src='../instruments/south-f08'+(s.epoch==='AFTER'?'-after':'')+'.html?ecMission=F08';
}
async function send(){
 if(!validateCompletedF08(s))throw Error('Проверьте журнал');
 await api.acceptLate(projectId,'F08',{missionId:'F08',projectId,storageScope:'career',journal:s});
 say('Задание 13 из 20 принято · дно проверено повторно');
 const next=await api.nextLate(projectId,'F08');
 if(!window.__geolabNotifyAccepted?.('F08',next,projectId)&&next)location.replace('../production/'+next.toLowerCase()+'.html?careerProject='+encodeURIComponent(projectId));
}
const ids=Object.keys(g.points);
function render(){
 work.replaceChildren();
 const rows=s.rows[s.epoch];
 $('#log').textContent=Object.entries(s.rows).map(([k,a])=>(k==='BEFORE'?'До исправления':'После исправления')+'\n'+a.map(r=>r.pointId+'  '+r.rod.toFixed(4)+' м  '+r.dist.toFixed(2)+' м').join('\n')).join('\n');
 if(s.passed){send().catch(e=>say(e.message));return}
 if(!dl){say('Загрузка нивелира');return}
 if(s.phase==='setup'){
  say(s.epoch==='BEFORE'?'Исходный контроль':'Повторный контроль');
  btn('Установить нивелир',()=>{
   const revision=s.revision+1,ack=position('RB-L','BS',revision);
   act({type:'setup',setupId:'L-F08',revision,epoch:s.epoch,geometrySHA256:F08_GEOMETRY(s.epoch),ack:true,stationWorld:g.stationENU,axisWorld:ack.axis});
  });return;
 }
 if(s.phase==='observe'){
  const list=rows.length?ids.filter(id=>!rows.some(r=>r.pointId===id)):['RB-L'];
  say(s.selected?'Наведитесь на '+s.selected.pointId+' · MEAS':'Выберите положение рейки');
  for(const pointId of list)btn(pointId,()=>act({type:'select',role:rows.length?'FS':'BS',pointId}));
  if(s.selected)position(s.selected.pointId,s.selected.role,s.revision);
  const pts=Object.fromEntries(ids.map(k=>[k,g.points[k].before]));pts['RB-L']=g.rbL.enu;pts.L=g.axisENU;
  const box=document.createElement('div');
  box.innerHTML='<svg viewBox="0 0 300 245">'+Object.entries(pts).map(([k,[x,y]])=>'<text fill="'+(k===s.selected?.pointId?'#ffd391':'white')+'" x="'+(8+(x-111)*9)+'" y="'+(22+(125-y)*7)+'">'+k+'</text>').join('')+'</svg>';
  work.append(box);return;
 }
 if(s.phase==='await-rework'){
  say(s.grade.summary);
  btn('Согласовать исправление и повторить',()=>{
   act({type:'approve-rework',authority:'core:approved-rework',fromEpoch:'BEFORE',toEpoch:'AFTER',newGeometrySHA256:F08_GEOMETRY('AFTER'),workPermitId:crypto.randomUUID()});open();
  });return;
 }
 const previous=rejectedGridReport(s);
 say(previous?s.grade.summary:'Составьте ведомость');
 const form=document.createElement('form');
 const field=(k,title)=>'<label>'+title+'<input name="'+k+'" required inputmode="decimal"></label>';
 const select=(k,options)=>'<select name="'+k+'" required style="width:100%;height:44px"><option value="">Выберите…</option>'+options.map(([a,b])=>'<option value="'+a+'">'+b+'</option>').join('')+'</select>';
 form.innerHTML=field('HI','Горизонт, м')+ids.map(k=>'<p>'+k+'</p>'+field(k,'H, м')+field(k+'mm','Δ, мм')+select(k+'act',[['ok','В допуске'],['agree-remove-high','Недобор · снять грунт'],['agree-repair-low-not-dig','Перебор · согласовать восстановление']])).join('')+
 '<label><input name="skip" type="checkbox" required>Исключить приямок и рампу из плоского дна</label>'+select('decision',[['accept-reviewed-areas','Принять'],['hold-marked-areas','Вернуть на исправление']])+'<button>Проверить ведомость</button>';
 if(previous)restoreReportInputs(form,previous);
 form.onsubmit=e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(form)),points={};
  for(const k of ids){const action=d[k+'act'];points[k]={H:d[k],mm:d[k+'mm'],verdict:action==='ok'?'в допуске':action==='agree-remove-high'?'недобор':'перебор',action}}
  try{act({type:'report',submission:{points,HI:d.HI,epoch:s.epoch,projectH:91.8,sign:'actual-minus-design',units:'mm',excludedSump:!!d.skip,excludedRamp:!!d.skip,decision:d.decision}})}
  catch(error){say(error.message)}
 };
 work.append(form);
}
window.attachSouth=(w,next)=>{if(w===frame.contentWindow){dl=next;render()}};
window.southError=(w,r)=>{if(w===frame.contentWindow)say(r)};
window.southReading=(w,r)=>{
 if(w!==frame.contentWindow||!s.selected||!token||r.token!==token||!r.levelled||!r.focused)return say('Проверьте рейку');
 const q=levelSight('F08','L-F08',s.selected.role,s.selected.pointId,s.revision,s.epoch);
 const row=actualDecoderRow('F08',q,r,{captureId:crypto.randomUUID(),assetValidated:true,guardPassed:true});
 if(!row)return say('Проверьте наведение');
 try{act({type:'shot',row})}catch(e){say(e.message)}
};
if(s.passed)render();else open();
}catch{
 showBlockedLevel({reason:'Не удалось прочитать сохранённый журнал задания. Данные не изменены.'},work,say);
}
}
