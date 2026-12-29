// Ordered physical work; no synthetic observations or expected results here.
export const CARD={id:'F11',ordinal:20,sha256:'1dd3ba810334514590082cce5f6d6f725c14c6161ac318189419c76242abcd24'};
export const PREV={id:'F10',ordinal:19,sha256:'b71a34b55584b0ed4a9f25ea8314076cded4a71743501501635c9fd97e11f9c8'};
export const plan=[
 ['S','W2','P01_Xplus','P01_Xminus','P01_Yplus','P01_Yminus'],
 ['S2','W4','P02-CENTRE'],['S3','W3','P02-CENTRE'],
 ['L11A','RB-L','P01','P02','RB-L'],['L11B','RB-L','P01','RB-L']
];
export function step(rows){
 const work=plan.flatMap(([station,...targets])=>targets.map((target,i)=>({station,target,
  tool:station.startsWith('L')?'south':'focus',role:station.startsWith('L')?(i===0?'BS':i===targets.length-1?'CLOSE':'FS'):i===0?'PR':'DR'})));
 for(let i=0;i<rows.length;i++){
  const r=rows[i],s=work[i];if(!s||r.target!==s.target||r.station!==s.station||
   (s.tool==='south'?r.kind!=='DL'||r.benchmarkRole!==s.role:r.kind!=='TS'||r.edmMode!==s.role))throw Error('Серия записана в другом порядке.');
 }
 return work[rows.length]??null;
}
export function memoryMatches({journal,missionId,projectId,jobId},storage){
 try{
 const key=JSON.stringify([projectId,jobId,missionId]);
 const focus=JSON.parse(storage.getItem('native1821.focus.'+key)||'null')?.jobs?.flatMap(j=>j.raw)||[];
 const south=JSON.parse(storage.getItem('native1821.south.'+key)||'null')?.rows||[];
 const ids=new Set();
 return journal.rows.every(r=>{
  if(!r.id||ids.has(r.id))return false;
  ids.add(r.id);
  const hits=(r.kind==='DL'?south:focus).filter(x=>x.captureId===r.id);
  if(hits.length!==1)return false;
  const x=hits[0];if(x.projectId!==projectId||x.jobId!==jobId||x.missionId!==missionId||x.pointId!==r.target||x.epoch!==r.epoch||x.stationId!==r.station||x.revision!==r.setupRevision||!x.ticket)return false;
  if(r.kind==='DL')return x.strip===true&&x.staffRevision===r.staffRevision&&x.r===r.rod&&x.d===r.dist&&x.cross===r.cross&&x.focusError===r.focusError;
  const v=r.hit.rawENU.map((a,i)=>a-r.rayOriginENU[i]),d=Math.hypot(...v),az=(Math.atan2(v[0],v[1])*180/Math.PI+360)%360,za=Math.acos(v[2]/d)*180/Math.PI;
  return Math.abs(x.rawDistance-d)<.0015&&Math.abs((x.haDeg-az+540)%360-180)<.001&&Math.abs(x.zenithDeg-za)<.001;
 });
 }catch{return false}
}
export function localEnvelope(id,projectId,jobId,storage){
 try{const c=id===PREV.id?PREV:id===CARD.id?CARD:null,v=JSON.parse(storage.getItem('geo.native1821.'+JSON.stringify([projectId,id])));
 if(!c||!v||v.id!==id||v.projectId!==projectId||v.jobId!==jobId||v.sha!==c.sha256||
 !v.journal?.passed||JSON.stringify(v.events)!==JSON.stringify(v.journal.events))return null;
 const r={missionId:id,ordinal:c.ordinal,projectId,jobId,sourceCardSHA256:c.sha256,mode:'career',journal:v.journal};
 return memoryMatches(r,storage)?r:null;}catch{return null}
}
