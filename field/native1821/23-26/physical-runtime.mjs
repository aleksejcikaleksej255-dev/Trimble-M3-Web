// Actual local triangles derived from SHA-pinned native GLBs. No visual-only target promotion.
import {PHYSICAL} from './physical-data.mjs';
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze);}return o;};freeze(PHYSICAL);
export const SPECS=PHYSICAL.missions;
export const R=Math.PI/180,norm=x=>((x%360)+360)%360,angleDiff=(a,b)=>Math.abs(norm(a-b+180)-180);
export const vec=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite),dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),plan=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,n)=>a.map(v=>v*n),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/Math.hypot(...a));
export const lookENU=(az,el)=>[Math.sin(az*R)*Math.cos(el*R),Math.cos(az*R)*Math.cos(el*R),Math.sin(el*R)];
export const bearing=(a,b)=>norm(Math.atan2(b[0]-a[0],b[1]-a[1])/R);
const pivot=(p,yaw)=>[Math.cos(yaw)*p[0]-Math.sin(yaw)*p[1],Math.sin(yaw)*p[0]+Math.cos(yaw)*p[1],p[2]];
const bounds=xs=>{let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<xs.length;i++) {let j=i%3;lo[j]=Math.min(lo[j],xs[i]);hi[j]=Math.max(hi[j],xs[i]);}return{lo,hi};};
const boundCache=new WeakMap;
function insideBox(m,o,d,best){
 let b=boundCache.get(m);if(!b){b=bounds(m.tri);boundCache.set(m,b);}let a=.01,z=best;
 for(let i=0;i<3;i++){if(Math.abs(d[i])<1e-12){if(o[i]<b.lo[i]-1e-6||o[i]>b.hi[i]+1e-6)return false;continue;}
  let x=(b.lo[i]-o[i])/d[i],y=(b.hi[i]-o[i])/d[i];if(x>y)[x,y]=[y,x];a=Math.max(a,x);z=Math.min(z,y);if(z<a-1e-6)return false;}
 return true;
}
export function raycast(meshes,o,d,{solidOnly=false,max=260}={}){
 d=unit(d);let best=max,out=null;
 for(const m of meshes){
  if(solidOnly&&!m.solid||!insideBox(m,o,d,best))continue;const t=m.tri;
  for(let i=0;i<t.length;i+=9){
   const v0=t.slice(i,i+3),v1=t.slice(i+3,i+6),v2=t.slice(i+6,i+9),e1=sub(v1,v0),e2=sub(v2,v0),u=cross(d,e2),a=dot(e1,u);
   if(Math.abs(a)<1e-11)continue;const f=1/a,s=sub(o,v0),b=f*dot(s,u);if(b<-.000001||b>1.000001)continue;
   const q=cross(s,e1),c=f*dot(d,q);if(c<-.000001||b+c>1.000001)continue;const h=f*dot(e2,q);if(h<=.01||h>=best-1e-8)continue;
   best=h;out={assetId:m.assetId,node:m.node,sourceNode:m.sourceNode,material:m.material,kind:m.kind,distance:h,hitENU:add(o,mul(d,h)),mesh:m};
  }
 }
 if(!out)return null;
 // Optical centroid derives ONLY from actual glass vertices of physically intersected node.
 if(out.kind==='reflector'){
  const b=bounds(out.mesh.tri);out.centerENU=b.lo.map((v,i)=>(v+b.hi[i])/2);
 }
 delete out.mesh;return out;
}
export const stationAxis=(s,id=s.stationId)=>{const sp=SPECS[s.missionId].layout,st=sp.stations[id];if(!st)return null;const hi={NIKON:1.50333,FOCUS:1.50683,M3:1.51299168160418,SOUTH:1.54}[s.instrument];return [st.foot[0],st.foot[1],st.foot[2]+hi];};
export function dynamicModel(kind,id,position,station=null){
 const yaw=kind==='staff'&&station?Math.atan2(station[1]-position[1],station[0]-position[0])+Math.PI/2:0;
 return PHYSICAL.templates[kind].map(m=>{
  const tri=[];for(let i=0;i<m.tri.length;i+=3)tri.push(...add(pivot(m.tri.slice(i,i+3),yaw),position));
  return {...m,assetId:id,node:m.kind==='reflector'?id:m.node,tri};
 });
}
export function staticWorld(s){return SPECS[s.missionId].mesh;}
export function physicalWorld(s){
 const m=staticWorld(s).slice();
 if(s.missionId==='E05'){
  if(s.partner?.visible)m.push(...dynamicModel('partner','PARTNER',s.partner.foot));
  if(s.stake)m.push(...dynamicModel('stake','MID_STAKE',s.stake.foot));
 }
 if((s.missionId==='E07'||s.missionId==='E08')&&s.rod)m.push(...dynamicModel('staff','ROD_'+s.rod.targetId,s.rod.foot,stationAxis(s)));
 return m;
}
export function supportAt(s,xy,{exclude=[]}={}){
 const m=staticWorld(s).filter(a=>!exclude.includes(a.assetId));
 return raycast(m,[xy[0],xy[1],5],[0,0,-1],{solidOnly:true,max:10});
}
export function actualShot(s,{az,elev}){
 return raycast(physicalWorld(s),stationAxis(s),lookENU(az,elev));
}
export function physicalSample(s,input){
 const h=actualShot(s,input);if(!h)return {ok:false,reason:'NO_RETURN'};
 const station=stationAxis(s),raw=h.hitENU;let center=raw,correction=0;
 if(input.mode==='PR'){
  if(h.kind!=='reflector'||!vec(h.centerENU))return {ok:false,reason:'NOT_GLASS',hit:h};
  center=h.centerENU;correction=dist(station,center)-h.distance;
  const dir=unit(sub(raw,station)),track=dist(center,add(station,mul(dir,dot(sub(center,station),dir))));
  if(correction<.012||correction>.08||track>.018)return {ok:false,reason:'REFLECTOR_EDGE',hit:h};
 }else if(input.mode==='NP'){
  if(h.kind==='reflector'||h.kind==='rod'||h.node.startsWith('OCCL_'))return {ok:false,reason:'WRONG_SURFACE',hit:h};
 }else if(input.mode==='LEVEL'){
  if(h.kind!=='rod'||!s.rod||h.assetId!=='ROD_'+s.rod.targetId||h.node!=='CORE_STAFF_SCAN_FACE')return {ok:false,reason:'NO_STAFF_FACE',hit:h};
  const reading=raw[2]-s.rod.foot[2],horizontal=plan(station,raw);
  if(reading<0||reading>3)return {ok:false,reason:'READING_OUTSIDE_FACE',hit:h};
  return {ok:true,hit:h,reading,hd:horizontal,foot:s.rod.foot.slice(),center:raw.slice()};
 }else return {ok:false,reason:'WRONG_EDM'};
 const d=sub(center,station),hd=Math.hypot(d[0],d[1]),sd=Math.hypot(...d);
 return {ok:true,hit:h,center:center.slice(),rawENU:raw.slice(),correctionM:correction,ha:bearing(station,center),va:Math.acos(d[2]/sd)/R,hd,sd,vd:d[2],hAbs:SPECS[s.missionId].layout.datumH0+center[2]};
}
export async function assertLoadedPins(fetchBytes,resolver){
 // Mandatory before native mission adapter becomes ready. Actual renderer uses the same pinned bytes.
 const all=[...Object.values(PHYSICAL.assetPins.physicalAssets),...Object.values(PHYSICAL.assetPins.sources)];
 const done=new Set;
 for(const a of all){if(done.has(a.sha256))continue;done.add(a.sha256);const b=await fetchBytes(resolver(a));const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');if(hash!==a.sha256)throw Error('Physical asset SHA mismatch: '+(a.file||a.originalPath));}
 return true;
}
