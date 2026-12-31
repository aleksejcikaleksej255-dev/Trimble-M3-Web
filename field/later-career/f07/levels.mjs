import {createF07,applyF07,nextF07,validateCompletedF07} from './f07-engine.mjs';
import {levelSight,actualDecoderRow,nativeLevelSetup,F07_GEOMETRY} from './level-native-contract.mjs';
import {LAYOUT} from './layout-data.mjs';
import {service} from './service.mjs';
import {restoreReportInputs} from '../common/report-inputs.mjs';
import {levelEntryStatus,showBlockedLevel} from '../common/level-entry.mjs';
const $=q=>document.querySelector(q),frame=$('iframe'),api=window.GeoCareer,work=$('#work');
const projectId=new URLSearchParams(location.search).get('careerProject');
const key='geolab.ec1114.career.'+encodeURIComponent(projectId)+'.F07';
const say=v=>$('#msg').textContent=v;
const access=await levelEntryStatus(api,projectId,'F07','Сначала завершите баланс земляных работ.');
if(!access.ok)showBlockedLevel(access,work,say);
else {
try {
let raw=localStorage.getItem(key),s=createF07({projectId}),dl,pose,token,loaded;
for(const ev of raw?JSON.parse(raw):[]){
 const result=applyF07(s,ev);
 if(!result.ok)throw Error(result.reason);
 s=result.state;
}
function act(event){
 if(raw!==localStorage.getItem(key))throw Error('Журнал обновлён в другой вкладке');
 const res=applyF07(s,{...event,id:crypto.randomUUID(),seq:s.events.length+1});
 if(!res.ok)throw Error(res.reason);
 const bytes=JSON.stringify(res.state.events);
 localStorage.setItem(key,bytes);
 if(localStorage.getItem(key)!==bytes)throw Error('Не удалось сохранить журнал');
 s=res.state;raw=bytes;render();
}
function button(label,fn){
 const b=document.createElement('button');b.textContent=label;b.className='primary';
 b.onclick=()=>{try{fn()}catch(e){say(e.message)}};work.append(b);
}
const epoch='F07-transfer';
function place(n,rev){
 const cfg=nativeLevelSetup('F07',n.setupId,n.pointId,n.role,rev,epoch,api.snapshot(projectId).mode==='pro'?'control':'training');
 cfg.token=crypto.randomUUID();token=cfg.token;
 if(loaded===rev)dl.setRole(cfg);
 else{pose=dl.setSetup(cfg);loaded=rev}
 const g=LAYOUT.F07.setups[n.setupId];
 const near=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<.0001);
 if(!near(pose.axis,g.axisENU)||![g.a,g.b].every((k,i)=>near(pose.feet[i],LAYOUT.F07.points[k].enu)))throw Error('Не подтверждена установка');
 return g;
}
function render(){
 work.replaceChildren();
 $('#log').textContent=s.rows.map(r=>r.setupId+'  '+r.pointId+'  '+r.rod.toFixed(4)+' м  '+r.dist.toFixed(2)+' м').join('\n');
 if(s.passed){
  if(!validateCompletedF07(s))throw Error('Повреждён ход');
  service({projectId,frame,work,say,journal:s}).catch(e=>say(e.message));return;
 }
 if(!dl){say('Загрузка нивелира');return}
 if(s.phase.endsWith('permit')){
  const route=s.phase==='permit'?'A':'B';
  say('Работайте с ограждённого спуска по согласованному маршруту '+route);
  button('Принять допуск · ход '+route,()=>act({type:'permit',source:'core:approved-safety-plan',route,guardrails:true,rampReady:true,shiftApproved:true,geometrySHA256:F07_GEOMETRY,permitId:'permit-'+route}));return;
 }
 if(s.phase==='report'){
  const fields={primarySumBS:'Σ задних A',primarySumFS:'Σ передних A',primaryDh:'ΔH A',independentDh:'ΔH B',primaryH:'H A',independentH:'H B',differenceMm:'B − A, мм',acceptedH:'H для RB-L'};
  say(s.grade?.summary||'Сведите оба хода в метрах');
  const form=document.createElement('form');
  form.innerHTML=Object.entries(fields).map(([k,v])=>'<label>'+v+'<input name="'+k+'" inputmode="decimal" required></label>').join('')+'<button>Передать RB-L</button>';
  if(s.grade?.passed===false)restoreReportInputs(form,s.submission);
  form.onsubmit=e=>{
   e.preventDefault();
   try{act({type:'submit',submission:{...Object.fromEntries(new FormData(form)),target:'RB-L',method:'primary-with-independent-control',verdict:'accept-with-control'}})}
   catch(error){say(error.message)}
  };
  work.append(form);return;
 }
 const n=nextF07(s);
 if(s.phase==='setup'){
  say('Переход на '+n.setupId);
  button('Установить на '+n.setupId,()=>{
   const revision=s.revision+1,g=place(n,revision);
   act({type:'setup',setupId:n.setupId,revision,geometrySHA256:F07_GEOMETRY,ack:true,permitId:s.permit,stationWorld:g.stationENU,axisWorld:pose.axis});
  });return;
 }
 const g=LAYOUT.F07.setups[n.setupId];
 say(n.setupId+' · '+(n.role==='BS'?'задняя A':'передняя B')+' · '+n.pointId);
 const [x,y]=g.stationENU;
 const pts=[g.a,g.b].map(k=>LAYOUT.F07.points[k].enu);
 const scale=68/Math.max(...pts.map(p=>Math.hypot(p[0]-x,p[1]-y)));
 work.innerHTML='<svg viewBox="0 0 270 184"><text x="128" y="95" fill="#ffcd61">'+n.setupId+'</text>'+pts.map(([e,n],i)=>'<text fill="white" x="'+(126+(e-x)*scale)+'" y="'+(95-(n-y)*scale)+'">'+(i?'B':'A')+'</text>').join('')+'</svg>';
 if(!s.selectedRole)button('Выбрать рейку '+(n.role==='BS'?'A':'B'),()=>{place(n,s.revision);act({type:'role',role:n.role,pointId:n.pointId})});
 else{place(n,s.revision);say(n.setupId+' · наведитесь на '+n.pointId+' и нажмите MEAS')}
}
window.attachSouth=(w,next)=>{if(w===frame.contentWindow){dl=next;render()}};
window.southError=(w,r)=>{if(w===frame.contentWindow)say(r)};
window.southReading=(w,r)=>{
 if(w!==frame.contentWindow||!s.selectedRole||!token||r.token!==token||!r.levelled||!r.focused)return say('Проверьте рейку и установку');
 const n=nextF07(s),sight=levelSight('F07',n.setupId,n.role,n.pointId,s.revision,epoch);
 const row=actualDecoderRow('F07',sight,r,{captureId:crypto.randomUUID(),assetValidated:true,guardPassed:true});
 if(!row)return say('Проверьте код рейки');
 try{act({type:'shot',row})}catch(e){say(e.message)}
};
if(s.passed)render();else frame.src='../instruments/south-f07.html?ecMission=F07';
}catch{
 showBlockedLevel({reason:'Не удалось прочитать сохранённый журнал задания. Данные не изменены.'},work,say);
}
}
