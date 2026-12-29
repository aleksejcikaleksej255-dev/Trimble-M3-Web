export const E02_JOB='E02_FIELD';
export const E02_TRANSPORT='Nikon trainer USB / nf1 training project';
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const near=(a,b,tol=.001)=>finite(a)&&Math.abs(a-b)<=tol;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const createE02Transfer=()=>({version:1,export:null,import:null});
export const e02Code=o=>(o.series==='right-repeat'?'R2_':o.series==='right-initial'?'R1_':'L_')+o.nodeName;
function parse(text){if(typeof text!=='string'||text.length<10||text.length>4_000_000)return null;try{const x=JSON.parse(text);return x.format==='nf1'&&x.project?x.project:null}catch{return null}}
export function verifyE02NativeJob(job,obs,restored=false){
 if(!job||(!restored?job.name!==E02_JOB:!/^E02_RESTORE(?:_\d+)?$/.test(job.name))||
  !Array.isArray(obs)||obs.length!==6||!Array.isArray(job.raw)||!Array.isArray(job.pts)||
  job.settings?.unit!=='м'||job.settings?.order!=='XYZ'||job.station?.id!=='ST1'||
  !near(job.station.x,-64)||!near(job.station.y,-19.2)||!near(job.station.z,100)||!near(job.station.hi,1.50333,.00001))return false;
 const raw=job.raw.filter(r=>r.type==='SS');
 if(raw.length!==obs.length||job.pts.length!==obs.length||new Set(raw.map(r=>r.id)).size!==obs.length||new Set(job.pts.map(r=>r.id)).size!==obs.length||job.raw.some(r=>r.type!=='SS'&&r.type!=='ST'))return false;
 for(const o of obs){
  const r=raw.find(x=>x.id===o.id),p=job.pts.find(x=>x.id===o.id);
  if(!r||!p)return false;
  for(const q of [r,p])if(q.code!==e02Code(o)||q.ecObservationId!==o.id||q.ecSeries!==o.series||q.ecShotId!==o.shotId||
    q.target!==o.nodeName||q.ecAssetId!==o.assetId||q.method!==2||q.ht!==0||
    !near(q.x,o.enu[0])||!near(q.y,o.enu[1])||!near(q.z,100+o.enu[2])||!near(q.sd,o.distance)||!near(q.hd,o.hd)||!near(q.vd,o.vd)||!near(q.ha,o.haDeg)||!near(q.va,o.vaDeg))return false;
 }
 return true;
}
export function verifyE02Export(e,o){return Boolean(e?.transport===E02_TRANSPORT&&e.fileName===E02_JOB+'.json'&&e.verifiedPersisted===true&&finite(e.ts)&&verifyE02NativeJob(parse(e.text),o))}
function noName(x){const c=structuredClone(x);delete c.name;return c}
export function verifyE02Import(i,e,o){
 const a=parse(e?.text),b=parse(i?.text);
 return Boolean(verifyE02Export(e,o)&&i?.transport===e.transport&&i.verifiedPersisted===true&&finite(i.ts)&&i.ts>=e.ts&&
 i.text===e.text&&b&&same(a,b)&&verifyE02NativeJob(i.restoredJob,o,true)&&same(noName(a),noName(i.restoredJob)));
}
export function verifyE02Transfer(t,o,complete=false){
 if(t?.version!==1||!('export'in t)||!('import'in t))return false;
 if(t.export===null)return !complete&&t.import===null;
 if(!verifyE02Export(t.export,o))return false;
 if(t.import===null)return !complete;
 return verifyE02Import(t.import,t.export,o);
}
