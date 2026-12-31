import {E02_SEQUENCE,recordE02,gradeE02Measured,setE02Occlusion,recordE02Transfer,serializeE02,validateCompletedE02} from './e02-measurement.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels=['Левая полоса · покрытие','Левая полоса · нижняя грань','Правая полоса · покрытие','Правая полоса · нижняя грань','Повтор · правая полоса · покрытие','Повтор · правая полоса · нижняя грань'];
export function mountE02Flow({host,state,store,projectId,onAccepted,frame,postToInst,renderJournal,setMode,onReady,spec}){
 let sessionToken=null,counter=0,opticsAck=false,linkedJobReady=false,lastGrade=null,lastReject=null,careerConfirmed=false,commitPromise=null,eventSent=false;
 const snapshot=()=>serializeE02(state);
 const persist=old=>{try{store.save(state)}catch(error){Object.assign(state,old);throw error}};
 const journal=host.querySelector('#tab-journal'),card=document.createElement('div');
 card.className='ecm-card';card.id='ecmE02Status';card.setAttribute('role','status');journal.prepend(card);
 const submit=host.querySelector('#ecmGradeOut');
 function render(){
  const e=state.e02,i=state.observations.length,awaiting=e.phase==='await-transfer',accepted=e.phase==='accepted';
  const suffix=awaiting?'<br><b>Передача данных Nikon (учебный nf1)</b><br>'+
   (linkedJobReady?'Связанный E02_FIELD сохранён.':'Проверяем рабочий проект…')+
   '<br>В приборе: ‹ К прибору, при необходимости «Изучить прибор», USB, открыть крышку, вставить флешку. Измерения → MENU → USB пам → Эксп.проект; затем Имп.проект и выберите тот же E02_FIELD.json, подтвердите отдельный проект E02_RESTORE.'+
   '<br>Выгрузка: '+(e.transfer.export?'проверена ✓':'ожидается')+' · Обратный импорт: '+(e.transfer.import?'проверен ✓':'ожидается')+
   '<br><button class="ecm-btn primary" id="ecmE02TransferOpen">Открыть Nikon · обмен данными</button>':'';
  card.innerHTML='<b>'+ (accepted?(careerConfirmed||!projectId?'Измерения и перенос приняты':'Журнал и перенос сохранены локально') :
   awaiting?'Обе полосы и новый повтор приняты':i===6?'Шесть наблюдений готовы к сдаче':'Следующий отсчёт: '+esc(labels[i]))+
   '</b><br>Наблюдений: '+i+' / 6 · '+(e.occlusion.on?'Правая полоса перекрыта':'Линия визирования открыта')+suffix;
  if(awaiting)card.querySelector('#ecmE02TransferOpen').onclick=()=>{setMode('instrument');syncJob()};
  const reject=host.querySelector('#ecmRejectBox');
  reject.innerHTML=lastReject?'<div class="ecm-reject-banner"><b>Отклонено:</b> '+esc(lastReject.reason)+'<br>Если Nikon показывает окно отказа, нажмите ESC, затем наведитесь на следующую нужную точку и повторите замер.</div>':'';
  if(state.rejected.length)reject.innerHTML+='<details><summary>Отклонённых попыток: '+state.rejected.length+'</summary>'+
    state.rejected.slice().reverse().map(r=>'<div>'+esc(r.reason)+(r.rawObservation?.nodeName?' · '+esc(r.rawObservation.nodeName):'')+'</div>').join('')+'</details>';
  host.querySelector('#ecmBtnSubmit').disabled=e.phase!=='observe';
  const occ=host.querySelector('#ecmBtnOcc');if(occ)occ.disabled=e.phase!=='observe';
  const sms=host.querySelector('.ecm-sms-text');
  if(awaiting)sms.textContent='Прораб: оба поперечника и повтор приняты. Внесите рабочий проект Nikon в архив и проверьте восстановление. Логист меняет временный маршрут, допуск техники не выдаём.';
  else if(accepted)sms.textContent='Прораб: измерения и передача данных проверены. Зона контроля остаётся у логиста.';
 }
 const refresh=()=>{renderJournal();render()};
 function syncJob(){
  if(!opticsAck)return;
  linkedJobReady=false;
  postToInst({type:'ec:e02-job-sync',sessionToken,occlusionRevision:state.e02.occlusion.revision,state:snapshot()});
 }
 const commitUI=(kind,error)=>{
  if(!projectId){
   if(kind==='confirmed')submit.innerHTML='<div class="ecm-pass-banner">Измерения и обратный импорт приняты. <a class="ecm-btn" href="'+spec.brief.nextRoute+'">Далее</a></div>';
   return;
  }
  if(kind==='confirmed')submit.innerHTML='<div class="ecm-pass-banner">Измерения, повтор, перенос и запись в карьере приняты.</div>';
  if(kind==='pending')submit.innerHTML='<div class="ecm-pass-banner">Журнал и восстановленная копия сохранены локально. Подтверждаем запись в карьере…</div>';
  if(kind==='failed'){
   submit.innerHTML='<div class="ecm-reject-banner">Журнал и восстановленная копия сохранены локально. Карьера ещё не подтвердила приёмку.<br>'+esc(error?.message||error)+'<br><button class="ecm-btn primary" id="ecmE02CareerRetry">Повторить подтверждение</button></div>';
   host.querySelector('#ecmE02CareerRetry').onclick=publish;
  }
 };
 function publish(){
  if(!validateCompletedE02(snapshot()))return Promise.resolve(false);
  if(careerConfirmed)return Promise.resolve(true);
  if(commitPromise)return commitPromise;
  const detail={projectId,missionId:'E02',state:snapshot()};
  commitPromise=Promise.resolve().then(async()=>{
   commitUI('pending');
   try{
    if(projectId&&typeof onAccepted!=='function')throw Error('Не подключён обработчик карьеры.');
    if(typeof onAccepted==='function'){
     const ack=await onAccepted(detail);
     if(ack===false||ack?.accepted===false||ack?.ok===false||ack?.passed===false)throw Error(ack?.reason||ack?.error||'Карьера не приняла отчёт.');
    }
    careerConfirmed=true;
    if(!eventSent){
     eventSent=true;window.dispatchEvent(new CustomEvent('ec:career-accepted',{detail}));
     if(window.parent!==window&&projectId)window.parent.postMessage({type:'ec:career-accepted',...detail},location.origin);
    }
    commitUI('confirmed');render();return true;
   }catch(error){commitUI('failed',error);return false}
  }).finally(()=>{commitPromise=null});
  return commitPromise;
 }
 function initMeta(){
  sessionToken=Date.now().toString(36)+'-'+(++counter)+'-'+Math.random().toString(36).slice(2);
  opticsAck=false;linkedJobReady=false;
  return {sessionToken,occlusionOn:state.e02.occlusion.on,occlusionRevision:state.e02.occlusion.revision};
 }
 function occlusion(on){
  const old=snapshot();
  if(setE02Occlusion(state,Boolean(on))){
   try{persist(old)}catch(error){lastReject={reason:error.message};refresh();return state.e02.occlusion.on}
   opticsAck=false;linkedJobReady=false;
   postToInst({type:'ec:e02-occlusion',sessionToken,occlusionOn:state.e02.occlusion.on,occlusionRevision:state.e02.occlusion.revision});
   refresh();
  }
  return state.e02.occlusion.on;
 }
 function handle(event){
  const m=event.data;
  if(event.origin!==location.origin||event.source!==frame.contentWindow||!m?.type?.startsWith('ec:'))return;
  if(m.type==='ec:ready'){if(m.missionId==='E02')onReady();return}
  if(m.sessionToken!==sessionToken||m.occlusionRevision!==state.e02.occlusion.revision)return;
  if(m.type==='ec:e02-ready'){
   if(m.occlusionOn===state.e02.occlusion.on){opticsAck=true;syncJob();render()}return
  }
  if(!opticsAck)return;
  if(m.type==='ec:e02-job-ready'){linkedJobReady=m.ok===true;if(!linkedJobReady)lastReject={reason:m.error||'Рабочий проект не подтверждён.'};render();return}
  const old=snapshot();
  try{
   if(m.type==='ec:observation'){
    const rec=recordE02(state,m.obs);lastReject=rec?null:state.rejected.at(-1);persist(old);
    if(rec)syncJob();
   }else if(m.type==='ec:shot-rejected'){
    lastReject={reason:m.reason||'Нет наблюдения.',rawObservation:m.detail||null,stationId:state.stationId,ts:Date.now()};
    state.rejected.push(lastReject);persist(old);
   }else if(m.type==='ec:e02-transfer'){
    if(!linkedJobReady){lastReject={reason:'Дождитесь сохранения связанного проекта Nikon.'};render();return}
    const result=recordE02Transfer(state,m.kind,m.evidence);
    if(!result.ok){lastReject={reason:result.reason};render();return}
    persist(old);lastReject=null;
    if(result.complete){
     lastGrade={passed:true,progressAwarded:1,errors:[],summary:'Измерения, независимый повтор и проверочный импорт приняты.'};
     host.querySelector('[data-tab="submit"]').click();void publish();
    }
   }else return;
  }catch(error){lastReject={reason:error.message}}
  refresh();
 }
 function submitForm(values){
  const old=snapshot();
  let grade=gradeE02Measured(state,values);
  try{persist(old)}catch(error){grade={passed:false,errors:[error.message],summary:'Отчёт не сохранён. Прогресс не начислен.'}}
  lastGrade=grade;
  if(grade.measurementsAccepted){
   submit.innerHTML='<div class="ecm-pass-banner"><b>Измерения приняты, требуется передача данных.</b><br>'+esc(grade.summary)+'<br><button class="ecm-btn primary" id="ecmE02SubmitTransfer">Рабочий проект и обратный импорт</button></div>';
   host.querySelector('#ecmE02SubmitTransfer').onclick=()=>{host.querySelector('[data-tab="journal"]').click();setMode('instrument');syncJob()};
   syncJob();
  }else if(grade.passed)void publish();
  else submit.innerHTML='<div class="ecm-reject-banner"><b>Отклонено</b><br>'+esc(grade.summary)+'<ul>'+grade.errors.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';
  refresh();return grade;
 }
 function resume(){refresh();if(state.e02.phase==='accepted')setTimeout(()=>{void publish()},0)}
 return {initMeta,occlusion,handle,submitForm,resume,render,getLastGrade:()=>lastGrade,getSerializedState:snapshot,
 getDiagnostics:()=>({phase:state.e02.phase,observations:state.observations.length,occlusion:state.e02.occlusion,opticsReady:opticsAck,linkedJobReady,transferReady:Boolean(state.e02.transfer.export),careerConfirmed,careerCommitPending:Boolean(commitPromise),storageKey:store.key})};
}
