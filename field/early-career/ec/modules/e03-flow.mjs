import {recordE03,moveE03Partner,placeE03Stake,enterE03Station,gradeE03Measured,serializeE03,validateCompletedE03,e03WorldSnapshot} from './e03-measurement.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Blank unused axis means zero. A mistyped axis must not move the prism on the other one.
export function readPartnerMove(du,dv){
 const parts=[du,dv].map(v=>String(v??'').trim().replace('−','-').replace(',','.'));
 if(!parts.some(Boolean)||parts.some(v=>v&&!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)))return null;
 const values=parts.map(v=>Number(v||0));
 return values.every(Number.isFinite)?values:null;
}
export function mountE03Flow({host,state,store,projectId,onAccepted,frame,postToInst,renderJournal,setMode,onReady,applyExterior,spec,hi}){
 let sessionToken=null,counter=0,opticsAck=false,lastGrade=null,lastReject=null,careerConfirmed=false,commitPromise=null,eventSent=false;
 const snapshot=()=>serializeE03(state);
 const persist=old=>{try{store.save(state)}catch(error){Object.assign(state,old);throw error}};
 const card=document.createElement('div');card.className='ecm-card';card.id='ecmE03Status';card.setAttribute('role','status');host.querySelector('#tab-journal').prepend(card);
 const out=host.querySelector('#ecmGradeOut');
 function render(){
  const e=state.e03;
  const text=e.phase==='st1-setup'?'ST1 · базовые наблюдения '+e.baseIds.length+'/2':
   e.phase==='place-w1-w2'?(state.stakes.W1?'Закрепить вторую риску':'Закрепить первую риску')+' по новому измерению текущей призмы':
   e.phase==='st2-setup'?(state.stationId==='ST1'?'Обе риски закреплены. Переход на независимую ST2.':'ST2 · повторная привязка к постоянной базе'):
   e.phase==='st2-check'?'ST2 · контроль закреплённых рисок '+e.checkIds.length+'/2':
   e.phase==='report-ready'?'Независимый контроль выполнен. Сдайте расчёт.':
   (careerConfirmed||!projectId?'Акт и независимый контроль приняты':'Акт и журнал сохранены локально');
  card.textContent=text;
  host.querySelector('#ecmBtnSubmit').disabled=e.phase!=='report-ready'&&e.phase!=='accepted';
  for(const b of host.querySelectorAll('[data-mv],#btnMoveRel,#btnPlaceStake'))b.disabled=e.phase!=='place-w1-w2';
  for(const b of host.querySelectorAll('[data-station]')){
   b.disabled=b.dataset.station!=='ST1'&&!(e.phase==='st2-setup'||state.stationId==='ST2')||b.dataset.station==='ST1'&&state.stationId==='ST2';
   b.classList.toggle('active',b.dataset.station===state.stationId);
  }
  const reject=host.querySelector('#ecmRejectBox');
  reject.innerHTML=lastReject?'<div class="ecm-reject-banner"><b>Отклонено:</b> '+esc(lastReject.reason)+'</div>':'';
  if(state.rejected.length)reject.innerHTML+='<details><summary>Отклонённых попыток: '+state.rejected.length+'</summary>'+
    state.rejected.slice().reverse().map(r=>'<div>'+esc(r.reason)+(r.rawObservation?.nodeName?' · '+esc(r.rawObservation.nodeName):'')+'</div>').join('')+'</details>';
 }
 const refresh=()=>{renderJournal();render()};
 function worldMessage(){const st=spec.stations[state.stationId];return {...e03WorldSnapshot(state),stationENU:[st.enu[0],st.enu[1],hi],defaultAz:st.defaultAz,defaultElev:st.defaultElev}}
 function initMeta(){sessionToken=Date.now().toString(36)+'-'+(++counter)+'-'+Math.random().toString(36).slice(2);opticsAck=false;return {sessionToken,e03World:worldMessage()}}
 function syncWorld(){
  if(!sessionToken)return;
  opticsAck=false;postToInst({type:'ec:e03-world',sessionToken,e03World:worldMessage()});
 }
 function change(fn,refreshWorld=true){
  const old=snapshot();let r;
  try{r=fn();persist(old);lastReject=r.ok?null:{reason:r.reason};
   if(r.ok&&!r.unchanged&&refreshWorld){applyExterior();syncWorld()}
  }catch(error){r={ok:false,reason:error.message};lastReject={reason:error.message}}
  refresh();return r;
 }
 function moveAbs(u,v){return change(()=>moveE03Partner(state,[Number(u),Number(v)]))}
 function moveRelative(du,dv){return moveAbs(state.partnerLocal[0]+Number(du),state.partnerLocal[1]+Number(dv))}
 function place(slot,mark,obsId=state.e03.lastPartnerObsId){return change(()=>placeE03Stake(state,slot,obsId,mark))}
 function station(st){return change(()=>enterE03Station(state,st))}
 function commitUI(kind,error){
  if(!projectId){if(kind==='confirmed')out.innerHTML='<div class="ecm-pass-banner">Независимый контроль и акт приняты.</div>';return}
  if(kind==='confirmed')out.innerHTML='<div class="ecm-pass-banner">Акт и независимый контроль приняты в карьере.</div>';
  if(kind==='pending')out.innerHTML='<div class="ecm-pass-banner">Акт сохранён локально. Подтверждаем запись в карьере…</div>';
  if(kind==='failed'){
   out.innerHTML='<div class="ecm-reject-banner">Акт сохранён локально, карьера ещё не подтвердила запись.<br>'+esc(error?.message||error)+'<br><button class="ecm-btn primary" id="ecmE03CareerRetry">Повторить подтверждение</button></div>';
   host.querySelector('#ecmE03CareerRetry').onclick=publish;
  }
 }
 function publish(){
  if(!validateCompletedE03(snapshot()))return Promise.resolve(false);
  if(careerConfirmed)return Promise.resolve(true);
  if(commitPromise)return commitPromise;
  const detail={projectId,missionId:'E03',state:snapshot()};
  commitPromise=Promise.resolve().then(async()=>{
   commitUI('pending');
   try{
    if(projectId&&typeof onAccepted!=='function')throw Error('Не подключён обработчик карьеры.');
    if(typeof onAccepted==='function'){const ack=await onAccepted(detail);if(ack===false||ack?.accepted===false||ack?.ok===false||ack?.passed===false)throw Error(ack?.reason||ack?.error||'Карьера не приняла акт.')}
    careerConfirmed=true;
    if(!eventSent){eventSent=true;window.dispatchEvent(new CustomEvent('ec:career-accepted',{detail}));if(window.parent!==window&&projectId)window.parent.postMessage({type:'ec:career-accepted',...detail},location.origin)}
    commitUI('confirmed');render();return true;
   }catch(error){commitUI('failed',error);return false}
  }).finally(()=>{commitPromise=null});return commitPromise;
 }
 function handle(event){
  const m=event.data;if(event.origin!==location.origin||event.source!==frame.contentWindow||!m?.type?.startsWith('ec:'))return;
  if(m.type==='ec:ready'){if(m.missionId==='E03')onReady();return}
  const e=state.e03;
  if(m.sessionToken!==sessionToken||m.worldRevision!==e.worldRevision||m.stationRevision!==e.stationRevision||m.partnerRevision!==e.partnerRevision)return;
  if(m.type==='ec:e03-ready'){if(m.stationId===state.stationId){opticsAck=true;render()}return}
  if(!opticsAck)return;
  const old=snapshot();
  try{
   if(m.type==='ec:observation'){
    const row=recordE03(state,m.obs);lastReject=row?null:state.rejected.at(-1);persist(old);if(row)postToInst({type:'e03-guide-repaint'});
   }else if(m.type==='ec:shot-rejected'){
    lastReject={reason:m.reason||'Нет наблюдения.',rawObservation:m.detail||null,stationId:state.stationId,ts:Date.now()};
    state.rejected.push(lastReject);persist(old);
   }else return;
  }catch(error){lastReject={reason:error.message}}
  refresh();
 }
 function submitForm(values){
  const old=snapshot();let r=gradeE03Measured(state,values);
  try{persist(old)}catch(error){r={passed:false,errors:[error.message],summary:'Акт не сохранён.'}}
  lastGrade=r;
  if(r.passed){out.innerHTML='<div class="ecm-pass-banner">'+esc(r.summary)+'</div>';void publish()}
  else out.innerHTML='<div class="ecm-reject-banner">'+esc(r.summary)+'<ul>'+r.errors.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';
  refresh();return r;
 }
 function resume(){applyExterior();refresh();if(state.e03.phase==='accepted')setTimeout(()=>{void publish()},0)}
 return {initMeta,syncWorld,handle,moveAbs,moveRelative,place,station,submitForm,resume,render,
  getLastGrade:()=>lastGrade,getSerializedState:snapshot,getDiagnostics:()=>({phase:state.e03.phase,stationId:state.stationId,worldRevision:state.e03.worldRevision,partnerRevision:state.e03.partnerRevision,opticsReady:opticsAck,careerConfirmed,careerCommitPending:Boolean(commitPromise),storageKey:store.key})};
}
