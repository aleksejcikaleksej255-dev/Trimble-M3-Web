import {MISSIONS,toWorld} from './19-22/survey-data.mjs';
import {event,restore} from './19-22/field-engine.mjs';
import {sceneRecipe} from './19-22/mission-runtime.mjs';
import {capture,setupEvent} from './capture.mjs';

// Adapter for a single setup/read transaction. The host owns the station choice,
// revision, crew and pole moves. Dispose when changing phase or leaving the scene.
export function optics(state,overlay,stationId,target){
 const m=state.missionId,c=MISSIONS[m],st=c?.stations[stationId];
 if(!['F10','F11','F12'].includes(m)||!st||stationId.startsWith('L')||state.passed||
    !restore(m,state)||state.revision!==c.revision)throw Error('Проверьте этап и установку');
 const s=structuredClone(state);
 const setup=s.station!==stationId;
 if(setup&&!event(s,{type:'setup',station:stationId,epoch:s.epoch,setupRevision:s.setupRevision+1}).ok)throw Error('Станция недоступна');
 if(!s.oriented&&target!==st.bs)throw Error('Сначала ориентируйте прибор');
 if(target==='PARTNER'&&(m!=='F10'||!s.partnerSettled||!s.partner))throw Error('Остановите веху');
 const plan=sceneRecipe(s,overlay);
 const assets=[...plan.staticRows,...plan.dynamics].filter(x=>x.raycastable).map(x=>({
  id:x.id,file:'/native1821/'+(x.file.startsWith('assets/')?'19-22/':'')+x.file,sha256:x.sha256,
  positionENU:x.positionENU??x.position,rotationZ:x.rotationZ??x.rotation[2],raycastable:true
 }));
 return {setup,assets,axis:toWorld(m,st.axis),binding:{stationId,target,revision:s.setupRevision,epoch:s.epoch,orientationDeg:0,
  partnerRevision:s.partnerRevision,settled:s.partnerSettled}};
}
export async function connectTS({field,frame,stationId,target,status,complete,signal,guideMode}){
 const start=field.state,m=start.missionId;
 const plan=optics(start,await (await fetch('/native1821/19-22/preview-overlay.json')).json(),stationId,target);
 if(signal.aborted)return;
 const origin=location.origin,win=frame.contentWindow;
 let ready=false,module=false,current,held,done=false,retry=false;
 const say=d=>win.postMessage(d,origin);
 const failure=why=>{done=true;status(why)};
 function issue(type){
  current={...field.arm(),...plan.binding,assets:plan.assets,type};
  say(current);
 }
 const first=field.arm(),scope=JSON.stringify([first.projectId,first.jobId,m]);
 function receive(e){
  if(e.source!==win||e.origin!==origin||done)return;
  const d=e.data;if(!d)return;
  if(d.type==='ec:ready')ready=true;
  if(d.type==='frame-module')module=true;
  if(!current&&module&&ready){
   issue('prepare');
   say({...plan.binding,type:'ec:init',missionId:m,stationENU:plan.axis,setupRevision:plan.binding.revision,
    ...(m==='F11'?{guideMode}:{}),
    assets:plan.assets,originENU:[74,81,0],datumH0:100,defaultAz:0,defaultElev:0});
   return;
  }
  if(['rejected','ec:shot-rejected'].includes(d.type)){status(d.reason);return}
  if(!current||d.ticket!==current.ticket)return;
  if(d.type==='armed'){if(!retry)status('Прибор готов');return}
  if(d.type==='stored'&&held&&held.data.sample.id===d.id){
   const db=JSON.parse(localStorage.getItem('native1821.focus.'+scope)||'null');
   const r=db?.jobs?.flatMap(j=>j.raw).find(r=>r.captureId===d.id);
   const n=held.data.sample;
   if(!r||r.ticket!==d.ticket||r.pointId!==target||r.stationId!==stationId||r.revision!==n.setupRevision||
      r.projectId!==first.projectId||r.jobId!==first.jobId||r.epoch!==n.epoch||r.rawDistance!==n.rawDistance||
      r.haDeg!==n.haDeg||r.zenithDeg!==n.zenithDeg)return failure('Не подтверждена запись FOCUS');
   const result=field.receive(held,win.readWorld());
   if(!result.ok)return failure(result.reason);
   done=true;complete(field.state);return;
  }
  if(d.missionId!==m||d.jobId!==first.jobId||d.projectId!==first.projectId)return;
  if(d.type==='native-setup'&&current.type==='prepare'){
   if(!setupEvent(start,d.ack)||d.ack.revision!==plan.binding.revision||d.ack.stationId!==stationId||d.ack.epoch!==start.epoch)return failure('Ошибка установки');
   if(plan.setup){const r=field.receive(e);if(!r.ok)return failure(r.reason)}
   issue('arm');return;
  }
  if(d.type!=='native-reading'||held||current.type!=='arm')return;
  const s=field.state,a=capture(s,d,win.readWorld());
  if(!a||d.sample.target!==target||!event(s,a).ok){retry=true;issue('arm');status('Проверьте цель и режим измерения');return}
  held=e;say({...current,type:'store',captureId:d.sample.id});
 }
 window.addEventListener('message',receive,{signal});
 frame.src='f06/optics/instruments/focus-6plus-ec.html?dynamic=1&ecMission='+m+'&scope='+encodeURIComponent(scope);
}
