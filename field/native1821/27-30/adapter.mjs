/* Scene and native instrument integration adapter; no fake capture or autoaim. */
import {SPECS,expectedNative,NATIVE_DL_SOURCE,NATIVE_TS_SOURCE} from './layout.mjs';
import {nextStep,dispatch,validateCompletedE10,validateCompletedE11,validateCompletedE12,validateCompletedE13} from './engine.mjs';
export const validators={E10:validateCompletedE10,E11:validateCompletedE11,E12:validateCompletedE12,E13:validateCompletedE13};
const validatorsOK=(prev,id)=>!!prev?.[id]&&validators[id](prev[id]);
const node=(id,file,position=[0,0,0],extra={})=>({id,file:`assets/${file}.glb`,position,rotation:[0,0,0],scale:[1,1,1],visualOnly:false,raycastable:true,...extra});
const yaw=(station,point)=>-Math.atan2(point[0]-station[0],point[1]-station[1]);
const prism=(id,point,name,station)=>node(id,'native-prism-rod-optical',point.foot,{rotation:[0,0,yaw(station,point.enu)],nodeNameMap:{MEAS_PRISM_GLASS:name},measurementTarget:true});
export function resolveNodeName(instance,original){return instance.nodeNameMap?.[original]??original} // never map body to MEAS
export function scenePlan({missionId,manifest,shared,state,previous={},closureAct=false}){
 const spec=SPECS[missionId],entry=manifest.stages[missionId];if(!spec||!entry)throw Error('Unknown fixture');
 const post=validators[missionId](state),groups=post&&closureAct?entry.postGroups:entry.preGroups,instances=[];
 for(const name of groups){if(name==='city.exterior'||entry.suppressLocalVISGroups.includes(name))continue;
  for(const item of shared.groups[name]||[]){
   if(manifest.replaceInstances[item.id]){instances.push(node(item.id,manifest.replaceInstances[item.id],item.position,{visualOnly:true,measurementTarget:false}));continue}
   const src=shared.assets[item.assetKey];if(!src)throw Error('Missing shared author pin '+item.assetKey);
   const delta=manifest.relocateInstances[item.id]||[0,0,0];instances.push({...item,position:item.position.map((v,i)=>v+delta[i]),file:'../common/shared-art/'+src.file,sha256:src.sha256,visualOnly:true,measurementTarget:false});
  }
 }
 for(const item of shared.city485.nodes){const src=shared.city485.assets[item.file];if(!src)throw Error('Missing city pin '+item.file);instances.push({...item,file:'../common/shared-art/'+src.file,sha256:src.sha256,visualOnly:true,measurementTarget:false,raycastable:false});}
 instances.push(node('metric-terrain-cutout','canonical-trench-terrain',[0,0,0],{visualOnly:true,measurementTarget:false}),node('metric-trench-workface','canonical-trench-workface'));
 // Prior accepted E10 physical scene persists. Caps visible only with actual prior closure act / progression.
 if(missionId==='E10'||validatorsOK(previous,'E10')){instances.push(node('e10-open-chambers','e10-open-chambers'));if((missionId!=='E10'&&validatorsOK(previous,'E10'))||(post&&closureAct))instances.push(node('e10-technical-caps','e10-technical-caps'));}
 if(missionId==='E11'||validatorsOK(previous,'E11')){
  const variant=missionId==='E11'?state.variant:previous.E11.variant;instances.push(node('e11-crossing',variant==='schematic-only'?'e11-crossing-schematic':'e11-crossing'));}
 if(missionId==='E12'||validatorsOK(previous,'E12'))instances.push(node('e12-exposed-bends','e12-exposed-bends'));
 if(missionId==='E13'){instances.push(node('e13-visible-covers','e13-visible-covers'),node('e13-station-control','e13-station-control'));}
 const q=nextStep(state),st=state.stationId&&spec.stations[state.stationId];
 if(st){
  const model=missionId==='E10'?'f02-visual/assets/south-dl202-native-field-indexed.glb':missionId==='E12'?'later-career/instruments/focus-6plus-articulated.glb':'early-career/instruments/nikon-nivo-articulated.glb';
  const position=st.ground.slice();if(missionId==='E10')position[2]=st.axis[2]-1.54;
  instances.push({id:`${missionId}-instrument`,file:model,sha256:manifest.nativePins[model]?.sha256,position,rotation:[0,0,0],scale:[1,1,1],visualOnly:true,measurementTarget:false,raycastable:false,nativeOpticalExclude:true});
  if(missionId==='E10'&&state.presented){
   for(const [ss,id] of spec.sequence.filter(x=>x[0]===st.id)){
    const t=spec.points[id],z=t.enu[2]+t.zeroOffset;instances.push(node(`e10-staff-${id}`,'native-staff-scan-optical',[t.enu[0],t.enu[1],z],{rotation:[0,0,yaw(st.axis,t.enu)],physicalFootENU:t.enu,scanZeroENU:[t.enu[0],t.enu[1],z],measurementTarget:true,nativeOpticalExclude:true}));
    if(t.zeroOffset)instances.push(node(`e10-shoe-${id}`,'e10-invert-extension',t.enu,{measurementTarget:false}));
   }
  }else if(missionId!=='E10'){
   const t=spec.points.ORI;instances.push(prism(t.assetId,t,t.node,st.axis));
   if(missionId==='E12'&&q&&state.phase==='observe'&&q.targetId!=='ORI'&&state.preparedTarget===q.targetId)instances.push(prism('e12-partner-prism',spec.points[q.targetId],spec.points[q.targetId].node,st.axis));
  }
 }
 // No E13 underground entity. Its doc point is data/display-layer only, never optical geometry.
 return {missionId,ordinal:entry.ordinal,stage:post&&closureAct?'post':'pre',camera:spec.camera,instances,documentLayer:missionId==='E13'&&state.document?state.document:null,hold:missionId==='E11'||missionId==='E13'||missionId==='E12',metricsVisible:false};
}
export function nativeSetup(state){
 const spec=SPECS[state.missionId],q=nextStep(state),station=state.stationId&&spec.stations[state.stationId];
 if(!station||!q||state.phase!=='observe')return null;
 const base={missionId:state.missionId,stationId:station.id,stationENU:station.axis,stationGround:station.ground,stationRevision:state.stationRevision,targetRevision:state.targetRevision,mode:state.missionId==='E10'?'LEVEL':spec.points[q.targetId].mode,expectedTargetId:q.targetId,expectedNode:spec.points[q.targetId].node||'CORE_STAFF_SCAN_FACE',expectedRole:q.role,datum:spec.datum,manualAim:true,manualFocus:true,autoOrient:false};
 if(state.missionId==='E10')return {...base,trainerPage:'later-career/instruments/south-dl-202-ec.html',nativePixelSource:NATIVE_DL_SOURCE,targets:spec.sequence.filter(x=>x[0]===station.id).map(([_,id],i)=>{const t=spec.points[id];return{id,name:['A','B','C'][i],assetId:`e10-staff-${id}`,footENU:t.enu,barcodeZeroENU:[t.enu[0],t.enu[1],t.enu[2]+t.zeroOffset],zeroOffset:t.zeroOffset,scanNode:'CORE_STAFF_SCAN_FACE'}}),renderNativeBarcodeStaff:true};
 return {...base,trainerPage:state.missionId==='E12'?'later-career/instruments/focus-6plus-ec.html':'early-career/instruments/nikon-nivo-ec.html',nativeRaySource:NATIVE_TS_SOURCE,expectedAsset:spec.points[q.targetId].assetId,expectedEDM:spec.points[q.targetId].mode};
}
/* Browser parent gate: only messages from attached, same-origin native iframe with current one-time capture session.
 * Actual decoder/raycast owns numeric fields. This adapter does NOT fill expected result values or autoaim.
 * `raw` must be actual firmware result/actual renderer ray evidence; identity/location fields supplied by native dynamic scene,
 * and checked against independent engineering fixture in engine.mjs. The runtime cannot socket-insert golden test rows. */
export function attachNativeObservationGate({frame,state,origin=location.origin,onAcceptedRow,onRejected}){
 if(!frame?.contentWindow||!state)throw Error('Attach real native instrument iframe first');
 let session=null,seq=0;const listener=e=>{
  if(e.origin!==origin||e.source!==frame.contentWindow||!session)return;
  const d=e.data;if(d?.type!=='geolab:27-30:native-capture'||d.session!==session.token||d.generation!==session.generation||d.missionId!==state.missionId||!d.raw||!Number.isInteger(d.captureSeq)||d.captureSeq<=seq)return;
  const actual=nativeSetup(state);if(!actual||actual.stationRevision!==session.stationRevision||actual.targetRevision!==session.targetRevision)return;
  // Only measured fields from a native result; envelope id/revisions do not supply rod/angles/ENU or target identity.
  const raw={...d.raw,id:`${state.missionId}-${state.stationRevision}-${state.targetRevision}-${state.rows.length+1}`,stationRevision:d.stationRevision,targetRevision:d.targetRevision};
  if(raw.stationId!==actual.stationId||raw.targetId!==actual.expectedTargetId||raw.role!==actual.expectedRole){onRejected?.('Неверная физическая точка/станция');return}
  seq=d.captureSeq;const result=dispatch(state,{type:'shot',row:raw});if(result.ok){session=null;onAcceptedRow?.(raw,state)}else onRejected?.(result.reason);
 };
 window.addEventListener('message',listener);
 return {bindCurrent(){const cfg=nativeSetup(state);if(!cfg){session=null;frame.contentWindow.postMessage({type:'geolab:27-30:disable'},origin);return false}session={token:crypto.randomUUID(),generation:Date.now(),stationRevision:cfg.stationRevision,targetRevision:cfg.targetRevision};seq=0;frame.contentWindow.postMessage({type:'geolab:27-30:setup',...cfg,session:session.token,generation:session.generation},origin);return true},dispose(){session=null;window.removeEventListener('message',listener)}};
}
