/* U02 only. Authoritative common physical geometry; no auto aiming. */
import {LAYOUT} from './u02-layout-data.mjs';
const fixed = v=>Object.freeze(v);
export const POINTS = fixed(Object.fromEntries(Object.entries(LAYOUT.points).map(([id,p])=>[id,fixed({...p,enu:fixed(p.enu)})])));
export const HI = LAYOUT.instrumentHi;
const makeSetup=s=>{
 const a=POINTS[s.a].enu,b=POINTS[s.b].enu;
 // Midpoint gives balanced sights. The physical instrument is on the intermediate landing.
 const stationENU=fixed([(a[0]+b[0])/2,(a[1]+b[1])/2,s.axisZ-HI]);
 return fixed({...s,stationENU,axisENU:fixed([stationENU[0],stationENU[1],s.axisZ])});
};
const base=LAYOUT.baseSetups.map(makeSetup);
const trap=makeSetup({...LAYOUT.baseSetups[4],id:'TRAP-MOVED',leg:'BWD_TRAP',b:'TP_MOVED'});
export const SETUPS=fixed(Object.fromEntries([...base,trap].map(s=>[s.id,s])));
export const FWD=fixed(['FWD-1','FWD-2','FWD-3']);
export const BWD=fixed(['BWD-1','BWD-2','BWD-3']);
export const BWD_TRAP=fixed(['BWD-1','TRAP-MOVED','BWD-3']);
export function sight(setupId,role){
 const s=SETUPS[setupId]; if(!s||!['BS','FS'].includes(role))return null;
 const pointId=role==='BS'?s.a:s.b,point=POINTS[pointId],bias=role==='BS'?s.biasBS:s.biasFS;
 return {setupId,leg:s.leg,role,target:role==='BS'?'A':'B',pointId,pointName:point.label,footENU:point.enu,axisENU:s.axisENU,
  distance:Math.hypot(s.axisENU[0]-point.enu[0],s.axisENU[1]-point.enu[1]),rod:s.axisZ-point.enu[2]+bias,bias};
}
export function nativeSetup(setupId,role='BS',revision=0,mode='training'){
 const s=SETUPS[setupId]; if(!s)return null;
 const a=sight(setupId,'BS'),b=sight(setupId,'FS');
 const toNative=enu=>[enu[0],-enu[1],enu[2]+83];
 const p=toNative(s.axisENU),aa=toNative(a.footENU),bb=toNative(b.footENU);
 // The physical rod feet stay fixed; the rendered barcode is shifted by the explicit sub-mm reading error only.
 // No azimuth or focus is sent: changing setup always keeps a neutral orientation and previous focus.
 return {id:setupId,revision,mode,role,stX:p[0],stZ:p[1],stH:p[2],aX:aa[0],aZ:aa[1],aH:aa[2],bX:bb[0],bZ:bb[1],bH:bb[2],
  aBias:a.bias,bBias:b.bias,aName:a.pointName,bName:b.pointName,boxes:LAYOUT.boxes,datum:83};
}
