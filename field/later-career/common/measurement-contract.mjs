// Shared evidence primitives for prepared missions 11–30.
// Pure checks, no synthetic production observations or automatic aiming.
const finite=Number.isFinite;
export const isVec=(v,n=3)=>Array.isArray(v)&&v.length===n&&v.every(finite);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const distance=(a,b)=>Math.hypot(...sub(a,b));
const norm=a=>Math.hypot(...a);const near=(a,b,t)=>finite(a)&&finite(b)&&Math.abs(a-b)<=t;
export const angleDifference=(a,b)=>Math.abs((((a-b+540)%360+360)%360)-180);
const normDeg=d=>((d%360)+360)%360;
const rad=Math.PI/180;
function invariant(ok,msg){if(!ok)throw Error(msg)}
export function rigidFrame({surveyOrigin,worldOrigin,yawDeg=0}){
 invariant(isVec(surveyOrigin)&&isVec(worldOrigin)&&finite(yawDeg),'Invalid survey frame');
 const c=Math.cos(yawDeg*rad),s=Math.sin(yawDeg*rad);
 const toWorld=v=>{invariant(isVec(v),'Invalid ENU');const [x,y,z]=sub(v,surveyOrigin);return [worldOrigin[0]+c*x-s*y,worldOrigin[1]+s*x+c*y,worldOrigin[2]+z]};
 const toSurvey=v=>{invariant(isVec(v),'Invalid world point');const [x,y,z]=sub(v,worldOrigin);return [surveyOrigin[0]+c*x+s*y,surveyOrigin[1]-s*x+c*y,surveyOrigin[2]+z]};
 return Object.freeze({surveyOrigin:Object.freeze([...surveyOrigin]),worldOrigin:Object.freeze([...worldOrigin]),yawDeg,toWorld,toSurvey});
}
export function polarFromVector(origin,target){
 invariant(isVec(origin)&&isVec(target),'Invalid polar coordinates');
 const d=sub(target,origin),sd=norm(d),hd=Math.hypot(d[0],d[1]);
 invariant(sd>0,'Zero sight distance');
 return {sd,hd,vd:d[2],az: normDeg(Math.atan2(d[0],d[1])/rad),zenith:Math.acos(Math.max(-1,Math.min(1,d[2]/sd)))/rad};
}
export function groundFromPolar(origin,{sd,haDeg,zenithDeg,orientationDeg=0}){
 invariant(isVec(origin)&&finite(sd)&&sd>0&&finite(haDeg)&&finite(zenithDeg)&&zenithDeg>=0&&zenithDeg<=180&&finite(orientationDeg),'Invalid polar observation');
 const a=(haDeg+orientationDeg)*rad,z=zenithDeg*rad,hd=sd*Math.sin(z);
 return [origin[0]+hd*Math.sin(a),origin[1]+hd*Math.cos(a),origin[2]+sd*Math.cos(z)];
}
export function verifyPhysicalPolar(row,context){
 // Explicit calibration and actual hit identity must accompany native raw evidence.
 try{
  const c=context?.target,st=context?.station;
  if(!row||!c||!st||row.source!==context.source||row.id!==context.expectedShotId||
    row.stationId!==st.id||row.stationRevision!==st.revision||row.epoch!==context.epoch||
    row.targetId!==c.id||row.targetRevision!==c.revision||row.focused!==true||row.mode!==c.mode||
    !isVec(st.opticalWorld)||!isVec(row.hitWorld)||!isVec(row.measuredWorld)||
    row.assetSHA256!==c.assetSHA256||row.firstHitNode!==c.node||!c.materials?.includes(row.firstHitMaterial)||
    row.firstHitKind!=='measurement'||!finite(row.sd)||row.sd<=0||!finite(row.haDeg)||!finite(row.zenithDeg))return false;
  const raw=polarFromVector(st.opticalWorld,row.hitWorld);
  const measured=polarFromVector(st.opticalWorld,row.measuredWorld);
  if(!near(raw.sd,row.rawSD,context.rawDistanceToleranceM??.002))return false;
  if(!near(measured.sd,row.sd,context.distanceToleranceM??.002)||
    angleDifference(measured.az,row.haDeg+(st.orientationDeg??0))>(context.angleToleranceDeg??.02)||
    Math.abs(measured.zenith-row.zenithDeg)>(context.angleToleranceDeg??.02))return false;
  if(c.mode==='PR'){
    if(!isVec(c.glassCenterWorld)||!finite(c.maximumCalibrationM)||c.maximumCalibrationM<0||
       distance(row.measuredWorld,c.glassCenterWorld)>(c.centerToleranceM??.005))return false;
    const dh=sub(row.hitWorld,st.opticalWorld),dm=sub(row.measuredWorld,st.opticalWorld),along=dot(dm,dh)/raw.sd;
    const cross=norm(sub(dm,dh.map(x=>x*along/raw.sd)));
    if(along<raw.sd-.002||along-raw.sd>c.maximumCalibrationM||cross>(c.crossTrackToleranceM??.02))return false;
  }else if(c.mode==='NP'){
    if(c.surfaceValidator && c.surfaceValidator(row.hitWorld,row)!==true)return false;
    const expectedCorrection=c.paintCorrectionWorld??[0,0,0];
    if(!isVec(expectedCorrection)||distance(row.measuredWorld,row.hitWorld.map((x,i)=>x+expectedCorrection[i]))>.001)return false;
  }else return false;
  if(context.seenIds?.has(row.id))return false;
  return true;
 }catch{return false}
}
export function verifyPhysicalLevel(row,context){
 try{
 const s=context.setup,t=context.target;
 if(!row||!s||!t||row.source!==context.source||row.id!==context.expectedShotId||
    row.setupId!==s.id||row.revision!==s.revision||row.epoch!==context.epoch||row.role!==t.role||
    row.pointId!==t.id||row.focused!==true||row.levelled!==true||!finite(row.rod)||!finite(row.dist)||
    !finite(row.cross)||!finite(row.focusError)||row.cross<0||row.focusError<0||
    row.cross>(context.maxCrossM??.025)||row.focusError>(context.maxFocusErrorM??.4)||
    !isVec(s.opticalWorld)||!isVec(t.footWorld)||row.rod<=0||row.dist<=0)return false;
 const expectedRod=s.opticalWorld[2]-t.footWorld[2],expectedDistance=Math.hypot(s.opticalWorld[0]-t.footWorld[0],s.opticalWorld[1]-t.footWorld[1]);
 return near(row.rod,expectedRod,context.rodToleranceM??.002)&&near(row.dist,expectedDistance,context.distanceToleranceM??.05)&&!context.seenIds?.has(row.id);
 }catch{return false}
}
export function canonicalJSON(v){
 if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number'){invariant(finite(v),'Nonfinite evidence');return JSON.stringify(v)}
 if(Array.isArray(v))return '['+v.map(canonicalJSON).join(',')+']';
 invariant(v&&Object.getPrototypeOf(v)===Object.prototype,'Evidence must be plain JSON');
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonicalJSON(v[k])).join(',')+'}';
}
export function replayEvents(events,initial,reduce){
 invariant(Array.isArray(events),'Journal missing');let state=structuredClone(initial),seq=0;const ids=new Set();
 for(const event of events){
  invariant(event&&event.seq===++seq&&typeof event.id==='string'&&event.id.length>0&&!ids.has(event.id),'Duplicate or stale journal event');
  ids.add(event.id);const next=reduce(state,structuredClone(event));
  invariant(next?.ok===true,'Illegal event '+event.id);state=next.state;
 }
 return state;
}
export function exactEvidence(a,b){try{return canonicalJSON(a)===canonicalJSON(b)}catch{return false}}
