/* Native integration contract for #19–22. This helper never aims or creates a native measurement.
   Wire to existing Focus MSR1/DR or SOUTH POW/MEAS callback after the native control actually fired.
   It recomputes first physical ray hit on actual loaded scene meshes and pins raw geometry, not a supplied target flag. */
import {MISSIONS,toWorld,fromWorld,DIST,PLAN,angleDelta,bearing,isFiniteVector as vec} from './survey-data.mjs';
import {ASSET_PINS,TARGETS} from './asset-pins.mjs';import {createState,event,restore,save} from './field-engine.mjs';
const verifiedAssets=new WeakSet();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export async function fetchVerifiedPhysicalAsset(file,rootURL,signal){const pin=ASSET_PINS[file];if(!/^[a-f0-9]{64}$/.test(pin||''))throw Error('Missing physical asset pin '+file);const r=await fetch(new URL(file,rootURL),{signal});if(!r.ok)throw Error('Physical asset HTTP '+r.status);const bytes=await r.arrayBuffer(),digest=hex(await crypto.subtle.digest('SHA-256',bytes));if(digest!==pin)throw Error('Physical asset SHA mismatch '+file);const token=Object.freeze({file,sha256:digest,bytes});verifiedAssets.add(token);return token;}
// Generated mesh metadata may only be registered against the exact token verified before parsing its GLB.
// This helper is called on every imported physical mesh, including opaque world obstructions.
export function bindLoadedMesh(mesh,token,assetId,originalNodeName,originalMaterialName){if(!verifiedAssets.has(token)||!mesh?.isMesh||!assetId||!originalNodeName||!originalMaterialName)throw Error('Unverified mesh binding');mesh.userData.field19=Object.freeze({file:token.file,assetSHA256:token.sha256,assetId,nodeName:originalNodeName,material:originalMaterialName});return mesh;}
const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
const sameBinding=(h,b)=>h&&b&&h.object.userData.field19?.file===b.file&&h.object.userData.field19?.assetId===b.assetId&&h.object.userData.field19?.nodeName===b.nodeName&&h.object.userData.field19?.material===b.material;
const pos3=(T,p)=>new T.Vector3(p[0],p[2],-p[1]),enu3=v=>[v.x,-v.z,v.y];
const checkedState=(s)=>s?.station&&MISSIONS[s.missionId]?.stations[s.station]&&s.phase==='active';
function rays(T,scene,meshes,origin,direction,max){scene.updateMatrixWorld(true);const d=pos3(T,direction);if(d.lengthSq()<1e-8)throw Error('Invalid physical ray');const ray=new T.Raycaster(pos3(T,origin),d.normalize(),.005,max);return ray.intersectObjects(meshes.filter(visible),false);}
// Bound objects include genuine target meshes AND all opaque physical blockers in the active epoch. Do not select only expected target meshes.
export function createPhysicalCapture(T,scene,getRayMeshes){if(!T?.Raycaster||!scene||typeof getRayMeshes!=='function')throw Error('Missing real shared world');
 const first=(origin,dir,max)=>rays(T,scene,getRayMeshes(),origin,dir,max)[0]??null;
 const head=(mission,h)=>{const bind=h?.object.userData.field19;if(!bind)return null;return {firstHit:true,assetId:bind.assetId,assetSHA256:bind.assetSHA256,nodeName:bind.nodeName,material:bind.material,rawENU:fromWorld(mission,enu3(h.point))};};
 // The native callback must provide actual camera ray direction and original shot distance from MSR1/DR.
 function ts(state,native){if(!checkedState(state)||native?.action!=='native-MEAS'||native.focused!==true||!['PR','DR'].includes(native.edmMode)||!vec(native.rayOriginWorld)||!vec(native.rayDirectionWorld)||!Number.isFinite(native.rawDistance)||native.rawDistance<=0)return null;
  const mission=state.missionId,axis=MISSIONS[mission].stations[state.station].axis;if(DIST(fromWorld(mission,native.rayOriginWorld),axis)>.00025)return null;
  const h=first(native.rayOriginWorld,native.rayDirectionWorld,Math.max(1,native.rawDistance+.25));if(!h||Math.abs(h.distance-native.rawDistance)>.0015)return null;const hit=head(mission,h);if(!hit)return null;let measured=hit.rawENU;
  if(native.edmMode==='PR'){
   if(!h.object.geometry?.boundingBox)h.object.geometry?.computeBoundingBox();const g=h.object.geometry?.boundingBox;if(!g)return null;
   measured=fromWorld(mission,enu3(g.getCenter(new T.Vector3()).applyMatrix4(h.object.matrixWorld)));const rawD=DIST(axis,hit.rawENU),dist=DIST(axis,measured),r=hit.rawENU.map((x,i)=>x-axis[i]),v=measured.map((x,i)=>x-axis[i]),projection=v.reduce((n,x,i)=>n+x*r[i]/rawD,0),cross=Math.hypot(...v.map((x,i)=>x-projection*r[i]/rawD));
   hit.calibration={kind:'physical-glass-centroid',centerENU:measured,rawDistance:rawD,correctionM:dist-rawD,crossTrackM:cross};
  }
  const d=measured.map((x,i)=>x-axis[i]),sd=Math.hypot(...d),hd=Math.hypot(d[0],d[1]);
  return {type:'measure',kind:'TS',id:native.id,target:native.target,station:state.station,epoch:state.epoch,setupRevision:state.setupRevision,source:'native-ts:first-hit:v1',focused:true,edmMode:native.edmMode,rayOriginENU:fromWorld(mission,native.rayOriginWorld),hit,measuredENU:measured,haDeg:bearing(axis,measured),vaDeg:Math.acos(d[2]/sd)*180/Math.PI,hd,sd,vd:d[2],...(mission==='F10'&&native.target==='PARTNER'?{partnerRevision:native.partnerRevision,verticalPole:native.verticalPole,prismHeight:native.prismHeight??null}:{})};
 }
 // Only the native SOUTH decoder callback, not a coordinate-derived reading, can invoke this path.
 // `footWorld` is obtained from the mounted staff's CORE_STAFF_FOOT_DATUM actual matrix world.
 function dl(state,native){if(!checkedState(state)||native?.action!=='native-POW-MEAS'||native.decoderSource!=='SOUTH-DL202:pixel-decoder:v2'||native.focused!==true||native.levelled!==true||!vec(native.rayOriginWorld)||!vec(native.rayDirectionWorld)||!vec(native.footWorld)||!Number.isFinite(native.rod)||!Number.isFinite(native.dist)||!Number.isFinite(native.cross)||!Number.isFinite(native.focusError))return null;
  const mission=state.missionId,axis=MISSIONS[mission].stations[state.station].axis;if(DIST(fromWorld(mission,native.rayOriginWorld),axis)>.00025)return null;
  const h=first(native.rayOriginWorld,native.rayDirectionWorld,native.dist+.30),hit=head(mission,h);if(!sameBinding(h,TARGETS.staff)||!hit)return null;
  const up=native.footWorld.slice();up[2]+=.025;const support=(mission==='F11'?TARGETS.footF11:TARGETS.footU05)[native.target];
  // Exclude the rod itself from the downward support test, never from the horizontal optical ray. A flush benchmark may share the same face distance.
  const candidates=getRayMeshes().filter(o=>o.userData.field19?.assetId!==TARGETS.staff.assetId),hits=rays(T,scene,candidates,up,[0,0,-1],.065),firstHit=hits[0];if(!firstHit)return null;const footHit=hits.find(x=>sameBinding(x,support)&&Math.abs(x.distance-firstHit.distance)<.00015);if(!footHit)return null;
  return {type:'measure',kind:'DL',id:native.id,target:native.target,station:state.station,epoch:state.epoch,setupRevision:state.setupRevision,staffRevision:native.staffRevision,source:'SOUTH-DL202:pixel-decoder:v2',focused:true,levelled:true,footENU:fromWorld(mission,native.footWorld),footContact:head(mission,footHit),hit,rod:native.rod,dist:native.dist,cross:native.cross,focusError:native.focusError};
 }
 return Object.freeze({ts,dl});
}
// Instrument parent route uses this session and exact iframe Window/origin. A click on a location or drawing cannot post raw observations.
export function createMissionSession({missionId,projectId,storage=localStorage,frameWindow,origin=location.origin,notify=()=>{},accepted=()=>{}}){
 if(!MISSIONS[missionId]||!projectId||!frameWindow||!origin)throw Error('Missing mission session context');
 const key=`geolab.career.19-22.${encodeURIComponent(projectId)}.${missionId}`,raw=storage.getItem(key);let state=raw?restore(missionId,raw):createState(missionId);if(!state)throw Error('Corrupt real saved field journal; no reset performed');
 const apply=e=>{const r=event(state,e);if(r.ok){if(!save(state,storage,key))throw Error('Cannot persist physical journal');notify(JSON.parse(JSON.stringify(state)),r);if(state.passed)accepted(JSON.parse(JSON.stringify(state)));}return r;};
 function handleMessage(e){if(e.origin!==origin||e.source!==frameWindow||e.data?.type!=='geolab:19-22:physical-observation'||e.data?.missionId!==missionId||e.data?.projectId!==projectId)return null;return apply(e.data.observation);}
 function controls(e){if(e.type==='measure'||e.type==='photo')return {ok:false,reason:'Измерение и фото только через настоящий прибор/сцену.'};return apply(e);}
 async function photograph(canvas){if(missionId!=='F12'||!canvas?.toBlob)return {ok:false,reason:'Нет текущего физического кадра.'};const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));if(!blob?.size)return {ok:false,reason:'Нет кадра.'};const hash=hex(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));return apply({type:'photo',epoch:state.epoch,source:'native-canvas-capture:v1',sha256:hash,capturedAt:Date.now()});}
 return {key,get state(){return JSON.parse(JSON.stringify(state));},controls,handleMessage,photograph};
}
