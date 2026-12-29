// Project-scoped native adapter. Never opens a mission or advances on its own.
// The host supplies the exact real renderer bundle and the same-origin physical instrument frame.
import {createState,applyEvent,resumeState,token,getStatus,exportJournal,validateCompletedE09,validateCompletedE05,validateCompletedE07,validateCompletedE08} from './measurement-engine.mjs';
import {SPECS,stationAxis,dist,norm,actualShot,assertLoadedPins} from './physical-runtime.mjs';
import {stripFromImage} from './south-pixels.mjs';
import {PHYSICAL} from './physical-data.mjs';
export const VALIDATORS=Object.freeze({E09:validateCompletedE09,E05:validateCompletedE05,E07:validateCompletedE07,E08:validateCompletedE08});
export const storageKey=(p,id,a)=>'geolab.career.prep23-26.'+encodeURIComponent(p)+'.'+id+'.'+encodeURIComponent(a);
const clone=o=>JSON.parse(JSON.stringify(o));
const uuid=()=>crypto.randomUUID();
const fail=reason=>({ok:false,reason});
const nativeFiles=PHYSICAL.assetPins.physicalAssets;
const nativeDynamic=(file,id,foot,yaw=0)=>({id,assetFile:nativeFiles[file].file,sha256:nativeFiles[file].sha256,positionENU:foot.slice(),rotationZ:yaw,glassNameOverride:id==='PARTNER'||id==='MID_STAKE'?id:null,raycastable:true});
export function expectedScene(s,manifest){
 const model=manifest[s.missionId],station=stationAxis(s);
 const rows=model.assetRows.map(r=>({...r,scale:r.scale||[1,1,1]}));
 for(const r of model.backgroundRows)rows.push({id:r.rowId,assetFile:r.key,sha256:r.sha256,positionENU:r.positionENU,rotationZ:r.rotationZ,scale:r.scale,nodePrefixMask:r.nodePrefixMask,raycastable:true});
 if(s.missionId==='E05'){
  if(s.partner.visible)rows.push(nativeDynamic('native-prism.glb','PARTNER',s.partner.foot));
  if(s.stake)rows.push(nativeDynamic('native-stake.glb','MID_STAKE',s.stake.foot));
 }
 if(s.rod){
  const q=s.rod.foot,yaw=Math.atan2(station[1]-q[1],station[0]-q[0])+Math.PI/2;
  rows.push(nativeDynamic('native-staff.glb','ROD_'+s.rod.targetId,q,yaw));
 }
 return {id:s.missionId,ordinal:SPECS[s.missionId].layout.stage.preOrdinal,stationId:s.stationId,stationAxisENU:station,stationFootENU:SPECS[s.missionId].layout.stations[s.stationId].foot,token:token(s),instrument:s.instrument,rows};
}
const closePose=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&dist(a,b)<.0008;
const normRad=x=>Math.atan2(Math.sin(x),Math.cos(x));
function checkRender(actual,expected){
 if(!actual||actual.token!==expected.token||actual.id!==expected.id||actual.ordinal!==expected.ordinal||actual.stationId!==expected.stationId||actual.instrument!==expected.instrument||!closePose(actual.stationAxisENU,expected.stationAxisENU)||!Array.isArray(actual.rows))return false;
 const seen=new Set;
 for(const row of expected.rows){
  // Identical pinned bytes and exact instance transforms, never a renderer proxy.
  const a=actual.rows.filter(x=>x.id===row.id);
  if(a.length!==1||seen.has(row.id))return false;seen.add(row.id);
  const x=a[0];
  if(x.sha256!==row.sha256||x.visible!==true||!closePose(x.positionENU,row.positionENU)||!Number.isFinite(x.rotationZ)||Math.abs(normRad(x.rotationZ-(row.rotationZ||0)))>.0001||!closePose(x.scale||[1,1,1],row.scale||[1,1,1])||(x.nodePrefixMask??null)!==(row.nodePrefixMask??null))return false;
 }
 // Reject any additional dynamically raycastable authored object omitted from the physical triangle bundle.
 return !actual.rows.some(x=>x.visible===true&&x.raycastable===true&&x.localMeasurement===true&&!seen.has(x.id));
}
export function createMissionRuntime({id,projectId,attemptId,mode,instrument,manifest,storage=localStorage,onChange=()=>{},onAccepted=async()=>({accepted:false})}){
 if(!VALIDATORS[id]||!manifest?.[id])throw Error('Missing prepared mission');
 const key=storageKey(projectId,id,attemptId),meta={projectId,attemptId,mode,instrument};
 const saved=storage.getItem(key);let state=saved?resumeState(id,JSON.parse(saved),meta):createState(id,meta);
 let pinReady=false,renderedToken=null,binding=null,publishPromise=null,publishStatus='unpublished';
 const notify=()=>onChange({state:clone(state),status:getStatus(state),publication:publishStatus,renderReady:pinReady&&renderedToken===token(state),scene:expectedScene(state,manifest)});
 function store(next){
  const raw=JSON.stringify(next);storage.setItem(key,raw);
  if(storage.getItem(key)!==raw)throw Error('Career journal not persisted');
  state=next;
 }
 function syncEvent(input){
  if(!pinReady)return fail('PHYSICAL_PINS_NOT_READY');
  const before=token(state),next=applyEvent(state,input);
  try{store(next.state);}catch{return fail('JOURNAL_PERSISTENCE_FAILED');}
  if(token(state)!==before)renderedToken=null;
  notify();
  if(state.passed)void publish();
  return next.result;
 }
 async function publish(){
  if(!pinReady||!VALIDATORS[id](state))return fail('NOT_VALIDATED');
  if(publishStatus==='confirmed')return {ok:true};
  if(publishPromise)return publishPromise;
  publishStatus='pending';notify();
  publishPromise=Promise.resolve().then(async()=>{
   try{
    const reply=await onAccepted({missionId:id,projectId,attemptId,state:clone(state),receipt:clone(state.receipt)});
    if(reply?.accepted!==true)throw Error('Core did not acknowledge verified receipt');
    publishStatus='confirmed';return {ok:true};
   }catch{publishStatus='retry';return fail('CAREER_ACCEPT_NOT_ACKNOWLEDGED');}
   finally{publishPromise=null;notify();}
  });
  return publishPromise;
 }
 const current=()=>expectedScene(state,manifest);
 return Object.freeze({
  get key(){return key;}, getState:()=>clone(state),getStatus:()=>getStatus(state),getScene:current,exportJournal:()=>exportJournal(state),
  async prepare(fetchBytes,resolver){
   pinReady=false;renderedToken=null;
   // Verify every original asset and the derived assets before a native shot can be accepted.
   await assertLoadedPins(fetchBytes,resolver);
   const p=current(),hashes=new Set;
   for(const a of p.rows){if(hashes.has(a.sha256))continue;hashes.add(a.sha256);
    const b=await fetchBytes(resolver(a));const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(hash!==a.sha256)throw Error('Renderer row pin failure: '+a.id);
   }
   pinReady=true;notify();if(state.passed)void publish();return p;
  },
  confirmRender(actual){
   if(!pinReady||!checkRender(actual,current())){renderedToken=null;notify();return false;}
   renderedToken=token(state);notify();return true;
  },
  // Physical frame must be registered by its host once loaded. Rebinding revokes the old nonce.
  bindNative(frame,origin=location.origin){
   const source=frame.contentWindow;
   if(!source||origin!==location.origin)throw Error('Same-origin native iframe required');
   binding={source,origin,nonce:uuid()};return {nonce:binding.nonce,id,instrument};
  },
  // Synchronous path for existing M3/SOUTH MEAS handlers; source is the actual calling iframe window.
  nativeCapture(source,origin,nonce,input){
   if(!binding||source!==binding.source||origin!==binding.origin||nonce!==binding.nonce)return fail('WRONG_NATIVE_SOURCE');
   if(!pinReady||renderedToken!==token(state))return fail('NATIVE_WORLD_NOT_READY');
   if(!input||input.token!==token(state)||input.stationId!==state.stationId||!closePose(input.originENU,stationAxis(state)))return fail('STALE_NATIVE_AXIS');
   const capture={type:'measure',stationId:state.stationId,token:token(state),captureId:uuid(),captureAt:Date.now(),nativeKey:input.nativeKey,edmMode:input.edmMode,azDeg:norm(input.azDeg),elevDeg:input.elevDeg,focusM:input.focusM,blurPx:input.blurPx,levelOk:input.levelOk,tripodStable:input.tripodStable};
   // M3's native optical shader computes inverse-distance blur at the actual first hit.
   // Native M3 supplies actual focus/axis; our pinned triangles provide the range without guessing a target.
   if(state.instrument==='M3'){
    const hit=actualShot(state,{az:capture.azDeg,elev:capture.elevDeg});
    if(!hit||!Number.isFinite(capture.focusM)||capture.focusM<=0)return fail('NO_RETURN');
    capture.blurPx=Math.min(7,Math.max(0,Math.abs(1/capture.focusM-1/hit.distance)*185-.38));
   }
   if(state.instrument==='SOUTH'){
    try{
     if(!input.nativeResult||!input.imageData)return fail('MISSING_NATIVE_ZOOM_PIXELS');
     const evidence=stripFromImage(input.imageData),r=evidence.decoded,n=input.nativeResult;
     if(!r||Math.abs(r.r-n.r)>.00000001||Math.abs(r.d-n.d)>.00000001||r.dir!==n.dir)return fail('NATIVE_PIXEL_DECODER_MISMATCH');
     Object.assign(capture,{decodedReadingM:n.r,decodedDistanceM:n.d,decoder:'SOUTH_NATIVE_PIXEL_BARCODE',scanStrip:evidence.scanStrip,pixelHash:evidence.pixelHash});
    }catch{return fail('MISSING_NATIVE_ZOOM_PIXELS');}
   }
   return syncEvent(capture);
  },
  // UI owns only deliberate field operations and report. Never accepts measurement numbers.
  action(input){
   if(!input||!['station','rodMove','partnerMove','placeStake','clearPartner','submit'].includes(input.type))return fail('NOT_A_FIELD_ACTION');
   if(renderedToken!==token(state)&&input.type!=='submit')return fail('NATIVE_WORLD_NOT_READY');
   return syncEvent({...input,token:token(state),stationId:state.stationId});
  },
  publish,unbind(){binding=null;renderedToken=null;notify();}
 });
}
export function mountNativeFrameBridge(runtime,frame,host=window){
 const bind=runtime.bindNative(frame,host.location.origin);
 const previous=host.__Geo23_26Native;
 if(previous)throw Error('23-26 native bridge already mounted');
 const api=Object.freeze({source:frame.contentWindow,nonce:bind.nonce,id:bind.id,instrument:bind.instrument,
  // This method is not a test injection API: normal input must come from the bound native iframe.
  capture:(source,nonce,input)=>runtime.nativeCapture(source,source.location.origin,nonce,input),
  snapshot:(source,nonce)=>source===frame.contentWindow&&nonce===bind.nonce?runtime.getScene():null});
 host.__Geo23_26Native=api;return ()=>{if(host.__Geo23_26Native===api)delete host.__Geo23_26Native;runtime.unbind();};
}
// Used by native firmware adapters; cfg stationENU is from the actual committed renderer snapshot.
export function readFrameBridge(win=window){
 if(win.parent===win)return null;
 try{const b=win.parent.__Geo23_26Native;if(!b||b.source!==win)return null;return {id:b.id,instrument:b.instrument,scene:()=>b.snapshot(win,b.nonce),capture:p=>b.capture(win,b.nonce,p)};}catch{return null;}
}
export function realFocusRuntime(bridge,azDeg,elevDeg){
 const scene=bridge.scene();if(!scene)return null;
 return {scene,angles:{azDeg:norm(azDeg),elevDeg}};
}