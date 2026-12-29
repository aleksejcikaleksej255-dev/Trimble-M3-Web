/* Independent F01 marker candidate. Every rendered identity and location derives from the
 * exact authoritative CareerF01 runtime payload. No pre-authored targets/coordinates,
 * no new observations, no modification of station, target, acceptance or progress. */
export const CORE='bc0a8dbce8a89ed0be149de7bca02dcb5b92a8cf';

export function physicalF01Placement({mission,coreCommit,stationId,station,targets,assetUrl='f01-prism.glb'}){
 if(mission!=='F01'||coreCommit!==CORE||!['K1','K4'].includes(stationId))throw new Error('Only exact reviewed F01 is supported; F02/F03 datum remains locked');
 if(!station||![station.n,station.e].every(Number.isFinite)||!Array.isArray(targets)||targets.length!== (stationId==='K1'?4:3))throw new TypeError('Expected native scene payload');
 if(!targets.every(p=>['K2','K3','K4','Без номера'].includes(p.name))||new Set(targets.map(p=>p.name)).size!==targets.length||targets.some(p=>!p.name||![p.n,p.e,p.z,p.ht].every(Number.isFinite)||p.ht!==1.6||p.mark))throw new Error('Unsupported or ambiguous reflector payload');
 const anchor=[station.e-2000,station.n-1000],seen=new Set();
 return targets.map((p,i)=>{
  const pos=[p.e-2000,p.n-1000,p.z],v=[anchor[0]-pos[0],anchor[1]-pos[1]];
  if(Math.hypot(...v)<1.5||seen.has(pos.join()))throw new Error('Incompatible target footprint');seen.add(pos.join());
  const yaw=Math.atan2(v[0],-v[1]);
  // The GLB local front +Z becomes ENU −Y; rotation turns this face toward the real native station.
  const node={id:'f01-reflector-'+i,file:assetUrl,position:pos,rotation:[0,0,yaw],scale:[1,1,1],measurementTarget:true,measurementRole:'prism',targetId:p.name,source:'authoritative runtime only'};
  return {node,center:[pos[0],pos[1],p.z+p.ht],foot:pos.slice(),supportLocals:[[-.25,-.378,0],[-.25,.378,0]],yaw};
 });
}
/* This helper selects the scenario without touching the actual GeoCareer state. Do not
   serialize the returned coordinates in publication or expose them as auto-aim hints. */
export function fromPinnedCore(api,stationId,options){
 if(!api?.catalog?.[stationId]||typeof api?.scene!=='function')throw new Error('Actual F01 runtime source required');
 return physicalF01Placement({...options,stationId,station:api.catalog[stationId],targets:api.scene(stationId)});
}
