import {createM3ServiceState,applyM3ServiceEvent,validateCompletedM3Service} from '../common/m3-service-gate.mjs';
import {makeArchive} from './m3-exchange.mjs';
import {exactEvidence} from '../common/measurement-contract.mjs';

// Mount ONLY the existing native M3 keyboard, after its real E04 job is opened.
// The standalone trainer's boot44 CSS hides all body siblings except its hub;
// e04Mount moves #photoFrame to body, so closing the standalone hub alone
// can leave the actual keyboard (and subsequent serial dialog) invisible.
export function mountNativeServicePanel(doc,win){
 if(typeof win.e04Mount!=='function')throw Error('Панель M3 не готова. Повторите вход, ход сохранён.');
 win.e04Mount();
 const photo=doc.getElementById('photoFrame'),panel=photo?.querySelector('#replica');
 if(photo?.parentElement!==doc.body||!panel?.querySelector('[data-key="MENU"]'))
  throw Error('Не найдена клавиатура M3. Повторите вход, ход сохранён.');
 doc.documentElement.classList.remove('boot44');
 doc.getElementById('m3Wait')?.remove();
 // Maintain visibility even if startup styles are still present after the mount.
 photo.style.setProperty('visibility','visible','important');
 photo.style.setProperty('opacity','1','important');
 photo.style.setProperty('pointer-events','auto','important');
}

export async function service({projectId,frame,work,say,journal}){
 const api=window.GeoCareer;
 const before=api.snapshot(projectId).lateReceipts;
 if(!before.F07)await api.acceptLate(projectId,'F07',{missionId:'F07',projectId,storageScope:'career',journal});
 const receipts=api.snapshot(projectId).lateReceipts;
 if(!exactEvidence(receipts.F07.journal,journal))throw Error('Не подтверждён перенос отметки');
 const source=receipts.E04.journal,job=source.archive.job,jobId=job.jobId;
 const initial=createM3ServiceState({projectId,jobId,acceptedCount:12,job});
 const key='geolab.ec1114.career.'+encodeURIComponent(projectId)+'.service';
 let raw=localStorage.getItem(key),s=initial;
 for(const ev of raw?JSON.parse(raw):[]){
  const r=applyM3ServiceEvent(s,ev);if(!r.ok)throw Error(r.reason);s=r.state;
 }
 function act(ev){
  if(localStorage.getItem(key)!==raw)throw Error('Состояние изменилось');
  const r=applyM3ServiceEvent(s,{...ev,id:crypto.randomUUID(),seq:s.events.length+1});
  if(!r.ok)throw Error(r.reason);
  const bytes=JSON.stringify(r.state.events);localStorage.setItem(key,bytes);
  if(localStorage.getItem(key)!==bytes)throw Error('Ошибка сохранения');
  raw=bytes;s=r.state;render();
 }
 const token=crypto.randomUUID();
 const proof=operation=>({operation,projectId,jobId,model:'Trimble M3',source:'Trimble-M3-native-menu',channel:'serial',transferId:crypto.randomUUID()});
 let native,connected=false;
 window.__GeoLab1114E04={projectId,token,createExchange(driver){
  native=driver;
  return {
   connect(p){connected=p==='XON/XOFF';if(!connected)throw Error('Подключите XON/XOFF')},
   exportJob(){
    if(!connected)throw Error('Нет соединения');
    const archive=makeArchive(source,native.readActiveJob(),jobId);
    if(!exactEvidence(archive,source.archive))throw Error('Исходный проект склада E04 изменён');
    const bytes=JSON.stringify(archive);
    if(s.phase==='backup')act({type:'export',native:proof('export'),archive:bytes});
    else if(bytes!==s.archive?.text)throw Error('Архив не совпадает');
    return {bytes,mime:'application/json',filename:'E04-service.json'};
   },
   importJob(text,id){
    if(!connected||s.phase!=='restore'||text!==s.archive.text||!id||native.listJobIds().includes(id))throw Error('Проверьте архив и новое имя');
    const recovered=JSON.parse(text).job;
    const clone={...recovered.native,name:id};
    native.createIsolatedJob(clone);
    const read=structuredClone(native.readJob(id));
    if(!exactEvidence(clone,read))throw Error('Не подтверждена запись копии');
    act({type:'restore',archive:text,native:proof('import'),restoredJob:{...recovered,native:{...read,name:jobId}},copyId:id});
    return {jobId:id};
   }
  };
 }};
 function render(){
  document.querySelector('h1').textContent='Резервная копия E04';
  document.querySelector('small').textContent='Задание 12 из 20 · обслуживание M3';
  document.querySelector('aside p').textContent='Перед обслуживанием M3 проверьте восстановление данных склада. Сброс касается только учебной копии в этой смене.';
  document.querySelector('details').hidden=true;
  work.replaceChildren();
  say(({backup:'MENU → 7 → Выгрузить → MEAS/ENT → F4. Подключите XON/XOFF и сохраните архив.', 'read-back':'Откройте скачанный файл для проверки.',confirm:'Архив проверен. Подтвердите очистку учебной копии.',restore:'MENU → 7 → Восстановить. Выберите тот же файл и новое имя.',verify:'Проверьте восстановленный журнал.',done:'Данные восстановлены. Отметка RB-L передана.'})[s.phase]);
  const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=async()=>{try{await fn()}catch(err){say(err.message)}};work.append(b)};
  if(s.phase==='read-back'){
   const f=document.createElement('input');f.type='file';work.append(f);
   button('Прочитать архив',async()=>act({type:'inspect-backup',archive:await f.files[0].text()}));
  }
  if(s.phase==='confirm')button('Очистить только учебную копию E04',()=>act({type:'confirm-service',confirmed:true}));
  if(s.phase==='verify')button('Проверить восстановленные точки',()=>{
   const db=JSON.parse(localStorage.getItem('geolab.ec1114.career.'+encodeURIComponent(projectId)+'.inst.E04.trimbleMenuM3v1'));
   const copy=db.jobs.find(j=>j.name===s.events.at(-1).copyId);
   act({type:'verify-restore',inspectedJob:{...job,native:{...copy,name:jobId}}});
  });
  if(s.resolved&&validateCompletedM3Service(s,initial))api.nextLate(projectId,'F07').then(next=>{
   if(!window.__geolabNotifyAccepted?.('F07',next,projectId)&&next)location.replace('../production/'+next.toLowerCase()+'.html?careerProject='+encodeURIComponent(projectId));
  });
 }
 frame.onload=()=>{
  const doc=frame.contentDocument;
  function enable(){
   for(const d of doc.querySelectorAll('dialog[open]:not(#e04SerialTransfer)'))d.close();
   for(const el of doc.querySelectorAll('[inert]'))el.inert=false;
  }
  enable();
  new MutationObserver(enable).observe(doc.body,{attributes:true,subtree:true,attributeFilter:['inert','open']});
  try{mountNativeServicePanel(doc,frame.contentWindow)}catch(e){say(e.message)}
 };
 frame.src='../../trimble-service.html?ecMission=E04&careerProject='+encodeURIComponent(projectId)+'&careerToken='+token;
 render();
}
