/** Opt-in render-neutral decorative vehicle animation for exactly one reviewed visual manifest.
 * No network, core, measurement transforms, DOM, storage, timers or shared scene mutation.
 */
import {vehiclePose} from '/Trimble-M3-Web/field/tools/career-visible-vehicles/vehicle-pose.mjs';
import {EARLY_STAGE5_ROUTE_PROOF as P} from './route-proof.mjs';
const copy=v=>JSON.parse(JSON.stringify(v));
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const canonical=o=>JSON.stringify(o,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const sha=async data=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
const overlap=(a,b)=>a[0].every((v,i)=>v<=b[1][i]&&a[1][i]>=b[0][i]);
const finiteBox=b=>b&&finite3(b.min)&&finite3(b.max)&&b.min.every((x,i)=>x<=b.max[i]);
const wrap=(v,m)=>v-m*Math.floor(v/m);
const smooth=u=>u*u*(3-2*u);
const TAU=Math.PI*2;
function fixed(reason){
 // Empty patch records: renderer MUST keep existing authored static geometry visible/unchanged.
 const snap=()=>[];return Object.freeze({ready:false,active:false,timeSeconds:0,reason,advance:snap,snapshots:snap,setEnabled:snap,setPaused:snap,setMeasurement:snap,setReducedMotion:snap,setHidden:snap,dispose(){},cameraObstacles:snap,diagnostics:()=>({ready:false,active:false,reason,mode:'STATIC_UNMODIFIED_FALLBACK'})});
}
const close=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-6;
const vecClose=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>close(v,b[i]));
const patchKeys=(o,keys)=>o&&Object.keys(o).sort().join('|')===keys.slice().sort().join('|');
function groundPatchSafe(a,p,wheelAngle){
 const neutral=a.model==='bulldozer'?'blade_lift':'cargo_bed',wheelNames=a.rig.animatedWheelNodes;
 const angle=Math.atan2(Math.sin(wheelAngle),Math.cos(wheelAngle)),wheelRot=[0,0,-Math.sin(angle/2),Math.cos(angle/2)];
 if(!patchKeys(p.nodes,[...wheelNames,neutral])||!patchKeys(p.nodes[neutral],['rotation'])||!vecClose(p.nodes[neutral].rotation,[0,0,0,1]))return false;
 return wheelNames.every(n=>patchKeys(p.nodes[n],['rotation'])&&vecClose(p.nodes[n].rotation,wheelRot));
}
function cranePatchSafe(c,p,yaw,trolley,hook){
 const q=p.nodes,drop=c.mastHeightM+.60-hook;
 return patchKeys(q,['slew','trolley','hoist_cable','hook'])&&patchKeys(q.slew,['translation','rotation'])&&patchKeys(q.trolley,['translation'])&&patchKeys(q.hoist_cable,['translation','scale'])&&patchKeys(q.hook,['translation'])&&vecClose(q.slew.translation,[0,c.mastHeightM,0])&&vecClose(q.slew.rotation,[0,Math.sin(yaw/2),0,Math.cos(yaw/2)])&&vecClose(q.trolley.translation,[trolley,.62,0])&&vecClose(q.hoist_cable.translation,[0,-.02,0])&&vecClose(q.hoist_cable.scale,[1,drop/12,1])&&vecClose(q.hook.translation,[0,-.02-drop,0]);
}
function validateRoutes(extra){
 if(!Array.isArray(extra)||!extra.every(finiteBox))return 'Invalid protected boxes';
 for(const a of P.allSweeps)for(const e of extra)if(overlap(a.bounds,[e.min,e.max]))return 'Supplementary protected volume intersects '+a.id;
 return null;
}
/** Caller passes already loaded raw GLB bytes (Map<manifest file, ArrayBuffer|TypedArray>).
 * All 19 exact source GLBs are hashed once. Parsed accessor metadata or file names alone
 * cannot authorize motion. Future architecture, unknown revisions or missing bytes → static.
 */
export async function createEarlyStage5Motion({manifest,assetBuffers,enabled=false,reducedMotion=false,additionalForbiddenZones=[]}={}){
 if(!globalThis.crypto?.subtle)return fixed('SHA-256 unavailable; motion disabled');
 try{
  manifest=copy(manifest);additionalForbiddenZones=copy(additionalForbiddenZones);
  if(await sha(new TextEncoder().encode(canonical(manifest)))!==P.manifestCanonicalSHA256)return fixed('Unreviewed manifest; exact current early-workface required');
  if(!(assetBuffers instanceof Map))return fixed('Provide actual source GLB bytes; motion disabled');
  for(const a of P.sourceAssets){const b=assetBuffers.get(a.file);if(!(b instanceof ArrayBuffer||ArrayBuffer.isView(b))||b.byteLength!==a.bytes||await sha(b)!==a.sha256)return fixed('Unreviewed or missing GLB: '+a.file);}
  const invalid=validateRoutes(additionalForbiddenZones);if(invalid)return fixed(invalid);
 }catch(e){return fixed('Asset verification failed: '+String(e?.message||e));}
 const positions=new Map([...manifest.nodes,...P.extraTraffic].map(n=>[n.id,copy(n)]));
 let on=Boolean(enabled),paused=false,reduced=Boolean(reducedMotion),measurement=false,hidden=false,disposed=false,t=0;
 let records=[];
 const active=()=>on&&!paused&&!reduced&&!measurement&&!hidden&&!disposed;
 const reason=()=>disposed?'disposed':!on?'disabled':measurement?'measurement':hidden?'hidden':reduced?'reduced-motion':paused?'paused':null;
 function groundAt(a,time){
  const d=a.to.map((v,k)=>v-a.from[k]),length=Math.hypot(...d),leg=1.5*length/a.speed,half=leg+a.dwell,cycle=a.oneWay?Math.min(time,leg):wrap(time,2*half),reverse=!a.oneWay&&cycle>=half,local=reverse?cycle-half:cycle,p=smooth(Math.min(1,local/leg)),u=reverse?1-p:p;
  const position=a.from.map((v,k)=>v+d[k]*u),yaw=Math.atan2(d[1],d[0]),wheelAngle=length*u/a.wheelRadius,action=local>=leg||!active()?'idle':reverse?'reverse':'travel';
  const p1=vehiclePose(a.model,{x:position[0],y:position[1],z:position[2],yaw,wheelAngle,action,visible:true,bladeLiftRadians:0,bedTipRadians:0});
  if(!groundPatchSafe(a,p1,wheelAngle))throw Error('Wheel/neutral rig patch contract changed');
  return {id:a.id,model:a.model,position,rotation:[0,0,yaw],scale:positions.get(a.id).scale.slice(),nodePatches:p1.nodes,visible:true,animated:active(),action,wheelAngle};
 }
 function craneAt(time){
  const c=P.crane,phase=TAU*wrap(time,48)/48;
  // Analytic bounded ranges; entire horizontal 360° upper radius already reserved.
  const yaw=c.yawDeltaRange[1]*(1-Math.cos(phase))/2,trolleyM=18+3*Math.sin(phase),hookHeightM=c.hookRangeM[0]+(c.hookRangeM[1]-c.hookRangeM[0])*(1-Math.cos(phase))/2;
  const p=vehiclePose(c.model,{x:c.position[0],y:c.position[1],z:c.position[2],yaw,trolleyM,hookHeightM,mastHeightM:c.mastHeightM,visible:true});
  if(!cranePatchSafe(c,p,yaw,trolleyM,hookHeightM)||p.mastSectionCount!==c.mastSections||p.hookHeightM<c.hookRangeM[0]-1e-8||p.hookHeightM>c.hookRangeM[1]+1e-8)throw Error('Pose helper contract changed');
  return {id:c.id,model:c.model,position:c.position.slice(),rotation:c.rotation.slice(),scale:positions.get(c.id).scale.slice(),nodePatches:p.nodes,visible:true,animated:active(),action:active()?'slew':'idle',mastSectionCount:p.mastSectionCount,hookHeightM:p.hookHeightM,trolleyM};
 }
 function sync(){if(disposed)return [];records=[...P.ground.map(a=>groundAt(a,t)),craneAt(t)];return copy(records);}
 function check(){if(disposed)throw Error('Disposed early motion');}
 function set(key,value){check();if(key==='enabled')on=!!value;else if(key==='paused')paused=!!value;else if(key==='measurement')measurement=!!value;else if(key==='hidden')hidden=!!value;else if(key==='reduced')reduced=!!value;return sync();}
 try{sync();}catch(e){return fixed(String(e?.message||e));}
 return Object.freeze({get ready(){return !disposed;},get active(){return active();},get timeSeconds(){return t;},get reason(){return reason();},
  advance(dt){check();if(!Number.isFinite(dt)||dt<0||dt>1e6||t+dt>1e8)throw RangeError('Invalid motion delta');if(active())t+=dt;return sync();},
  snapshots(){return copy(records);},setEnabled:v=>set('enabled',v),setPaused:v=>set('paused',v),setMeasurement:v=>set('measurement',v),setReducedMotion:v=>set('reduced',v),setHidden:v=>set('hidden',v),
  cameraObstacles:()=>disposed?[]:P.allSweeps.map(a=>({id:a.id,min:a.bounds[0].slice(),max:a.bounds[1].slice()})),
  diagnostics:()=>({ready:!disposed,active:active(),mode:'EXACT_EARLY_STAGE5_VIS_ONLY',reason:reason(),timeSeconds:t,manifestSHA256:P.manifestRawSHA256,sourceAssetCount:P.sourceAssets.length,scope:P.scope,clearanceM:P.clearanceM}),
  dispose(){disposed=true;records=[];}
 });
}
