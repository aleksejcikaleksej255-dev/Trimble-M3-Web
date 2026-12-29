/* Native SOUTH DL-202 U02 bridge. Actual capture is still pixel decoding in its original camera. */
import {nativeSetup,sight} from './u02-layout.mjs';
const active=new URLSearchParams(location.search).get('ecMission')==='U02';
if(active){
 let api=null,session=null;
 const post=data=>parent!==window&&parent.postMessage(data,location.origin);
 const chip=(msg,err=false)=>{
  let el=document.querySelector('#ecDlChip');if(!el){el=document.createElement('div');el.id='ecDlChip';el.setAttribute('role','status');el.style.cssText='position:fixed;right:9px;bottom:9px;z-index:9999;background:#152733ee;color:#eff8f5;border:1px solid #6bada3;border-radius:6px;padding:8px 12px;font:600 12px/1.35 system-ui;pointer-events:none;max-width:min(360px,90vw)';document.body.append(el)}
  el.textContent=msg;el.style.borderColor=err?'#e98e7e':'#6bada3';
 };
 const guide=()=>{
  if(!session){chip('Выберите текущую установку в полевом журнале.');return}
  const s=sight(session.setupId,session.role);chip(`${session.setupId} · ${session.role==='BS'?'задняя':'передняя'} рейка ${s.pointName}. Поверните прибор, вручную наведите перекрестие и настройте резкость. MEAS.`);
 };
 function apply(d){
  if(!api)return;
  if(!d.setupId||!sight(d.setupId,d.role)||!Number.isInteger(d.revision)||d.revision<1){session=null;api.setInactive();guide();return}
  const same=session?.setupId===d.setupId&&session.revision===d.revision;
  session={setupId:d.setupId,role:d.role,revision:d.revision,mode:d.mode};
  const cfg=nativeSetup(d.setupId,d.role,d.revision,d.mode);
  if(same)api.setRole(cfg);else api.setSetup(cfg);
  guide();
 }
 function reading(result){
  const s=session&&sight(session.setupId,session.role);
  if(!s||!result||result.target!==s.target||!Number.isFinite(result.r)||!Number.isFinite(result.d)||!result.focused||!result.levelled){
   const reason='Нужна физическая рейка текущего шага, ручное наведение и резкость. Отсчёт не записан.';chip(reason,true);post({type:'dl:rejected',reason});return;
  }
  const row={id:`U02-${session.revision}-${session.role}`,source:'SOUTH-DL202:pixel-decoder:v2',setupId:s.setupId,leg:s.leg,role:s.role,revision:session.revision,target:s.target,pointId:s.pointId,pointName:s.pointName,rod:Number(result.r.toFixed(4)),dist:Number(result.d.toFixed(3)),cross:Number(result.cross),focusError:Number(result.focusError),focused:true,levelled:true};
  post({type:'dl:reading',row});
 }
 window.addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin)return;
  const d=e.data;if(d?.type==='dl:set-setup')apply(d);
  else if(d?.type==='dl:ack'){
   if(!d.ok)chip(d.reason||'Отсчёт не принят.',true);
   else if(d.row)chip(`Принято: ${d.row.pointName} · ${d.row.rod.toFixed(3)} м. Следуйте журналу.`);
  }
 });
 window.__dlBridge={active:true,attach(native){api=native;api.setInactive();guide();post({type:'dl:ready'})},onReading:reading,onRejected(reason){chip(reason,true);post({type:'dl:rejected',reason})},onExport(){/* native File Output optional; U02 acceptance uses physical raw journals */}};
 // No alternate capture, aiming or focus QA path in this bridge.
}
