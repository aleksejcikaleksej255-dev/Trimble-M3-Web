const finite=x=>typeof x==='number'&&Number.isFinite(x);
const eq=(a,b,tol=.001)=>finite(a)&&Math.abs(a-b)<=tol;
const close=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const E01_JOB='E01_FIELD';
export const E01_TRANSFER_VERSION=1;
export const createE01Transfer=()=>({version:E01_TRANSFER_VERSION,export:null,import:null});
export const e01TransferCode=o=>(o.epoch==='before'?'DO_':'AFTER_')+o.nodeName;
function measurementRows(job){return job.raw.filter(r=>r.type==='SS')}
export function verifyE01NativeJob(job,observations,{restored=false}={}){
  if(!job||(!restored?job.name!==E01_JOB:!/^E01_RESTORE(?:_\d+)?$/.test(job.name))||
    !Array.isArray(job.pts)||!Array.isArray(job.raw)||!Array.isArray(observations)||
    job.settings?.unit!=='м'||job.settings?.order!=='XYZ'||
    job.station?.id!=='ST1'||!eq(job.station.x,-73.5)||!eq(job.station.y,-27.2)||
    !eq(job.station.z,100)||!eq(job.station.hi,1.50683,.00001))return false;
  const raw=measurementRows(job);
  if(raw.length!==observations.length||job.pts.length!==observations.length||new Set(raw.map(x=>x.id)).size!==raw.length||
    new Set(job.pts.map(x=>x.id)).size!==job.pts.length)return false;
  if(job.raw.some(x=>x.type!=='SS'&&x.type!=='ST'))return false;
  for(const o of observations){
    const r=raw.find(x=>x.id===o.id),p=job.pts.find(x=>x.id===o.id);
    if(!r||!p)return false;
    for(const q of [r,p]){
      if(q.code!==e01TransferCode(o)||q.ecObservationId!==o.id||q.ecEpoch!==o.epoch||
        q.target!==o.nodeName||q.ecAssetId!==o.assetId||q.method!==2||q.ht!==0||
        !eq(q.x,o.enu[0])||!eq(q.y,o.enu[1])||!eq(q.z,100+o.enu[2])||
        !eq(q.sd,o.distance)||!eq(q.ha,o.haDeg)||!eq(q.va,o.vaDeg))return false;
    }
  }
  return true;
}
function parse(text){if(typeof text!=='string'||text.length<10||text.length>4_000_000)return null;
  try{const x=JSON.parse(text);return x.format==='nf1'&&x.project?x.project:null}catch{return null}}
export function verifyE01Export(e,observations){
  return Boolean(e?.transport==='Focus trainer USB / nf1 training project'&&e.fileName===E01_JOB+'.json'&&
    e.verifiedPersisted===true&&finite(e.ts)&&verifyE01NativeJob(parse(e.text),observations));
}
const withoutName=x=>{const y=structuredClone(x);delete y.name;return y};
export function verifyE01Import(i,e,observations){
  const orig=parse(e?.text),after=parse(i?.text);
  return Boolean(verifyE01Export(e,observations)&&i?.transport===e.transport&&i.verifiedPersisted===true&&finite(i.ts)&&i.ts>=e.ts&&
    i.text===e.text&&after&&close(orig,after)&&verifyE01NativeJob(i.restoredJob,observations,{restored:true})&&
    close(withoutName(orig),withoutName(i.restoredJob)));
}
export function verifyE01Transfer(t,observations,complete=false){
  if(!t||t.version!==E01_TRANSFER_VERSION||!('export' in t)||!('import' in t))return false;
  if(t.export===null)return !complete&&t.import===null;
  if(!verifyE01Export(t.export,observations))return false;
  if(t.import===null)return !complete;
  return verifyE01Import(t.import,t.export,observations);
}
