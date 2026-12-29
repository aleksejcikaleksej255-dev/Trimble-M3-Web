/* Instrument-side bridge for the genuine native firmware capture paths. No aiming, measurement,
 * typing or expected numerical results here. Attach in existing SOUTH recordScan or Nikon/FOCUS
 * actual MSR completion AFTER original pixel decode / physical shared ray and hardware validation.
 */
import {SPECS,NATIVE_TS_SOURCE,NATIVE_DL_SOURCE,d3} from './layout.mjs';
const finite=x=>typeof x==='number'&&Number.isFinite(x);const vec=x=>Array.isArray(x)&&x.length===3&&x.every(finite);
export function connectNative27({applyPhysicalSetup,disablePhysicalSetup,windowRef=window}){
 const missionId=new URL(windowRef.location.href).searchParams.get('ecMission');if(!SPECS[missionId])return null;
 const spec=SPECS[missionId],origin=windowRef.location.origin;let cfg=null,ready=false,seq=0,generation=0;
 function reject(reason){windowRef.parent.postMessage({type:'geolab:27-30:native-rejected',missionId,reason},origin);return false}
 async function listener(e){if(e.source!==windowRef.parent||e.origin!==origin)return;const d=e.data;
  if(d?.type==='geolab:27-30:disable'){cfg=null;ready=false;generation++;disablePhysicalSetup?.();return}
  if(d?.type!=='geolab:27-30:setup'||d.missionId!==missionId||d.manualAim!==true||d.manualFocus!==true||typeof d.session!=='string')return;
  const gen=++generation;cfg=d;ready=false;seq=0;
  // Callback rebinds actual model/station/rod pose ONLY. It must not move limb to target or set focus.
  try{const actual=await applyPhysicalSetup(d);if(gen!==generation)return;if(!actual?.ready){reject('Полигон или прибор ещё не готов.');return}ready=true;windowRef.parent.postMessage({type:'geolab:27-30:native-ready',missionId,session:d.session,generation:d.generation},origin)}catch(e){reject(e?.message||String(e))}
 }
 windowRef.addEventListener('message',listener);
 function goodStation(actual){return ready&&cfg&&actual&&actual.stationId===cfg.stationId&&actual.stationRevision===cfg.stationRevision&&actual.targetRevision===cfg.targetRevision}
 function emit(row){
  if(!cfg||!ready)return false;const token=cfg.session,gen=cfg.generation;const n=++seq;
  windowRef.parent.postMessage({type:'geolab:27-30:native-capture',missionId,session:token,generation:gen,captureSeq:n,stationRevision:cfg.stationRevision,targetRevision:cfg.targetRevision,raw:{...row,nativeObservationId:`${token}:${n}`}},origin);return true;
 }
 return {
  // SOUTH: call only from original completed recordScan, not capture() (called several times per measurement).
  completedSouth(native,actual){
   if(missionId!=='E10'||!goodStation(actual)||native?.decoded!==true||native?.completed!==true||native?.distanceOnly||!native?.focused||!native?.levelled||!finite(native.rod)||!finite(native.dist)||!finite(native.cross)||!finite(native.focusError)||!actual.rayClear)return reject('Нужен завершённый подлинный пиксельный отсчёт по рейке.');
   const physical=actual.staffs?.find(s=>s.nativeName===native.target&&s.assetId===native.physicalAssetId);
   if(!physical||physical.scanNode!=='CORE_STAFF_SCAN_FACE'||!vec(physical.physicalFootENU)||!vec(physical.scanZeroENU))return reject('Нет фактической штрихкодовой рейки/известного нуля.');
   const id=physical.pointId,t=spec.points[id];if(!t||id!==cfg.expectedTargetId)return reject('Измерена не та физическая рейка.');
   // Values from original native barcode decoder and actual loaded staff transform, never expectedNative().
   return emit({source:NATIVE_DL_SOURCE,stationId:actual.stationId,targetId:id,role:actual.role,code:native.code,edmMode:'LEVEL',rod:native.rod,dist:native.dist,cross:native.cross,focusError:native.focusError,focused:native.focused,levelled:native.levelled,rayClear:actual.rayClear,zeroOffset:physical.zeroOffset,assetId:physical.assetId,scanNode:physical.scanNode,physicalFootENU:physical.physicalFootENU,scanZeroENU:physical.scanZeroENU});
  },
  // TS: call from firmware actual MSR1/MSR2 completion with first real renderer ray hit.
  completedTotalStation(native,actual,hit){
   if(missionId==='E10'||!goodStation(actual)||native?.completed!==true||!native?.focused||!native?.levelled||hit?.hit!==true||hit.kind!=='meas'||!vec(hit.enu)||!vec(hit.rayOriginENU)||!vec(hit.rayDirectionENU)||!finite(native.sd)||!finite(native.hd)||!finite(native.haDeg)||!finite(native.vaDeg)||!finite(native.elevationDeg)||!finite(native.aimErrorDeg)||!finite(native.focusError)||!['FL','FR'].includes(native.face))return reject('Нужен настоящий завершённый луч штатного тахеометра.');
   // PR: ray must actually strike author optical glass, then use measured mesh centre. NP: first hit on physical surface.
   const enu=native.edmMode==='PR'?hit.opticalCenterENU:hit.enu;if(!vec(enu))return reject('Нет фактического оптического центра отражателя.');
   const matches=Object.values(spec.points).filter(p=>p.assetId===hit.assetId&&p.node===hit.nodeName&&d3(p.enu,enu)<.03);if(matches.length!==1)return reject('Первый луч не соответствует предъявленной физической цели.');
   const target=matches[0];if(target.id!==cfg.expectedTargetId)return reject('Неверная физическая точка.');
   return emit({source:NATIVE_TS_SOURCE,stationId:actual.stationId,targetId:target.id,role:actual.role,code:native.code,edmMode:native.edmMode,focused:native.focused,levelled:native.levelled,rayHit:true,nodeName:hit.nodeName,assetId:hit.assetId,enu,rayOriginENU:hit.rayOriginENU,rayDirectionENU:hit.rayDirectionENU,distance:native.sd,hd:native.hd,haDeg:native.haDeg,vaDeg:native.vaDeg,face:native.face,elevationDeg:native.elevationDeg,bearingDeg:native.bearingDeg,aimErrorDeg:native.aimErrorDeg,focusError:native.focusError,...(missionId==='E12'&&target.id!=='ORI'?{material:native.material,axisSource:native.axisSource,axisTransfer:native.axisTransfer}:{})});
  },
  dispose(){cfg=null;ready=false;generation++;windowRef.removeEventListener('message',listener)},
  status:()=>({ready,cfg:cfg?{missionId,stationId:cfg.stationId,stationRevision:cfg.stationRevision,targetRevision:cfg.targetRevision}:null})
 };
}
