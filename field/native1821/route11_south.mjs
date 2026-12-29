import {F11,toWorld} from './19-22/survey-data.mjs';
import {sceneRecipe} from './19-22/mission-runtime.mjs';
import {event,restore} from './19-22/field-engine.mjs';
import {capture,setupEvent} from './capture.mjs';

export function levelPlan(start,step,overlay){
 const {station,target,role}=step, conf=F11.stations[station],s=restore('F11',start);
 if(!s||s.passed||s.revision!==F11.revision||!['L11A','L11B'].includes(station)||!conf)throw Error('Сначала закончите плановую съёмку');
 const change=start.station!==station,se={type:'setup',station,epoch:s.epoch,setupRevision:s.setupRevision+1};
 if(change&&!event(s,se).ok)throw Error('Недоступная установка');
 const move=s.staffTarget!==target,pe={type:'position-staff',target,setupRevision:s.setupRevision,staffRevision:s.staffRevision+1};
 if(move&&!event(s,pe).ok)throw Error('Недоступная точка рейки');
 const plan=sceneRecipe(s,overlay);
 const assets=[...plan.staticRows,...plan.dynamics].filter(a=>a.raycastable).map(a=>({
 id:a.id,file:'/native1821/'+(a.file.startsWith('assets/')?'19-22/':'')+a.file,sha256:a.sha256,
 positionENU:a.positionENU??a.position,rotationZ:a.rotationZ??a.rotation[2],raycastable:true
 }));
 const axis=toWorld('F11',conf.axis),foot=toWorld('F11',conf.foot);
 const p=toWorld('F11',F11.verticalRef[target]??F11.piles[target].actual);
 return {change,move,se,pe,assets,axis,foot,position:p,revision:s.setupRevision,staffRevision:s.staffRevision,
 cfg:{id:station,role:role==='FS'?'FS':'BS',aName:target,bName:target,stX:axis[0],stZ:-axis[1],stH:axis[2]+100,
 aX:p[0],aZ:-p[1],aH:p[2]+100,bX:p[0],bZ:-p[1],bH:p[2]+100,aBias:0,bBias:0}};
}
export async function connectSouth11({field,frame,step,mode,status,complete,signal}){
 const s=field.state,m='F11',plan=levelPlan(s,step,await(await fetch('/native1821/19-22/preview-overlay.json')).json());
 if(signal.aborted)return;
 const win=frame.contentWindow,origin=location.origin,first=field.arm(),scope=JSON.stringify([first.projectId,first.jobId,m]);
 let current,held,ready=false,module=false,done=false;
 const say=d=>win.postMessage(d,origin);
 function issue(type){
 current={...field.arm(),type,stationId:step.station,target:step.target,role:step.role,epoch:s.epoch,
 revision:plan.revision,staffRevision:plan.staffRevision};
 say(type==='prepare'?{...current,assets:plan.assets,cfg:{...plan.cfg,mode:mode==='training'?'training':'control'}}:current);
 }
 function receive(e){
 if(done||e.origin!==origin||e.source!==win||!e.data)return;
 const d=e.data;
 if(d.type==='dl:ready')ready=true;if(d.type==='frame-module')module=true;
 if(ready&&module&&!current){issue('prepare');return}
 if(d.type==='rejected'){status(d.reason);return}
 if(!current||d.ticket!==current.ticket)return;
 if(d.type==='armed'){status('Прибор готов');return}
 if(d.type==='native-setup'&&current.type==='prepare'){
  if(!setupEvent(s,d.ack)||d.ack.revision!==plan.revision||d.ack.epoch!==s.epoch||d.ack.stationId!==step.station)return status('Установка не подтверждена');
  if(plan.change){const r=field.receive(e);if(!r.ok)return status(r.reason)}
  if(plan.move){const r=field.controls(plan.pe);if(!r.ok)return status(r.reason)}
  return issue('arm');
 }
 if(d.type==='stored'&&held&&d.id===held.data.sample.id){
  const n=held.data.sample,rows=JSON.parse(localStorage.getItem('native1821.south.'+scope)||'null')?.rows||[];
  const hits=rows.filter(x=>x.captureId===d.id);const r=hits[0];
  if(hits.length!==1||r.ticket!==d.ticket||!r.strip||r.r!==n.rod||r.d!==n.dist||r.projectId!==first.projectId||r.jobId!==first.jobId||r.pointId!==step.target||r.revision!==plan.revision||r.staffRevision!==plan.staffRevision)return status('Память нивелира не подтвердила отсчёт');
  const result=field.receive(held,win.readWorld());if(!result.ok)return status(result.reason);
  done=true;return complete();
 }
 if(d.type!=='native-reading'||held||current.type!=='arm')return;
 const state=field.state,a=capture(state,d,win.readWorld());
 if(!a||!event(state,a).ok){issue('arm');status('Отсчёт отклонён. Проверьте пятку рейки, видимость и фокус.');return}
 held=e;say({...current,type:'store',captureId:d.sample.id});
 }
 window.addEventListener('message',receive,{signal});
 frame.src='instruments/south-f11.html?ecMission=F11&scope='+encodeURIComponent(scope);
}
