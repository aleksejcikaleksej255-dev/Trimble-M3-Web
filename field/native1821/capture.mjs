import {MISSIONS,toWorld} from './19-22/survey-data.mjs';
import {createPhysicalCapture} from './19-22/runtime-adapter.mjs';
import {LAYOUT as L} from './15-18/layout-data.mjs';
import {nativePolarSetup,nativePolarRow,FOCUS_SOURCE} from './15-18/polar-native-contract.mjs';
import {levelSight,actualDecoderRow,F08_GEOMETRY,ROD_SHA,INSTRUMENT_SHA,LEVEL_SOURCE} from './15-18/level-native-contract.mjs';
const epoch='F09-evening-1',level='F09-height';
const vec=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const same=(a,b)=>vec(a)&&vec(b)&&Math.hypot(...a.map((x,i)=>x-b[i]))<.00025;
export function setupEvent(s,a){
 if(a?.ack!==true||!a.stationId)return null;
 const id=a.stationId,m=s.missionId;
 if(m==='F09'){
  if(a.epoch!==(id==='L-F09'?level:epoch)||a.revision!==s.revision+1)return null;
  if(id==='L-F09')return same(a.footWorld,L.F08.stationENU)&&a.instrumentSHA256===INSTRUMENT_SHA?
    {type:'height-setup',setupId:id,revision:a.revision,geometrySHA256:a.geometrySHA256,axisWorld:a.axisWorld,ack:true}:null;
  const cfg=nativePolarSetup(m,id,a.revision,a.orientationDeg);
  if(!cfg||!same(a.axisWorld,cfg.axisWorld)||!same(a.footWorld,cfg.footWorld)||a.geometrySHA256!==cfg.geometrySHA256)return null;
  return {...cfg,epoch,type:id==='S0'?'setup-blocked':'setup-safe',ack:true};
 }
 const st=MISSIONS[m].stations[id];
 if(!st||!same(a.axisWorld,toWorld(m,st.axis))||!same(a.footWorld,toWorld(m,st.foot)))return null;
 return {type:'setup',station:id,epoch:a.epoch,setupRevision:a.revision};
}
function first({T,scene,getRayMeshes},o,d){
 const v=p=>new T.Vector3(p[0],p[2],-p[1]);
 scene.updateMatrixWorld(true);
 const visible=obj=>{for(let p=obj;p;p=p.parent)if(!p.visible)return false;return true};
 const h=new T.Raycaster(v(o),v(d).normalize(),.005).intersectObjects(getRayMeshes().filter(visible),false)[0];
 const meta=h?.object.userData.field19;
 return meta&&{...meta,world:[h.point.x,-h.point.z,h.point.y],distance:h.distance};
}
export function capture(s,d,world){
 const n=d.sample;
 if(d.type!=='native-reading'||!world||!n?.id||!vec(n.rayOriginWorld)||!vec(n.rayDirectionWorld)||
   Math.abs(Math.hypot(...n.rayDirectionWorld)-1)>.0001||n.focused!==true)return null;
 if(s.missionId!=='F09'){
  if(n.epoch!==s.epoch||n.setupRevision!==s.setupRevision||n.station!==s.station)return null;
  const cap=createPhysicalCapture(world.T,world.scene,world.getRayMeshes);
  return n.action==='native-POW-MEAS'?cap.dl(s,n):cap.ts(s,n);
 }
 if(n.setupRevision!==s.revision||n.epoch!==(s.phase==='height-observe'?level:epoch)||n.station!==(s.phase==='height-observe'?'L-F09':s.station?.id))return null;
 const hit=first(world,n.rayOriginWorld,n.rayDirectionWorld);
 if(!hit)return null;
 if(s.phase==='height-observe'){
  const t=s.heightSelected;
  if(!t||n.action!=='native-POW-MEAS'||n.decoderSource!==LEVEL_SOURCE||n.levelled!==true||
    n.geometrySHA256!==F08_GEOMETRY('AFTER')||hit.assetSHA256!==ROD_SHA||
    hit.nodeName!=='u02-rod'||!['rod','stripe'].includes(hit.material)||!world.confirmStaffContact?.(n.footWorld))return null;
  const q=levelSight(level,'L-F09',t.role,t.pointId,s.revision,level);
  if(!same(q.axisENU,n.rayOriginWorld)||!same(q.footENU,n.footWorld))return null;
  const row=actualDecoderRow(level,q,n,{captureId:n.id,assetValidated:true,guardPassed:true});
  return row?{type:'height-shot',row}:null;
 }
 if(n.action!=='native-MEAS'||n.edmMode!=='PR'||!s.station||
   !same(n.rayOriginWorld,L.F09.stations[s.station.id].axisENU)||hit.assetSHA256!==L.assetPins.F09.sha256)return null;
 if(s.phase==='blocked-observe'&&n.target==='W4')return {type:'blocked-shot',source:FOCUS_SOURCE.F09,
  stationId:s.station.id,revision:s.revision,targetId:n.target,firstHitKind:'occluder',
  firstHitNode:hit.nodeName,firstHitMaterial:hit.material,assetSHA256:hit.assetSHA256,hitWorld:hit.world};
 const row=nativePolarRow('F09',s,{...hit,node:hit.nodeName,kind:'measurement'},{id:'F09:'+s.revision+':'+n.target,epoch,mode:n.edmMode,
  haDeg:n.haDeg,zenithDeg:n.zenithDeg,rawSD:n.rawDistance,focused:n.focused,guardPassed:true,
  assetValidated:true,targetId:n.target,setupRevision:n.setupRevision});
 return row?{type:'shot',row}:null;
}
