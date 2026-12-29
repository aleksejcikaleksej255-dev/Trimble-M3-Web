import {createF09,applyF09,validateCompletedF09} from './15-18/f09-engine.mjs';
import {createState,event,restore,validateCompletedF10,validateCompletedF11,validateCompletedF12} from './19-22/field-engine.mjs';
import {exactEvidence} from './common/measurement-contract.mjs';
import {verifyFieldReceipt} from './common/receipt-registry.mjs';
import {capture,setupEvent} from './capture.mjs';
const ids=['F09','F10','F11','F12'];
const validate={F09:validateCompletedF09,F10:validateCompletedF10,F11:validateCompletedF11,F12:validateCompletedF12};
const clone=structuredClone;
const deny=reason=>({ok:false,reason});
const allowed={
 F09:['height-role','safe-choice','catalog','solve','reject-revision','submit'],
 F10:['revision','move','settle','bind','lose','recover','grade'],
 F11:['revision','position-staff','grade'],
 F12:['revision','pre-hold','crew-corrected','pour','post-hold','grade']
};
export function openField({missionId:id,projectId,jobId,prior,catalog,verifyPrior,storage=localStorage,frameWindow,origin=location.origin}){
 const i=ids.indexOf(id), card=catalog.order.find(x=>x.id===id);
 if(i<0||card?.ordinal!==18+i||!jobId||!projectId||!origin||origin==='null'||!frameWindow||
   prior?.projectId!==projectId||prior.missionId!==(ids[i-1]||'F08')||verifyPrior(prior)!==true||
   (i&&!validate[ids[i-1]](prior.journal)))throw Error('Нет принятой предыдущей работы этого проекта');
 const first=()=>i?createState(id):createF09({projectId,f08:prior.journal});
 const key='geo.native1821.'+JSON.stringify([projectId,id]);
 let raw=storage.getItem(key),state=first(),ticket=null;
 if(raw!==null){
  const r=JSON.parse(raw);
  if(r.projectId!==projectId||r.jobId!==jobId||r.sha!==card.sha256||r.id!==id||!Array.isArray(r.events))throw Error('Несовместимый проект');
  if(i)state=restore(id,r.journal);
  else for(const e of r.events){
   const next=applyF09(state,e);if(!next.ok)throw Error(next.reason);state=next.state;
  }
  if(!state||state.missionId!==id||!exactEvidence(state.events,r.events))throw Error('Журнал повреждён');
 }
 function commit(action){
  if(storage.getItem(key)!==raw)return deny('Журнал изменён в другой вкладке');
  const next=clone(state),e=clone(action);
  const out=i?event(next,e):applyF09(next,{...e,seq:state.events.length+1,id:crypto.randomUUID()});
  if(!out.ok)return out;
  const candidate=i?next:out.state;
  const data=JSON.stringify({id,projectId,jobId,sha:card.sha256,events:candidate.events,...(i?{journal:candidate}:{})});
  storage.setItem(key,data);
  if(storage.getItem(key)!==data)throw Error('Ошибка сохранения');
  state=candidate;raw=data;ticket=null;
  return {ok:true,grade:clone(state.grade)};
 }
 function controls(e){
  if(!allowed[id].includes(e?.type))return deny('Действие требует прибора или сцены');
  return commit(e);
 }
 function arm(){
  ticket=crypto.randomUUID();
  return {ticket,missionId:id,projectId,jobId};
 }
 function receive(message,world){
  const d=message?.data;
  if(!ticket||message.origin!==origin||message.source!==frameWindow||d?.ticket!==ticket||
   d?.projectId!==projectId||d.jobId!==jobId||d.missionId!==id)return deny('Устаревший вызов прибора');
  ticket=null;
  const e=d.type==='native-setup'?setupEvent(state,d.ack):capture(state,d,world);
  return e?commit(e):deny('Проверьте установку, резкость и видимость цели');
 }
 async function photograph(canvas){
  if(id!=='F12'||!canvas?.toBlob)return deny('Необходим кадр плиты');
  const original=raw;
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
  if(!blob?.size)return deny('Нет снимка');
  const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  if(raw!==original)return deny('Повторите снимок после смены этапа');
  return commit({type:'photo',epoch:state.epoch,source:'native-canvas-capture:v1',capturedAt:Date.now(),
   sha256:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')});
 }
 function receipt(verifyNativeSession){
  if(!state.passed||raw!==storage.getItem(key)||!validate[id](state))return null;
  const r={missionId:id,ordinal:card.ordinal,projectId,jobId,sourceCardSHA256:card.sha256,mode:'career',journal:clone(state)};
  return verifyFieldReceipt(r,{projectId,sourceCardSHA256:card.sha256,verifyNativeSession})?r:null;
 }
 return {get state(){return clone(state)},controls,arm,receive,photograph,receipt,key};
}
